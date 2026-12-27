import type { Logger } from '@platform/logging/logger.port'

import { CacheFailureMode, type CachePolicy } from './cache-policy'
import { FAIL_CLOSED_CACHE_POLICY, FAIL_OPEN_CACHE_POLICY } from './cache-policy'
import type { KeyValueStore } from './key-value-store.port'

export type CacheOperation = 'get' | 'set' | 'delete' | 'compareAndSet' | 'ttl' | 'keys' | 'ping'

const VERB_BY_OPERATION: Record<CacheOperation, string> = {
  get: 'leer',
  set: 'escribir',
  delete: 'eliminar',
  compareAndSet: 'comparar y guardar',
  ttl: 'consultar',
  keys: 'listar',
  ping: 'verificar',
}

function withTimeout<T>(promise: Promise<T>, ms: number, operation: CacheOperation): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`[cache] Timeout de ${operation} superado (${ms}ms)`)), ms)

    promise.then(
      value => {
        clearTimeout(timer)
        resolve(value)
      },
      error => {
        clearTimeout(timer)
        reject(error)
      },
    )
  })
}

/**
 * Acceso general al caché (template method + resiliencia).
 *
 * Define todas las formas de acceso sobre `KeyValueStore` y centraliza el timeout
 * y el circuit breaker; delega el manejo del fallo a la subclase a través de
 * `onFailure`. Cada operación conoce su valor neutro (`null`, `false`, `-2`, `[]`,
 * `void`); la subclase decide si el error se propaga (fail-closed) o se degrada a
 * ese valor (fail-open).
 */
export abstract class Cache {
  private consecutiveFailures = 0
  private openedUntil = 0

  constructor(
    protected readonly keyValueStore: KeyValueStore,
    protected readonly policy: CachePolicy,
  ) {}

  /** Punto de extensión: decide qué hacer ante un fallo del backend de caché. */
  protected abstract onFailure(operation: CacheOperation, key: string, error: unknown): never | void

  async get(key: string): Promise<string | null> {
    return this.execute('get', key, () => this.keyValueStore.get(key), null, this.policy.timeout?.readMs)
  }

  async set(key: string, value: string, ttl?: number): Promise<void> {
    await this.execute('set', key, () => this.keyValueStore.set(key, value, ttl), undefined, this.policy.timeout?.writeMs)
  }

  async delete(key: string): Promise<void> {
    await this.execute('delete', key, () => this.keyValueStore.delete(key), undefined)
  }

  async compareAndSet(key: string, expected: string, value: string): Promise<boolean> {
    return this.execute('compareAndSet', key, () => this.keyValueStore.compareAndSet(key, expected, value), false)
  }

  async ttl(key: string): Promise<number> {
    return this.execute('ttl', key, () => this.keyValueStore.ttl(key), -2)
  }

  async keys(pattern: string): Promise<string[]> {
    return this.execute('keys', pattern, () => this.keyValueStore.keys(pattern), [])
  }

  async ping(): Promise<string> {
    return this.execute('ping', 'PING', () => this.keyValueStore.ping(), 'PONG')
  }

  async getJson<T>(key: string, parse: (value: unknown) => T | null): Promise<T | null> {
    const raw = await this.get(key)
    if (raw === null) return null

    let json: unknown
    try {
      json = JSON.parse(raw)
    } catch {
      await this.delete(key)
      return null
    }

    const value = parse(json)
    if (value === null) {
      await this.delete(key)
      return null
    }

    return value
  }

  async setJson<T>(key: string, value: T, ttl: number): Promise<void> {
    await this.set(key, JSON.stringify(value), ttl)
  }

  private async execute<T>(operation: CacheOperation, key: string, run: () => Promise<T>, fallback: T, timeoutMs?: number): Promise<T> {
    if (this.isCircuitOpen()) {
      this.onFailure(operation, key, new Error('[cache] Circuit breaker abierto'))

      return fallback
    }

    try {
      const result = timeoutMs && timeoutMs > 0 ? await withTimeout(run(), timeoutMs, operation) : await run()
      this.recordSuccess()

      return result
    } catch (err) {
      this.recordFailure()
      this.onFailure(operation, key, err)

      return fallback
    }
  }

  private isCircuitOpen(): boolean {
    return this.openedUntil > Date.now()
  }

  private recordSuccess(): void {
    this.consecutiveFailures = 0
    this.openedUntil = 0
  }

  private recordFailure(): void {
    this.consecutiveFailures += 1

    const breaker = this.policy.circuitBreaker
    if (breaker && this.consecutiveFailures >= breaker.failureThreshold) {
      this.openedUntil = Date.now() + breaker.openDurationMs
    }
  }
}

/** Fail-closed: un fallo del caché propaga el error original a la operación principal. */
export class FailClosedCache extends Cache {
  constructor(keyValueStore: KeyValueStore, policy: CachePolicy = FAIL_CLOSED_CACHE_POLICY) {
    super(keyValueStore, policy)
  }

  protected onFailure(_operation: CacheOperation, _key: string, error: unknown): never {
    throw error
  }
}

/** Fail-open: un fallo del caché se registra y la operación principal continúa con el valor neutro. */
export class FailOpenCache extends Cache {
  constructor(
    keyValueStore: KeyValueStore,
    private readonly logger: Logger,
    policy: CachePolicy = FAIL_OPEN_CACHE_POLICY,
  ) {
    super(keyValueStore, policy)
  }

  protected onFailure(operation: CacheOperation, key: string, error: unknown): void {
    const verb = VERB_BY_OPERATION[operation]
    this.logger.warn(`[cache] No se pudo ${verb} la clave '${key}'; se continúa sin caché`, { err: error })
  }
}

export function createCache(policy: CachePolicy, keyValueStore: KeyValueStore, logger: Logger): Cache {
  return policy.failureMode === CacheFailureMode.FAIL_CLOSED
    ? new FailClosedCache(keyValueStore, policy)
    : new FailOpenCache(keyValueStore, logger, policy)
}
