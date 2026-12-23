import { ForResolvingObjectIds } from '@favorito/domain/ports/driven/for-resolving-object-ids.port'
import { ForStoringFavoritos } from '@favorito/domain/ports/driven/for-storing-favoritos.port'
import { FavoritoFilter, FavoritoResponse } from '@favorito/domain/schemas/favorito'
import { SysobjectIdsInconsistencyException } from '@platform/exceptions/store/sysobject-ids-inconsistency.exception'
import { Logger } from '@platform/observability/domain/logger'
import { Meta } from '@shared/domain/schemas/meta'

export class GetAllFavoritosUseCase {
  constructor(
    private readonly storingFavoritos: ForStoringFavoritos,
    private readonly resolvingObjectIds: ForResolvingObjectIds,
    private readonly logger: Logger,
  ) {}

  async execute(filter: FavoritoFilter, limit: number): Promise<{ data: FavoritoResponse[]; meta: Meta }> {
    const { data, meta } = await this.storingFavoritos.findMany(filter, limit)

    // si no existes registros enviar el array vacio
    if (data.length === 0) {
      this.logger.info('[favorito] Favoritos obtenidos', {
        actionDetails: {
          userId: filter.idUser,
          type: filter.type,
          count: 0,
          total: meta.total,
          limit: meta.limit,
        },
      })

      return { data: [], meta }
    }

    // extrae el schema y el nombre del objeto para la recuperacion de IDs e inyectar los IDs de los objetos en el response
    const objects = data.map(row => ({ schema: row.schema, name: row.objectName }))
    const objectIds = await this.resolvingObjectIds.findIDsByNameAndSchema(objects)

    // el contrato del puerto promete un id por objeto, pero un adaptador roto debe fallar de forma visible en lugar de asignar undefined
    if (objectIds.length !== objects.length) {
      throw new SysobjectIdsInconsistencyException(objects.length, objectIds.length)
    }

    const newData = data.map((row, index) => ({
      ...row,
      objectId: objectIds[index],
    }))

    this.logger.info('[favorito] Favoritos obtenidos', {
      actionDetails: {
        userId: filter.idUser,
        type: filter.type,
        count: newData.length,
        total: meta.total,
        limit: meta.limit,
      },
    })

    return { data: newData, meta }
  }
}
