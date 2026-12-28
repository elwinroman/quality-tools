import { ForAuthenticating } from '@auth/domain/ports/driving/for-authenticating.port'
import { ForResolvingCurrentStore } from '@platform/store/ports/for-resolving-current-store.port'
import { StoreUserSchema } from '@shared/domain/store'
import { NextFunction, Request, Response } from 'express'

export class CheckSessionController {
  constructor(
    private readonly authenticatorService: ForAuthenticating,
    private readonly resolvingCurrentStore: ForResolvingCurrentStore,
  ) {}

  async run(req: Request, res: Response, next: NextFunction) {
    try {
      const { store } = await this.resolvingCurrentStore.resolve()
      const credentials: StoreUserSchema = { ...store.credentials }

      const result = await this.authenticatorService.checkSession(credentials)

      return res.status(200).json({ correlationId: req.correlationId, data: result })
    } catch (err) {
      next(err)
    }
  }
}
