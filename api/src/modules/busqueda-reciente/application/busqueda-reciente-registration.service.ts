import { ForRegisteringBusquedaReciente } from '@busqueda-reciente/domain/ports/driving/for-registering-busqueda-reciente.port'
import { BusquedaRecienteInput } from '@busqueda-reciente/domain/schemas/busqueda-reciente'

import { RegisterBusquedaRecienteUseCase } from './use-cases/register-busqueda-reciente.use-case'

/**
 * Servicio de aplicación de búsqueda reciente: implementa el puerto driving
 * publicado para otros módulos. Sin lógica de negocio.
 */
export class BusquedaRecienteRegistrationService implements ForRegisteringBusquedaReciente {
  constructor(private readonly registerBusquedaRecienteUC: RegisterBusquedaRecienteUseCase) {}

  async registerBusquedaReciente(busquedaRecienteInput: BusquedaRecienteInput): Promise<void> {
    await this.registerBusquedaRecienteUC.execute(busquedaRecienteInput)
  }
}
