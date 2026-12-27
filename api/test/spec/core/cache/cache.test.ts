import { createCache, FailClosedCache, FailOpenCache } from '@platform/cache/cache'
import { CacheFailureMode, CachePopulationStrategy, FAIL_CLOSED_CACHE_POLICY, FAIL_OPEN_CACHE_POLICY } from '@platform/cache/cache-policy'
import type { KeyValueStore } from '@platform/cache/key-value-store.port'
import type { Logger } from '@platform/logging/logger.port'
import { afterEach, describe, expect, it, vi } from 'vitest'

function createStore(): KeyValueStore {
  return {
    set: vi.fn(async () => undefined),
    compareAndSet: vi.fn(async () => true),
    get: vi.fn(async () => null),
    delete: vi.fn(async () => undefined),
    ttl: vi.fn(async () => 1),
    keys: vi.fn(async () => []),
    ping: vi.fn(async () => 'PONG'),
  }
}

function createLogger() {
  const logger: Logger = { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn(), fatal: vi.fn() }

  return logger
}

afterEach(() => {
  vi.useRealTimers()
})

describe('Cache', () => {
  it('debería degradar con valor neutro y registrar el fallo con FailOpenCache', async () => {
    const keyValueStore = createStore()
    const logger = createLogger()
    vi.mocked(keyValueStore.get).mockRejectedValueOnce(new Error('cache down'))
    vi.mocked(keyValueStore.set).mockRejectedValueOnce(new Error('cache down'))
    vi.mocked(keyValueStore.compareAndSet).mockRejectedValueOnce(new Error('cache down'))
    const cache = new FailOpenCache(keyValueStore, logger)

    await expect(cache.get('key')).resolves.toBeNull()
    await expect(cache.set('key', 'value', 60)).resolves.toBeUndefined()
    await expect(cache.compareAndSet('key', 'a', 'b')).resolves.toBe(false)

    expect(logger.warn).toHaveBeenCalledWith("[cache] No se pudo leer la clave 'key'; se continúa sin caché", {
      err: expect.any(Error),
    })
    expect(logger.warn).toHaveBeenCalledWith("[cache] No se pudo escribir la clave 'key'; se continúa sin caché", {
      err: expect.any(Error),
    })
  })

  it('debería propagar el fallo con FailClosedCache', async () => {
    const keyValueStore = createStore()
    vi.mocked(keyValueStore.get).mockRejectedValueOnce(new Error('cache down'))
    vi.mocked(keyValueStore.set).mockRejectedValueOnce(new Error('cache down'))
    const cache = new FailClosedCache(keyValueStore)

    await expect(cache.get('key')).rejects.toThrow('cache down')
    await expect(cache.set('key', 'value', 60)).rejects.toThrow('cache down')
  })

  it('debería descartar y eliminar un JSON corrupto o que no pasa parse en getJson', async () => {
    const keyValueStore = createStore()
    vi.mocked(keyValueStore.get).mockResolvedValueOnce('no-es-json')
    const cache = new FailClosedCache(keyValueStore)

    await expect(cache.getJson<string>('key', value => value as string)).resolves.toBeNull()
    expect(keyValueStore.delete).toHaveBeenCalledWith('key')
  })

  it('debería construir la subclase correcta según el modo con createCache', () => {
    const logger = createLogger()

    expect(createCache(FAIL_OPEN_CACHE_POLICY, createStore(), logger)).toBeInstanceOf(FailOpenCache)
    expect(createCache(FAIL_CLOSED_CACHE_POLICY, createStore(), logger)).toBeInstanceOf(FailClosedCache)
  })

  it('debería degradar con valor neutro al superar el timeout de lectura (fail-open)', async () => {
    vi.useFakeTimers()
    const keyValueStore = createStore()
    const logger = createLogger()
    vi.mocked(keyValueStore.get).mockImplementation(() => new Promise(() => {}))
    const cache = new FailOpenCache(keyValueStore, logger, {
      population: CachePopulationStrategy.CACHE_ASIDE,
      failureMode: CacheFailureMode.FAIL_OPEN,
      timeout: { readMs: 1000 },
    })

    const pending = cache.get('key')
    const assertion = expect(pending).resolves.toBeNull()
    await vi.advanceTimersByTimeAsync(1000)
    await assertion

    expect(logger.warn).toHaveBeenCalledWith("[cache] No se pudo leer la clave 'key'; se continúa sin caché", {
      err: expect.objectContaining({ message: expect.stringContaining('Timeout de get') }),
    })
  })

  it('debería propagar al superar el timeout de lectura (fail-closed)', async () => {
    vi.useFakeTimers()
    const keyValueStore = createStore()
    vi.mocked(keyValueStore.get).mockImplementation(() => new Promise(() => {}))
    const cache = new FailClosedCache(keyValueStore, {
      population: CachePopulationStrategy.CACHE_ASIDE,
      failureMode: CacheFailureMode.FAIL_CLOSED,
      timeout: { readMs: 1000 },
    })

    const pending = cache.get('key')
    const assertion = expect(pending).rejects.toThrow('Timeout de get')
    await vi.advanceTimersByTimeAsync(1000)
    await assertion
  })

  it('debería abrir el circuit breaker tras el umbral y degradar sin tocar el store', async () => {
    const keyValueStore = createStore()
    const logger = createLogger()
    vi.mocked(keyValueStore.get).mockRejectedValue(new Error('cache down'))
    const cache = new FailOpenCache(keyValueStore, logger, {
      population: CachePopulationStrategy.CACHE_ASIDE,
      failureMode: CacheFailureMode.FAIL_OPEN,
      circuitBreaker: { failureThreshold: 2, openDurationMs: 1000 },
    })

    await cache.get('key')
    await cache.get('key')
    expect(keyValueStore.get).toHaveBeenCalledTimes(2)

    await cache.get('key')
    await cache.get('key')
    expect(keyValueStore.get).toHaveBeenCalledTimes(2)
    expect(logger.warn).toHaveBeenCalledWith(expect.stringContaining('No se pudo leer la clave'), {
      err: expect.any(Error),
    })
  })
})
