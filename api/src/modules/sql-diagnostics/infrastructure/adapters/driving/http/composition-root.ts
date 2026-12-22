import { CacheStoringSessionCredentialsAdapter } from '@auth/infrastructure/adapters/driven/cache-storing-session-credentials.adapter'
import { ResolvingCurrentStoreContextAdapter } from '@auth/infrastructure/adapters/driven/resolving-current-store-context.adapter'
import { cacheRepository as keyValueStore } from '@core/cache'
import { credentialCipher } from '@core/crypto'
import { mssqlQueryGateway } from '@core/store/composition-root'
import { GetQueryStoreOptionsUseCase } from '@sql-diagnostics/application/use-cases/get-query-store-options.use-case'
import { MssqlQueryingQueryStoreAdapter } from '@sql-diagnostics/infrastructure/adapters/driven/mssql-querying-query-store.adapter'

import { JWT_REFRESH_TOKEN_TTL } from '@/config/enviroment'

import { GetQueryStoreOptionsController } from './get-query-store-options/get-query-store-options.controller'

/*************************************
 * Inyección de dependencias API-REST
 *************************************/
const compositionRoot = () => {
  // DRIVEN
  const storingSessionCredentials = new CacheStoringSessionCredentialsAdapter(keyValueStore, credentialCipher, JWT_REFRESH_TOKEN_TTL)
  const resolvingCurrentStoreContext = new ResolvingCurrentStoreContextAdapter(storingSessionCredentials)
  const queryingQueryStore = new MssqlQueryingQueryStoreAdapter(mssqlQueryGateway, resolvingCurrentStoreContext)

  // USE CASES
  const getQueryStoreOptionsUC = new GetQueryStoreOptionsUseCase(queryingQueryStore)

  // CONTROLLERS
  const getQueryStoreOptionsController = new GetQueryStoreOptionsController(getQueryStoreOptionsUC)

  return { getQueryStoreOptionsController }
}

export const { getQueryStoreOptionsController } = compositionRoot()
