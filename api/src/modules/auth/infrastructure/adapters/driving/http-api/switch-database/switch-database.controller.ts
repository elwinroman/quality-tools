import { ForResolvingCurrentStoreContext } from '@auth/domain/ports/driven/for-resolving-current-store-context.port'
import { ForManagingDatabases } from '@auth/domain/ports/driving/for-managing-databases.port'
import { NextFunction, Request, Response } from 'express'

import { SwitchDatabaseSchema } from './switch-database.http-dto'

export class SwitchDatabaseController {
  constructor(
    private readonly databaseManagement: ForManagingDatabases,
    private readonly resolvingCurrentStoreContext: ForResolvingCurrentStoreContext,
  ) {}

  async run(req: Request, res: Response, next: NextFunction) {
    try {
      const { database } = SwitchDatabaseSchema.parse(req.body)
      const { authContext, store } = await this.resolvingCurrentStoreContext.resolve()

      const result = await this.databaseManagement.switchDatabase(authContext.userId, authContext.sessionId, database, store.credentials)

      return res.status(200).json({ correlationId: req.correlationId, data: result })
    } catch (err) {
      next(err)
    }
  }
}
