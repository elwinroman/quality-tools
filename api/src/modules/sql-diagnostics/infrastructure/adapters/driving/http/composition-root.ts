import { resolvingCurrentStore } from '@auth/infrastructure/adapters/driving/proxies/composition-root'
import { CachePopulationStrategy, cacheRepository as keyValueStore } from '@platform/cache'
import { createCache } from '@platform/cache/cache'
import { logger } from '@platform/logging/logger-instance'
import { mssqlQueryGateway } from '@platform/store/composition-root'
import { QueryStoreRangeResolver } from '@sql-diagnostics/application/query-store-range.resolver'
import { GetObjectQueriesUseCase } from '@sql-diagnostics/application/use-cases/get-object-queries.use-case'
import { GetQueryStoreOptionsUseCase } from '@sql-diagnostics/application/use-cases/get-query-store-options.use-case'
import { CacheQueryingObjectQueriesAdapter } from '@sql-diagnostics/infrastructure/adapters/driven/cache-querying-object-queries.adapter'
import { CacheQueryingQueryStoreAdapter } from '@sql-diagnostics/infrastructure/adapters/driven/cache-querying-query-store.adapter'
import { MssqlQueryingObjectQueriesAdapter } from '@sql-diagnostics/infrastructure/adapters/driven/mssql-querying-object-queries.adapter'
import { MssqlQueryingQueryStoreAdapter } from '@sql-diagnostics/infrastructure/adapters/driven/mssql-querying-query-store.adapter'

import {
  SQL_DIAGNOSTICS_CACHE_MODE,
  SQL_DIAGNOSTICS_CACHE_TIMEOUT_MS,
  SQL_DIAGNOSTICS_CACHE_TTL_SECONDS,
  SQL_DIAGNOSTICS_CACHE_WRITE_TIMEOUT_MS,
  SQL_DIAGNOSTICS_OPTIONS_CACHE_TTL_SECONDS,
} from '@/config/enviroment'

import { GetObjectQueriesController } from './get-object-queries/get-object-queries.controller'
import { GetQueryStoreOptionsController } from './get-query-store-options/get-query-store-options.controller'

/*************************************
 * Inyección de dependencias API-REST
 *************************************/
const compositionRoot = () => {
  // DRIVEN
  const cache = createCache(
    {
      population: CachePopulationStrategy.CACHE_ASIDE,
      failureMode: SQL_DIAGNOSTICS_CACHE_MODE,
      timeout: { readMs: SQL_DIAGNOSTICS_CACHE_TIMEOUT_MS, writeMs: SQL_DIAGNOSTICS_CACHE_WRITE_TIMEOUT_MS },
    },
    keyValueStore,
    logger,
  )
  const queryingQueryStore = new CacheQueryingQueryStoreAdapter(
    new MssqlQueryingQueryStoreAdapter(mssqlQueryGateway, resolvingCurrentStore),
    cache,
    resolvingCurrentStore,
    SQL_DIAGNOSTICS_OPTIONS_CACHE_TTL_SECONDS,
  )
  const objectQueriesRepository = new CacheQueryingObjectQueriesAdapter(
    new MssqlQueryingObjectQueriesAdapter(mssqlQueryGateway, resolvingCurrentStore),
    cache,
    resolvingCurrentStore,
    SQL_DIAGNOSTICS_CACHE_TTL_SECONDS,
  )

  // APPLICATION
  const getQueryStoreOptionsUC = new GetQueryStoreOptionsUseCase(queryingQueryStore)
  const rangeResolver = new QueryStoreRangeResolver()
  const getObjectQueriesUC = new GetObjectQueriesUseCase(getQueryStoreOptionsUC, rangeResolver, objectQueriesRepository)

  // CONTROLLERS
  const getQueryStoreOptionsController = new GetQueryStoreOptionsController(getQueryStoreOptionsUC)
  const getObjectQueriesController = new GetObjectQueriesController(getObjectQueriesUC)

  return { getQueryStoreOptionsController, getObjectQueriesController }
}

export const { getQueryStoreOptionsController, getObjectQueriesController } = compositionRoot()
