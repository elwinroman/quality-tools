import type { AccessTokenDecoded, RefreshTokenDecoded } from '@auth/domain/ports/driven'
import type { LoggerAuthContext, LoggerAuthFailureReason, LoggerContextUpdate } from '@core/observability/domain/logger-context'

/**
 * Mapea un token decodificado al contexto de logging estructurado (auth/user/session).
 *
 * Solo lo usan los use cases de auth que validan tokens sin pasar por el guard
 * (`verify-access-token`, `refresh-token`, `logout`). Para toda ruta protegida, el
 * guard `requireAuthentication` ya setea este contexto.
 */
export function toAuthContext(
  decoded: AccessTokenDecoded | RefreshTokenDecoded,
  status: LoggerAuthContext['status'],
  reason?: LoggerAuthFailureReason,
): LoggerContextUpdate {
  return {
    auth: reason ? { status, reason } : { status },
    user: {
      userId: decoded.user_id,
      username: decoded.username,
      // RefreshTokenDecoded no lleva `role`; se reusa el placeholder del access token
      // (el role real aún no se puebla — pendiente de resolver).
      role: 'role' in decoded ? decoded.role : 'rol no definido',
    },
    session: {
      id: decoded.session_id,
      jti: decoded.jti,
      type: decoded.type,
      expirationCountdown: decoded.expirationCountdown,
    },
  }
}
