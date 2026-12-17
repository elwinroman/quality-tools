import { ForBusquedaRecienteManaging } from '@busqueda-reciente/domain/ports/driving/for-busqueda-reciente-managing.port'
import { BusquedaRecienteFilter, BusquedaRecienteResponse, Context } from '@busqueda-reciente/domain/schemas/busqueda-reciente'
import { Meta } from '@shared/domain/schemas/meta'

import { GetAllBusquedasRecientesUseCase } from './use-cases'
import { DeleteBusquedaRecienteUseCase } from './use-cases/delete-busqueda-reciente.use-case'

/**
 * Servicio de aplicación HTTP de búsqueda reciente: implementa el puerto driving
 * y orquesta los casos de uso. Sin lógica de negocio; la orquestación de varios
 * casos de uso (o una transacción) vive aquí.
 */
export class BusquedaRecienteService implements ForBusquedaRecienteManaging {
  constructor(
    private readonly getAllBusquedasRecientesUC: GetAllBusquedasRecientesUseCase,
    private readonly deleteBusquedaRecienteUC: DeleteBusquedaRecienteUseCase,
  ) {}

  async getAllBusquedaReciente(filter: BusquedaRecienteFilter, limit: number): Promise<{ data: BusquedaRecienteResponse[]; meta: Meta }> {
    return this.getAllBusquedasRecientesUC.execute(filter, limit)
  }

  async deleteBusquedaReciente(id: string, context: Context): Promise<string> {
    return this.deleteBusquedaRecienteUC.execute(id, context)
  }
}
