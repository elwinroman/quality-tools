import { ForStoreRepository } from '@auth/domain/ports/driven'
import { Logger } from '@core/observability/domain/logger'
import { StoreUserSchema } from '@shared/domain/store'

export class ListDatabasesUseCase {
  constructor(
    private readonly storeRepository: ForStoreRepository,
    private readonly logger: Logger,
  ) {}

  async execute(credentials: Omit<StoreUserSchema, 'database'>): Promise<string[]> {
    const fullCredentials: StoreUserSchema = { ...credentials, database: 'master' }
    const dbnameList = await this.storeRepository.getDatabases(fullCredentials)

    if (!dbnameList) throw new Error('No tienes ninguna lista de base de datos')

    this.logger.info('[auth] Lista de base de datos obtenida')
    return dbnameList
  }
}
