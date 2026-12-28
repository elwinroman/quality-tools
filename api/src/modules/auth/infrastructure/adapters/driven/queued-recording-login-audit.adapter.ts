import type { ForRecordingLoginAudit } from '@auth/domain/ports/driven/for-recording-login-audit.port'
import type { LoginAudit } from '@auth/domain/schemas/login-audit'
import type { Logger } from '@platform/logging/logger.port'
import { traceOperation } from '@platform/observability/trace-operation'
import type { ForPublishingQueueMessages } from '@platform/queue/queue.port'
import { createQueueMessage } from '@platform/queue/queue-message'

export const LOGIN_AUDIT_QUEUE_KIND = 'login-audit'

/**
 * Intenta encolar la auditoría de acceso; si el encolado falla, escribe directo
 * en BD. Si el fallback también falla, el error sube al use case (best-effort).
 */
@traceOperation()
export class QueuedRecordingLoginAuditAdapter implements ForRecordingLoginAudit {
  constructor(
    private readonly queue: ForPublishingQueueMessages,
    private readonly fallback: ForRecordingLoginAudit,
    private readonly logger: Logger,
  ) {}

  async createLoginAudit(loginAudit: LoginAudit): Promise<boolean> {
    try {
      await this.queue.publish(createQueueMessage(LOGIN_AUDIT_QUEUE_KIND, loginAudit))
      return true
    } catch (error) {
      this.logger.warn('[auth] No se pudo encolar la auditoría de acceso; se registra directo en BD', {
        error: error instanceof Error ? error.message : String(error),
      })
      return this.fallback.createLoginAudit(loginAudit)
    }
  }
}
