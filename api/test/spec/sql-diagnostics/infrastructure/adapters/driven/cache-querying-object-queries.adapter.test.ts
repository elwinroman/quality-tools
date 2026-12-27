import { FailOpenCache } from '@platform/cache/cache'
import type { KeyValueStore } from '@platform/cache/key-value-store.port'
import type { Logger } from '@platform/logging/logger.port'
import type { ForResolvingCurrentStore } from '@platform/store/ports/for-resolving-current-store.port'
import { CredentialOrigin } from '@shared/domain/credential-origin'
import type { ObjectQueryPerformance } from '@sql-diagnostics/domain/object-query'
import type { ForQueryingObjectQueries, ObjectQueriesQuery } from '@sql-diagnostics/domain/ports/driven/for-querying-object-queries.port'
import { CacheQueryingObjectQueriesAdapter } from '@sql-diagnostics/infrastructure/adapters/driven/cache-querying-object-queries.adapter'
import { describe, expect, it, vi } from 'vitest'

const OBJECT_ID = 1243372440
const QUERY: ObjectQueriesQuery = {
  objectId: OBJECT_ID,
  fromIntervalStartUtc: new Date('2026-09-22T00:00:00.000Z'),
  toIntervalStartUtcExclusive: new Date('2026-09-22T01:00:00.000Z'),
}
const EXPECTED_KEY = 'sql-diagnostics:v1:object-queries:host:Quality:1243372440:2026-09-22T00%3A00%3A00.000Z:2026-09-22T01%3A00%3A00.000Z'
const QUERY_RESULT: ObjectQueryPerformance = {
  queryTextId: 412,
  queryHash: '0x991B40CC6530F11A',
  querySqlText: 'SELECT 1',
  executionCount: 10,
  queryIdCount: 1,
  contextCount: 1,
  totalLogicalReads: 100,
  totalDurationMs: 20,
  totalCpuMs: 10,
  avgLogicalReads: 10,
  avgDurationMs: 2,
  avgCpuMs: 1,
}

function createFixture() {
  const keyValueStore: KeyValueStore = {
    set: vi.fn(async () => undefined),
    compareAndSet: vi.fn(async () => true),
    get: vi.fn(async () => null),
    delete: vi.fn(async () => undefined),
    ttl: vi.fn(async () => 1),
    keys: vi.fn(async () => []),
    ping: vi.fn(async () => 'PONG'),
  }
  const resolve = vi.fn(async () => ({
    store: { credentials: { host: 'host', database: 'Quality', user: 'user', password: 'password' }, origin: CredentialOrigin.User },
    userId: 1,
  }))
  const resolvingCurrentStore: ForResolvingCurrentStore = { resolve }
  const inner: ForQueryingObjectQueries = {
    findObjectQueriesByIntervalStartWindow: vi.fn(async () => [QUERY_RESULT]),
  }
  const logger: Logger = { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn(), fatal: vi.fn() }
  const cache = new FailOpenCache(keyValueStore, logger)
  const adapter = new CacheQueryingObjectQueriesAdapter(inner, cache, resolvingCurrentStore, 900)

  return { adapter, keyValueStore, inner, logger }
}

describe('CacheQueryingObjectQueriesAdapter', () => {
  it('debería consultar la base y guardar en caché la ventana histórica en un miss', async () => {
    const { adapter, keyValueStore, inner } = createFixture()

    await expect(adapter.findObjectQueriesByIntervalStartWindow(QUERY)).resolves.toEqual([QUERY_RESULT])

    expect(inner.findObjectQueriesByIntervalStartWindow).toHaveBeenCalledWith(QUERY)
    expect(keyValueStore.get).toHaveBeenCalledWith(EXPECTED_KEY)
    expect(keyValueStore.set).toHaveBeenCalledWith(EXPECTED_KEY, JSON.stringify([QUERY_RESULT]), 900)
  })

  it('debería devolver la caché sin consultar la base en un hit', async () => {
    const { adapter, keyValueStore, inner } = createFixture()
    vi.mocked(keyValueStore.get).mockResolvedValueOnce(JSON.stringify([QUERY_RESULT]))

    await expect(adapter.findObjectQueriesByIntervalStartWindow(QUERY)).resolves.toEqual([QUERY_RESULT])

    expect(inner.findObjectQueriesByIntervalStartWindow).not.toHaveBeenCalled()
    expect(keyValueStore.set).not.toHaveBeenCalled()
  })

  it('debería usar un TTL corto cuando el resultado está vacío', async () => {
    const { adapter, keyValueStore, inner } = createFixture()
    vi.mocked(inner.findObjectQueriesByIntervalStartWindow).mockResolvedValueOnce([])

    await expect(adapter.findObjectQueriesByIntervalStartWindow(QUERY)).resolves.toEqual([])

    expect(keyValueStore.set).toHaveBeenCalledWith(EXPECTED_KEY, '[]', 60)
  })

  it('debería descartar una caché inválida y caer a la base; un fallo de caché es best-effort', async () => {
    const { adapter, keyValueStore, inner, logger } = createFixture()
    vi.mocked(keyValueStore.get).mockResolvedValueOnce('no-es-json')

    await expect(adapter.findObjectQueriesByIntervalStartWindow(QUERY)).resolves.toEqual([QUERY_RESULT])
    expect(keyValueStore.delete).toHaveBeenCalledWith(EXPECTED_KEY)
    expect(inner.findObjectQueriesByIntervalStartWindow).toHaveBeenCalledOnce()

    vi.mocked(keyValueStore.get).mockRejectedValueOnce(new Error('cache down'))
    await expect(adapter.findObjectQueriesByIntervalStartWindow(QUERY)).resolves.toEqual([QUERY_RESULT])
    expect(inner.findObjectQueriesByIntervalStartWindow).toHaveBeenCalledTimes(2)
    expect(logger.warn).toHaveBeenCalledWith(
      `[cache] No se pudo leer la clave '${EXPECTED_KEY}'; se continúa sin caché`,
      expect.objectContaining({ err: expect.any(Error) }),
    )
  })
})
