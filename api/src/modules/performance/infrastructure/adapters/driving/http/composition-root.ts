import { CacheStoringSessionCredentialsAdapter } from '@auth/infrastructure/adapters/driven/cache-storing-session-credentials.adapter'
import { ResolvingCurrentStoreContextAdapter } from '@auth/infrastructure/adapters/driven/resolving-current-store-context.adapter'
import { cacheRepository } from '@core/cache'
import { credentialCipher } from '@core/crypto'
import { mssqlQueryGateway } from '@core/store/composition-root'

import { JWT_REFRESH_TOKEN_TTL } from '@/config/enviroment'
import { GetQueryStoreOptionsUseCase } from '@/modules/performance/application/use-cases/get-query-store-options.use-case'
import { MssqlQueryStoreOptionsRepositoryAdapter } from '@/modules/performance/infrastructure/adapters/driven/mssql-query-store-options-repository.adapter'

import { GetQueryStoreOptionsController } from './get-query-store-options/get-query-store-options.controller'

/*************************************
 * Inyección de dependencias API-REST
 *************************************/
const compositionRoot = () => {
  // DRIVEN
  const sessionCredentialStore = new CacheStoringSessionCredentialsAdapter(cacheRepository, credentialCipher, JWT_REFRESH_TOKEN_TTL)
  const currentStoreContextResolver = new ResolvingCurrentStoreContextAdapter(sessionCredentialStore)
  const optionsRepository = new MssqlQueryStoreOptionsRepositoryAdapter(mssqlQueryGateway, currentStoreContextResolver)

  // USE CASES
  const getQueryStoreOptionsUC = new GetQueryStoreOptionsUseCase(optionsRepository)

  // CONTROLLERS
  const getQueryStoreOptionsController = new GetQueryStoreOptionsController(getQueryStoreOptionsUC)

  return { getQueryStoreOptionsController }
}

export const { getQueryStoreOptionsController } = compositionRoot()
