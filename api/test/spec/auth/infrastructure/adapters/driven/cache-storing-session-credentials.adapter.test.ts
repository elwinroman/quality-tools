import { RefreshRotationStatus, RefreshTokenState, RefreshTokenStateSnapshot } from '@auth/domain/value-objects/refresh-token-state'
import { CacheStoringSessionCredentialsAdapter } from '@auth/infrastructure/adapters/driven/cache-storing-session-credentials.adapter'
import { KeyValueStore } from '@platform/cache/key-value-store.port'
import type { CredentialCipher } from '@platform/crypto'
import { CacheCredentialNotFoundException } from '@platform/exceptions/cache/cache-credential-not-found.exception'
import { CredentialOrigin } from '@shared/domain/credential-origin'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const SESSION_KEY = 'auth:session:17:session-42'

describe('CacheStoringSessionCredentialsAdapter', () => {
  const keyValueStore: KeyValueStore = {
    set: vi.fn(),
    compareAndSet: vi.fn(),
    get: vi.fn(),
    delete: vi.fn(),
    ttl: vi.fn(),
    keys: vi.fn(),
    ping: vi.fn(),
  }
  const cipher: CredentialCipher = {
    encrypt: vi.fn(value => `encrypted:${value}`),
    decrypt: vi.fn(value => value.replace('encrypted:', '')),
  }
  const credentials = {
    host: 'database.local',
    database: 'quality',
    user: 'analyst',
    password: 'secret',
  }
  const metadata = {
    userAgent: 'Mozilla/5.0',
    ip: '10.0.0.5',
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
  }
  const refreshSnapshot: RefreshTokenStateSnapshot = {
    currentJti: 'jti-1',
    currentExp: 1_767_225_600,
    previousJti: null,
    rotatedAt: null,
  }
  const refreshState = RefreshTokenState.fromSnapshot(refreshSnapshot)
  if (!refreshState) throw new Error('snapshot de refresh inválido para el test')
  const encodedCredentials = {
    host: 'database.local',
    database: 'quality',
    user: 'encrypted:analyst',
    password: 'encrypted:secret',
  }
  const sessionPayload = JSON.stringify({
    credentials: encodedCredentials,
    metadata: {
      userAgent: 'Mozilla/5.0',
      ip: '10.0.0.5',
      createdAt: '2026-01-01T00:00:00.000Z',
    },
    refresh: refreshSnapshot,
  })

  beforeEach(() => {
    vi.clearAllMocks()
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'))
    vi.mocked(keyValueStore.ttl).mockReset()
    vi.mocked(keyValueStore.get).mockReset()
    vi.mocked(keyValueStore.compareAndSet).mockReset()
    vi.mocked(keyValueStore.delete).mockReset()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('debería guardar credenciales, metadata y estado de refresh en una sola clave con la vida útil configurada', async () => {
    const store = new CacheStoringSessionCredentialsAdapter(keyValueStore, cipher, 2_592_000)

    await store.save(17, 'session-42', credentials, metadata, refreshState)

    expect(keyValueStore.set).toHaveBeenCalledWith(SESSION_KEY, sessionPayload, 2_592_000)
    expect(cipher.encrypt).toHaveBeenNthCalledWith(1, 'analyst')
    expect(cipher.encrypt).toHaveBeenNthCalledWith(2, 'secret')
  })

  it('debería soportar la política de texto plano de desarrollo a través de cifradores inyectados', async () => {
    const plainCipher: CredentialCipher = { encrypt: vi.fn(value => value), decrypt: vi.fn(value => value) }
    const store = new CacheStoringSessionCredentialsAdapter(keyValueStore, plainCipher, 120)

    await store.save(17, 'plain', credentials, metadata, refreshState)

    const [key, payload, ttl] = vi.mocked(keyValueStore.set).mock.calls[0]
    expect(key).toBe('auth:session:17:plain')
    expect(ttl).toBe(120)
    // La política de texto plano debe persistir cada campo con su valor real, dentro de credentials.
    expect(JSON.parse(payload)).toEqual({
      credentials: {
        host: 'database.local',
        database: 'quality',
        user: 'analyst',
        password: 'secret',
      },
      metadata: {
        userAgent: 'Mozilla/5.0',
        ip: '10.0.0.5',
        createdAt: '2026-01-01T00:00:00.000Z',
      },
      refresh: refreshSnapshot,
    })

    // Ida y vuelta: el descifrador plano devuelve exactamente las credenciales persistidas.
    vi.mocked(keyValueStore.get).mockResolvedValue(payload)
    await expect(store.find(17, 'plain')).resolves.toEqual({
      credentials: { host: 'database.local', database: 'quality', user: 'analyst', password: 'secret' },
      origin: CredentialOrigin.User,
    })
  })

  it('debería cargar y desencriptar las credenciales de usuario a través de dependencias inyectadas', async () => {
    vi.mocked(keyValueStore.get).mockResolvedValue(sessionPayload)
    const store = new CacheStoringSessionCredentialsAdapter(keyValueStore, cipher, 120)

    await expect(store.find(17, 'session-42')).resolves.toEqual({ credentials, origin: CredentialOrigin.User })

    expect(keyValueStore.get).toHaveBeenCalledWith(SESSION_KEY)
    expect(cipher.decrypt).toHaveBeenNthCalledWith(1, 'encrypted:analyst')
    expect(cipher.decrypt).toHaveBeenNthCalledWith(2, 'encrypted:secret')
  })

  it('debería devolver null sin desencriptar cuando falta la sesión o el formato no trae credenciales', async () => {
    vi.mocked(keyValueStore.get).mockResolvedValueOnce(null)
    const store = new CacheStoringSessionCredentialsAdapter(keyValueStore, cipher, 120)

    await expect(store.find(17, 'missing')).resolves.toBeNull()

    // Formato previo (credentials planas sin envoltorio): ya no se soporta.
    vi.mocked(keyValueStore.get).mockResolvedValueOnce(
      '{"host":"database.local","database":"quality","user":"encrypted:analyst","password":"encrypted:secret"}',
    )
    await expect(store.find(17, 'session-42')).resolves.toBeNull()
    expect(cipher.decrypt).not.toHaveBeenCalled()
  })

  it('debería eliminar únicamente la clave de sesión', async () => {
    const store = new CacheStoringSessionCredentialsAdapter(keyValueStore, cipher, 120)

    await store.delete(17, 'session-42')

    expect(keyValueStore.delete).toHaveBeenCalledTimes(1)
    expect(keyValueStore.delete).toHaveBeenCalledWith(SESSION_KEY)
  })

  it('debería confirmar la base de datos seleccionada preservando metadata y estado de refresh', async () => {
    vi.mocked(keyValueStore.ttl).mockResolvedValueOnce(87)
    vi.mocked(keyValueStore.get).mockResolvedValueOnce(sessionPayload)
    vi.mocked(keyValueStore.compareAndSet).mockResolvedValueOnce(true)
    const store = new CacheStoringSessionCredentialsAdapter(keyValueStore, cipher, 120)

    const preparedUpdate = await store.prepareSelectedDatabaseUpdate(17, 'session-42')
    const result = await preparedUpdate.commit({ ...credentials, database: 'reporting' })

    expect(result).toEqual({ committed: true })
    expect(keyValueStore.ttl).toHaveBeenCalledWith(SESSION_KEY)
    expect(keyValueStore.ttl).toHaveBeenCalledTimes(1)
    expect(keyValueStore.get).toHaveBeenCalledWith(SESSION_KEY)
    // La confirmación ya no recibe un TTL: el almacenamiento conserva la expiración propia de la clave.
    const expectedNext =
      '{"credentials":{"host":"database.local","database":"reporting","user":"encrypted:analyst","password":"encrypted:secret"},"metadata":{"userAgent":"Mozilla/5.0","ip":"10.0.0.5","createdAt":"2026-01-01T00:00:00.000Z"},"refresh":{"currentJti":"jti-1","currentExp":1767225600,"previousJti":null,"rotatedAt":null}}'
    expect(keyValueStore.compareAndSet).toHaveBeenCalledWith(SESSION_KEY, sessionPayload, expectedNext)
    expect(keyValueStore.set).not.toHaveBeenCalled()
  })

  it('debería reportar conflicto sin escribir cuando la pre-imagen cambió entre la preparación y la confirmación', async () => {
    vi.mocked(keyValueStore.ttl).mockResolvedValueOnce(87)
    vi.mocked(keyValueStore.get).mockResolvedValueOnce(sessionPayload)
    vi.mocked(keyValueStore.compareAndSet).mockResolvedValueOnce(false)
    const store = new CacheStoringSessionCredentialsAdapter(keyValueStore, cipher, 120)

    const preparedUpdate = await store.prepareSelectedDatabaseUpdate(17, 'session-42')
    const result = await preparedUpdate.commit({ ...credentials, database: 'reporting' })

    expect(result).toEqual({ committed: false })
    expect(keyValueStore.compareAndSet).toHaveBeenCalledTimes(1)
    expect(keyValueStore.compareAndSet).toHaveBeenCalledWith(SESSION_KEY, sessionPayload, expect.any(String))
    expect(keyValueStore.set).not.toHaveBeenCalled()
  })

  it('debería reportar conflicto cuando la clave ya no existe al preparar, sin escribir ni cifrar', async () => {
    vi.mocked(keyValueStore.ttl).mockResolvedValueOnce(87)
    vi.mocked(keyValueStore.get).mockResolvedValueOnce(null)
    const store = new CacheStoringSessionCredentialsAdapter(keyValueStore, cipher, 120)

    const preparedUpdate = await store.prepareSelectedDatabaseUpdate(17, 'session-42')
    const result = await preparedUpdate.commit({ ...credentials, database: 'reporting' })

    expect(result).toEqual({ committed: false })
    expect(keyValueStore.compareAndSet).not.toHaveBeenCalled()
    expect(keyValueStore.set).not.toHaveBeenCalled()
    expect(cipher.encrypt).not.toHaveBeenCalled()
  })

  it.each([-2, -1, 0])('debería preservar la excepción de ausencia o sin expiración para TTL %i', async ttl => {
    vi.mocked(keyValueStore.ttl).mockResolvedValue(ttl)
    const store = new CacheStoringSessionCredentialsAdapter(keyValueStore, cipher, 120)

    await expect(store.prepareSelectedDatabaseUpdate(17, 'session-42')).rejects.toBeInstanceOf(CacheCredentialNotFoundException)
    expect(keyValueStore.set).not.toHaveBeenCalled()
    expect(cipher.encrypt).not.toHaveBeenCalled()
  })

  describe('rotateRefreshToken', () => {
    const now = Math.floor(new Date('2026-01-01T00:00:00.000Z').getTime() / 1000)
    const replacement = { jti: 'jti-2', exp: now + 600 }

    function payloadWithRefresh(refresh: RefreshTokenStateSnapshot): string {
      return JSON.stringify({
        credentials: encodedCredentials,
        metadata: {
          userAgent: 'Mozilla/5.0',
          ip: '10.0.0.5',
          createdAt: '2026-01-01T00:00:00.000Z',
        },
        refresh,
      })
    }

    it('debería rotar el jti vigente de forma atómica sin re-cifrar credenciales', async () => {
      const currentBlob = payloadWithRefresh(refreshState)
      vi.mocked(keyValueStore.get).mockResolvedValueOnce(currentBlob)
      vi.mocked(keyValueStore.compareAndSet).mockResolvedValueOnce(true)
      const store = new CacheStoringSessionCredentialsAdapter(keyValueStore, cipher, 120)

      await expect(store.rotateRefreshToken(17, 'session-42', 'jti-1', replacement, 10)).resolves.toEqual({
        status: RefreshRotationStatus.Rotated,
      })

      const expectedNext =
        `{"credentials":{"host":"database.local","database":"quality","user":"encrypted:analyst","password":"encrypted:secret"},` +
        `"metadata":{"userAgent":"Mozilla/5.0","ip":"10.0.0.5","createdAt":"2026-01-01T00:00:00.000Z"},` +
        `"refresh":{"currentJti":"jti-2","currentExp":${now + 600},"previousJti":"jti-1","rotatedAt":${now}}}`
      expect(keyValueStore.compareAndSet).toHaveBeenCalledWith(SESSION_KEY, currentBlob, expectedNext)
      expect(cipher.encrypt).not.toHaveBeenCalled()
      expect(keyValueStore.set).not.toHaveBeenCalled()
    })

    it('debería aceptar el jti inmediatamente anterior dentro de la ventana de gracia sin rotar ni escribir', async () => {
      const rotated = payloadWithRefresh({ currentJti: 'jti-2', currentExp: now + 500, previousJti: 'jti-1', rotatedAt: now - 5 })
      vi.mocked(keyValueStore.get).mockResolvedValueOnce(rotated)
      const store = new CacheStoringSessionCredentialsAdapter(keyValueStore, cipher, 120)

      const result = await store.rotateRefreshToken(17, 'session-42', 'jti-1', replacement, 10)
      expect(result.status).toBe(RefreshRotationStatus.Grace)
      if (result.status === RefreshRotationStatus.Grace) {
        expect(result.current.toSnapshot()).toEqual({
          currentJti: 'jti-2',
          currentExp: now + 500,
          previousJti: 'jti-1',
          rotatedAt: now - 5,
        })
      }
      expect(keyValueStore.compareAndSet).not.toHaveBeenCalled()
    })

    it('debería reportar reuso cuando el jti anterior quedó fuera de la ventana de gracia', async () => {
      const rotated = payloadWithRefresh({ currentJti: 'jti-2', currentExp: now + 500, previousJti: 'jti-1', rotatedAt: now - 11 })
      vi.mocked(keyValueStore.get).mockResolvedValueOnce(rotated)
      const store = new CacheStoringSessionCredentialsAdapter(keyValueStore, cipher, 120)

      await expect(store.rotateRefreshToken(17, 'session-42', 'jti-1', replacement, 10)).resolves.toEqual({
        status: RefreshRotationStatus.Reused,
      })
      expect(keyValueStore.compareAndSet).not.toHaveBeenCalled()
    })

    it('debería reportar reuso ante un jti de dos generaciones atrás aunque esté dentro de la ventana', async () => {
      const rotated = payloadWithRefresh({ currentJti: 'jti-3', currentExp: now + 500, previousJti: 'jti-2', rotatedAt: now - 2 })
      vi.mocked(keyValueStore.get).mockResolvedValueOnce(rotated)
      const store = new CacheStoringSessionCredentialsAdapter(keyValueStore, cipher, 120)

      await expect(store.rotateRefreshToken(17, 'session-42', 'jti-1', replacement, 10)).resolves.toEqual({
        status: RefreshRotationStatus.Reused,
      })
    })

    it('debería descartar una sesión sin estado de refresh y reportar missing (sin migración)', async () => {
      const stale = JSON.stringify({
        credentials: encodedCredentials,
        metadata: { userAgent: 'Mozilla/5.0', ip: '10.0.0.5', createdAt: '2026-01-01T00:00:00.000Z' },
      })
      vi.mocked(keyValueStore.get).mockResolvedValueOnce(stale)
      const store = new CacheStoringSessionCredentialsAdapter(keyValueStore, cipher, 120)

      await expect(store.rotateRefreshToken(17, 'session-42', 'jti-1', replacement, 10)).resolves.toEqual({
        status: RefreshRotationStatus.Missing,
      })
      expect(keyValueStore.delete).toHaveBeenCalledWith(SESSION_KEY)
      expect(keyValueStore.compareAndSet).not.toHaveBeenCalled()
    })

    it('debería releer tras un conflicto de CAS y reconocer la rotación concurrente como gracia', async () => {
      const rotatedByPeer = payloadWithRefresh({ currentJti: 'jti-2', currentExp: now + 500, previousJti: 'jti-1', rotatedAt: now })
      vi.mocked(keyValueStore.get).mockResolvedValueOnce(sessionPayload).mockResolvedValueOnce(rotatedByPeer)
      vi.mocked(keyValueStore.compareAndSet).mockResolvedValueOnce(false)
      const store = new CacheStoringSessionCredentialsAdapter(keyValueStore, cipher, 120)

      const result = await store.rotateRefreshToken(17, 'session-42', 'jti-1', replacement, 10)
      expect(result.status).toBe(RefreshRotationStatus.Grace)
      if (result.status === RefreshRotationStatus.Grace) {
        expect(result.current.toSnapshot()).toEqual({
          currentJti: 'jti-2',
          currentExp: now + 500,
          previousJti: 'jti-1',
          rotatedAt: now,
        })
      }
      expect(keyValueStore.get).toHaveBeenCalledTimes(2)
      expect(keyValueStore.compareAndSet).toHaveBeenCalledTimes(1)
    })
  })
})
