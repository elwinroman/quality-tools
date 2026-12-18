import { BusquedaRecienteRegistrationService } from '@busqueda-reciente/application/busqueda-reciente-registration.service'
import { RegisterBusquedaRecienteUseCase } from '@busqueda-reciente/application/use-cases'
import { CacheBusquedaRecienteRepositoryAdapter } from '@busqueda-reciente/infrastructure/adapters/driven/cache-busqueda-reciente-repository.adapter'
import { cacheRepository } from '@core/cache'
import { logger } from '@core/observability/infrastructure/logging/logger-instance'

import { RegisterBusquedaRecienteProxy } from './register-busqueda-reciente-proxy.adapter'

/*************************************
 * Inyección de dependencias PROXY
 *************************************/
const compositionRoot = () => {
  // DRIVEN
  const repository = new CacheBusquedaRecienteRepositoryAdapter(cacheRepository)

  // USE CASES
  const registerBusquedaRecienteUseCase = new RegisterBusquedaRecienteUseCase(repository, logger)

  // SERVICE ORCHESTRATOR
  const service = new BusquedaRecienteRegistrationService(registerBusquedaRecienteUseCase)

  // PROXY ADAPTER
  const registerBusquedaRecienteProxy = new RegisterBusquedaRecienteProxy(service)

  return { registerBusquedaRecienteProxy }
}

export const { registerBusquedaRecienteProxy } = compositionRoot()
