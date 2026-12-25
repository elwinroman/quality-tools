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

@traceOperation()
export class CacheStoringSessionCredentialsAdapter implements ForStoringSessionCredentials {
  constructor(
    private readonly keyValueStore: KeyValueStore,
    private readonly cipher: CredentialCipher,
    private readonly sessionLifetimeSeconds: number,
  ) {}

  async save(userId: number, sessionId: string, credentials: StoreUserSchema, metadata: SessionMetadata): Promise<void> {
    await this.keyValueStore.set(this.buildKey(userId, sessionId), this.serialize(credentials, metadata), this.sessionLifetimeSeconds)
  }

  async find(userId: number, sessionId: string): Promise<SessionCredentials | null> {
    // Compatibilidad con sesiones previas al formato unificado (clave y blob planos).
    const cached =
      (await this.keyValueStore.get(this.buildKey(userId, sessionId))) ??
      (await this.keyValueStore.get(this.buildLegacyKey(userId, sessionId)))
    if (!cached) return null

    const parsed = JSON.parse(cached) as { credentials?: StoreUserSchema } & StoreUserSchema
    const credentials: StoreUserSchema = parsed.credentials ?? parsed
    credentials.user = this.cipher.decrypt(credentials.user)
    credentials.password = this.cipher.decrypt(credentials.password)

    return { credentials, origin: CredentialOrigin.User }
  }

  async delete(userId: number, sessionId: string): Promise<void> {
    await this.keyValueStore.delete(this.buildKey(userId, sessionId))
    await this.keyValueStore.delete(this.buildLegacyKey(userId, sessionId))
  }

  async prepareSelectedDatabaseUpdate(userId: number, sessionId: string): Promise<PreparedSelectedDatabaseUpdate> {
    const key = await this.resolveSessionKey(userId, sessionId)

    // Pre-imagen cruda del blob para el reemplazo condicional: debe compararse
    // literalmente contra lo almacenado, no contra una re-serializacion.
    const expected = await this.keyValueStore.get(key)

    return {
      commit: async (credentials): Promise<SelectedDatabaseUpdateResult> => {
        if (expected === null) return { committed: false }

        const next = this.serialize(credentials, this.parseMetadata(expected))
        const committed = await this.keyValueStore.compareAndSet(key, expected, next)

        return { committed }
      },
    }
  }

  /**
   * Resuelve la clave de la sesión viva. El TTL se lee únicamente para detectar
   * sesiones expiradas o inexistentes (ttl <= 0); no se re-aplica, de modo que
   * el vencimiento no se desplaza.
   */
  private async resolveSessionKey(userId: number, sessionId: string): Promise<string> {
    const key = this.buildKey(userId, sessionId)
    if ((await this.keyValueStore.ttl(key)) > 0) return key

    const legacyKey = this.buildLegacyKey(userId, sessionId)
    if ((await this.keyValueStore.ttl(legacyKey)) > 0) return legacyKey

    throw new CacheCredentialNotFoundException(userId)
  }

  private buildKey(userId: number, sessionId: string): string {
    return `auth:session:${userId}:${sessionId}`
  }

  private buildLegacyKey(userId: number, sessionId: string): string {
    return `auth:credentials:${userId}:${sessionId}`
  }

  private serialize(credentials: StoreUserSchema, metadata: SessionMetadata | null): string {
    const encoded = {
      host: credentials.host,
      database: credentials.database,
      user: this.cipher.encrypt(credentials.user),
      password: this.cipher.encrypt(credentials.password),
    }

    if (!metadata) return JSON.stringify(encoded)

    return JSON.stringify({
      credentials: encoded,
      metadata: {
        userAgent: metadata.userAgent,
        ip: metadata.ip,
        createdAt: metadata.createdAt.toISOString(),
      },
    })
  }

  private parseMetadata(raw: string): SessionMetadata | null {
    try {
      const parsed = JSON.parse(raw) as { metadata?: { userAgent: string; ip: string; createdAt: string } }
      if (!parsed.metadata) return null

      return {
        userAgent: parsed.metadata.userAgent,
        ip: parsed.metadata.ip,
        createdAt: new Date(parsed.metadata.createdAt),
      }
    } catch {
      return null
    }
  }
}
