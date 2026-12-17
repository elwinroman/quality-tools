import { BusquedaRecienteInput } from '@busqueda-reciente/domain/schemas/busqueda-reciente'
import { registerBusquedaRecienteProxy } from '@busqueda-reciente/infrastructure/adapters/drivers/proxies/composition-root'
import { ForProxyBusquedaRecienteRegistration } from '@sysobject/domain/ports/drivens/for-proxy-busqueda-reciente-registration.port'

export class RegisterBusquedaRecienteProxyAdapter implements ForProxyBusquedaRecienteRegistration {
  async send(busquedaReciente: BusquedaRecienteInput): Promise<void> {
    await registerBusquedaRecienteProxy.run(busquedaReciente)
  }
}
