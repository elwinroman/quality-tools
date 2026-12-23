import { ForResolvingCurrentStore } from '@auth/domain/ports/driving/for-resolving-current-store.port'
import { ForManagingBusquedaReciente } from '@busqueda-reciente/domain/ports/driving/for-managing-busqueda-reciente.port'
import { NextFunction, Request, Response } from 'express'

import { DeleteBusquedaRecienteHttpDto, DeleteBusquedaRecienteParamsSchema } from './delete-busqueda-reciente.http-dto'

export class DeleteBusquedaRecienteController {
  constructor(
    private readonly managingBusquedaReciente: ForManagingBusquedaReciente,
    private readonly resolvingCurrentStore: ForResolvingCurrentStore,
  ) {}

  async run(req: Request, res: Response, next: NextFunction) {
    const { id } = req.params

    try {
      const dto: DeleteBusquedaRecienteHttpDto = DeleteBusquedaRecienteParamsSchema.parse({ id })

      // credenciales de usuario e idUser
      const {
        store: {
          credentials: { database },
        },
        userId,
      } = await this.resolvingCurrentStore.resolve()

      const context = {
        idUser: userId,
        database,
      }

      const result = await this.managingBusquedaReciente.deleteBusquedaReciente(dto.id, context)

      return res.status(200).json({ correlationId: req.correlationId, data: { msg: result } })
    } catch (err) {
      next(err)
    }
  }
}
