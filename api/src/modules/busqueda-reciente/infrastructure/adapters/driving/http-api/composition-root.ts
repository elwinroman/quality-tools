import { resolvingCurrentStore } from '@auth/infrastructure/adapters/driving/proxies/composition-root'
import { BusquedaRecienteService } from '@busqueda-reciente/application/busqueda-reciente.service'
import { DeleteBusquedaRecienteUseCase, GetAllBusquedasRecientesUseCase } from '@busqueda-reciente/application/use-cases'
import { CacheBusquedaRecienteAdapter } from '@busqueda-reciente/infrastructure/adapters/driven/cache-busqueda-reciente.adapter'
import { SysobjectIdResolverAdapter } from '@busqueda-reciente/infrastructure/adapters/driven/sysobject-id-resolver.adapter'
import { cacheRepository as keyValueStore } from '@platform/cache'
import { logger } from '@platform/observability/infrastructure/logging/logger-instance'
import { sysobjectIdResolver } from '@sysobject/infrastructure/adapters/driving/proxies/composition-root'

import { DeleteBusquedaRecienteController } from './delete-busqueda-reciente/delete-busqueda-reciente.controller'
import { GetAllBusquedaRecienteController } from './get-all-busqueda-reciente/get-all-busqueda-reciente.controller'

/*************************************
 * Inyección de dependencias API-REST
 *************************************/
const compositionRoot = () => {
  // DRIVEN
  const storingBusquedaReciente = new CacheBusquedaRecienteAdapter(keyValueStore)
  const resolvingObjectIds = new SysobjectIdResolverAdapter(sysobjectIdResolver)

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
