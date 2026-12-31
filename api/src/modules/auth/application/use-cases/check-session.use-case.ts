import { ForQueryingStore } from '@auth/domain/ports/driven'
import { Logger } from '@platform/logging/logger.port'
import { StoreUserSchema } from '@shared/domain/store'

export class CheckSessionUseCase {
  constructor(
    private readonly queryingStore: ForQueryingStore,
    private readonly logger: Logger,
  ) {}

  async execute(
    credentials: StoreUserSchema,
  ): Promise<{ databaseConnection: string; viewdefinitionPermission: boolean; checkedAt: Date | string; database: string }> {
    const permissionStore = await this.queryingStore.getPermission(credentials, { diagnoseUnavailable: true })

    const status = {
      databaseConnection: 'connected',
      viewdefinitionPermission: permissionStore.viewdefinitionPermission,
      checkedAt: new Date(),
      // la base de datos activa pertenece a la sesión; se expone para que el consumidor no mantenga su propia copia
      database: credentials.database,
    }

    this.logger.debug('[auth] Sesión verificada')
    return status
  }
}
