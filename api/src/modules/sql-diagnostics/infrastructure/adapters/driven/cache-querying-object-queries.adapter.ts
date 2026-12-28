import type { Cache } from '@platform/cache/cache'
import { traceOperation } from '@platform/observability/trace-operation'
import type { ForResolvingCurrentStore } from '@platform/store/ports/for-resolving-current-store.port'
import type { ObjectQueryPerformance } from '@sql-diagnostics/domain/object-query'
import type { ForQueryingObjectQueries, ObjectQueriesQuery } from '@sql-diagnostics/domain/ports/driven/for-querying-object-queries.port'
import { z } from 'zod'

import { buildSqlDiagnosticsCacheKey } from './sql-diagnostics-cache-key.util'

const EMPTY_RESULT_TTL_SECONDS = 60

const CachedObjectQueriesSchema = z.array(
  z.object({
    queryTextId: z.number().int().positive(),
    queryHash: z.string(),
    querySqlText: z.string(),
    executionCount: z.number().int().positive(),
    queryIdCount: z.number().int().nonnegative(),
    contextCount: z.number().int().nonnegative(),
    totalLogicalReads: z.number().nonnegative(),
    totalDurationMs: z.number().nonnegative(),
    totalCpuMs: z.number().nonnegative(),
    avgLogicalReads: z.number().nonnegative(),
    avgDurationMs: z.number().nonnegative(),
    avgCpuMs: z.number().nonnegative(),
  }),
)

/**
 * Decorador de caché para las sentencias internas de un objeto.
 *
 * Los rangos que llegan aquí ya están alineados a intervalos cerrados de Query Store
 * (históricos e inmutables salvo purga); la clave incluye servidor, base, objeto y
 * ventana UTC. La política de fallos y su logging viven en `Cache` y sus estrategias.
 */
@traceOperation({ exclude: ['buildKey'] })
export class CacheQueryingObjectQueriesAdapter implements ForQueryingObjectQueries {
  constructor(
    private readonly inner: ForQueryingObjectQueries,
    private readonly cache: Cache,
    private readonly resolvingCurrentStore: ForResolvingCurrentStore,
    private readonly ttlSeconds: number,
  ) {}

  async findObjectQueriesByIntervalStartWindow(query: ObjectQueriesQuery): Promise<ObjectQueryPerformance[]> {
    const key = await this.buildKey(query)

    const cached = await this.cache.getJson(key, value => {
      const parsed = CachedObjectQueriesSchema.safeParse(value)
      return parsed.success ? parsed.data : null
    })
    if (cached !== null) return cached

    const fresh = await this.inner.findObjectQueriesByIntervalStartWindow(query)
    const ttl = fresh.length === 0 ? Math.min(this.ttlSeconds, EMPTY_RESULT_TTL_SECONDS) : this.ttlSeconds
    await this.cache.setJson(key, fresh, ttl)

    return fresh
  }

  private async buildKey(query: ObjectQueriesQuery): Promise<string> {
    const { store } = await this.resolvingCurrentStore.resolve()

    return buildSqlDiagnosticsCacheKey(
      'object-queries',
      store.credentials.host,
      store.credentials.database,
      query.objectId,
      query.fromIntervalStartUtc.toISOString(),
      query.toIntervalStartUtcExclusive.toISOString(),
    )
  }
}
