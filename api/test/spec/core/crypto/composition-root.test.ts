import { describe, expect, it, vi } from 'vitest'

function mockComposition(env: string) {
  vi.doMock('@/config/enviroment', () => ({ NODE_ENV: env, OTEL_SERVICE_NAME: 'quality-tools-api' }))
  vi.doMock('@/constants/commons', () => ({ MODE: { development: 'development' } }))
  vi.doMock('@platform/crypto/plain-credential-cipher', () => ({
    PlainCredentialCipher: class {
      encrypt(value: string) {
        return `plain:${value}`
      }
      decrypt(value: string) {
        return `plain:${value}`
      }
    },
  }))
  vi.doMock('@platform/crypto/cryptocode', () => ({
    cryptocode: {
      encrypt(value: string) {
        return `encrypted:${value}`
      },
      decrypt(value: string) {
        return `decrypted:${value}`
      },
    },
  }))
}

describe('composición de credenciales (selección por NODE_ENV)', () => {
  it('selecciona texto plano en desarrollo', async () => {
    vi.resetModules()
    mockComposition('development')
    const { credentialCipher } = await import('@platform/crypto/composition-root')

    expect(credentialCipher.encrypt('credential')).toBe('plain:credential')
    expect(credentialCipher.decrypt('credential')).toBe('plain:credential')
  })

  it('selecciona cryptocode fuera de desarrollo', async () => {
    vi.resetModules()
    mockComposition('production')
    const { credentialCipher } = await import('@platform/crypto/composition-root')

    expect(credentialCipher.encrypt('credential')).toBe('encrypted:credential')
    expect(credentialCipher.decrypt('credential')).toBe('decrypted:credential')
  })
})
