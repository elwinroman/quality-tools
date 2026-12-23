import { resolvingCurrentStore } from '@auth/infrastructure/adapters/driving/proxies/composition-root'
import { mssqlQueryGateway } from '@platform/store/composition-root'
import { GetQueryStoreOptionsUseCase } from '@sql-diagnostics/application/use-cases/get-query-store-options.use-case'
import { MssqlQueryingQueryStoreAdapter } from '@sql-diagnostics/infrastructure/adapters/driven/mssql-querying-query-store.adapter'

import { GetQueryStoreOptionsController } from './get-query-store-options/get-query-store-options.controller'

/*************************************
 * Inyección de dependencias API-REST
 *************************************/
const compositionRoot = () => {
  // DRIVEN
  const queryingQueryStore = new MssqlQueryingQueryStoreAdapter(mssqlQueryGateway, resolvingCurrentStore)

  // USE CASES
  const getQueryStoreOptionsUC = new GetQueryStoreOptionsUseCase(queryingQueryStore)

  // CONTROLLERS
  const getQueryStoreOptionsController = new GetQueryStoreOptionsController(getQueryStoreOptionsUC)

  return { getQueryStoreOptionsController }
}

export const { getQueryStoreOptionsController } = compositionRoot()
