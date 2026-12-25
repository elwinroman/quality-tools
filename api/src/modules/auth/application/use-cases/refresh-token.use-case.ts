import { randomUUID } from 'node:crypto'

import { TokenExpiredException } from '@auth/application/exceptions'
import { ForCreatingTokens, ForRevokingTokens, ForStoringSessionCredentials, ForVerifyingTokens } from '@auth/domain/ports/driven'
import { TokenTypeEnum } from '@auth/domain/schemas/token'
import { RefreshRotationStatus } from '@auth/domain/value-objects/refresh-token-state'
import { CacheCredentialNotFoundException } from '@platform/exceptions/cache/cache-credential-not-found.exception'
import { ForbiddenException } from '@platform/exceptions/http'
import { Logger } from '@platform/logging/logger.port'
import { LoggerContext } from '@platform/logging/logger-context.port'

import { toAuthContext } from '../auth-context.mapper'

export class RefreshTokenUseCase {
  constructor(
    private readonly verifyingTokens: ForVerifyingTokens,
    private readonly creatingTokens: ForCreatingTokens,
    private readonly revokingTokens: ForRevokingTokens,
    private readonly logger: Logger,
    private readonly loggerContext: LoggerContext,
    private readonly storingSessionCredentials: ForStoringSessionCredentials,
    private readonly refreshGraceSeconds: number,
  ) {}

  async execute(refreshToken: string): Promise<{ accessToken: string; refreshToken: string }> {
    const decoded = this.verifyingTokens.verifyRefreshToken(refreshToken)

    // comprobar que el refresh token no esté revocado
    const isRevoked = await this.revokingTokens.isRevoked(decoded.jti)
    if (isRevoked) {
      this.loggerContext.set(toAuthContext(decoded, 'failed', 'revoked_token'))
      this.logger.warn(`[auth] Se está intentando usar un token revocado. TYPE: ${decoded.type} JTI: ${decoded.jti}`)
      throw new ForbiddenException()
    }

    const nowSeconds = Math.floor(Date.now() / 1000)
    const nextJti = randomUUID()
    // vida absoluta: el refresh nuevo expira cuando expira la sesión original
    const nextExp = nowSeconds + decoded.expirationCountdown

    const rotation = await this.storingSessionCredentials.rotateRefreshToken(
      decoded.user_id,
      decoded.session_id,
      decoded.jti,
      { jti: nextJti, exp: nextExp },
      this.refreshGraceSeconds,
    )

    // si no existe la sesión, invalida el refresh presentado para proteger el sistema de envío de errores
    if (rotation.status === RefreshRotationStatus.Missing) {
      this.loggerContext.set(toAuthContext(decoded, 'failed', 'cache_credentials_not_found'))

      await this.revokingTokens.revoke({ type: decoded.type, jti: decoded.jti, userId: decoded.user_id }, decoded.expirationCountdown)

      throw new CacheCredentialNotFoundException(decoded.user_id)
    }

    // el jti presentado no es el vigente ni el inmediatamente anterior en gracia: posible robo
    if (rotation.status === RefreshRotationStatus.Reused) {
      this.loggerContext.set(toAuthContext(decoded, 'failed', 'refresh_token_reused'))
      this.logger.warn(`[auth] Reuso de refresh token detectado; sesión revocada. TYPE: ${decoded.type} JTI: ${decoded.jti}`, {
        actionDetails: {
          userId: decoded.user_id,
          sessionId: decoded.session_id,
          jti: decoded.jti,
        },
      })

      await this.storingSessionCredentials.delete(decoded.user_id, decoded.session_id)

      throw new ForbiddenException('La sesión fue revocada por uso indebido del token de refresco.')
    }

    // conflicto concurrente persistente: no se rota ni se revoca; el cliente puede reintentar
    if (rotation.status === RefreshRotationStatus.Conflict) {
      this.logger.warn(`[auth] Conflicto concurrente al rotar refresh token. SESSION: ${decoded.session_id}`)
      throw new Error('[auth] No se pudo rotar el refresh token por conflicto concurrente')
    }

    // Este flujo no trae un contexto autenticado previo; el propio use-case fija la identidad al validar el refresh token.
    this.loggerContext.set(toAuthContext(decoded, 'authenticated'))

    // En gracia otra pestaña ya rotó: se re-firma el refresh vigente (mismo jti) para actualizar la cookie.
    const isGrace = rotation.status === RefreshRotationStatus.Grace
    const refreshJti = isGrace ? rotation.current.currentJti : nextJti
    const refreshTtlSeconds = isGrace ? rotation.current.remainingSeconds(nowSeconds) : decoded.expirationCountdown

    if (refreshTtlSeconds <= 0) throw new TokenExpiredException(TokenTypeEnum.Refresh)

    const accessToken = this.creatingTokens.createAccessToken(decoded.user_id, decoded.username, decoded.session_id)
    const newRefreshToken = this.creatingTokens.createRefreshToken(
      decoded.user_id,
      decoded.username,
      decoded.session_id,
      refreshJti,
      refreshTtlSeconds,
    )

    this.logger.info(isGrace ? '[auth] Token de acceso renovado (gracia concurrente)' : '[auth] Token de acceso renovado', {
      actionDetails: {
        userId: decoded.user_id,
        sessionId: decoded.session_id,
        jti: decoded.jti,
        refreshJti,
        type: decoded.type,
        expirationCountdown: decoded.expirationCountdown,
      },
    })

    return { accessToken, refreshToken: newRefreshToken }
  }
}
