import { TokenExpiredException } from '@auth/application/exceptions'
import type { ForVerifyingAccessToken } from '@auth/domain/ports/driving/for-verifying-access-token.port'
import { updateRequestContext } from '@platform/context'
import { CacheCredentialNotFoundException } from '@platform/exceptions/cache/cache-credential-not-found.exception'
import { ForbiddenException, UnauthorizedException } from '@platform/exceptions/http'
import type { LoggerContext } from '@platform/logging/logger-context.port'
import { extractBearerToken } from '@platform/utils'
import { NextFunction, Request, RequestHandler, Response } from 'express'

/**
 * Crea el guard de autenticación de requests.
 *
 * Verifica el Bearer token usando el puerto `ForVerifyingAccessToken` inyectado y, si es
 * válido, adjunta la identidad autenticada al request y al contexto. Es la superficie
 * pública de auth que otros módulos consumen para proteger sus rutas.
 */
export function createRequireAuthentication(verifyAccessToken: ForVerifyingAccessToken, loggerContext: LoggerContext): RequestHandler {
  return async (req: Request, _res: Response, next: NextFunction) => {
    // obtiene el access token desde el Bearer
    const accessToken = extractBearerToken(req.headers.authorization)

    if (!accessToken) {
      loggerContext.set({ auth: { status: 'failed', reason: 'missing_token' } })
      return next(new UnauthorizedException())
    }

    try {
      const { decoded: decodedToken, store } = await verifyAccessToken.verifyAccessToken(accessToken)

      // agregar userId en el contexto del logger y el request
      const user = {
        userId: decodedToken.user_id,
        username: decodedToken.username,
        role: decodedToken.role,
      }

      const session = {
        id: decodedToken.session_id,
        jti: decodedToken.jti,
        type: decodedToken.type,
        expirationCountdown: decodedToken.expirationCountdown,
      }

      // A partir de este punto el token es válido y el resto de la request queda trazado como autenticado.
      loggerContext.set({ auth: { status: 'authenticated' }, user, session })
      req.userId = decodedToken.user_id

      // agregar identidad y store al contexto central para el resto de la request
      updateRequestContext({
        identity: { userId: decodedToken.user_id, sessionId: decodedToken.session_id },
        store,
      })

      return next()
    } catch (err) {
      // Si hay token pero falla la validación, la traza deja de ser anónima y queda marcada como fallo auth.
      if (err instanceof TokenExpiredException) {
        loggerContext.set({ auth: { status: 'failed', reason: 'expired_token' } })
      } else if (err instanceof ForbiddenException) {
        loggerContext.set({ auth: { status: 'failed', reason: 'revoked_token' } })
      } else if (err instanceof CacheCredentialNotFoundException) {
        loggerContext.set({ auth: { status: 'failed', reason: 'cache_credentials_not_found' } })
      } else {
        loggerContext.set({ auth: { status: 'failed', reason: 'invalid_token' } })
      }

      next(err)
    }
  }
}
