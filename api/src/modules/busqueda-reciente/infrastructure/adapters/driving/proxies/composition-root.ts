import { BusquedaRecienteRegistrationService } from '@busqueda-reciente/application/busqueda-reciente-registration.service'
import { RegisterBusquedaRecienteUseCase } from '@busqueda-reciente/application/use-cases'
import { ValkeyCacheBusquedaRecienteRepositoryAdapter } from '@busqueda-reciente/infrastructure/adapters/driven/valkey-busqueda-reciente-repository.adapter'
import { ValkeyCacheRepository } from '@core/cache/valkey-cache-repository'
import { logger } from '@core/observability/infrastructure/logging/logger-instance'

import { RegisterBusquedaRecienteProxy } from './register-busqueda-reciente-proxy.adapter'

/*************************************
 * Inyección de dependencias PROXY
 *************************************/
const compositionRoot = () => {
  // DRIVEN
  const repository = new ValkeyCacheBusquedaRecienteRepositoryAdapter(new ValkeyCacheRepository())

  // USE CASES
  const registerBusquedaRecienteUseCase = new RegisterBusquedaRecienteUseCase(repository, logger)

  // SERVICE ORCHESTRATOR
  const service = new BusquedaRecienteRegistrationService(registerBusquedaRecienteUseCase)

  // PROXY ADAPTER
  const registerBusquedaRecienteProxy = new RegisterBusquedaRecienteProxy(service)

  return { registerBusquedaRecienteProxy }
}

export const { registerBusquedaRecienteProxy } = compositionRoot()
