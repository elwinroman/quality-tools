import { ValkeyKeyValueStore } from '@platform/cache/valkey-key-value-store.adapter'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// El cliente real de ioredis importa `@/config/enviroment` (que puede llamar a process.exit(1))
// y abre una conexión de red. Se reemplaza para fijar el contrato de comandos del repositorio:
// comando, argumentos y posición de la opción EX.
const { client } = vi.hoisted(() => ({
  client: {
    set: vi.fn(),
    eval: vi.fn(),
    get: vi.fn(),
    del: vi.fn(),
    ttl: vi.fn(),
    keys: vi.fn(),
    hset: vi.fn(),
    expire: vi.fn(),
    hgetall: vi.fn(),
    ping: vi.fn(),
  },
}))

vi.mock('@platform/cache/valkey-client', () => ({ valkeyClient: client }))

describe('ValkeyKeyValueStore', () => {
  const repository = new ValkeyKeyValueStore()

  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('set', () => {
    it('debería enviar el valor y el TTL con la opción EX en el orden que espera el cliente', async () => {
      await repository.set('session:1', 'valor', 900)

      expect(client.set).toHaveBeenCalledTimes(1)
      expect(client.set).toHaveBeenCalledWith('session:1', 'valor', 'EX', 900)
    })

    it('debería usar el TTL por defecto de 3600 cuando no se indica', async () => {
      await repository.set('session:1', 'valor')

      expect(client.set).toHaveBeenCalledTimes(1)
      expect(client.set).toHaveBeenCalledWith('session:1', 'valor', 'EX', 3600)
    })
  })

  describe('compareAndSet', () => {
    it('debería invocar el script Lua con la clave, la pre-imagen y el valor, conservar el TTL y devolver true en coincidencia', async () => {
      client.eval.mockResolvedValueOnce(1)

      await expect(repository.compareAndSet('session:1', 'pre-imagen', 'nuevo-valor')).resolves.toBe(true)

      expect(client.eval).toHaveBeenCalledTimes(1)
      const [script, numKeys, key, expected, value] = client.eval.mock.calls[0] as [string, number, string, string, string]
      expect(script).toContain("redis.call('GET', KEYS[1])")
      // El reemplazo debe conservar la expiración propia de la clave, no fijar una nueva.
      expect(script).toContain("redis.call('SET', KEYS[1], ARGV[2], 'KEEPTTL')")
      expect(script).not.toContain("'EX'")
      expect([numKeys, key, expected, value]).toEqual([1, 'session:1', 'pre-imagen', 'nuevo-valor'])
      expect(client.set).not.toHaveBeenCalled()
    })

    it('debería devolver false cuando el script no encuentra coincidencia o la clave no existe', async () => {
      client.eval.mockResolvedValueOnce(0)

      await expect(repository.compareAndSet('session:1', 'desactualizada', 'nuevo-valor')).resolves.toBe(false)
      expect(client.eval).toHaveBeenCalledTimes(1)
    })
  })

  describe('get', () => {
    it('debería devolver el valor entregado por el cliente', async () => {
      client.get.mockResolvedValueOnce('valor')

      await expect(repository.get('session:1')).resolves.toBe('valor')
      expect(client.get).toHaveBeenCalledTimes(1)
      expect(client.get).toHaveBeenCalledWith('session:1')
    })

    it('debería devolver null cuando la clave no existe', async () => {
      client.get.mockResolvedValueOnce(null)

      await expect(repository.get('ausente')).resolves.toBeNull()
    })
  })

  describe('delete', () => {
    it('debería eliminar la clave con el comando DEL', async () => {
      await repository.delete('session:1')

      expect(client.del).toHaveBeenCalledTimes(1)
      expect(client.del).toHaveBeenCalledWith('session:1')
    })
  })

  describe('ttl', () => {
    it('debería devolver el TTL restante entregado por el cliente', async () => {
      client.ttl.mockResolvedValueOnce(87)

      await expect(repository.ttl('session:1')).resolves.toBe(87)
      expect(client.ttl).toHaveBeenCalledTimes(1)
      expect(client.ttl).toHaveBeenCalledWith('session:1')
    })
  })

  describe('keys', () => {
    it('debería devolver las claves que coinciden con el patrón', async () => {
      client.keys.mockResolvedValueOnce(['prefijo:a', 'prefijo:b'])

      await expect(repository.keys('prefijo:*')).resolves.toEqual(['prefijo:a', 'prefijo:b'])
      expect(client.keys).toHaveBeenCalledTimes(1)
      expect(client.keys).toHaveBeenCalledWith('prefijo:*')
    })
  })

  describe('hset', () => {
    it('debería asignar el campo y aplicar el TTL con expiración', async () => {
      await repository.hset('auth:sessions:1', 'session-1', 'valor', 900)

      expect(client.hset).toHaveBeenCalledTimes(1)
      expect(client.hset).toHaveBeenCalledWith('auth:sessions:1', 'session-1', 'valor')
      expect(client.expire).toHaveBeenCalledTimes(1)
      expect(client.expire).toHaveBeenCalledWith('auth:sessions:1', 900)
    })

    it('debería usar el TTL por defecto de 3600 cuando no se indica', async () => {
      await repository.hset('auth:sessions:1', 'session-1', 'valor')

      expect(client.expire).toHaveBeenCalledWith('auth:sessions:1', 3600)
    })
  })

  describe('hgetall', () => {
    it('debería devolver los campos del hash entregados por el cliente', async () => {
      client.hgetall.mockResolvedValueOnce({ 'session-1': 'valor' })

      await expect(repository.hgetall('auth:sessions:1')).resolves.toEqual({ 'session-1': 'valor' })
      expect(client.hgetall).toHaveBeenCalledWith('auth:sessions:1')
    })
  })

  describe('ping', () => {
    it('debería devolver la respuesta del cliente', async () => {
      client.ping.mockResolvedValueOnce('PONG')

      await expect(repository.ping()).resolves.toBe('PONG')
      expect(client.ping).toHaveBeenCalledTimes(1)
    })
  })
})
