import { ForStoringBusquedaReciente } from '@busqueda-reciente/domain/ports/driven/for-storing-busqueda-reciente.port'
import { BusquedaRecienteInput } from '@busqueda-reciente/domain/schemas/busqueda-reciente'
import { Logger } from '@platform/observability/domain/logger'

export class RegisterBusquedaRecienteUseCase {
  constructor(
    private readonly storingBusquedaReciente: ForStoringBusquedaReciente,
    private readonly logger: Logger,
  ) {}

  async execute(busquedaRecienteInput: BusquedaRecienteInput): Promise<void> {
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
