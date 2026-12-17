import { BusquedaRecienteInput } from '@busqueda-reciente/domain/schemas/busqueda-reciente'
import { registerBusquedaRecienteProxy } from '@busqueda-reciente/infrastructure/adapters/driving/proxies/composition-root'
import { ForBusquedaRecienteRegistration } from '@sysobject/domain/ports/driven/for-busqueda-reciente-registration.port'

export class RegisterBusquedaRecienteProxyAdapter implements ForBusquedaRecienteRegistration {
  async send(busquedaReciente: BusquedaRecienteInput): Promise<void> {
    await registerBusquedaRecienteProxy.run(busquedaReciente)
  }
}
