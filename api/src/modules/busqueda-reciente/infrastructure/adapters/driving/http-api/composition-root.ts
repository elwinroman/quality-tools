import { CacheStoringSessionCredentialsAdapter } from '@auth/infrastructure/adapters/driven/cache-storing-session-credentials.adapter'
import { ResolvingCurrentStoreContextAdapter } from '@auth/infrastructure/adapters/driven/resolving-current-store-context.adapter'
import { BusquedaRecienteService } from '@busqueda-reciente/application/busqueda-reciente.service'
import { DeleteBusquedaRecienteUseCase, GetAllBusquedasRecientesUseCase } from '@busqueda-reciente/application/use-cases'
import { CacheBusquedaRecienteRepositoryAdapter } from '@busqueda-reciente/infrastructure/adapters/driven/cache-busqueda-reciente-repository.adapter'
import { SysobjectIdResolverAdapter } from '@busqueda-reciente/infrastructure/adapters/driven/sysobject-id-resolver.adapter'
import { cacheRepository } from '@core/cache'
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
  const brRepository = new CacheBusquedaRecienteRepositoryAdapter(cacheRepository)
  const sessionCredentialStore = new CacheStoringSessionCredentialsAdapter(cacheRepository, credentialCipher, JWT_REFRESH_TOKEN_TTL)
  const currentStoreContextResolver = new ResolvingCurrentStoreContextAdapter(sessionCredentialStore)
  const sysobjectRepository = new SysobjectIdResolverAdapter(sysobjectIdResolver)

  // USE CASES
  const deleteBusquedaRecienteUC = new DeleteBusquedaRecienteUseCase(brRepository, logger)
  const getAllBusquedaRecienteUC = new GetAllBusquedasRecientesUseCase(brRepository, sysobjectRepository, logger)

  // SERVICE ORCHESTRATOR
  const service = new BusquedaRecienteService(getAllBusquedaRecienteUC, deleteBusquedaRecienteUC)

  // CONTROLLERS
  const getAllBusquedaRecienteController = new GetAllBusquedaRecienteController(service, currentStoreContextResolver)
  const deleteBusquedaRecienteController = new DeleteBusquedaRecienteController(service, currentStoreContextResolver)

  return { getAllBusquedaRecienteController, deleteBusquedaRecienteController }
}

export const { getAllBusquedaRecienteController, deleteBusquedaRecienteController } = compositionRoot()
