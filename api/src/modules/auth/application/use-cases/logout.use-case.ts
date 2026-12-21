import { ForRevokingTokens, ForVerifyingTokens, NewTokens } from '@auth/domain/ports/driven'
import { Logger } from '@core/observability/domain/logger'
import { LoggerContext } from '@core/observability/domain/logger-context'

import { toAuthContext } from '../auth-context.mapper'

export class LogoutUseCase {
  constructor(
    private readonly tokenRevocationStore: ForRevokingTokens,
    private readonly verifyingTokens: ForVerifyingTokens,
    private readonly logger: Logger,
    private readonly loggerContext: LoggerContext,
  ) {}

  async execute(tokens: NewTokens): Promise<{ message: string }> {
    const decodedAccessToken = this.verifyingTokens.verifyAccessToken(tokens.accessToken)
    const decodedRefreshToken = this.verifyingTokens.verifyRefreshToken(tokens.refreshToken)

    // Logout valida los tokens directamente; fija el contexto para que el log de cierre no salga anónimo.
    this.loggerContext.set(toAuthContext(decodedAccessToken, 'authenticated'))

    // todo: ¿verificar que los tokens estén en la blacklist?

    // si no han expirado los tokens, colocarlo en la blacklist para invalidarlos y no poderse reutilizars
    await this.tokenRevocationStore.revoke(
      { type: decodedAccessToken.type, jti: decodedAccessToken.jti, userId: decodedAccessToken.user_id },
      decodedAccessToken.expirationCountdown,
    )
    await this.tokenRevocationStore.revoke(
      { type: decodedRefreshToken.type, jti: decodedRefreshToken.jti, userId: decodedRefreshToken.user_id },
      decodedRefreshToken.expirationCountdown,
    )

    this.logger.info('[auth] Sesión cerrada correctamente')

    return { message: 'Sesión cerrada correctamente.' }
  }
}
