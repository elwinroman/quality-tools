import { ForStoringBusquedaReciente } from '@busqueda-reciente/domain/ports/driven/for-storing-busqueda-reciente.port'
import { ForRegisteringBusquedaReciente } from '@busqueda-reciente/domain/ports/driving/for-registering-busqueda-reciente.port'
import { BusquedaRecienteInput } from '@busqueda-reciente/domain/schemas/busqueda-reciente'
import { Logger } from '@platform/logging/logger.port'
import { traceOperation } from '@platform/observability/trace-operation'

@traceOperation()
export class RegisterBusquedaRecienteUseCase implements ForRegisteringBusquedaReciente {
  constructor(
    private readonly storingBusquedaReciente: ForStoringBusquedaReciente,
    private readonly logger: Logger,
  ) {}

  async registerBusquedaReciente(busquedaRecienteInput: BusquedaRecienteInput): Promise<void> {
    await this.storingBusquedaReciente.createOrUpdate(busquedaRecienteInput)

    this.logger.info('[busqueda-reciente] Búsqueda reciente registrada', {
      actionDetails: {
        userId: busquedaRecienteInput.idUser,
        database: busquedaRecienteInput.database,
        schema: busquedaRecienteInput.schema,
        objectName: busquedaRecienteInput.objectName,
        type: busquedaRecienteInput.type,
      },
    })
  }
}
