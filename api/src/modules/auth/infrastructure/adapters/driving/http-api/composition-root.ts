import { AuthenticatorService } from '@auth/application/authenticator.service'
import { DatabaseManagementService } from '@auth/application/database-management.service'
import {
  CheckSessionUseCase,
  ListDatabasesUseCase,
  LoginUseCase,
  LogoutUseCase,
  RefreshTokenUseCase,
  RegisterLoginAuditUseCase,
  SwitchDatabaseUseCase,
  VerifyAccessTokenUseCase,
} from '@auth/application/use-cases'
import {
  CacheRevokingTokensAdapter,
  CacheStoringSessionCredentialsAdapter,
  JwtTokensAdapter,
  MssqlManagingUsersAdapter,
  MssqlQueryingStoreAdapter,
  MssqlRecordingLoginAuditAdapter,
} from '@auth/infrastructure/adapters/driven'
import { ResolvingCurrentStoreContextAdapter } from '@auth/infrastructure/adapters/driven/resolving-current-store-context.adapter'
import { cacheRepository as keyValueStore } from '@platform/cache'
import { credentialCipher } from '@platform/crypto'
import { loggerContext } from '@platform/logging/logger-context.adapter'
import { logger } from '@platform/logging/logger-instance'
import { mssqlCommandGateway, mssqlQueryGateway } from '@platform/store/composition-root'

import { JWT_REFRESH_TOKEN_TTL } from '@/config/enviroment'

import { CheckSessionController } from './check-session/check-session.controller'
import { ListDatabasesController } from './list-databases/list-databases.controller'
import { LoginController } from './login/login.controller'
import { LogoutController } from './logout/logout.controller'
import { RefreshTokenController } from './refresh-token/refresh-token.controller'
import { SwitchDatabaseController } from './switch-database/switch-database.controller'

/*************************************
 * Inyección de dependencias API-REST
 *************************************/
const compositionMock = () => {
  // DRIVEN
  const queryingStore = new MssqlQueryingStoreAdapter(mssqlQueryGateway)
  const managingUsers = new MssqlManagingUsersAdapter(mssqlQueryGateway, mssqlCommandGateway)
  const tokens = new JwtTokensAdapter()
  const revokingTokens = new CacheRevokingTokensAdapter(keyValueStore)
  const storingSessionCredentials = new CacheStoringSessionCredentialsAdapter(keyValueStore, credentialCipher, JWT_REFRESH_TOKEN_TTL)
  const resolvingCurrentStoreContext = new ResolvingCurrentStoreContextAdapter(storingSessionCredentials)
  const recordingLoginAudit = new MssqlRecordingLoginAuditAdapter(mssqlCommandGateway)

  // USE CASES
  const registerLoginAuditUseCase = new RegisterLoginAuditUseCase(recordingLoginAudit, logger)
  const loginUseCase = new LoginUseCase(managingUsers, queryingStore, storingSessionCredentials, tokens, registerLoginAuditUseCase, logger)
  const logoutUseCase = new LogoutUseCase(revokingTokens, tokens, storingSessionCredentials, logger, loggerContext)
  const refreshTokenUseCase = new RefreshTokenUseCase(tokens, tokens, revokingTokens, logger, loggerContext, storingSessionCredentials)
  const checkSessionUseCase = new CheckSessionUseCase(queryingStore, logger)
  const verifyAccessTokenUseCase = new VerifyAccessTokenUseCase(tokens, revokingTokens, logger, loggerContext, storingSessionCredentials)
  const listDatabaseUseCase = new ListDatabasesUseCase(queryingStore, logger)
  const switchDatabaseUseCase = new SwitchDatabaseUseCase(storingSessionCredentials, queryingStore, logger)

  // SERVICE ORCHESTRATOR (una implementación por puerto/sub-capacidad)
  const authenticatorService = new AuthenticatorService(loginUseCase, logoutUseCase, refreshTokenUseCase, checkSessionUseCase)
  const databaseManagementService = new DatabaseManagementService(listDatabaseUseCase, switchDatabaseUseCase)

  // CONTROLLERS
  const loginController = new LoginController(authenticatorService, tokens)
  const logoutController = new LogoutController(authenticatorService)
  const refreshTokenController = new RefreshTokenController(authenticatorService)
  const checkSessionController = new CheckSessionController(authenticatorService, resolvingCurrentStoreContext)
  const listDatabasesController = new ListDatabasesController(
    databaseManagementService,
    verifyAccessTokenUseCase,
    resolvingCurrentStoreContext,
  )
  const switchDatabaseController = new SwitchDatabaseController(databaseManagementService, resolvingCurrentStoreContext)

  return {
    loginController,
    logoutController,
    refreshTokenController,
    checkSessionController,
    listDatabasesController,
    switchDatabaseController,
  }
}
export const {
  checkSessionController,
  loginController,
  logoutController,
  refreshTokenController,
  listDatabasesController,
  switchDatabaseController,
} = compositionMock()
