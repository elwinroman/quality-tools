import { ForManagingUsers } from '@auth/domain/ports/driven/for-managing-users.port'
import { ForResolvingCurrentStoreContext } from '@auth/domain/ports/driven/for-resolving-current-store-context.port'
import { ForManagingFavoritos } from '@favorito/domain/ports/driving/for-managing-favoritos.port'
import { FavoriteScopeContext, FavoritoInput } from '@favorito/domain/schemas/favorito'
import { ValidTypeSysObject } from '@sysobject/domain/schemas/sysobject'
import { NextFunction, Request, Response } from 'express'

import { RegisterFavoritoParams, RegisterFavoritoParamsSchema } from './register-favorito-params.http-dto'

export class RegisterFavoritoController {
  constructor(
    private readonly managingFavoritos: ForManagingFavoritos,
    private readonly resolvingCurrentStoreContext: ForResolvingCurrentStoreContext,
    private readonly managingUsers: ForManagingUsers,
  ) {}

  async run(req: Request, res: Response, next: NextFunction) {
    const { schema, objectName, type, isActive, scope } = req.body

    try {
      const dto: RegisterFavoritoParams = RegisterFavoritoParamsSchema.parse({ schema, objectName, type, isActive, scope })

      // credenciales de usuario e idUser
      const { authContext, store } = await this.resolvingCurrentStoreContext.resolve()

      // El servidor del alcance es el de la instancia del usuario (cServer / @@SERVERNAME),
      // no el alias que tipea el usuario. La base es la del store activo de la sesión.
      const user = await this.managingUsers.getById(authContext.userId)

      if (!user) throw new Error('No se pudo resolver el servidor del usuario autenticado')

      const context: FavoriteScopeContext = {
        serverName: user.host,
        databaseName: store.credentials.database,
      }

      const input: FavoritoInput = {
        idUser: authContext.userId,
        schema: dto.schema,
        objectName: dto.objectName,
        type: dto.type as ValidTypeSysObject,
        isActive: dto.isActive,
      }

      const result = await this.managingFavoritos.registerFavorito(input, context, dto.scope)

      return res.status(200).json({ correlationId: req.correlationId, message: result.message, data: result.data })
    } catch (err) {
      next(err)
    }
  }
}
