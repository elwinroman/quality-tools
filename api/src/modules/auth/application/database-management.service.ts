import { ForManagingDatabases } from '@auth/domain/ports/driving/for-managing-databases.port'
import { PermissionStore, StoreInfo } from '@auth/domain/schemas/store'
import { traceOperation } from '@platform/observability/trace-operation'
import { StoreUserSchema } from '@shared/domain/store'

import { ListDatabasesUseCase, SwitchDatabaseUseCase } from './use-cases'

@traceOperation()
export class DatabaseManagementService implements ForManagingDatabases {
  constructor(
    private readonly listDatabasesUC: ListDatabasesUseCase,
    private readonly switchDatabaseUC: SwitchDatabaseUseCase,
  ) {}

  async listDatabases(credentials: Omit<StoreUserSchema, 'database'>): Promise<string[]> {
    return this.listDatabasesUC.execute(credentials)
  }

  async switchDatabase(
    userId: number,
    sessionId: string,
    newDatabase: string,
    currentCredentials: StoreUserSchema,
  ): Promise<StoreInfo & PermissionStore> {
    return this.switchDatabaseUC.execute(userId, sessionId, newDatabase, currentCredentials)
  }
}
