import { BusinessError } from '@platform/exceptions/business-error'

/**
 * logLevel: 'info' → se exporta a los destinos con nivel mínimo `info` (Loki/OTLP)
 * para conservar la trazabilidad con correlationId y auth.reason. Un token expirado
 * es flujo normal (access ~15min, refresh ~7d), por eso no se registra como advertencia.
 *
 * TODO: para detectar uso malicioso de tokens (clonación, robo), implementar
 * una estrategia de seguridad aparte (ej: reutilización de jti, detección de origen anómalo,
 * o detección de tokens expirados hace demasiado tiempo). Eso NO debe resolverse con logLevel.
 */
export class TokenExpiredException extends BusinessError {
  readonly type = 'TokenExpiredException'
  static readonly title = 'Autenticación expirada'
  readonly detail: string
  static readonly metadata = { errorCode: 2003, logLevel: 'info' as const }

  constructor(tokenType: string) {
    super(`[auth] Token expirado: ${tokenType}`)
    this.detail = `El ${tokenType} ha expirado.`
  }
}
