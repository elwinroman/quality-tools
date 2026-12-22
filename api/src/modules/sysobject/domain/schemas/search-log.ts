/**
 * Datos de una búsqueda registrada en el log de auditoría.
 */
export interface SearchLog {
  idUser: number | null
  actionType: number
  database: string
  schema: string
  search: string
  type: string
  isProduction: boolean
  createdAt: Date | string
}
