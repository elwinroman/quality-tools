import { BusquedaRecienteInput } from '@busqueda-reciente/domain/schemas/busqueda-reciente'
import { registeringBusquedaReciente } from '@busqueda-reciente/infrastructure/adapters/driving/proxies/composition-root'
import { ForRegisteringBusquedaReciente } from '@sysobject/domain/ports/driven/for-registering-busqueda-reciente.port'

export class RegisterBusquedaRecienteProxyAdapter implements ForRegisteringBusquedaReciente {
  async registerBusquedaReciente(busquedaReciente: BusquedaRecienteInput): Promise<void> {
    await registeringBusquedaReciente.registerBusquedaReciente(busquedaReciente)
  }
}
