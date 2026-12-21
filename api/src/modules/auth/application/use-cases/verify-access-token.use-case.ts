import { AccessTokenDecoded, ForRevokingTokens, ForStoringSessionCredentials, ForVerifyingTokens } from '@auth/domain/ports/driven'
import { ForVerifyingAccessToken } from '@auth/domain/ports/driving/for-verifying-access-token.port'
import { CacheCredentialNotFoundException } from '@core/exceptions/cache/cache-credential-not-found.exception'
import { ForbiddenException } from '@core/exceptions/http'
import { Logger } from '@core/observability/domain/logger'
import { LoggerContext } from '@core/observability/domain/logger-context'

import { toAuthContext } from '../auth-context.mapper'

export class VerifyAccessTokenUseCase implements ForVerifyingAccessToken {
  constructor(
    private readonly verifyingTokens: ForVerifyingTokens,
    private readonly tokenRevocationStore: ForRevokingTokens,
    private readonly logger: Logger,
    private readonly loggerContext: LoggerContext,
    private readonly sessionCredentialStore: ForStoringSessionCredentials,
  ) {}

  async verifyAccessToken(token: string): Promise<AccessTokenDecoded> {
    const decoded = this.verifyingTokens.verifyAccessToken(token)

    // comprobar que el access token no esté en la blacklist
    const isRevoked = await this.tokenRevocationStore.isRevoked(decoded.jti)
    if (isRevoked) {
      this.loggerContext.set(toAuthContext(decoded, 'failed', 'revoked_token'))
      this.logger.warn(`[auth] Se está intentando usar un token revocado. TYPE: ${decoded.type} JTI: ${decoded.jti}`)
      throw new ForbiddenException()
    }

    // intenta recuperar las credenciales del usuario desde la caché.
    // si no existen, es probable que la caché haya sido limpiada (e.g., reinicio de infraestructura, eliminación accidental, etc.).
    const cacheCredentials = await this.sessionCredentialStore.find(decoded.user_id, decoded.session_id)

    if (!cacheCredentials) {
      this.loggerContext.set(toAuthContext(decoded, 'failed', 'cache_credentials_not_found'))

      // invalida el access token para proteger el sistema de envío de errores ya que no se encuentra la credencial asociada en la caché
      await this.tokenRevocationStore.revoke({ type: decoded.type, jti: decoded.jti, userId: decoded.user_id }, decoded.expirationCountdown)

      throw new CacheCredentialNotFoundException(decoded.user_id)
    }

    // Este use-case emite logs antes de volver al middleware; por eso fija aquí el contexto autenticado.
    this.loggerContext.set(toAuthContext(decoded, 'authenticated'))

    this.logger.info('[auth] Token de acceso verificado', {
      actionDetails: {
        userId: decoded.user_id,
        sessionId: decoded.session_id,
        jti: decoded.jti,
        type: decoded.type,
        expirationCountdown: decoded.expirationCountdown,
      },
    })

    return decoded
  }
}
