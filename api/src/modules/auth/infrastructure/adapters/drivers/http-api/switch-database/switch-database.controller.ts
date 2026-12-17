import { ForCurrentStoreContextResolving } from '@auth/domain/ports/drivens/for-current-store-context-resolving.port'
import { ForHttpAuthenticating } from '@auth/domain/ports/drivers/for-http-authenticating.port'
import { NextFunction, Request, Response } from 'express'

import { SwitchDatabaseSchema } from './switch-database.dto'

export class SwitchDatabaseController {
  constructor(
    private readonly authenticatorService: ForHttpAuthenticating,
    private readonly currentStoreContextResolver: ForCurrentStoreContextResolving,
  ) {}

  async run(req: Request, res: Response, next: NextFunction) {
    try {
      const { database } = SwitchDatabaseSchema.parse(req.body)
      const { authContext, store } = await this.currentStoreContextResolver.resolve()

      const result = await this.authenticatorService.switchDatabase(authContext.userId, authContext.sessionId, database, store.credentials)

      return res.status(200).json({ correlationId: req.correlationId, data: result })
    } catch (err) {
      next(err)
    }
  }
}
