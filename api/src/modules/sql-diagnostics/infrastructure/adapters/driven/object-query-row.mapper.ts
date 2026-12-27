import type { ObjectQueryPerformance } from '@sql-diagnostics/domain/object-query'
import { z } from 'zod'

import { MssqlNonNegativeFiniteNumberSchema, MssqlNonNegativeSafeIntegerSchema, MssqlPositiveSafeIntegerSchema } from './mssql-value.schema'

/** Proyección snake_case por sentencia lógica (object_id + query_text_id + query_hash). */
export const ObjectQueryPerformanceRowSchema = z.object({
  query_text_id: MssqlPositiveSafeIntegerSchema,
  query_hash: z.string().trim().min(1),
  query_sql_text: z.string(),
  query_id_count: MssqlNonNegativeSafeIntegerSchema,
  context_count: MssqlNonNegativeSafeIntegerSchema,
  execution_count: MssqlPositiveSafeIntegerSchema,
  total_logical_reads: MssqlNonNegativeFiniteNumberSchema,
  total_duration_microseconds: MssqlNonNegativeFiniteNumberSchema,
  total_cpu_microseconds: MssqlNonNegativeFiniteNumberSchema,
})

export type ObjectQueryPerformanceRow = z.infer<typeof ObjectQueryPerformanceRowSchema>

export function objectQueryPerformanceRowMapper(row: ObjectQueryPerformanceRow): ObjectQueryPerformance {
  const totalDurationMs = row.total_duration_microseconds / 1000
  const totalCpuMs = row.total_cpu_microseconds / 1000

  return {
    queryTextId: row.query_text_id,
    queryHash: row.query_hash,
    querySqlText: row.query_sql_text,
    executionCount: row.execution_count,
    queryIdCount: row.query_id_count,
    contextCount: row.context_count,
    totalLogicalReads: row.total_logical_reads,
    totalDurationMs,
    totalCpuMs,
    avgLogicalReads: row.total_logical_reads / row.execution_count,
    avgDurationMs: totalDurationMs / row.execution_count,
    avgCpuMs: totalCpuMs / row.execution_count,
  }
}
