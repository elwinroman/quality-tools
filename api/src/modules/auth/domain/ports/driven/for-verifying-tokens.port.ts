import type { AccessTokenDecoded, RefreshTokenDecoded } from '@auth/domain/schemas/token'

/** Verifica tokens de acceso y de refresco (JWT). */
export interface ForVerifyingTokens {
  verifyAccessToken(accessToken: string): AccessTokenDecoded
  verifyRefreshToken(refreshToken: string): RefreshTokenDecoded
}
