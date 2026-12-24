import { SearchAudit } from '@sysobject/domain/schemas/search-audit'

/**
 * Puerto driven para registrar la auditoría de búsquedas realizadas por el usuario.
 */
export interface ForRecordingSearchAudit {
  /**
   * Registra una búsqueda en la auditoría.
   *
   * @param searchAudit - Datos de la búsqueda a registrar.
   * @returns `true` si el registro se escribió correctamente, `false` si no.
   */
  createSearchAudit(searchAudit: SearchAudit): Promise<boolean>
}
