/** Métricas observadas de una sentencia lógica de un objeto en una ventana de Query Store. */
export interface ObjectQueryPerformance {
  queryTextId: number
  queryHash: string
  querySqlText: string
  /** Total de ejecuciones de la sentencia (todos sus query_id/contextos/planes). */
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
