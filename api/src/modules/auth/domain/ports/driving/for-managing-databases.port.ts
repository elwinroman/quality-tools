import { PermissionStore, StoreInfo } from '@auth/domain/schemas/store'
import { StoreUserSchema } from '@shared/domain/store'

/**
 * Capacidad "gestionar bases de datos del usuario": listar y cambiar la BD activa.
 * Intención distinta a "autenticar", por eso es un puerto propio.
 */
export interface ForManagingDatabases {
  listDatabases(credentials: Omit<StoreUserSchema, 'database'>): Promise<string[]>
  switchDatabase(
    userId: number,
    sessionId: string,
    newDatabase: string,
    currentCredentials: StoreUserSchema,
  ): Promise<StoreInfo & PermissionStore>
}
