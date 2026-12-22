import type { QueryStoreOptionsSnapshot } from '@sql-diagnostics/domain/value-objects/query-store-options-snapshot'

/**
 * Puerto driving para diagnosticar el estado de Query Store de la base actual.
 * Expone la configuración observable y los intervalos retenidos, independiente del
 * mecanismo de entrada que lo consuma.
 */
export interface ForDiagnosingQueryStore {
  /**
   * Obtiene un snapshot con la configuración observable de Query Store,
   * sus intervalos retenidos y la disponibilidad derivada.
   */
  getQueryStoreOptions(): Promise<QueryStoreOptionsSnapshot>
}
