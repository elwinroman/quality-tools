import type { Logger } from '@platform/logging/logger.port'
import { traceOperation } from '@platform/observability/trace-operation'
import type { Redis } from 'ioredis'

import type { ForConsumingQueueMessages, ForPublishingQueueMessages, QueueMessageHandler } from './queue.port'
import { parseQueueMessage, type QueueMessage } from './queue-message'

const BRPOP_TIMEOUT_SECONDS = 5
const RECONNECT_DELAY_MS = 1000

function delay(ms: number): Promise<void> {
  return new Promise(resolve => {
    setTimeout(resolve, ms)
  })
}

/** Adaptador Valkey (lista) del puerto de publicación: `LPUSH`. */
@traceOperation()
export class ValkeyQueuePublisherAdapter implements ForPublishingQueueMessages {
  constructor(
    private readonly client: Redis,
    private readonly queueKey: string,
  ) {}

  async publish(message: QueueMessage): Promise<void> {
    await this.client.lpush(this.queueKey, JSON.stringify(message))
  }
}

/** Adaptador Valkey (lista) del puerto de consumo: `BRPOP` secuencial. */
@traceOperation({ exclude: ['loop'] })
export class ValkeyQueueConsumerAdapter implements ForConsumingQueueMessages {
  private stopping = false
  private loopPromise: Promise<void> | null = null

  constructor(
    private readonly client: Redis,
    private readonly queueKey: string,
    private readonly logger: Logger,
  ) {}

  start(handler: QueueMessageHandler): void {
    if (this.loopPromise) return

    this.stopping = false
    this.loopPromise = this.loop(handler)
  }

  async stop(): Promise<void> {
    this.stopping = true
    // Cierra la conexión para interrumpir el BRPOP bloqueante.
    this.client.disconnect()
    await this.loopPromise
    this.loopPromise = null
  }

  private async loop(handler: QueueMessageHandler): Promise<void> {
    while (!this.stopping) {
      let entry: [string, string] | null

      try {
        entry = await this.client.brpop(this.queueKey, BRPOP_TIMEOUT_SECONDS)
      } catch (error) {
        if (this.stopping) break
        this.logger.warn('[queue] Error leyendo de la cola; reintentando', {
          error: error instanceof Error ? error.message : String(error),
        })
        await delay(RECONNECT_DELAY_MS)
        continue
      }

      if (!entry) continue

      const message = parseQueueMessage(entry[1])
      if (!message) {
        this.logger.warn('[queue] Mensaje inválido descartado', { raw: entry[1] })
        continue
      }

      try {
        await handler(message)
      } catch (error) {
        // Best-effort: se registra y se descarta para no bloquear la cola.
        this.logger.error('[queue] Error procesando mensaje de cola; se descarta', {
          kind: message.kind,
          messageId: message.id,
          error: error instanceof Error ? error.message : String(error),
        })
      }
    }
  }
}
