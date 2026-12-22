import { SelectedDatabaseConflictException } from '@auth/application/exceptions/selected-database-conflict.exception'
import { ForQueryingStore, ForStoringSessionCredentials } from '@auth/domain/ports/driven'
import { PermissionStore, StoreInfo } from '@auth/domain/schemas/store'
import { Logger } from '@core/observability/domain/logger'
import { StoreUserSchema } from '@shared/domain/store'

export class SwitchDatabaseUseCase {
  constructor(
    private readonly storingSessionCredentials: ForStoringSessionCredentials,
    private readonly queryingStore: ForQueryingStore,
    private readonly logger: Logger,
  ) {}

  async execute(
    userId: number,
    sessionId: string,
    newDatabase: string,
    currentCredentials: StoreUserSchema,
  ): Promise<StoreInfo & PermissionStore> {
    const preparedUpdate = await this.storingSessionCredentials.prepareSelectedDatabaseUpdate(userId, sessionId)
    const newCredentials: StoreUserSchema = { ...currentCredentials, database: newDatabase }

    // valida conexión a la nueva BD (propaga el error crudo de MSSQL si falla; lo clasifica el middleware global)
    const details = await this.queryingStore.getDetails(newCredentials)
    const permissionStore = await this.queryingStore.getPermission(newCredentials)

    const commitResult = await preparedUpdate.commit({
      ...currentCredentials,
      database: details.name,
    })

    if (!commitResult.committed) throw new SelectedDatabaseConflictException()

    this.logger.info(`[auth] Base de datos cambiada a '${details.name}'`, {
      actionDetails: {
        userId,
        sessionId,
      },
    })

    return { ...details, ...permissionStore }
  }
}
