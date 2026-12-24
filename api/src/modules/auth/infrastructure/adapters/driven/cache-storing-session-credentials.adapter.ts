import {
  ForStoringSessionCredentials,
  PreparedSelectedDatabaseUpdate,
  SelectedDatabaseUpdateResult,
  SessionCredentials,
  SessionMetadata,
} from '@auth/domain/ports/driven/for-storing-session-credentials.port'
import { KeyValueStore } from '@platform/cache/key-value-store.port'
import type { CredentialCipher } from '@platform/crypto'
import { CacheCredentialNotFoundException } from '@platform/exceptions/cache/cache-credential-not-found.exception'
import { traceOperation } from '@platform/observability/trace-operation'
import { CredentialOrigin } from '@shared/domain/credential-origin'
import { StoreUserSchema } from '@shared/domain/store'

@traceOperation({ exclude: ['buildKey', 'serialize'] })
export class CacheStoringSessionCredentialsAdapter implements ForStoringSessionCredentials {
  constructor(
    private readonly keyValueStore: KeyValueStore,
    private readonly cipher: CredentialCipher,
    private readonly sessionLifetimeSeconds: number,
  ) {}

  async save(userId: number, sessionId: string, credentials: StoreUserSchema, metadata: SessionMetadata): Promise<void> {
    await this.keyValueStore.set(this.buildKey(userId, sessionId), this.serialize(credentials), this.sessionLifetimeSeconds)
    await this.keyValueStore.hset(
      this.buildMetadataKey(userId),
      sessionId,
      JSON.stringify({
        userAgent: metadata.userAgent,
        ip: metadata.ip,
        createdAt: metadata.createdAt.toISOString(),
      }),
      this.sessionLifetimeSeconds,
    )
  }

  async find(userId: number, sessionId: string): Promise<SessionCredentials | null> {
    const key = this.buildKey(userId, sessionId)
    const cachedCredentials = await this.keyValueStore.get(key)
    if (!cachedCredentials) return null

    const credentials: StoreUserSchema = JSON.parse(cachedCredentials)
    credentials.user = this.cipher.decrypt(credentials.user)
    credentials.password = this.cipher.decrypt(credentials.password)

    return { credentials, origin: CredentialOrigin.User }
  }

  async prepareSelectedDatabaseUpdate(userId: number, sessionId: string): Promise<PreparedSelectedDatabaseUpdate> {
    const key = this.buildKey(userId, sessionId)
    // El TTL se lee únicamente para detectar sesiones expiradas o inexistentes
    // (ttl <= 0). No se re-aplica: la confirmación conserva la expiración propia
    // de la clave, de modo que el vencimiento no se desplaza.
    const remainingTtl = await this.keyValueStore.ttl(key)
    if (remainingTtl <= 0) throw new CacheCredentialNotFoundException(userId)

    // Pre-imagen cruda del blob para el reemplazo condicional: debe compararse
    // literalmente contra lo almacenado, no contra una re-serializacion.
    const expected = await this.keyValueStore.get(key)

    return {
      commit: async (credentials): Promise<SelectedDatabaseUpdateResult> => {
        if (expected === null) return { committed: false }

        const committed = await this.keyValueStore.compareAndSet(key, expected, this.serialize(credentials))

        return { committed }
      },
    }
  }

  private buildKey(userId: number, sessionId: string): string {
    return `auth:credentials:${userId}:${sessionId}`
  }

  private buildMetadataKey(userId: number): string {
    return `auth:sessions:${userId}`
  }

  private serialize(credentials: StoreUserSchema): string {
    return JSON.stringify({
      host: credentials.host,
      database: credentials.database,
      user: this.cipher.encrypt(credentials.user),
      password: this.cipher.encrypt(credentials.password),
    })
  }
}
