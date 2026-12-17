import { ForProxyManagingBusquedaReciente } from '@busqueda-reciente/domain/ports/driving/for-proxy-managing-busqueda-reciente.port'
import { BusquedaRecienteInput } from '@busqueda-reciente/domain/schemas/busqueda-reciente'

export class RegisterBusquedaRecienteProxy {
  constructor(private readonly service: ForProxyManagingBusquedaReciente) {}

  async run(dto: BusquedaRecienteInput) {
    return this.service.registerBusquedaReciente(dto)
  }
}
