import { ForResolvingCurrentStoreContext } from '@auth/domain/ports/driven/for-resolving-current-store-context.port'
import { ForManagingDatabases } from '@auth/domain/ports/driving/for-managing-databases.port'
import { ForVerifyingAccessToken } from '@auth/domain/ports/driving/for-verifying-access-token.port'
import { setAuthContext } from '@auth/infrastructure/auth-context'
import { extractBearerToken } from '@platform/utils/extract-bearer-token.util'
import { NextFunction, Request, Response } from 'express'

import type { ListDatabasesHttpDto } from './list-databases.http-dto'
import { ListDatabasesSchema } from './list-databases.http-dto'

export class ListDatabasesController {
  constructor(
    private readonly databaseManagement: ForManagingDatabases,
    private readonly verifyAccessToken: ForVerifyingAccessToken,
    private readonly resolvingCurrentStoreContext: ForResolvingCurrentStoreContext,
  ) {}

  async run(req: Request, res: Response, next: NextFunction) {
    try {
      const credentials = await this.resolveCredentials(req)
      const result = await this.databaseManagement.listDatabases(credentials)

      return res.status(200).json({ correlationId: req.correlationId, data: result })
    } catch (err) {
      next(err)
    }
  }

  /** Resuelve las credenciales: desde cache (post-login) o directas del body (pre-login). */
  private async resolveCredentials(req: Request): Promise<ListDatabasesHttpDto> {
    const accessToken = extractBearerToken(req.headers.authorization)

    // Post-login: credenciales desde la cache del usuario autenticado
    if (accessToken) {
      const decoded = await this.verifyAccessToken.verifyAccessToken(accessToken)
      setAuthContext({ userId: decoded.user_id, sessionId: decoded.session_id })

      const { store } = await this.resolvingCurrentStoreContext.resolve()
      const { database: _database, ...credentials } = store.credentials

      return credentials
    }

    // Pre-login: credenciales directas en el body (validadas por Zod)
    return ListDatabasesSchema.parse(req.body)
  }
}
