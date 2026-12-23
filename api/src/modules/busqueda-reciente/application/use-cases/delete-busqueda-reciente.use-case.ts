import { BusquedaRecienteNotFoundException } from '@busqueda-reciente/domain/exceptions/busqueda-reciente-not-found.exception'
import { ForStoringBusquedaReciente } from '@busqueda-reciente/domain/ports/driven/for-storing-busqueda-reciente.port'
import { BusquedaRecienteContext } from '@busqueda-reciente/domain/schemas/busqueda-reciente'
import { Logger } from '@platform/observability/domain/logger'

export class DeleteBusquedaRecienteUseCase {
  constructor(
    private readonly storingBusquedaReciente: ForStoringBusquedaReciente,
    private readonly logger: Logger,
  ) {}

  async execute(id: string, context: BusquedaRecienteContext): Promise<string> {
    const busquedaReciente = await this.storingBusquedaReciente.getById(id, context)

    if (!busquedaReciente || !busquedaReciente.isActive) throw new BusquedaRecienteNotFoundException(id)

    if (busquedaReciente.idUser !== context.idUser || busquedaReciente.database.toLowerCase() !== context.database.toLowerCase())
      throw new BusquedaRecienteNotFoundException(id)

    const deleteAction = await this.storingBusquedaReciente.deleteById(id)
    if (!deleteAction) throw new Error(`Ha ocurrido un error inesperado en la eliminación de la búsqueda reciente con id '${id}'`)

    this.logger.info('[busqueda-reciente] Búsqueda reciente eliminada', {
      actionDetails: {
        busquedaRecienteId: id,
        userId: context.idUser,
        database: context.database,
        schema: busquedaReciente.schema,
        objectName: busquedaReciente.objectName,
        type: busquedaReciente.type,
      },
    })

    return `Se ha eliminado correctamente la búsqueda reciente con id '${id}'.`
  }
}
