import { TokenExpiredException } from '@auth/application/exceptions'
import { ForRevokingTokens, ForStoringSessionCredentials, ForVerifyingTokens } from '@auth/domain/ports/driven'
import { ForVerifyingAccessToken, type VerifiedAccessToken } from '@auth/domain/ports/driving/for-verifying-access-token.port'
import { AccessTokenDecoded } from '@auth/domain/schemas/token'
import { CacheCredentialNotFoundException } from '@platform/exceptions/cache/cache-credential-not-found.exception'
import { ForbiddenException } from '@platform/exceptions/http'
import { Logger } from '@platform/logging/logger.port'
import { LoggerContext } from '@platform/logging/logger-context.port'
import { traceOperation } from '@platform/observability/trace-operation'

import { toAuthContext } from '../auth-context.mapper'

@traceOperation()
export class VerifyAccessTokenUseCase implements ForVerifyingAccessToken {
  constructor(
    private readonly verifyingTokens: ForVerifyingTokens,
    private readonly revokingTokens: ForRevokingTokens,
    private readonly logger: Logger,
    private readonly loggerContext: LoggerContext,
    private readonly storingSessionCredentials: ForStoringSessionCredentials,
  ) {}

  async verifyAccessToken(token: string): Promise<VerifiedAccessToken> {
    let decoded: AccessTokenDecoded

    try {
      decoded = this.verifyingTokens.verifyAccessToken(token)
    } catch (err) {
      this.loggerContext.set({
        auth: {
          status: 'failed',
          reason: err instanceof TokenExpiredException ? 'expired_token' : 'invalid_token',
        },
      })
      throw err
    }

    // comprobar que el access token no esté revocado
    const isRevoked = await this.revokingTokens.isRevoked(decoded.jti)
    if (isRevoked) {
      this.loggerContext.set(toAuthContext(decoded, 'failed', 'revoked_token'))
      this.logger.warn(`[auth] Se está intentando usar un token revocado. TYPE: ${decoded.type} JTI: ${decoded.jti}`)
      throw new ForbiddenException()
    }

    // intenta recuperar las credenciales de sesión del usuario.
    // si no existen, es probable que el almacén de sesiones se haya limpiado (p. ej. reinicio de infraestructura, eliminación accidental, etc.).
    const sessionCredentials = await this.storingSessionCredentials.find(decoded.user_id, decoded.session_id)

    if (!sessionCredentials) {
      this.loggerContext.set(toAuthContext(decoded, 'failed', 'cache_credentials_not_found'))

      // invalida el access token para proteger el sistema de envío de errores ya que no se encuentra la credencial asociada
      await this.revokingTokens.revoke({ type: decoded.type, jti: decoded.jti, userId: decoded.user_id }, decoded.expirationCountdown)

      throw new CacheCredentialNotFoundException(decoded.user_id)
    }

    // Este use-case emite logs antes de devolver el control; por eso fija aquí el contexto autenticado.
    this.loggerContext.set(toAuthContext(decoded, 'authenticated'))

    this.logger.debug('[auth] Token de acceso verificado', {
      actionDetails: {
        userId: decoded.user_id,
        sessionId: decoded.session_id,
        jti: decoded.jti,
        type: decoded.type,
        expirationCountdown: decoded.expirationCountdown,
      },
    })

    return { decoded, store: sessionCredentials }
  }
}
