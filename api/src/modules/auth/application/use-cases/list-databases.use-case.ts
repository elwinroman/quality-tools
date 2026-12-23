import { ForQueryingStore } from '@auth/domain/ports/driven'
import { Logger } from '@platform/observability/domain/logger'
import { StoreUserSchema } from '@shared/domain/store'

export class ListDatabasesUseCase {
  constructor(
    private readonly queryingStore: ForQueryingStore,
    private readonly logger: Logger,
  ) {}

  async execute(credentials: Omit<StoreUserSchema, 'database'>): Promise<string[]> {
    const fullCredentials: StoreUserSchema = { ...credentials, database: 'master' }
    const dbnameList = await this.queryingStore.getDatabases(fullCredentials)

    if (!dbnameList) throw new Error('No tienes ninguna lista de base de datos')

    this.logger.info('[auth] Lista de base de datos obtenida')
    return dbnameList
  }
}
