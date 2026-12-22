import type { QueryStoreOptionsContext } from '@sql-diagnostics/domain/schemas/query-store-options'

/** Puerto driven de lectura de la configuración y los intervalos retenidos de Query Store. */
export interface ForQueryingQueryStore {
  findOptionsContext(): Promise<QueryStoreOptionsContext>
}
