import { ForManagingUsers } from '@auth/domain/ports/driven/for-managing-users.port'
import { ForResolvingCurrentStoreContext } from '@auth/domain/ports/driven/for-resolving-current-store-context.port'
import { ForManagingFavoritos } from '@favorito/domain/ports/driving/for-managing-favoritos.port'
import { FavoriteScopeContext, FavoritoFilter } from '@favorito/domain/schemas/favorito'
import { TypeSysObject } from '@sysobject/domain/schemas/sysobject'
import { NextFunction, Request, Response } from 'express'

import { GetAllFavoritosQuery, GetAllFavoritosQuerySchema } from './get-all-favoritos-query.http-dto'

export class GetAllFavoritosController {
  constructor(
    private readonly managingFavoritos: ForManagingFavoritos,
    private readonly resolvingCurrentStoreContext: ForResolvingCurrentStoreContext,
    private readonly managingUsers: ForManagingUsers,
  ) {}

  async run(req: Request, res: Response, next: NextFunction) {
    const { type, limit } = req.query

    try {
      const dto: GetAllFavoritosQuery = GetAllFavoritosQuerySchema.parse({ type, limit })

      // credenciales de usuario e idUser
      const { authContext, store } = await this.resolvingCurrentStoreContext.resolve()

      // El contexto de alcance se resuelve server-side: servidor de la instancia del usuario
      // (cServer / @@SERVERNAME) y la base del store activo de la sesión.
      const user = await this.managingUsers.getById(authContext.userId)

      if (!user) throw new Error('No se pudo resolver el servidor del usuario autenticado')

      const context: FavoriteScopeContext = {
        serverName: user.host,
        databaseName: store.credentials.database,
      }

      const filter: FavoritoFilter = {
        type: dto.type as TypeSysObject,
        idUser: authContext.userId,
        context,
      }

      const { data, meta } = await this.managingFavoritos.getAllFavoritos(filter, dto.limit)

      return res.status(200).json({ correlationId: req.correlationId, meta, data })
    } catch (err) {
      next(err)
    }
  }
}
