import { ForCurrentStoreContextResolving } from '@auth/domain/ports/drivens/for-current-store-context-resolving.port'
import { ForHttpAuthenticating } from '@auth/domain/ports/drivers/for-http-authenticating.port'
import { StoreUserSchema } from '@shared/domain/store'
import { NextFunction, Request, Response } from 'express'

export class CheckSessionController {
  constructor(
    private readonly authenticatorService: ForHttpAuthenticating,
    private readonly currentStoreContextResolver: ForCurrentStoreContextResolving,
  ) {}

  async run(req: Request, res: Response, next: NextFunction) {
    try {
      const { store } = await this.currentStoreContextResolver.resolve()
      const credentials: StoreUserSchema = { ...store.credentials }

      const result = await this.authenticatorService.checkSession(credentials)

      return res.status(200).json({ correlationId: req.correlationId, data: result })
    } catch (err) {
      next(err)
    }
  }
}
