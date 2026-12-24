import { ForManagingBusquedaReciente } from '@busqueda-reciente/domain/ports/driving/for-managing-busqueda-reciente.port'
import {
  BusquedaRecienteContext,
  BusquedaRecienteFilter,
  BusquedaRecienteResponse,
} from '@busqueda-reciente/domain/schemas/busqueda-reciente'
import { traceOperation } from '@platform/observability/trace-operation'
import { Meta } from '@shared/domain/schemas/meta'

import { GetAllBusquedasRecientesUseCase } from './use-cases'
import { DeleteBusquedaRecienteUseCase } from './use-cases/delete-busqueda-reciente.use-case'

/**
 * Servicio de aplicación de búsqueda reciente: implementa el puerto driving
 * y orquesta los casos de uso. Sin lógica de negocio; la orquestación de varios
 * casos de uso (o una transacción) vive aquí.
 */
@traceOperation()
export class BusquedaRecienteService implements ForManagingBusquedaReciente {
  constructor(
    private readonly getAllBusquedasRecientesUC: GetAllBusquedasRecientesUseCase,
    private readonly deleteBusquedaRecienteUC: DeleteBusquedaRecienteUseCase,
  ) {}

  async getAllBusquedaReciente(filter: BusquedaRecienteFilter, limit: number): Promise<{ data: BusquedaRecienteResponse[]; meta: Meta }> {
    return this.getAllBusquedasRecientesUC.execute(filter, limit)
  }

  async deleteBusquedaReciente(id: string, context: BusquedaRecienteContext): Promise<string> {
    return this.deleteBusquedaRecienteUC.execute(id, context)
  }
}
