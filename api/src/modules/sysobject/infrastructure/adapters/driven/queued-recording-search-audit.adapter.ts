import type { Logger } from '@platform/logging/logger.port'
import { traceOperation } from '@platform/observability/trace-operation'
import type { ForPublishingQueueMessages } from '@platform/queue/queue.port'
import { createQueueMessage } from '@platform/queue/queue-message'
import type { ForRecordingSearchAudit } from '@sysobject/domain/ports/driven/for-recording-search-audit.port'
import type { SearchAudit } from '@sysobject/domain/schemas/search-audit'

export const SEARCH_AUDIT_QUEUE_KIND = 'search-audit'

/**
 * Intenta encolar la auditoría de búsqueda; si el encolado falla, escribe directo
 * en BD. Si el fallback también falla, el error sube al use case (best-effort).
 */
@traceOperation()
export class QueuedRecordingSearchAuditAdapter implements ForRecordingSearchAudit {
  constructor(
    private readonly queue: ForPublishingQueueMessages,
    private readonly fallback: ForRecordingSearchAudit,
    private readonly logger: Logger,
  ) {}

  async createSearchAudit(searchAudit: SearchAudit): Promise<boolean> {
    try {
      await this.queue.publish(createQueueMessage(SEARCH_AUDIT_QUEUE_KIND, searchAudit))
      return true
    } catch (error) {
      this.logger.warn('[sysobject] No se pudo encolar la auditoría de búsqueda; se registra directo en BD', {
        error: error instanceof Error ? error.message : String(error),
      })
      return this.fallback.createSearchAudit(searchAudit)
    }
  }
}
