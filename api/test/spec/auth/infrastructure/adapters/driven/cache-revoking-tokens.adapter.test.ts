import { CacheRevokingTokensAdapter } from '@auth/infrastructure/adapters/driven/cache-revoking-tokens.adapter'
import { KeyValueStore } from '@platform/cache/key-value-store.port'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

function createCacheRepository(overrides: Partial<KeyValueStore> = {}): KeyValueStore {
  return {
    set: vi.fn(async () => undefined),
    compareAndSet: vi.fn(async () => false),
    get: vi.fn(async () => null),
    delete: vi.fn(async () => undefined),
    ttl: vi.fn(async () => -2),
    keys: vi.fn(async () => []),
    ping: vi.fn(async () => 'PONG'),
    ...overrides,
  }
}

describe('CacheRevokingTokensAdapter', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('debería persistir la clave, el marcador y la vida restante compatibles a nivel de bytes a través del gateway inyectado', async () => {
    const keyValueStore = createCacheRepository()
    const store = new CacheRevokingTokensAdapter(keyValueStore)

    await store.revoke({ type: 'access_token', jti: 'access-jti', userId: 42 }, 315)

    expect(keyValueStore.set).toHaveBeenCalledWith(
      'blacklist:access-jti',
      '{"type":"access_token","jti":"access-jti","user_id":42,"createdAt":"2026-01-01T00:00:00.000Z"}',
      315,
    )
  })

  it.each([0, -1])('debería reenviar sin cambios una vida restante no positiva de %i', async expiresInSeconds => {
    const keyValueStore = createCacheRepository()
    const store = new CacheRevokingTokensAdapter(keyValueStore)

    await store.revoke({ type: 'refresh_token', jti: 'refresh-jti', userId: 42 }, expiresInSeconds)

    expect(keyValueStore.set).toHaveBeenCalledWith(
      'blacklist:refresh-jti',
      '{"type":"refresh_token","jti":"refresh-jti","user_id":42,"createdAt":"2026-01-01T00:00:00.000Z"}',
      expiresInSeconds,
    )
  })

  it.each([
    { cached: '{"legacy":"marker"}', expected: true },
    { cached: '', expected: true },
    { cached: null, expected: false },
  ])('debería interpretar $cached como revocado=$expected', async ({ cached, expected }) => {
    const keyValueStore = createCacheRepository({ get: vi.fn(async () => cached) })
    const store = new CacheRevokingTokensAdapter(keyValueStore)

    await expect(store.isRevoked('token-jti')).resolves.toBe(expected)
    expect(keyValueStore.get).toHaveBeenCalledWith('blacklist:token-jti')
  })
})
