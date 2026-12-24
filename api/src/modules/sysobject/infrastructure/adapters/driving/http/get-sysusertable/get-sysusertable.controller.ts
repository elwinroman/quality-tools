import { getAuthContext } from '@auth/infrastructure/auth-context'
import { ForResolvingCurrentStore } from '@platform/store/ports/for-resolving-current-store.port'
import { extractClientMetadata } from '@platform/utils'
import { ForRetrievingSysObject } from '@sysobject/domain/ports/driving/for-retrieving-sysobject.port'
import { LogObjectContext } from '@sysobject/domain/schemas/log-object-context'
import { NextFunction, Request, Response } from 'express'

import { GetSysUsertableHttpDto, GetSysUsertableQuerySchema } from './get-sysusertable.http-dto'

export class GetSysUsertableController {
  constructor(
    private readonly retrievingSysObject: ForRetrievingSysObject,
    private readonly resolvingCurrentStore: ForResolvingCurrentStore,
  ) {}

  async run(req: Request, res: Response, next: NextFunction) {
    const { name, schema } = req.query

    try {
      const dto: GetSysUsertableHttpDto = GetSysUsertableQuerySchema.parse({ name, schema })

      const { store, userId } = await this.resolvingCurrentStore.resolve()
      const log: LogObjectContext = {
        databaseName: store.credentials.database,
        idUser: userId,
        sessionId: getAuthContext()?.sessionId ?? null,
        ...extractClientMetadata(req),
      }

      const result = await this.retrievingSysObject.getSysUsertableBySchemaAndName(dto.schema, dto.name, log)

      return res.status(200).json({ correlationId: req.correlationId, data: result })
    } catch (err) {
      next(err)
    }
  }
}
