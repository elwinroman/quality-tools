import { ForResolvingCurrentStoreContext } from '@auth/domain/ports/driven/for-resolving-current-store-context.port'
import { ForAuthenticating } from '@auth/domain/ports/driving/for-authenticating.port'
import { StoreUserSchema } from '@shared/domain/store'
import { NextFunction, Request, Response } from 'express'

export class CheckSessionController {
  constructor(
    private readonly authenticatorService: ForAuthenticating,
    private readonly resolvingCurrentStoreContext: ForResolvingCurrentStoreContext,
  ) {}

  async run(req: Request, res: Response, next: NextFunction) {
    try {
      const { store } = await this.resolvingCurrentStoreContext.resolve()
      const credentials: StoreUserSchema = { ...store.credentials }

      const result = await this.authenticatorService.checkSession(credentials)

      return res.status(200).json({ correlationId: req.correlationId, data: result })
    } catch (err) {
      next(err)
    }
  }
}
