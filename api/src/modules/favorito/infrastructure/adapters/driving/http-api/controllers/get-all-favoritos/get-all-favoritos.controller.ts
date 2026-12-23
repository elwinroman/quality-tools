import { ForResolvingCurrentStore } from '@auth/domain/ports/driving/for-resolving-current-store.port'
import { ForResolvingUserServer } from '@auth/domain/ports/driving/for-resolving-user-server.port'
import { ForManagingFavoritos } from '@favorito/domain/ports/driving/for-managing-favoritos.port'
import { FavoriteScopeContext, FavoritoFilter } from '@favorito/domain/schemas/favorito'
import { TypeSysObject } from '@sysobject/domain/schemas/sysobject'
import { NextFunction, Request, Response } from 'express'

import { GetAllFavoritosQuery, GetAllFavoritosQuerySchema } from './get-all-favoritos-query.http-dto'

export class GetAllFavoritosController {
  constructor(
    private readonly managingFavoritos: ForManagingFavoritos,
    private readonly resolvingCurrentStore: ForResolvingCurrentStore,
    private readonly resolvingUserServer: ForResolvingUserServer,
  ) {}

  async run(req: Request, res: Response, next: NextFunction) {
    const { type, limit } = req.query

    try {
      const dto: GetAllFavoritosQuery = GetAllFavoritosQuerySchema.parse({ type, limit })

      // credenciales de usuario e idUser
      const { userId, store } = await this.resolvingCurrentStore.resolve()

      // El contexto de alcance se resuelve server-side: servidor de la instancia del usuario
      // (cServer / @@SERVERNAME) y la base del store activo de la sesión.
      const serverName = await this.resolvingUserServer.resolve(userId)

      if (!serverName) throw new Error('No se pudo resolver el servidor del usuario autenticado')

      const context: FavoriteScopeContext = {
        serverName,
        databaseName: store.credentials.database,
      }

      const filter: FavoritoFilter = {
        type: dto.type as TypeSysObject,
        idUser: userId,
        context,
      }

      const { data, meta } = await this.managingFavoritos.getAllFavoritos(filter, dto.limit)

      return res.status(200).json({ correlationId: req.correlationId, meta, data })
    } catch (err) {
      next(err)
    }
  }
}
