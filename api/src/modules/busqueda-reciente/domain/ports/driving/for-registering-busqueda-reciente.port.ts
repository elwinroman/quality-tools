import { BusquedaRecienteInput } from '@busqueda-reciente/domain/schemas/busqueda-reciente'

/**
 * Puerto driving para registrar búsquedas recientes.
 * Se encarga de registrar o actualizar la fecha de una búsqueda reciente,
 * independiente de quién lo consuma.
 */
export interface ForRegisteringBusquedaReciente {
  /**
   * Registra una nueva búsqueda reciente. Si ya existe una igual, actualiza su fecha.
   * @param busquedaRecienteInput - Datos de la búsqueda reciente a registrar o actualizar.
   */
  registerBusquedaReciente(busquedaRecienteInput: BusquedaRecienteInput): Promise<void>
}
