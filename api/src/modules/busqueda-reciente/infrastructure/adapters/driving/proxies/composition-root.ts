import { RegisterBusquedaRecienteUseCase } from '@busqueda-reciente/application/use-cases'
import { CacheBusquedaRecienteAdapter } from '@busqueda-reciente/infrastructure/adapters/driven/cache-busqueda-reciente.adapter'
import { cacheRepository as keyValueStore } from '@platform/cache'
import { logger } from '@platform/observability/infrastructure/logging/logger-instance'

/*************************************
 * Inyección de dependencias PROXY
 *************************************/
const compositionRoot = () => {
  // DRIVEN
  const storingBusquedaReciente = new CacheBusquedaRecienteAdapter(keyValueStore)

  // USE CASE: implementa el puerto ForRegisteringBusquedaReciente directamente (sin service ni proxy intermedios)
  const registeringBusquedaReciente = new RegisterBusquedaRecienteUseCase(storingBusquedaReciente, logger)

  return { registeringBusquedaReciente }
}

export const { registeringBusquedaReciente } = compositionRoot()
