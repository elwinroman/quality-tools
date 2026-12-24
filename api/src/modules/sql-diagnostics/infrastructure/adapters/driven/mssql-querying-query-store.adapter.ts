import { traceOperation } from '@platform/observability/trace-operation'
import type { ForQuerying } from '@platform/store/ports/for-querying.port'
import type { ForResolvingCurrentStore } from '@platform/store/ports/for-resolving-current-store.port'
import type { ForQueryingQueryStore } from '@sql-diagnostics/domain/ports/driven/for-querying-query-store.port'
import type { QueryStoreOptionsContext } from '@sql-diagnostics/domain/schemas/query-store-options'

import {
  queryStoreConfigurationRowMapper,
  QueryStoreConfigurationRowSchema,
  QueryStoreObservedAtRowSchema,
  queryStoreRuntimeIntervalRowMapper,
  QueryStoreRuntimeIntervalRowSchema,
} from './query-store-options.mapper'

/**
 * Lectura sin ventana fija: todos los intervalos retenidos, ordenados, más la configuración observable.
 * El instante UTC se declara UNA vez con la hora de la base y se reutiliza en el predicado y como resultado.
 */
export const QUERY_STORE_OPTIONS_QUERY = `
  DECLARE @observedAtUtc datetimeoffset(7) = CAST(SYSUTCDATETIME() AS datetimeoffset(7));

  SELECT
    actual_state_desc,
    desired_state_desc,
    readonly_reason,
    current_storage_size_mb,
    max_storage_size_mb,
    flush_interval_seconds,
    interval_length_minutes,
    stale_query_threshold_days,
    size_based_cleanup_mode_desc,
    query_capture_mode_desc,
    wait_stats_capture_mode_desc
  FROM sys.database_query_store_options;

  SELECT
    runtime_stats_interval_id,
    start_time,
    end_time
  FROM sys.query_store_runtime_stats_interval
  WHERE start_time <= @observedAtUtc
  ORDER BY start_time ASC, end_time ASC, runtime_stats_interval_id ASC;

  SELECT @observedAtUtc AS observed_at_utc;
`

@traceOperation()
export class MssqlQueryingQueryStoreAdapter implements ForQueryingQueryStore {
  constructor(
    private readonly queryGateway: ForQuerying,
    private readonly resolvingCurrentStore: ForResolvingCurrentStore,
  ) {}

  async findOptionsContext(): Promise<QueryStoreOptionsContext> {
    const { store } = await this.resolvingCurrentStore.resolve()

    const result = await this.queryGateway.query<unknown>({
      store,
      statement: QUERY_STORE_OPTIONS_QUERY,
    })

    const configurationRows = QueryStoreConfigurationRowSchema.array()
      .max(1)
      .parse(result.recordsets[0] ?? [])

    const intervalRows = QueryStoreRuntimeIntervalRowSchema.array().parse(result.recordsets[1] ?? [])

    const observedAtRows = QueryStoreObservedAtRowSchema.array()
      .length(1)
      .parse(result.recordsets[2] ?? [])

    return {
      configuration: configurationRows[0] ? queryStoreConfigurationRowMapper(configurationRows[0]) : null,
      retainedIntervals: intervalRows.map(queryStoreRuntimeIntervalRowMapper),
      observedAtUtc: observedAtRows[0].observed_at_utc,
    }
  }
}
