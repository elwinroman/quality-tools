import type { ObjectQueryPerformance } from '@sql-diagnostics/domain/object-query'
import type { QueryStoreConfiguration, UtcRange } from '@sql-diagnostics/domain/schemas/query-store-options'

export type ObjectQueriesStatus = 'complete' | 'partial' | 'no_data'

export interface ObjectQueriesResponse {
  requestedRange: UtcRange
  status: ObjectQueriesStatus
  hasData: boolean
  effectiveRanges: UtcRange[]
  missingRanges: UtcRange[]
  observedAtUtc: Date
  consistency: 'best_effort'
  queryStoreConfiguration: QueryStoreConfiguration
  items: ObjectQueryPerformance[]
}

/** Puerto driving para listar las sentencias internas de un objeto con sus métricas en una ventana UTC. */
export interface ForReportingObjectQueries {
  getObjectQueries(requestedRange: UtcRange, objectId: number): Promise<ObjectQueriesResponse>
}
