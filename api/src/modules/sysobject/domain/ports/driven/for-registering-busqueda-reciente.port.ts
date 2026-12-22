import { BusquedaRecienteInput } from '@busqueda-reciente/domain/schemas/busqueda-reciente'

/**
 * Puerto driven (ACL) para registrar una búsqueda reciente en el módulo correspondiente.
 */
export interface ForRegisteringBusquedaReciente {
  /**
   * Registra o actualiza la fecha de una búsqueda reciente.
   *
   * @param busquedaReciente - Datos de la búsqueda reciente a registrar.
   */
  registerBusquedaReciente(busquedaReciente: BusquedaRecienteInput): Promise<void>
}
