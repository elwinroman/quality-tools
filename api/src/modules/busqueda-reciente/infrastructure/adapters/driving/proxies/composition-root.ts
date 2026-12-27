import { RegisterBusquedaRecienteUseCase } from '@busqueda-reciente/application/use-cases'
import { CacheBusquedaRecienteAdapter } from '@busqueda-reciente/infrastructure/adapters/driven/cache-busqueda-reciente.adapter'
import { CacheFailureMode, CachePopulationStrategy, cacheRepository as keyValueStore, createCache } from '@platform/cache'
import { logger } from '@platform/logging/logger-instance'

import { BUSQUEDA_RECIENTE_CACHE_TIMEOUT_MS, BUSQUEDA_RECIENTE_CACHE_WRITE_TIMEOUT_MS } from '@/config/enviroment'

/*************************************
 * Inyección de dependencias PROXY
 *************************************/
const compositionRoot = () => {
  // DRIVEN
  const cache = createCache(
    {
      population: CachePopulationStrategy.CACHE_ASIDE,
      failureMode: CacheFailureMode.FAIL_OPEN,
      timeout: { readMs: BUSQUEDA_RECIENTE_CACHE_TIMEOUT_MS, writeMs: BUSQUEDA_RECIENTE_CACHE_WRITE_TIMEOUT_MS },
    },
    keyValueStore,
    logger,
  )
  const storingBusquedaReciente = new CacheBusquedaRecienteAdapter(cache)

  // USE CASE: implementa el puerto ForRegisteringBusquedaReciente directamente (sin service ni proxy intermedios)
  const registeringBusquedaReciente = new RegisterBusquedaRecienteUseCase(storingBusquedaReciente, logger)

  return { registeringBusquedaReciente }
}

export const { registeringBusquedaReciente } = compositionRoot()
