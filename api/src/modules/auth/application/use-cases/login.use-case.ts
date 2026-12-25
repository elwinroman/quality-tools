import { randomBytes, randomUUID } from 'node:crypto'

import { PermissionDenyException } from '@auth/domain/exceptions'
import { ForCreatingTokens, ForManagingUsers, ForQueryingStore, ForStoringSessionCredentials } from '@auth/domain/ports/driven'
import { AuthenticatedUser } from '@auth/domain/schemas/auth-user'
import { User } from '@auth/domain/schemas/user'
import { RefreshTokenState } from '@auth/domain/value-objects/refresh-token-state'
import { Logger } from '@platform/logging/logger.port'
import { ClientMetadata } from '@shared/domain/client-metadata'
import { StoreUserSchema } from '@shared/domain/store'

import { RegisterLoginAuditUseCase } from './register-login-audit.use-case'

export class LoginUseCase {
  constructor(
    private readonly managingUsers: ForManagingUsers,
    private readonly queryingStore: ForQueryingStore,
    private readonly storingSessionCredentials: ForStoringSessionCredentials,
    private readonly creatingTokens: ForCreatingTokens,
    private readonly registerLoginAuditUC: RegisterLoginAuditUseCase,
    private readonly logger: Logger,
    private readonly refreshTokenTtlSeconds: number,
  ) {}

  async execute(sqlUser: StoreUserSchema, clientMetadata: ClientMetadata): Promise<AuthenticatedUser> {
    const details = await this.queryingStore.getDetails(sqlUser)
    const permissionStore = await this.queryingStore.getPermission(sqlUser)

    const user = User.create({
      user: sqlUser.user,
      host: details.server,
      aliasHost: sqlUser.host,
    })

    // se pasa los datos del usuario y el nombre de la base de datos
    const repoUser = await this.managingUsers.getOrCreate(user.toValue(), details.name)

    // cuando el usuario no se pudo crear
    if (!repoUser) throw new Error('Error al obtener y/o crear el usuario')

    // denegar acceso a la aplicación a un usuario desactivado
    if (repoUser.isActive === false) throw new PermissionDenyException()

    // genera los tokens y guarda las credenciales de sesión (el tiempo se actualiza con la última sesión)
    const sessionId = randomBytes(16).toString('base64url')
    const refreshJti = randomUUID()
    const accessedAt = new Date()
    const accessToken = this.creatingTokens.createAccessToken(repoUser.id, repoUser.user, sessionId)
    const refreshToken = this.creatingTokens.createRefreshToken(
      repoUser.id,
      repoUser.user,
      sessionId,
      refreshJti,
      this.refreshTokenTtlSeconds,
    )

    // la sesión registra el refresh vigente para poder rotarlo y detectar reuso
    const refreshState = RefreshTokenState.issue(refreshJti, this.refreshTokenTtlSeconds, Math.floor(accessedAt.getTime() / 1000))

    await this.storingSessionCredentials.save(
      repoUser.id,
      sessionId,
      {
        host: sqlUser.host,
        database: details.name,
        user: sqlUser.user,
        password: sqlUser.password,
      },
      { ...clientMetadata, createdAt: accessedAt },
      refreshState,
    )

    await this.registerLoginAuditUC.execute({
      idUser: repoUser.id,
      database: details.name,
      accessedAt,
      sessionId,
      ...clientMetadata,
    })

    this.logger.info('[auth] Autenticación exitosa', {
      actionDetails: {
        id: repoUser.id,
        user: repoUser.user,
        sessionId,
      },
    })

    return {
      id: repoUser.id,
      user: repoUser.user,
      aliasHost: repoUser.aliasHost,
      token: { accessToken, refreshToken },
      storeDetails: { ...details, ...permissionStore },
    }
  }
}
