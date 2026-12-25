/** Crea tokens de acceso y de refresco (JWT). */
export interface ForCreatingTokens {
  createAccessToken(id: number, username: string, sessionId: string): string
  /** Firma un refresh con el `jti` y la vida (en segundos) que decide el caso de uso. */
  createRefreshToken(id: number, username: string, sessionId: string, jti: string, ttlSeconds: number): string
}
