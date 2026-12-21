import { PersistedUser, PrimitiveUser } from '@auth/domain/schemas/user'

export interface ForManagingUsers {
  getOrCreate(user: PrimitiveUser, userDatabase: string): Promise<PersistedUser | null>
  getById(id: number): Promise<PersistedUser | null>
}
