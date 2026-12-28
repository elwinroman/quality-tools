import { logger } from '@platform/logging/logger-instance'

import type { ForConsumingQueueMessages, ForPublishingQueueMessages } from './queue.port'
import { ValkeyQueueConsumerAdapter, ValkeyQueuePublisherAdapter } from './valkey-queue.adapter'
import { createValkeyQueueClient } from './valkey-queue-client'

const AUDIT_QUEUE_KEY = 'audit:queue'

/** Único punto de selección del backend de colas. Los consumidores dependen de los puertos. */
export const auditQueuePublisher: ForPublishingQueueMessages = new ValkeyQueuePublisherAdapter(
  createValkeyQueueClient('publisher'),
  AUDIT_QUEUE_KEY,
)

export const auditQueueConsumer: ForConsumingQueueMessages = new ValkeyQueueConsumerAdapter(
  createValkeyQueueClient('consumer'),
  AUDIT_QUEUE_KEY,
  logger,
)
