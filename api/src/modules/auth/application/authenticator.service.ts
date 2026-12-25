import { ForAuthenticating } from '@auth/domain/ports/driving/for-authenticating.port'
import { AuthenticatedUser } from '@auth/domain/schemas/auth-user'
import { LogoutTokens } from '@auth/domain/schemas/token'
import { traceOperation } from '@platform/observability/trace-operation'
import { ClientMetadata } from '@shared/domain/client-metadata'
import { StoreUserSchema } from '@shared/domain/store'

import { CheckSessionUseCase, LoginUseCase, LogoutUseCase, RefreshTokenUseCase } from './use-cases'

@traceOperation()
export class AuthenticatorService implements ForAuthenticating {
  constructor(
    private readonly loginUC: LoginUseCase,
    private readonly logoutUC: LogoutUseCase,
    private readonly refreshTokenUC: RefreshTokenUseCase,
    private readonly checkSessionUC: CheckSessionUseCase,
  ) {}

  async login(sqlUser: StoreUserSchema, clientMetadata: ClientMetadata): Promise<AuthenticatedUser> {
    return this.loginUC.execute(sqlUser, clientMetadata)
  }

  async logout(tokens: LogoutTokens): Promise<{ message: string }> {
    return this.logoutUC.execute(tokens)
  }

  async refreshToken(refreshToken: string): Promise<{ accessToken: string; refreshToken: string }> {
    return this.refreshTokenUC.execute(refreshToken)
  }

  async checkSession(
    credentials: StoreUserSchema,
  ): Promise<{ databaseConnection: string; viewdefinitionPermission: boolean; checkedAt: Date | string; database: string }> {
    return this.checkSessionUC.execute(credentials)
  }
}
