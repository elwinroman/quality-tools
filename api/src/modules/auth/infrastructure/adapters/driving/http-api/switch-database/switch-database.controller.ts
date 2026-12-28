import { ForManagingDatabases } from '@auth/domain/ports/driving/for-managing-databases.port'
import { CacheCredentialNotFoundException } from '@platform/exceptions/cache/cache-credential-not-found.exception'
import { ForResolvingCurrentStore } from '@platform/store/ports/for-resolving-current-store.port'
import { NextFunction, Request, Response } from 'express'

import { SwitchDatabaseSchema } from './switch-database.http-dto'

export class SwitchDatabaseController {
  constructor(
    private readonly databaseManagement: ForManagingDatabases,
    private readonly resolvingCurrentStore: ForResolvingCurrentStore,
  ) {}

  async run(req: Request, res: Response, next: NextFunction) {
    try {
      const { database } = SwitchDatabaseSchema.parse(req.body)
      const { store, userId, sessionId } = await this.resolvingCurrentStore.resolve()
      if (!sessionId) throw new CacheCredentialNotFoundException(userId)

      const result = await this.databaseManagement.switchDatabase(userId, sessionId, database, store.credentials)

      return res.status(200).json({ correlationId: req.correlationId, data: result })
    } catch (err) {
      next(err)
    }
  }
}
