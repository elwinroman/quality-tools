import { randomUUID } from 'node:crypto'

import { TokenExpiredException } from '@auth/application/exceptions'
import { ForCreatingTokens } from '@auth/domain/ports/driven/for-creating-tokens.port'
import { ForVerifyingTokens } from '@auth/domain/ports/driven/for-verifying-tokens.port'
import { AccessTokenDecoded, AccessTokenPayload, RefreshTokenDecoded, RefreshTokenPayload, TokenTypeEnum } from '@auth/domain/schemas/token'
import { UnauthorizedException } from '@platform/exceptions/http'
import { traceOperation } from '@platform/observability/trace-operation'
import jwt, { JwtPayload } from 'jsonwebtoken'

import { JWT_ACCESS_TOKEN_TTL, JWT_REFRESH_TOKEN_TTL, JWT_SECRET } from '@/config/enviroment'

@traceOperation()
export class JwtTokensAdapter implements ForCreatingTokens, ForVerifyingTokens {
  createAccessToken(id: number, username: string, sessionId: string): string {
    const accessTokenPaylod: AccessTokenPayload = {
      user_id: id,
      username,
      session_id: sessionId,
      role: 'rol no definido',
      type: TokenTypeEnum.Access,
      jti: randomUUID(),
    }

    const accessToken = jwt.sign({ ...accessTokenPaylod }, JWT_SECRET, { expiresIn: JWT_ACCESS_TOKEN_TTL })
    return accessToken
  }

  createRefreshToken(id: number, username: string, sessionId: string): string {
    const refreshTokenPayload: RefreshTokenPayload = {
      user_id: id,
      username,
      session_id: sessionId,
      type: TokenTypeEnum.Refresh,
      jti: randomUUID(),
    }

    const refreshToken = jwt.sign({ ...refreshTokenPayload }, JWT_SECRET, { expiresIn: JWT_REFRESH_TOKEN_TTL })
    return refreshToken
  }

  verifyAccessToken(accessToken: string): AccessTokenDecoded {
    try {
      const decoded = jwt.verify(accessToken, JWT_SECRET) as JwtPayload
      const currentTime = Math.floor(Date.now() / 1000)

      if (!decoded || !decoded.jti || !decoded.exp || !decoded.session_id) {
        throw new Error('[auth] Error en la decodificación del access token')
      }

      // tiempo de expiración que le queda en segundos
      const expirationCountdown: number = decoded.exp - currentTime

      return {
        user_id: decoded.user_id,
        username: decoded.username,
        session_id: decoded.session_id,
        role: decoded.role,
        type: decoded.type,
        jti: decoded.jti,
        expirationCountdown,
      }
    } catch (err: unknown) {
      // si ha expirado el token
      if (err instanceof jwt.TokenExpiredError) throw new TokenExpiredException(TokenTypeEnum.Access)

      throw new UnauthorizedException()
    }
  }

  verifyRefreshToken(refreshToken: string): RefreshTokenDecoded {
    try {
      const decoded = jwt.verify(refreshToken, JWT_SECRET) as JwtPayload
      const currentTime = Math.floor(Date.now() / 1000)

      if (!decoded || !decoded.jti || !decoded.exp || !decoded.session_id) {
        throw new Error('[auth] Error en la decodificación del refresh token')
      }

      // tiempo de expiración que le queda en segundos
      const expirationCountdown: number = decoded.exp - currentTime

      return {
        user_id: decoded.user_id,
        username: decoded.username,
        session_id: decoded.session_id,
        type: decoded.type,
        jti: decoded.jti,
        expirationCountdown,
      }
    } catch (err) {
      // si ha expirado el token
      if (err instanceof jwt.TokenExpiredError) throw new TokenExpiredException(TokenTypeEnum.Refresh)

      throw new UnauthorizedException()
    }
  }
}
