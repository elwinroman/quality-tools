/**
 * Datos de una búsqueda registrada en la auditoría.
 */
export interface SearchAudit {
  idUser: number | null
  actionType: number
  database: string
  schema: string
  search: string
  type: string
  isProduction: boolean
  createdAt: Date | string
  sessionId: string | null
  userAgent: string
  ip: string
}
