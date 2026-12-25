import { AuthenticatedUser } from '@auth/domain/schemas/auth-user'
import { LogoutTokens } from '@auth/domain/schemas/token'
import { ClientMetadata } from '@shared/domain/client-metadata'
import { StoreUserSchema } from '@shared/domain/store'

/**
 * Capacidad "autenticar": ciclo de vida de la sesión del usuario.
 * Agrupa las funciones que una misma intención (autenticarse) requiere.
 */
export interface ForAuthenticating {
  login(sqlUser: StoreUserSchema, clientMetadata: ClientMetadata): Promise<AuthenticatedUser>
  logout(tokens: LogoutTokens): Promise<{ message: string }>
  /** Renueva el access token y rota el refresh token de la sesión. */
  refreshToken(refreshToken: string): Promise<{ accessToken: string; refreshToken: string }>
  checkSession(
    credentials: StoreUserSchema,
  ): Promise<{ databaseConnection: string; viewdefinitionPermission: boolean; checkedAt: Date | string; database: string }>
}
