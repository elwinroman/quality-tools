import { UserAlreadyAuthenticatedException } from '@auth/application/exceptions'
import { ForVerifyingTokens } from '@auth/domain/ports/driven/for-verifying-tokens.port'
import { ForAuthenticating } from '@auth/domain/ports/driving/for-authenticating.port'
import { TokenTypeEnum } from '@auth/domain/schemas/token'
import { extractBearerToken, extractClientMetadata } from '@platform/utils'
import type { CookieOptions } from 'express'
import { NextFunction, Request, Response } from 'express'

import { LoginUserHttpDto, LoginUserSchema } from './login.http-dto'

export class LoginController {
  constructor(
    private readonly authenticatorService: ForAuthenticating,
    private readonly verifyingTokens: ForVerifyingTokens,
    private readonly refreshCookieOptions: CookieOptions,
  ) {}

  async run(req: Request, res: Response, next: NextFunction) {
    const { user, host, database, password } = req.body
    const accessToken = extractBearerToken(req.headers.authorization)

    try {
      const dto: LoginUserHttpDto = LoginUserSchema.parse({ host, database, user, password })

      // si el access token sigue válido, el usuario ya tiene una sesión activa
      if (accessToken) {
        this.verifyingTokens.verifyAccessToken(accessToken)
        throw new UserAlreadyAuthenticatedException()
      }

      // extrae 'refresh-token' de los resultados
      const { token, ...resultWithoutTokens } = await this.authenticatorService.login(dto, extractClientMetadata(req))
      const result = {
        ...resultWithoutTokens,
        accessToken: token.accessToken,
      }

      return res
        .status(200)
        .cookie(TokenTypeEnum.Refresh, token.refreshToken, this.refreshCookieOptions)
        .json({ correlationId: req.correlationId, data: result })
    } catch (err) {
      next(err)
    }
  }
}
