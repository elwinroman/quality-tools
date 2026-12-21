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

/** Crea tokens de acceso y de refresco (JWT). */
export interface ForCreatingTokens {
  createAccessToken(id: number, username: string, sessionId: string): string
  createRefreshToken(id: number, username: string, sessionId: string): string
}
