import { ForRevokingTokens, ForVerifyingTokens } from '@auth/domain/ports/driven'
import { NewTokens } from '@auth/domain/schemas/token'
import { Logger } from '@platform/observability/domain/logger'
import { LoggerContext } from '@platform/observability/domain/logger-context'

import { toAuthContext } from '../auth-context.mapper'

export class LogoutUseCase {
  constructor(
    private readonly revokingTokens: ForRevokingTokens,
    private readonly verifyingTokens: ForVerifyingTokens,
    private readonly logger: Logger,
    private readonly loggerContext: LoggerContext,
  ) {}

  async execute(tokens: NewTokens): Promise<{ message: string }> {
    const decodedAccessToken = this.verifyingTokens.verifyAccessToken(tokens.accessToken)
    const decodedRefreshToken = this.verifyingTokens.verifyRefreshToken(tokens.refreshToken)

    // Logout valida los tokens directamente; fija el contexto para que el log de cierre no salga anónimo.
    this.loggerContext.set(toAuthContext(decodedAccessToken, 'authenticated'))

    // todo: ¿verificar que los tokens estén revocados?

    // si no han expirado los tokens, revocarlos para invalidarlos y que no puedan reutilizarse
    await this.revokingTokens.revoke(
      { type: decodedAccessToken.type, jti: decodedAccessToken.jti, userId: decodedAccessToken.user_id },
      decodedAccessToken.expirationCountdown,
    )
    await this.revokingTokens.revoke(
      { type: decodedRefreshToken.type, jti: decodedRefreshToken.jti, userId: decodedRefreshToken.user_id },
      decodedRefreshToken.expirationCountdown,
    )

    this.logger.info('[auth] Sesión cerrada correctamente')

    return { message: 'Sesión cerrada correctamente.' }
  }
}
