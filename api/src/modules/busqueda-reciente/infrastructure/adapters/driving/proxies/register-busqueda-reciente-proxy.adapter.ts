import { ForRegisteringBusquedaReciente } from '@busqueda-reciente/domain/ports/driving/for-registering-busqueda-reciente.port'
import { BusquedaRecienteInput } from '@busqueda-reciente/domain/schemas/busqueda-reciente'

export class RegisterBusquedaRecienteProxy {
  constructor(private readonly registeringBusquedaReciente: ForRegisteringBusquedaReciente) {}

  async run(dto: BusquedaRecienteInput) {
    return this.registeringBusquedaReciente.registerBusquedaReciente(dto)
  }
}
