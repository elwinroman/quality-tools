import { traceOperation } from '@platform/observability/trace-operation'
import type { ForQuerying } from '@platform/store/ports/for-querying.port'
import type { ForResolvingCurrentStore } from '@platform/store/ports/for-resolving-current-store.port'
import type { ObjectQueryPerformance } from '@sql-diagnostics/domain/object-query'
import type { ForQueryingObjectQueries, ObjectQueriesQuery } from '@sql-diagnostics/domain/ports/driven/for-querying-object-queries.port'

import { objectQueryPerformanceRowMapper, ObjectQueryPerformanceRowSchema } from './object-query-row.mapper'

const SQL_INT_MAX = 2_147_483_647

/**
 * Lista las sentencias lógicas de un objeto (object_id + query_text_id + query_hash)
 * con métricas observadas consolidadas por intervalos de Query Store.
 * Requiere SQL Server 2017+; la evidencia del proyecto usa motor 16 / compat 160.
 */
export const OBJECT_QUERIES_QUERY = `
  WITH SelectedIntervals AS
  (
    SELECT rsi.runtime_stats_interval_id
    FROM sys.query_store_runtime_stats_interval rsi
    WHERE rsi.start_time >= @fromIntervalStartUtc
      AND rsi.start_time < @toIntervalStartUtcExclusive
  ),
  QueryMetrics AS
  (
    SELECT
      q.object_id,
      q.query_text_id,
      q.query_hash,
      COUNT(DISTINCT q.query_id) AS query_id_count,
      COUNT(DISTINCT q.context_settings_id) AS context_count,
      SUM(CAST(rs.count_executions AS decimal(38, 0))) AS execution_count,
      SUM(CAST(rs.count_executions AS decimal(38, 6)) * CAST(rs.avg_logical_io_reads AS decimal(38, 6))) AS total_logical_reads,
      SUM(CAST(rs.count_executions AS decimal(38, 6)) * CAST(rs.avg_duration AS decimal(38, 6))) AS total_duration_microseconds,
      SUM(CAST(rs.count_executions AS decimal(38, 6)) * CAST(rs.avg_cpu_time AS decimal(38, 6))) AS total_cpu_microseconds
    FROM sys.query_store_query q
    INNER JOIN sys.objects current_object
      ON current_object.object_id = q.object_id
    INNER JOIN sys.query_store_plan p
      ON p.query_id = q.query_id
    INNER JOIN sys.query_store_runtime_stats rs
      ON rs.plan_id = p.plan_id
    INNER JOIN SelectedIntervals si
      ON si.runtime_stats_interval_id = rs.runtime_stats_interval_id
    WHERE q.object_id = @ObjectId
      AND q.object_id <> 0
      AND q.is_internal_query = 0
      AND rs.execution_type = 0
      AND rs.count_executions > 0
    GROUP BY q.object_id, q.query_text_id, q.query_hash
  )
  SELECT
    qm.query_text_id AS query_text_id,
    CONVERT(varchar(130), qm.query_hash, 1) AS query_hash,
    qt.query_sql_text AS query_sql_text,
    qm.query_id_count AS query_id_count,
    qm.context_count AS context_count,
    qm.execution_count AS execution_count,
    qm.total_logical_reads AS total_logical_reads,
    qm.total_duration_microseconds AS total_duration_microseconds,
    qm.total_cpu_microseconds AS total_cpu_microseconds
  FROM QueryMetrics qm
  INNER JOIN sys.query_store_query_text qt
    ON qt.query_text_id = qm.query_text_id
  ORDER BY
    qm.total_duration_microseconds DESC,
    qm.total_cpu_microseconds DESC,
    qm.total_logical_reads DESC,
    qm.query_text_id ASC,
    qm.query_hash ASC
`

function assertValidQuery(query: ObjectQueriesQuery): void {
  if (!Number.isSafeInteger(query.objectId) || query.objectId <= 0 || query.objectId > SQL_INT_MAX) {
    throw new RangeError('[sql-diagnostics] objectId must be a positive SQL int')
  }

  const fromTime = query.fromIntervalStartUtc instanceof Date ? query.fromIntervalStartUtc.getTime() : Number.NaN
  const toTime = query.toIntervalStartUtcExclusive instanceof Date ? query.toIntervalStartUtcExclusive.getTime() : Number.NaN

  if (!Number.isFinite(fromTime) || !Number.isFinite(toTime) || fromTime >= toTime) {
    throw new RangeError(
      '[sql-diagnostics] interval-start window must be finite and satisfy fromIntervalStartUtc < toIntervalStartUtcExclusive',
    )
  }
}

@traceOperation()
export class MssqlQueryingObjectQueriesAdapter implements ForQueryingObjectQueries {
  constructor(
    private readonly queryGateway: ForQuerying,
    private readonly resolvingCurrentStore: ForResolvingCurrentStore,
  ) {}

  async findObjectQueriesByIntervalStartWindow(query: ObjectQueriesQuery): Promise<ObjectQueryPerformance[]> {
    assertValidQuery(query)

    const { store } = await this.resolvingCurrentStore.resolve()
    const result = await this.queryGateway.query<unknown>({
      store,
      statement: OBJECT_QUERIES_QUERY,
      parameters: [
        { name: 'ObjectId', type: { kind: 'integer' }, value: query.objectId },
        { name: 'fromIntervalStartUtc', type: { kind: 'datetimeoffset' }, value: query.fromIntervalStartUtc },
        { name: 'toIntervalStartUtcExclusive', type: { kind: 'datetimeoffset' }, value: query.toIntervalStartUtcExclusive },
      ],
    })

    const rows = ObjectQueryPerformanceRowSchema.array().parse(result.rows)

    return rows.map(objectQueryPerformanceRowMapper)
  }
}
