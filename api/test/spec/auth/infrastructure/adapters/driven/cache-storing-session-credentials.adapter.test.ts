import { CacheStoringSessionCredentialsAdapter } from '@auth/infrastructure/adapters/driven/cache-storing-session-credentials.adapter'
import { KeyValueStore } from '@platform/cache/key-value-store.port'
import type { CredentialCipher } from '@platform/crypto'
import { CacheCredentialNotFoundException } from '@platform/exceptions/cache/cache-credential-not-found.exception'
import { CredentialOrigin } from '@shared/domain/credential-origin'
import { beforeEach, describe, expect, it, vi } from 'vitest'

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
  const sessionPayload = JSON.stringify({
    credentials: {
      host: 'database.local',
      database: 'quality',
      user: 'encrypted:analyst',
      password: 'encrypted:secret',
    },
    metadata: {
      userAgent: 'Mozilla/5.0',
      ip: '10.0.0.5',
      createdAt: '2026-01-01T00:00:00.000Z',
    },
  })

  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(keyValueStore.ttl).mockReset()
    vi.mocked(keyValueStore.get).mockReset()
    vi.mocked(keyValueStore.compareAndSet).mockReset()
  })

  it('debería guardar credenciales y metadata en una sola clave con la vida útil configurada', async () => {
    const store = new CacheStoringSessionCredentialsAdapter(keyValueStore, cipher, 2_592_000)

    await store.save(17, 'session-42', credentials, metadata)

    expect(keyValueStore.set).toHaveBeenCalledWith('auth:session:17:session-42', sessionPayload, 2_592_000)
    expect(cipher.encrypt).toHaveBeenNthCalledWith(1, 'analyst')
    expect(cipher.encrypt).toHaveBeenNthCalledWith(2, 'secret')
  })

  it('debería soportar la política de texto plano de desarrollo a través de cifradores inyectados', async () => {
    const plainCipher: CredentialCipher = { encrypt: vi.fn(value => value), decrypt: vi.fn(value => value) }
    const store = new CacheStoringSessionCredentialsAdapter(keyValueStore, plainCipher, 120)

    await store.save(17, 'plain', credentials, metadata)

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
    })

    // Ida y vuelta: el descifrador plano devuelve exactamente las credenciales persistidas.
    vi.mocked(keyValueStore.get).mockResolvedValue(payload)
    await expect(store.find(17, 'plain')).resolves.toEqual({
      credentials: { host: 'database.local', database: 'quality', user: 'analyst', password: 'secret' },
      origin: CredentialOrigin.User,
    })
  })

  it('debería cargar y desencriptar las credenciales de usuario externo a través de dependencias inyectadas', async () => {
    vi.mocked(keyValueStore.get).mockResolvedValue(sessionPayload)
    const store = new CacheStoringSessionCredentialsAdapter(keyValueStore, cipher, 120)

    await expect(store.find(17, 'session-42')).resolves.toEqual({ credentials, origin: CredentialOrigin.User })

    expect(keyValueStore.get).toHaveBeenCalledWith('auth:session:17:session-42')
    expect(cipher.decrypt).toHaveBeenNthCalledWith(1, 'encrypted:analyst')
    expect(cipher.decrypt).toHaveBeenNthCalledWith(2, 'encrypted:secret')
  })

  it('debería mantener compatibilidad al leer sesiones guardadas con el formato plano anterior', async () => {
    const legacyPayload = '{"host":"database.local","database":"quality","user":"encrypted:analyst","password":"encrypted:secret"}'
    vi.mocked(keyValueStore.get).mockResolvedValueOnce(null).mockResolvedValueOnce(legacyPayload)
    const store = new CacheStoringSessionCredentialsAdapter(keyValueStore, cipher, 120)

    await expect(store.find(17, 'session-42')).resolves.toEqual({ credentials, origin: CredentialOrigin.User })
    expect(keyValueStore.get).toHaveBeenNthCalledWith(1, 'auth:session:17:session-42')
    expect(keyValueStore.get).toHaveBeenNthCalledWith(2, 'auth:credentials:17:session-42')
  })

  it('debería devolver null sin desencriptar cuando falta la sesión', async () => {
    vi.mocked(keyValueStore.get).mockResolvedValue(null)
    const store = new CacheStoringSessionCredentialsAdapter(keyValueStore, cipher, 120)

    await expect(store.find(17, 'missing')).resolves.toBeNull()
    expect(cipher.decrypt).not.toHaveBeenCalled()
  })

  it('debería eliminar la sesión y su entrada del índice por usuario', async () => {
    const store = new CacheStoringSessionCredentialsAdapter(keyValueStore, cipher, 120)

    await store.delete(17, 'session-42')

    expect(keyValueStore.delete).toHaveBeenCalledWith('auth:session:17:session-42')
    expect(keyValueStore.delete).toHaveBeenCalledWith('auth:credentials:17:session-42')
  })

  it('debería confirmar la base de datos seleccionada contra la pre-imagen capturada durante la preparación', async () => {
    vi.mocked(keyValueStore.ttl).mockResolvedValueOnce(87)
    vi.mocked(keyValueStore.get).mockResolvedValueOnce(sessionPayload)
    vi.mocked(keyValueStore.compareAndSet).mockResolvedValueOnce(true)
    const store = new CacheStoringSessionCredentialsAdapter(keyValueStore, cipher, 120)

    const preparedUpdate = await store.prepareSelectedDatabaseUpdate(17, 'session-42')
    const result = await preparedUpdate.commit({ ...credentials, database: 'reporting' })

    expect(result).toEqual({ committed: true })
    expect(keyValueStore.ttl).toHaveBeenCalledWith('auth:session:17:session-42')
    expect(keyValueStore.ttl).toHaveBeenCalledTimes(1)
    expect(keyValueStore.get).toHaveBeenCalledWith('auth:session:17:session-42')
    // La confirmación ya no recibe un TTL: el almacenamiento conserva la expiración propia de la clave.
    // Y preserva la metadata de la sesión al reemplazar las credenciales.
    const expectedNext =
      '{"credentials":{"host":"database.local","database":"reporting","user":"encrypted:analyst","password":"encrypted:secret"},"metadata":{"userAgent":"Mozilla/5.0","ip":"10.0.0.5","createdAt":"2026-01-01T00:00:00.000Z"}}'
    expect(keyValueStore.compareAndSet).toHaveBeenCalledWith('auth:session:17:session-42', sessionPayload, expectedNext)
    expect(keyValueStore.set).not.toHaveBeenCalled()
  })

  it('debería reportar conflicto sin escribir cuando la pre-imagen cambió entre la preparación y la confirmación', async () => {
    vi.mocked(keyValueStore.ttl).mockResolvedValueOnce(87)
    vi.mocked(keyValueStore.get).mockResolvedValueOnce('blob-vigente')
    vi.mocked(keyValueStore.compareAndSet).mockResolvedValueOnce(false)
    const store = new CacheStoringSessionCredentialsAdapter(keyValueStore, cipher, 120)

    const preparedUpdate = await store.prepareSelectedDatabaseUpdate(17, 'session-42')
    const result = await preparedUpdate.commit({ ...credentials, database: 'reporting' })

    expect(result).toEqual({ committed: false })
    expect(keyValueStore.compareAndSet).toHaveBeenCalledTimes(1)
    expect(keyValueStore.compareAndSet).toHaveBeenCalledWith('auth:session:17:session-42', 'blob-vigente', expect.any(String))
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
})
