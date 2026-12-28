import type { QueueMessage } from './queue-message'

/** Puerto para publicar mensajes en una cola; no conoce el transporte. */
export interface ForPublishingQueueMessages {
  publish(message: QueueMessage): Promise<void>
}

export type QueueMessageHandler = (message: QueueMessage) => Promise<void>

/** Puerto para consumir mensajes de una cola; no conoce el transporte. */
export interface ForConsumingQueueMessages {
  /** Arranca el consumo en segundo plano. */
  start(handler: QueueMessageHandler): void
  /** Detiene el consumo y espera a terminar el mensaje en curso. */
  stop(): Promise<void>
}
