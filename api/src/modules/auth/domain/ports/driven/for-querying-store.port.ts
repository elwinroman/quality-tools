import { PermissionStore, StoreInfo } from '@auth/domain/schemas/store'
import { StoreUserSchema } from '@shared/domain/store'

export interface GetPermissionOptions {
  /** Si el login a la BD falla, sondea `master` para distinguir BD no accesible de credenciales inválidas. */
  diagnoseUnavailable?: boolean
}

export interface ForQueryingStore {
  getDetails(credential: StoreUserSchema): Promise<StoreInfo>
  getPermission(credential: StoreUserSchema, options?: GetPermissionOptions): Promise<PermissionStore>
  getDatabases(credential: StoreUserSchema): Promise<string[] | null>
}
