/** Par de tokens recién creados (acceso + refresco). */
export interface NewTokens {
  accessToken: string
  refreshToken: string
}

export const TokenTypeEnum = {
  Access: 'access_token',
  Refresh: 'refresh_token',
} as const

export type TokenType = keyof typeof TokenTypeEnum

/** Claims del payload de un access token JWT. */
export interface AccessTokenPayload {
  user_id: number
  username: string
  session_id: string
  role: string
  type: string
  jti: string
}

/** Access token decodificado con la cuenta regresiva de expiración. */
export type AccessTokenDecoded = AccessTokenPayload & { expirationCountdown: number }

/** Claims del payload de un refresh token JWT. */
export interface RefreshTokenPayload {
  user_id: number
  username: string
  session_id: string
  type: string
  jti: string
}

/** Refresh token decodificado con la cuenta regresiva de expiración. */
export type RefreshTokenDecoded = RefreshTokenPayload & { expirationCountdown: number }
