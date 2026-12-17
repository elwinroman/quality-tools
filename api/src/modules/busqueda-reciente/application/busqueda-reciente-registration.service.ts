import { ForBusquedaRecienteRegistration } from '@busqueda-reciente/domain/ports/driving/for-busqueda-reciente-registration.port'
import { BusquedaRecienteInput } from '@busqueda-reciente/domain/schemas/busqueda-reciente'

import { RegisterBusquedaRecienteUseCase } from './use-cases/register-busqueda-reciente.use-case'

/**
 * Servicio de aplicación (proxy) de búsqueda reciente: implementa el puerto
 * driving publicado para otros módulos. Sin lógica de negocio.
 */
export class BusquedaRecienteRegistrationService implements ForBusquedaRecienteRegistration {
  constructor(private readonly registerBusquedaRecienteUC: RegisterBusquedaRecienteUseCase) {}

  async registerBusquedaReciente(busquedaRecienteInput: BusquedaRecienteInput): Promise<void> {
    await this.registerBusquedaRecienteUC.execute(busquedaRecienteInput)
  }
}
