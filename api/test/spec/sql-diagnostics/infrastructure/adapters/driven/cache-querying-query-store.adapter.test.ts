import { FailOpenCache } from '@platform/cache/cache'
import type { KeyValueStore } from '@platform/cache/key-value-store.port'
import type { Logger } from '@platform/logging/logger.port'
import type { ForResolvingCurrentStore } from '@platform/store/ports/for-resolving-current-store.port'
import { CredentialOrigin } from '@shared/domain/credential-origin'
import type { ForQueryingQueryStore } from '@sql-diagnostics/domain/ports/driven/for-querying-query-store.port'
import {
  QueryStoreActualStateList,
  QueryStoreCaptureModeList,
  QueryStoreDesiredStateList,
  type QueryStoreOptionsContext,
} from '@sql-diagnostics/domain/schemas/query-store-options'
import { CacheQueryingQueryStoreAdapter } from '@sql-diagnostics/infrastructure/adapters/driven/cache-querying-query-store.adapter'
import { describe, expect, it, vi } from 'vitest'

const CONTEXT: QueryStoreOptionsContext = {
  configuration: {
    actualState: QueryStoreActualStateList.READ_WRITE,
    desiredState: QueryStoreDesiredStateList.READ_WRITE,
    readonlyReason: 0,
    readonlyReasons: [],
    intervalLengthMinutes: 60,
    staleQueryThresholdDays: 30,
    queryCaptureMode: QueryStoreCaptureModeList.AUTO,
    sizeBasedCleanupMode: 'AUTO',
    waitStatsCaptureMode: 'ON',
    currentStorageSizeMb: 10,
    maxStorageSizeMb: 100,
    flushIntervalSeconds: 900,
  },
  retainedIntervals: [{ id: 1, startUtc: new Date('2026-09-22T00:00:00.000Z'), endUtc: new Date('2026-09-22T01:00:00.000Z') }],
  observedAtUtc: new Date('2026-09-22T04:00:00.000Z'),
}
const EXPECTED_KEY = 'sql-diagnostics:v1:query-store-options:host:Quality'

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
  const resolvingCurrentStore: ForResolvingCurrentStore = {
    resolve: vi.fn(async () => ({
      store: { credentials: { host: 'host', database: 'Quality', user: 'user', password: 'password' }, origin: CredentialOrigin.User },
      userId: 1,
    })),
  }
  const inner: ForQueryingQueryStore = { findOptionsContext: vi.fn(async () => CONTEXT) }
  const logger: Logger = { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn(), fatal: vi.fn() }
  const cache = new FailOpenCache(keyValueStore, logger)
  const adapter = new CacheQueryingQueryStoreAdapter(inner, cache, resolvingCurrentStore, 30)

  return { adapter, keyValueStore, inner }
}

describe('CacheQueryingQueryStoreAdapter', () => {
  it('debería consultar la base y guardar el contexto en un miss', async () => {
    const { adapter, keyValueStore, inner } = createFixture()

    await expect(adapter.findOptionsContext()).resolves.toEqual(CONTEXT)

    expect(inner.findOptionsContext).toHaveBeenCalledOnce()
    expect(keyValueStore.get).toHaveBeenCalledWith(EXPECTED_KEY)
    expect(keyValueStore.set).toHaveBeenCalledWith(
      EXPECTED_KEY,
      JSON.stringify({
        configuration: CONTEXT.configuration,
        retainedIntervals: [{ id: 1, startUtc: '2026-09-22T00:00:00.000Z', endUtc: '2026-09-22T01:00:00.000Z' }],
        observedAtUtc: '2026-09-22T04:00:00.000Z',
      }),
      30,
    )
  })

  it('debería devolver el contexto cacheado con fechas revividas sin consultar la base', async () => {
    const { adapter, keyValueStore, inner } = createFixture()
    vi.mocked(keyValueStore.get).mockResolvedValueOnce(
      JSON.stringify({
        configuration: CONTEXT.configuration,
        retainedIntervals: [{ id: 1, startUtc: '2026-09-22T00:00:00.000Z', endUtc: '2026-09-22T01:00:00.000Z' }],
        observedAtUtc: '2026-09-22T04:00:00.000Z',
      }),
    )

    await expect(adapter.findOptionsContext()).resolves.toEqual(CONTEXT)
    expect(inner.findOptionsContext).not.toHaveBeenCalled()
    expect(keyValueStore.set).not.toHaveBeenCalled()
  })

  it('debería descartar una caché inválida o inaccesible y caer a la base', async () => {
    const { adapter, keyValueStore, inner } = createFixture()
    vi.mocked(keyValueStore.get).mockResolvedValueOnce('{"observedAtUtc":"no-es-fecha"}')

    await expect(adapter.findOptionsContext()).resolves.toEqual(CONTEXT)
    expect(keyValueStore.delete).toHaveBeenCalledWith(EXPECTED_KEY)
    expect(inner.findOptionsContext).toHaveBeenCalledOnce()

    vi.mocked(keyValueStore.get).mockRejectedValueOnce(new Error('cache down'))
    await expect(adapter.findOptionsContext()).resolves.toEqual(CONTEXT)
    expect(inner.findOptionsContext).toHaveBeenCalledTimes(2)
  })
})
