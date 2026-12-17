import { BusquedaRecienteInput } from '@busqueda-reciente/domain/schemas/busqueda-reciente'

export interface ForBusquedaRecienteRegistration {
  send(busquedaReciente: BusquedaRecienteInput): Promise<void>
}
