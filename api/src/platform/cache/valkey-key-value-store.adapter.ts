import { KeyValueStore } from './key-value-store.port'
import { valkeyClient } from './valkey-client'

/**
 * Reemplazo condicional atomico: GET -> comparar contra `ARGV[1]` -> SET con KEEPTTL.
 *
 * La comparacion es byte a byte sobre el valor crudo (no sobre un campo del
 * JSON), porque el blob de credenciales se re-cifra con sal e IV aleatorios y
 * volver a serializar las mismas credenciales produce un valor distinto.
 * El reemplazo conserva la expiracion propia de la clave en lugar de recibir un
 * TTL calculado: asi el vencimiento queda exacto y no depende del tiempo que
 * consuman las llamadas previas. Una clave inexistente o expirada hace que la
 * comparacion falle y devuelve 0.
 */
const COMPARE_AND_SET_SCRIPT = `
  local current = redis.call('GET', KEYS[1])
  if current == ARGV[1] then
    redis.call('SET', KEYS[1], ARGV[2], 'KEEPTTL')
    return 1
  end
  return 0
`

/**
 * Adapter Valkey del puerto `KeyValueStore` (alternativa a Redis).
 */
export class ValkeyKeyValueStore implements KeyValueStore {
  async set(key: string, value: string, ttl = 3600): Promise<void> {
    await valkeyClient.set(key, value, 'EX', ttl)
  }

  async compareAndSet(key: string, expected: string, value: string): Promise<boolean> {
    const result = await valkeyClient.eval(COMPARE_AND_SET_SCRIPT, 1, key, expected, value)

    return result === 1
  }

  async get(key: string): Promise<string | null> {
    return await valkeyClient.get(key)
  }

  async delete(key: string): Promise<void> {
    await valkeyClient.del(key)
  }

  async ttl(key: string): Promise<number> {
    return await valkeyClient.ttl(key)
  }

  async keys(pattern: string): Promise<string[]> {
    return await valkeyClient.keys(pattern)
  }

  async hset(key: string, field: string, value: string, ttl = 3600): Promise<void> {
    await valkeyClient.hset(key, field, value)
    await valkeyClient.expire(key, ttl)
  }

  async hgetall(key: string): Promise<Record<string, string>> {
    return await valkeyClient.hgetall(key)
  }

  async ping(): Promise<string> {
    return await valkeyClient.ping()
  }
}
