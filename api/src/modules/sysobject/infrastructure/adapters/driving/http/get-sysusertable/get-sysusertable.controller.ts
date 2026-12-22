import { ForResolvingCurrentStoreContext } from '@auth/domain/ports/driven/for-resolving-current-store-context.port'
import { ForRetrievingSysObject } from '@sysobject/domain/ports/driving/for-retrieving-sysobject.port'
import { LogObjectContext } from '@sysobject/domain/schemas/log-object-context'
import { NextFunction, Request, Response } from 'express'

import { GetSysUsertableHttpDto, GetSysUsertableQuerySchema } from './get-sysusertable.http-dto'

export class GetSysUsertableController {
  constructor(
    private readonly retrievingSysObject: ForRetrievingSysObject,
    private readonly resolvingCurrentStoreContext: ForResolvingCurrentStoreContext,
  ) {}

  async run(req: Request, res: Response, next: NextFunction) {
    const { name, schema } = req.query

    try {
      const dto: GetSysUsertableHttpDto = GetSysUsertableQuerySchema.parse({ name, schema })

      const { store, authContext } = await this.resolvingCurrentStoreContext.resolve()
      const log: LogObjectContext = {
        databaseName: store.credentials.database,
        idUser: authContext.userId,
      }

      const result = await this.retrievingSysObject.getSysUsertableBySchemaAndName(dto.schema, dto.name, log)

      return res.status(200).json({ correlationId: req.correlationId, data: result })
    } catch (err) {
      next(err)
    }
  }
}
