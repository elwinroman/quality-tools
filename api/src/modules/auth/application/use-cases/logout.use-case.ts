import { ForRevokingTokens, ForStoringSessionCredentials, ForVerifyingTokens } from '@auth/domain/ports/driven'
import { AccessTokenDecoded, LogoutTokens } from '@auth/domain/schemas/token'
import { Logger } from '@platform/logging/logger.port'
import { LoggerContext } from '@platform/logging/logger-context.port'

import { toAuthContext } from '../auth-context.mapper'

export class LogoutUseCase {
  constructor(
    private readonly revokingTokens: ForRevokingTokens,
    private readonly verifyingTokens: ForVerifyingTokens,
    private readonly storingSessionCredentials: ForStoringSessionCredentials,
    private readonly logger: Logger,
    private readonly loggerContext: LoggerContext,
  ) {}

  async execute(tokens: LogoutTokens): Promise<{ message: string }> {
    const decodedRefreshToken = this.verifyingTokens.verifyRefreshToken(tokens.refreshToken)

    // El access es opcional: si faltó o expiró, el refresh válido basta para cerrar la sesión.
    let decodedAccessToken: AccessTokenDecoded | null = null

    if (tokens.accessToken) {
      try {
        decodedAccessToken = this.verifyingTokens.verifyAccessToken(tokens.accessToken)
      } catch {
        decodedAccessToken = null
      }
    }

    // Logout valida los tokens directamente; fija el contexto para que el log de cierre no salga anónimo.
    this.loggerContext.set(toAuthContext(decodedAccessToken ?? decodedRefreshToken, 'authenticated'))

    // si el access no ha expirado, revocarlo para invalidarlo y que no pueda reutilizarse
    if (decodedAccessToken) {
      await this.revokingTokens.revoke(
        { type: decodedAccessToken.type, jti: decodedAccessToken.jti, userId: decodedAccessToken.user_id },
        decodedAccessToken.expirationCountdown,
      )
    }

    // el refresh vigente se revoca y la sesión se elimina (credenciales + metadata + estado de rotación)
    await this.revokingTokens.revoke(
      { type: decodedRefreshToken.type, jti: decodedRefreshToken.jti, userId: decodedRefreshToken.user_id },
      decodedRefreshToken.expirationCountdown,
    )
    await this.storingSessionCredentials.delete(decodedRefreshToken.user_id, decodedRefreshToken.session_id)

    this.logger.info('[auth] Sesión cerrada correctamente')

    return { message: 'Sesión cerrada correctamente.' }
  }
}
