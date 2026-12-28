import type { Cache } from '@platform/cache/cache'
import { traceOperation } from '@platform/observability/trace-operation'
import type { ForResolvingCurrentStore } from '@platform/store/ports/for-resolving-current-store.port'
import type { ForQueryingQueryStore } from '@sql-diagnostics/domain/ports/driven/for-querying-query-store.port'
import type { QueryStoreOptionsContext } from '@sql-diagnostics/domain/schemas/query-store-options'
import { z } from 'zod'

import { buildSqlDiagnosticsCacheKey } from './sql-diagnostics-cache-key.util'

const CachedQueryStoreConfigurationSchema = z.object({
  actualState: z.string(),
  desiredState: z.string(),
  readonlyReason: z.number().int().nonnegative(),
  readonlyReasons: z.array(z.string()),
  intervalLengthMinutes: z.number().int().positive(),
  staleQueryThresholdDays: z.number().int().nonnegative(),
  queryCaptureMode: z.string(),
  sizeBasedCleanupMode: z.string(),
  waitStatsCaptureMode: z.string(),
  currentStorageSizeMb: z.number().nonnegative(),
  maxStorageSizeMb: z.number().nonnegative(),
  flushIntervalSeconds: z.number().int().nonnegative(),
})

const CachedQueryStoreOptionsContextSchema = z.object({
  configuration: CachedQueryStoreConfigurationSchema.nullable(),
  retainedIntervals: z.array(
    z.object({
      id: z.number().int().positive(),
      startUtc: z.string(),
      endUtc: z.string(),
    }),
  ),
  observedAtUtc: z.string(),
})

function parseCachedContext(value: unknown): QueryStoreOptionsContext | null {
  const parsed = CachedQueryStoreOptionsContextSchema.safeParse(value)
  if (!parsed.success) return null

  const observedAtUtc = new Date(parsed.data.observedAtUtc)
  const retainedIntervals = parsed.data.retainedIntervals.map(interval => ({
    id: interval.id,
    startUtc: new Date(interval.startUtc),
    endUtc: new Date(interval.endUtc),
  }))

  const invalidDate =
    Number.isNaN(observedAtUtc.getTime()) ||
    retainedIntervals.some(interval => Number.isNaN(interval.startUtc.getTime()) || Number.isNaN(interval.endUtc.getTime()))
  if (invalidDate) return null

  return {
    configuration: parsed.data.configuration ? { ...parsed.data.configuration } : null,
    retainedIntervals,
    observedAtUtc,
  }
}

/**
 * Decorador de caché para la configuración e intervalos retenidos de Query Store.
 * TTL corto porque la disponibilidad cambia cuando se cierra un intervalo o se purga;
 * el snapshot con intervalos exactos se reconstruye siempre a partir de este contexto.
 * La política de fallos y su logging viven en `Cache` y sus estrategias.
 */
@traceOperation({ exclude: ['buildKey'] })
export class CacheQueryingQueryStoreAdapter implements ForQueryingQueryStore {
  constructor(
    private readonly inner: ForQueryingQueryStore,
    private readonly cache: Cache,
    private readonly resolvingCurrentStore: ForResolvingCurrentStore,
    private readonly ttlSeconds: number,
  ) {}

  async findOptionsContext(): Promise<QueryStoreOptionsContext> {
    const key = await this.buildKey()

    const cached = await this.cache.getJson(key, parseCachedContext)
    if (cached !== null) return cached

    const fresh = await this.inner.findOptionsContext()
    await this.cache.setJson(
      key,
      {
        configuration: fresh.configuration,
        retainedIntervals: fresh.retainedIntervals.map(interval => ({
          id: interval.id,
          startUtc: interval.startUtc.toISOString(),
          endUtc: interval.endUtc.toISOString(),
        })),
        observedAtUtc: fresh.observedAtUtc.toISOString(),
      },
      this.ttlSeconds,
    )

    return fresh
  }

  private async buildKey(): Promise<string> {
    const { store } = await this.resolvingCurrentStore.resolve()

    return buildSqlDiagnosticsCacheKey('query-store-options', store.credentials.host, store.credentials.database)
  }
}
