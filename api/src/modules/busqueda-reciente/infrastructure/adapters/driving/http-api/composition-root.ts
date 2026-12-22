import { CacheStoringSessionCredentialsAdapter } from '@auth/infrastructure/adapters/driven/cache-storing-session-credentials.adapter'
import { ResolvingCurrentStoreContextAdapter } from '@auth/infrastructure/adapters/driven/resolving-current-store-context.adapter'
import { BusquedaRecienteService } from '@busqueda-reciente/application/busqueda-reciente.service'
import { DeleteBusquedaRecienteUseCase, GetAllBusquedasRecientesUseCase } from '@busqueda-reciente/application/use-cases'
import { CacheBusquedaRecienteAdapter } from '@busqueda-reciente/infrastructure/adapters/driven/cache-busqueda-reciente.adapter'
import { SysobjectIdResolverAdapter } from '@busqueda-reciente/infrastructure/adapters/driven/sysobject-id-resolver.adapter'
import { cacheRepository as keyValueStore } from '@core/cache'
import { credentialCipher } from '@core/crypto'
import { logger } from '@core/observability/infrastructure/logging/logger-instance'
import { sysobjectIdResolver } from '@sysobject/infrastructure/adapters/driving/proxies/composition-root'

import { JWT_REFRESH_TOKEN_TTL } from '@/config/enviroment'

import { DeleteBusquedaRecienteController } from './delete-busqueda-reciente/delete-busqueda-reciente.controller'
import { GetAllBusquedaRecienteController } from './get-all-busqueda-reciente/get-all-busqueda-reciente.controller'

/*************************************
 * Inyección de dependencias API-REST
 *************************************/
const compositionRoot = () => {
  // DRIVEN
  const storingBusquedaReciente = new CacheBusquedaRecienteAdapter(keyValueStore)
  const storingSessionCredentials = new CacheStoringSessionCredentialsAdapter(keyValueStore, credentialCipher, JWT_REFRESH_TOKEN_TTL)
  const resolvingCurrentStoreContext = new ResolvingCurrentStoreContextAdapter(storingSessionCredentials)
  const resolvingObjectIds = new SysobjectIdResolverAdapter(sysobjectIdResolver)

  // USE CASES
  const deleteBusquedaRecienteUC = new DeleteBusquedaRecienteUseCase(storingBusquedaReciente, logger)
  const getAllBusquedaRecienteUC = new GetAllBusquedasRecientesUseCase(storingBusquedaReciente, resolvingObjectIds, logger)

  // SERVICE ORCHESTRATOR
  const service = new BusquedaRecienteService(getAllBusquedaRecienteUC, deleteBusquedaRecienteUC)

  // CONTROLLERS
  const getAllBusquedaRecienteController = new GetAllBusquedaRecienteController(service, resolvingCurrentStoreContext)
  const deleteBusquedaRecienteController = new DeleteBusquedaRecienteController(service, resolvingCurrentStoreContext)

  return { getAllBusquedaRecienteController, deleteBusquedaRecienteController }
}

export const { getAllBusquedaRecienteController, deleteBusquedaRecienteController } = compositionRoot()
