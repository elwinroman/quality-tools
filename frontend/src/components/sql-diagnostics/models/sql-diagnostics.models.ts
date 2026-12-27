export interface UtcRange {
  fromUtc: string
  toUtcExclusive: string
}

export interface QueryStoreConfiguration {
  actualState: string
  desiredState: string
  readonlyReason: number
  readonlyReasons: string[]
  intervalLengthMinutes: number
  staleQueryThresholdDays: number
  queryCaptureMode: string
  sizeBasedCleanupMode: string
  waitStatsCaptureMode: string
  currentStorageSizeMb: number
  maxStorageSizeMb: number
  flushIntervalSeconds: number
}

export interface QueryStoreOpenInterval {
  startUtc: string
  expectedEndUtc: string
}

export interface QueryStoreAvailability {
  oldestIntervalStartUtc: string | null
  newestClosedIntervalEndUtc: string | null
  openInterval: QueryStoreOpenInterval | null
  inMemoryBacklog: boolean
}

export interface QueryStoreSelectableSegment extends UtcRange {
  intervalCount: number
}

export interface QueryStoreOptions {
  observedAtUtc: string
  consistency: 'best_effort'
  queryStoreConfiguration: QueryStoreConfiguration
  intervalLengthMinutes: number
  availability: QueryStoreAvailability
  gaps: UtcRange[]
  selectableSegments: QueryStoreSelectableSegment[]
}

export interface QueryStoreOptionsApiResponse {
  correlationId: string
  data: QueryStoreOptions
}

/** Sentencia lógica del objeto con métricas observadas consolidadas en la ventana. */
export interface ObjectQueryPerformance {
  queryTextId: number
  queryHash: string
  querySqlText: string
  executionCount: number
  queryIdCount: number
  contextCount: number
  totalLogicalReads: number
  totalDurationMs: number
  totalCpuMs: number
  avgLogicalReads: number
  avgDurationMs: number
  avgCpuMs: number
}

export type ObjectQueriesStatus = 'complete' | 'partial' | 'no_data'

export interface ObjectQueriesResponse {
  requestedRange: UtcRange
  status: ObjectQueriesStatus
  hasData: boolean
  effectiveRanges: UtcRange[]
  missingRanges: UtcRange[]
  observedAtUtc: string
  consistency: 'best_effort'
  queryStoreConfiguration: QueryStoreConfiguration
  items: ObjectQueryPerformance[]
}

export interface ObjectQueriesApiResponse {
  correlationId: string
  data: ObjectQueriesResponse
}
