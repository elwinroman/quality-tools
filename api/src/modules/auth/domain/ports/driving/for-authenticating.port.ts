import { AuthenticatedUser } from '@auth/domain/schemas/auth-user'
import { NewTokens } from '@auth/domain/schemas/token'
import { ClientMetadata } from '@shared/domain/client-metadata'
import { StoreUserSchema } from '@shared/domain/store'

/**
 * Capacidad "autenticar": ciclo de vida de la sesión del usuario.
 * Agrupa las funciones que una misma intención (autenticarse) requiere.
 */
export interface ForAuthenticating {
  login(sqlUser: StoreUserSchema, clientMetadata: ClientMetadata): Promise<AuthenticatedUser>
  logout(tokens: NewTokens): Promise<{ message: string }>
  refreshToken(refreshToken: string): Promise<{ accessToken: string }>
  checkSession(
    credentials: StoreUserSchema,
  ): Promise<{ databaseConnection: string; viewdefinitionPermission: boolean; checkedAt: Date | string; database: string }>
}
