import { logger } from '@platform/logging/logger-instance'
import Redis from 'ioredis'

import { CACHE_HOST, CACHE_PASSWORD, CACHE_PORT } from '@/config/enviroment'

const MAX_LOG_ATTEMPTS = 5

/**
 * Conexión dedicada de Valkey para la cola. No comparte la conexión de
 * caché/sesión (`valkeyClient`) porque el consumidor usa `BRPOP` bloqueante.
 *
 * - `publisher`: falla rápido si Valkey no está disponible para caer al fallback en BD.
 * - `consumer`: permite cola offline y reintentos largos mientras espera mensajes.
 */
export function createValkeyQueueClient(role: 'publisher' | 'consumer'): Redis {
  const client = new Redis({
    host: CACHE_HOST,
    port: CACHE_PORT,
    password: CACHE_PASSWORD,
    enableOfflineQueue: role === 'consumer',
    maxRetriesPerRequest: role === 'consumer' ? null : 1,
    retryStrategy(times) {
      if (times <= MAX_LOG_ATTEMPTS) {
        logger.warn(`[queue] Reintentando conexión a Valkey (${role}, intento #${times})`)
      }
      return Math.min(times * 200, 2000)
    },
  })

  client.on('error', (err: Error) => {
    logger.debug(`[queue] Error de conexión a Valkey (${role})`, { err: err.message })
  })

  return client
}
