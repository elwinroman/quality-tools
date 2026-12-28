import { randomUUID } from 'node:crypto'

import { TokenExpiredException } from '@auth/application/exceptions'
import { ForCreatingTokens } from '@auth/domain/ports/driven/for-creating-tokens.port'
import { ForVerifyingTokens } from '@auth/domain/ports/driven/for-verifying-tokens.port'
import { AccessTokenDecoded, AccessTokenPayload, RefreshTokenDecoded, RefreshTokenPayload, TokenTypeEnum } from '@auth/domain/schemas/token'
import { UnauthorizedException } from '@platform/exceptions/http'
import { traceOperation } from '@platform/observability/trace-operation'
import jwt from 'jsonwebtoken'

import { JWT_ACCESS_TOKEN_TTL, JWT_SECRET } from '@/config/enviroment'

const JWT_ALGORITHM = 'HS256' as const
// Placeholder mientras el RBAC de aplicación no puebla el rol real.
const DEFAULT_ROLE = 'rol no definido'

type TokenTypeValue = (typeof TokenTypeEnum)[keyof typeof TokenTypeEnum]

interface VerifiedClaims {
  user_id: number
  username: string
  session_id: string
  role: string | null
  type: string
  jti: string
}

@traceOperation({ exclude: ['verifyPayload'] })
export class JwtTokensAdapter implements ForCreatingTokens, ForVerifyingTokens {
  createAccessToken(id: number, username: string, sessionId: string): string {
    const accessTokenPaylod: AccessTokenPayload = {
      user_id: id,
      username,
      session_id: sessionId,
      role: DEFAULT_ROLE,
      type: TokenTypeEnum.Access,
      jti: randomUUID(),
    }

    const accessToken = jwt.sign({ ...accessTokenPaylod }, JWT_SECRET, {
      algorithm: JWT_ALGORITHM,
      expiresIn: JWT_ACCESS_TOKEN_TTL,
    })
    return accessToken
  }

  createRefreshToken(id: number, username: string, sessionId: string, jti: string, ttlSeconds: number): string {
    const refreshTokenPayload: RefreshTokenPayload = {
      user_id: id,
      username,
      session_id: sessionId,
      type: TokenTypeEnum.Refresh,
      jti,
    }

    const refreshToken = jwt.sign({ ...refreshTokenPayload }, JWT_SECRET, {
      algorithm: JWT_ALGORITHM,
      expiresIn: ttlSeconds,
    })
    return refreshToken
  }

  verifyAccessToken(accessToken: string): AccessTokenDecoded {
    const { claims, expirationCountdown } = this.verifyPayload(accessToken, TokenTypeEnum.Access)

    return {
      user_id: claims.user_id,
      username: claims.username,
      session_id: claims.session_id,
      role: claims.role ?? DEFAULT_ROLE,
      type: claims.type,
      jti: claims.jti,
      expirationCountdown,
    }
  }

  verifyRefreshToken(refreshToken: string): RefreshTokenDecoded {
    const { claims, expirationCountdown } = this.verifyPayload(refreshToken, TokenTypeEnum.Refresh)

    return {
      user_id: claims.user_id,
      username: claims.username,
      session_id: claims.session_id,
      type: claims.type,
      jti: claims.jti,
      expirationCountdown,
    }
  }

  /**
   * Verifica firma, algoritmo y claims comunes. Exige que el claim `type` coincida con
   * el token esperado: access y refresh comparten secreto, así que un refresh no puede
   * usarse como access (y viceversa).
   */
  private verifyPayload(token: string, expectedType: TokenTypeValue): { claims: VerifiedClaims; expirationCountdown: number } {
    let payload: unknown

    try {
      payload = jwt.verify(token, JWT_SECRET, { algorithms: [JWT_ALGORITHM] })
    } catch (err: unknown) {
      // si ha expirado el token
      if (err instanceof jwt.TokenExpiredError) throw new TokenExpiredException(expectedType)

      throw new UnauthorizedException()
    }

    if (typeof payload !== 'object' || payload === null) throw new UnauthorizedException()

    const { user_id, username, session_id, role, type, jti, exp } = payload as Record<string, unknown>

    if (
      typeof user_id !== 'number' ||
      typeof username !== 'string' ||
      typeof session_id !== 'string' ||
      session_id.length === 0 ||
      typeof jti !== 'string' ||
      jti.length === 0 ||
      typeof type !== 'string' ||
      type !== expectedType ||
      typeof exp !== 'number'
    ) {
      throw new UnauthorizedException()
    }

    // tiempo de expiración que le queda en segundos
    const currentTime = Math.floor(Date.now() / 1000)
    const expirationCountdown = exp - currentTime

    return {
      claims: { user_id, username, session_id, role: typeof role === 'string' ? role : null, type, jti },
      expirationCountdown,
    }
  }
}
