/** Crea tokens de acceso y de refresco (JWT). */
export interface ForCreatingTokens {
  createAccessToken(id: number, username: string, sessionId: string): string
  createRefreshToken(id: number, username: string, sessionId: string): string
}
