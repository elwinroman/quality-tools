import { ForVerifyingAccessToken } from '@auth/domain/ports/driving/for-verifying-access-token.port'
import { DatabaseName, getStaticDatabaseCredentials } from '@platform/store'
import { extractBearerToken, extractClientMetadata } from '@platform/utils'
import { ForRetrievingSysObject } from '@sysobject/domain/ports/driving/for-retrieving-sysobject.port'
import { LogProdObjectContext } from '@sysobject/domain/schemas/log-object-context'
import { NextFunction, Request, Response } from 'express'

import { GetProdSysObjectHttpDto, GetProdSysObjectParamsSchema } from './get-prod-sysobject.http-dto'

export class GetProdSysObjectController {
  constructor(
    private readonly retrievingSysObject: ForRetrievingSysObject,
    private readonly verifyAccessToken: ForVerifyingAccessToken,
  ) {}

  async run(req: Request, res: Response, next: NextFunction) {
    const { name, schema, actionType } = req.query

    try {
      const dto: GetProdSysObjectHttpDto = GetProdSysObjectParamsSchema.parse({ name, schema, actionType })

      // obtiene le idUsuario desde el accessToken, si no existe significa que es una consulta anónima
      let idUser = null
      let sessionId: string | null = null
      const accessToken = extractBearerToken(req.headers.authorization)
      // si existe el token, se válida el token
      if (accessToken) {
        const { decoded: decodedToken } = await this.verifyAccessToken.verifyAccessToken(accessToken)
        idUser = decodedToken.user_id
        sessionId = decodedToken.session_id
      }

      const log: LogProdObjectContext = {
        databaseName: getStaticDatabaseCredentials(DatabaseName.PREPROD).credentials.database, // nombre de la BD de producción
        idUser,
        sessionId,
        ...extractClientMetadata(req),
      }

      const result = await this.retrievingSysObject.getProdSysObject(dto.name, dto.schema, dto.actionType, log)

      return res.status(200).json({ correlationId: req.correlationId, data: result })
    } catch (err) {
      next(err)
    }
  }
}
