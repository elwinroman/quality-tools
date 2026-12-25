import {
  ForStoringSessionCredentials,
  PreparedSelectedDatabaseUpdate,
  RefreshReplacement,
  RefreshRotationResult,
  SelectedDatabaseUpdateResult,
  SessionCredentials,
  SessionMetadata,
} from '@auth/domain/ports/driven/for-storing-session-credentials.port'
import { RefreshRotationStatus, RefreshTokenState, RefreshTokenStateSnapshot } from '@auth/domain/value-objects/refresh-token-state'
import { KeyValueStore } from '@platform/cache/key-value-store.port'
import type { CredentialCipher } from '@platform/crypto'
import { CacheCredentialNotFoundException } from '@platform/exceptions/cache/cache-credential-not-found.exception'
import { traceOperation } from '@platform/observability/trace-operation'
import { CredentialOrigin } from '@shared/domain/credential-origin'
import { StoreUserSchema } from '@shared/domain/store'
import { z } from 'zod'

const ROTATION_MAX_ATTEMPTS = 5
const SESSION_KEY_NAMESPACE = 'auth:session'

const storedMetadataSchema = z.object({
  userAgent: z.string(),
  ip: z.string(),
  createdAt: z.string(),
})

const storedSessionSchema = z.object({
  credentials: z.object({
    host: z.string(),
    database: z.string(),
    user: z.string(),
    password: z.string(),
  }),
  metadata: storedMetadataSchema.optional(),
  refresh: z.unknown().optional(),
})

type StoredMetadata = z.infer<typeof storedMetadataSchema>

interface StoredSession {
  credentials: StoreUserSchema
  metadata: StoredMetadata | null
  refresh: RefreshTokenState | null
}

@traceOperation({ exclude: ['nowSeconds', 'buildKey', 'serialize', 'stringify', 'parseStoredSession'] })
export class CacheStoringSessionCredentialsAdapter implements ForStoringSessionCredentials {
  constructor(
    private readonly keyValueStore: KeyValueStore,
    private readonly cipher: CredentialCipher,
    private readonly sessionLifetimeSeconds: number,
  ) {}

  async save(
    userId: number,
    sessionId: string,
    credentials: StoreUserSchema,
    metadata: SessionMetadata,
    refresh: RefreshTokenState,
  ): Promise<void> {
    const storedMetadata: StoredMetadata = {
      userAgent: metadata.userAgent,
      ip: metadata.ip,
      createdAt: metadata.createdAt.toISOString(),
    }

    await this.keyValueStore.set(
      this.buildKey(userId, sessionId),
      this.serialize(credentials, storedMetadata, refresh),
      this.sessionLifetimeSeconds,
    )
  }

  async find(userId: number, sessionId: string): Promise<SessionCredentials | null> {
    const cached = await this.keyValueStore.get(this.buildKey(userId, sessionId))
    if (!cached) return null

    const stored = this.parseStoredSession(cached)
    if (!stored) return null

    return {
      credentials: {
        host: stored.credentials.host,
        database: stored.credentials.database,
        user: this.cipher.decrypt(stored.credentials.user),
        password: this.cipher.decrypt(stored.credentials.password),
      },
      origin: CredentialOrigin.User,
    }
  }

  async delete(userId: number, sessionId: string): Promise<void> {
    await this.keyValueStore.delete(this.buildKey(userId, sessionId))
  }

  async prepareSelectedDatabaseUpdate(userId: number, sessionId: string): Promise<PreparedSelectedDatabaseUpdate> {
    const key = this.buildKey(userId, sessionId)

    if ((await this.keyValueStore.ttl(key)) <= 0) throw new CacheCredentialNotFoundException(userId)

    // Pre-imagen cruda del blob para el reemplazo condicional: debe compararse
    // literalmente contra lo almacenado, no contra una re-serialización.
    const expected = await this.keyValueStore.get(key)

    return {
      commit: async (credentials): Promise<SelectedDatabaseUpdateResult> => {
        if (expected === null) return { committed: false }

        const stored = this.parseStoredSession(expected)
        if (!stored) return { committed: false }

        const next = this.serialize(credentials, stored.metadata, stored.refresh)
        const committed = await this.keyValueStore.compareAndSet(key, expected, next)

        return { committed }
      },
    }
  }

  async rotateRefreshToken(
    userId: number,
    sessionId: string,
    presentedJti: string,
    replacement: RefreshReplacement,
    graceSeconds: number,
  ): Promise<RefreshRotationResult> {
    const key = this.buildKey(userId, sessionId)

    for (let attempt = 0; attempt < ROTATION_MAX_ATTEMPTS; attempt++) {
      const raw = await this.keyValueStore.get(key)
      if (raw === null) return { status: RefreshRotationStatus.Missing }

      const stored = this.parseStoredSession(raw)
      if (!stored?.refresh) {
        // Sesión de un formato sin estado de rotación: no se migra, se descarta.
        await this.keyValueStore.delete(key)
        return { status: RefreshRotationStatus.Missing }
      }

      const { refresh } = stored
      const nowSeconds = this.nowSeconds()

      if (refresh.matchesCurrent(presentedJti)) {
        const next = refresh.rotate(replacement.jti, replacement.exp, nowSeconds)
        const nextRaw = this.stringify(stored.credentials, stored.metadata, next)

        if (await this.keyValueStore.compareAndSet(key, raw, nextRaw)) return { status: RefreshRotationStatus.Rotated }

        // Otra escritura ganó la carrera: se relee el estado y se decide de nuevo.
        continue
      }

      if (refresh.isPreviousWithinGrace(presentedJti, nowSeconds, graceSeconds)) {
        return { status: RefreshRotationStatus.Grace, current: refresh }
      }

      return { status: RefreshRotationStatus.Reused }
    }

    return { status: RefreshRotationStatus.Conflict }
  }

  private nowSeconds(): number {
    return Math.floor(Date.now() / 1000)
  }

  private buildKey(userId: number, sessionId: string): string {
    return `${SESSION_KEY_NAMESPACE}:${userId}:${sessionId}`
  }

  private serialize(credentials: StoreUserSchema, metadata: StoredMetadata | null, refresh: RefreshTokenState | null): string {
    const encoded: StoreUserSchema = {
      host: credentials.host,
      database: credentials.database,
      user: this.cipher.encrypt(credentials.user),
      password: this.cipher.encrypt(credentials.password),
    }

    return this.stringify(encoded, metadata, refresh)
  }

  private stringify(encoded: StoreUserSchema, metadata: StoredMetadata | null, refresh: RefreshTokenState | null): string {
    const payload: {
      credentials: StoreUserSchema
      metadata?: StoredMetadata
      refresh?: RefreshTokenStateSnapshot
    } = { credentials: encoded }

    if (metadata) payload.metadata = metadata
    if (refresh) payload.refresh = refresh.toSnapshot()

    return JSON.stringify(payload)
  }

  private parseStoredSession(raw: string): StoredSession | null {
    let parsed: unknown

    try {
      parsed = JSON.parse(raw)
    } catch {
      return null
    }

    const result = storedSessionSchema.safeParse(parsed)
    if (!result.success) return null

    return {
      credentials: result.data.credentials,
      metadata: result.data.metadata ?? null,
      refresh: RefreshTokenState.fromSnapshot(result.data.refresh),
    }
  }
}
