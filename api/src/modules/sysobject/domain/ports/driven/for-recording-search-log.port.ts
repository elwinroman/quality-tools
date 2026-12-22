import { SearchLog } from '@sysobject/domain/schemas/search-log'

/**
 * Puerto driven para registrar el log de búsquedas realizadas por el usuario.
 */
export interface ForRecordingSearchLog {
  /**
   * Registra una búsqueda en el log.
   *
   * @param logSearch - Datos de la búsqueda a registrar.
   * @returns `true` si el registro se escribió correctamente, `false` si no.
   */
  createSearchLog(logSearch: SearchLog): Promise<boolean>
}
