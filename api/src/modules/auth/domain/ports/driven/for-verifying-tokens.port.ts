export interface AccessTokenPayload {
  user_id: number
  username: string
  session_id: string
  role: string
  type: string
  jti: string
}

export type AccessTokenDecoded = AccessTokenPayload & { expirationCountdown: number }

export interface RefreshTokenPayload {
  user_id: number
  username: string
  session_id: string
  type: string
  jti: string
}

export type RefreshTokenDecoded = RefreshTokenPayload & { expirationCountdown: number }

/** Verifica tokens de acceso y de refresco (JWT). */
export interface ForVerifyingTokens {
  verifyAccessToken(accessToken: string): AccessTokenDecoded
  verifyRefreshToken(refreshToken: string): RefreshTokenDecoded
}
