/**
 * Metadatos del cliente que originó una petición (para sesión y auditoría).
 */
export interface ClientMetadata {
  userAgent: string
  ip: string
}
