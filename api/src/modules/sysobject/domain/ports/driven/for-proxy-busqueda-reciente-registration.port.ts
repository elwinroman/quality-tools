import { BusquedaRecienteInput } from '@busqueda-reciente/domain/schemas/busqueda-reciente'

export interface ForProxyBusquedaRecienteRegistration {
  send(busquedaReciente: BusquedaRecienteInput): Promise<void>
}
