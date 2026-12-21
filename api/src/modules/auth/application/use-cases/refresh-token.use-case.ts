import { ForCreatingTokens, ForRevokingTokens, ForStoringSessionCredentials, ForVerifyingTokens } from '@auth/domain/ports/driven'
import { CacheCredentialNotFoundException } from '@core/exceptions/cache/cache-credential-not-found.exception'
import { ForbiddenException } from '@core/exceptions/http'
import { Logger } from '@core/observability/domain/logger'
import { LoggerContext } from '@core/observability/domain/logger-context'

import { toAuthContext } from '../auth-context.mapper'

export class RefreshTokenUseCase {
  constructor(
    private readonly verifyingTokens: ForVerifyingTokens,
    private readonly creatingTokens: ForCreatingTokens,
    private readonly tokenRevocationStore: ForRevokingTokens,
    private readonly logger: Logger,
    private readonly loggerContext: LoggerContext,
    private readonly sessionCredentialStore: ForStoringSessionCredentials,
  ) {}

  async execute(refreshToken: string): Promise<{ accessToken: string }> {
    const decoded = this.verifyingTokens.verifyRefreshToken(refreshToken)

    // comprobar que el refresh token no esté en la blacklist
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

      // invalida el refresh token para proteger el sistema de envío de errores ya que no se encuentra la credencial asociada en la caché
      await this.tokenRevocationStore.revoke({ type: decoded.type, jti: decoded.jti, userId: decoded.user_id }, decoded.expirationCountdown)

      throw new CacheCredentialNotFoundException(decoded.user_id)
    }

    const accessToken = this.creatingTokens.createAccessToken(decoded.user_id, decoded.username, decoded.session_id)

    // Refresh no pasa por requireAuthentication; el propio use-case fija la identidad al validar el refresh token.
    this.loggerContext.set(toAuthContext(decoded, 'authenticated'))

    this.logger.info('[auth] Token de acceso renovado', {
      actionDetails: {
        userId: decoded.user_id,
        sessionId: decoded.session_id,
        jti: decoded.jti,
        type: decoded.type,
        expirationCountdown: decoded.expirationCountdown,
      },
    })

    return { accessToken }
  }
}
