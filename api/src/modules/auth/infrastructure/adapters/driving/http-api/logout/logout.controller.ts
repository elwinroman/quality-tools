import { NotProvidedTokenException } from '@auth/application/exceptions'
import { ForAuthenticating } from '@auth/domain/ports/driving/for-authenticating.port'
import { TokenTypeEnum } from '@auth/domain/schemas/token'
import { extractBearerToken } from '@platform/utils'
import type { CookieOptions } from 'express'
import { NextFunction, Request, Response } from 'express'

export class LogoutController {
  constructor(
    private readonly authenticatorService: ForAuthenticating,
    private readonly clearCookieOptions: CookieOptions,
  ) {}

  async run(req: Request, res: Response, next: NextFunction) {
    const accessToken = extractBearerToken(req.headers.authorization)
    const refreshToken = req.cookies.refresh_token

    try {
      // El refresh es obligatorio; el access solo se agrega a la blacklist si sigue vigente.
      if (!refreshToken) throw new NotProvidedTokenException(TokenTypeEnum.Refresh)

      const result = await this.authenticatorService.logout({
        accessToken: accessToken ?? null,
        refreshToken,
      })

      return res
        .clearCookie(TokenTypeEnum.Refresh, this.clearCookieOptions)
        .status(200)
        .json({ correlationId: req.correlationId, data: result })
    } catch (err) {
      next(err)
    }
  }
}
