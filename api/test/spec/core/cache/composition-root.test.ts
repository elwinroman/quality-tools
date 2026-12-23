import { describe, expect, it, vi } from 'vitest'

function mockComposition(provider: string) {
  vi.resetModules()
  vi.doMock('@/config/enviroment', () => ({ CACHE_PROVIDER: provider }))
  vi.doMock('@platform/cache/valkey-key-value-store.adapter', () => ({
    ValkeyKeyValueStore: class {},
  }))
}

describe('composición de caché (selección por CACHE_PROVIDER)', () => {
  it('selecciona el proveedor registrado cuando existe', async () => {
    mockComposition('valkey')
    const { cacheRepository } = await import('@platform/cache/composition-root')

    expect(cacheRepository).toBeDefined()
  })

  it('lanza error cuando el proveedor no está registrado', async () => {
    mockComposition('redis')
    await expect(import('@platform/cache/composition-root')).rejects.toThrow('Proveedor de caché no implementado: redis')
  })
})
