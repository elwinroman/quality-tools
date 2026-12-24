/**
 * Datos de un acceso (login) registrado en la auditoría.
 */
export interface LoginAudit {
  idUser: number
  database: string
  accessedAt: Date | string
  sessionId: string | null
  userAgent: string
  ip: string
}
