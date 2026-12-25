import { NotProvidedTokenException } from '@auth/application/exceptions'
import { ForAuthenticating } from '@auth/domain/ports/driving/for-authenticating.port'
import { TokenTypeEnum } from '@auth/domain/schemas/token'
import { CacheCredentialNotFoundException } from '@platform/exceptions/cache/cache-credential-not-found.exception'
import { ForbiddenException } from '@platform/exceptions/http'
import type { CookieOptions } from 'express'
import { NextFunction, Request, Response } from 'express'

export class RefreshTokenController {
  constructor(
    private readonly authenticatorService: ForAuthenticating,
    private readonly refreshCookieOptions: CookieOptions,
    private readonly clearCookieOptions: CookieOptions,
  ) {}

  async run(req: Request, res: Response, next: NextFunction) {
    const refreshToken = req.cookies.refresh_token

    try {
      // para refrescar el access_token, solo es necesario el refreshToken
      if (!refreshToken) throw new NotProvidedTokenException(TokenTypeEnum.Refresh)

      const { accessToken, refreshToken: rotatedRefreshToken } = await this.authenticatorService.refreshToken(refreshToken)

      // el refresh rotado (o re-firmado en gracia) viaja solo en la cookie httpOnly, nunca en el body
      return res
        .status(200)
        .cookie(TokenTypeEnum.Refresh, rotatedRefreshToken, this.refreshCookieOptions)
        .json({ correlationId: req.correlationId, data: { accessToken } })
    } catch (err) {
      // credencial no encontrada en caché o token revocado/reutilizado: limpia la cookie
      if (err instanceof CacheCredentialNotFoundException || err instanceof ForbiddenException) {
        res.clearCookie(TokenTypeEnum.Refresh, this.clearCookieOptions)
      }

      next(err)
    }
  }
}
