import { ClientMetadata } from '@shared/domain/client-metadata'
import type { Request } from 'express'

const UNKNOWN = 'N/A'
const USER_AGENT_MAX_LENGTH = 512
const IP_MAX_LENGTH = 45

/**
 * Extrae los metadatos del cliente para auditoría.
 * Valores ausentes quedan como 'N/A' y se recortan a la longitud de las columnas.
 */
export function extractClientMetadata(req: Request): ClientMetadata {
  const headerUserAgent = req.headers['user-agent']
  const userAgent = typeof headerUserAgent === 'string' && headerUserAgent.length > 0 ? headerUserAgent : UNKNOWN
  const ip = req.ip && req.ip.length > 0 ? req.ip : UNKNOWN

  return {
    userAgent: userAgent.slice(0, USER_AGENT_MAX_LENGTH),
    ip: ip.slice(0, IP_MAX_LENGTH),
  }
}
