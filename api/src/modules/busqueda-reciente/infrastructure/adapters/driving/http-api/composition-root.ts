import { BusquedaRecienteService } from '@busqueda-reciente/application/busqueda-reciente.service'
import { DeleteBusquedaRecienteUseCase, GetAllBusquedasRecientesUseCase } from '@busqueda-reciente/application/use-cases'
import { CacheBusquedaRecienteAdapter } from '@busqueda-reciente/infrastructure/adapters/driven/cache-busqueda-reciente.adapter'
import { CacheFailureMode, CachePopulationStrategy, cacheRepository as keyValueStore, createCache } from '@platform/cache'
import { logger } from '@platform/logging/logger-instance'
import { resolvingCurrentStore } from '@platform/store/composition-root'
import { sysobjectIdResolver } from '@sysobject/infrastructure/adapters/driving/proxies/composition-root'

import { BUSQUEDA_RECIENTE_CACHE_TIMEOUT_MS, BUSQUEDA_RECIENTE_CACHE_WRITE_TIMEOUT_MS } from '@/config/enviroment'

import { DeleteBusquedaRecienteController } from './delete-busqueda-reciente/delete-busqueda-reciente.controller'
import { GetAllBusquedaRecienteController } from './get-all-busqueda-reciente/get-all-busqueda-reciente.controller'

/*************************************
 * Inyección de dependencias API-REST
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
  const resolvingObjectIds = sysobjectIdResolver

  // USE CASES
  const deleteBusquedaRecienteUC = new DeleteBusquedaRecienteUseCase(storingBusquedaReciente, logger)
  const getAllBusquedaRecienteUC = new GetAllBusquedasRecientesUseCase(storingBusquedaReciente, resolvingObjectIds, logger)

  // SERVICE ORCHESTRATOR
  const service = new BusquedaRecienteService(getAllBusquedaRecienteUC, deleteBusquedaRecienteUC)

  // CONTROLLERS
  const getAllBusquedaRecienteController = new GetAllBusquedaRecienteController(service, resolvingCurrentStore)
  const deleteBusquedaRecienteController = new DeleteBusquedaRecienteController(service, resolvingCurrentStore)

  return { getAllBusquedaRecienteController, deleteBusquedaRecienteController }
}

export const { getAllBusquedaRecienteController, deleteBusquedaRecienteController } = compositionRoot()
