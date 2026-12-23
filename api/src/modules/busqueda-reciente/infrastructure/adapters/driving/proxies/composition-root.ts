import { BusquedaRecienteRegistrationService } from '@busqueda-reciente/application/busqueda-reciente-registration.service'
import { RegisterBusquedaRecienteUseCase } from '@busqueda-reciente/application/use-cases'
import { CacheBusquedaRecienteAdapter } from '@busqueda-reciente/infrastructure/adapters/driven/cache-busqueda-reciente.adapter'
import { cacheRepository as keyValueStore } from '@platform/cache'
import { logger } from '@platform/observability/infrastructure/logging/logger-instance'

import { RegisterBusquedaRecienteProxy } from './register-busqueda-reciente-proxy.adapter'

/*************************************
 * Inyección de dependencias PROXY
 *************************************/
const compositionRoot = () => {
  // DRIVEN
  const storingBusquedaReciente = new CacheBusquedaRecienteAdapter(keyValueStore)

  // USE CASES
  const registerBusquedaRecienteUseCase = new RegisterBusquedaRecienteUseCase(storingBusquedaReciente, logger)

  // SERVICE ORCHESTRATOR
  const service = new BusquedaRecienteRegistrationService(registerBusquedaRecienteUseCase)

  // PROXY ADAPTER
  const registerBusquedaRecienteProxy = new RegisterBusquedaRecienteProxy(service)

  return { registerBusquedaRecienteProxy }
}

export const { registerBusquedaRecienteProxy } = compositionRoot()
