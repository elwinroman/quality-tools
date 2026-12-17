import { ForBusquedaRecienteRegistration } from '@busqueda-reciente/domain/ports/driving/for-busqueda-reciente-registration.port'
import { BusquedaRecienteInput } from '@busqueda-reciente/domain/schemas/busqueda-reciente'

export class RegisterBusquedaRecienteProxy {
  constructor(private readonly service: ForBusquedaRecienteRegistration) {}

  async run(dto: BusquedaRecienteInput) {
    return this.service.registerBusquedaReciente(dto)
  }
}
