import type { LoginAudit } from '@auth/domain/schemas/login-audit'
import { MssqlRecordingLoginAuditAdapter } from '@auth/infrastructure/adapters/driven/mssql-recording-login-audit.adapter'
import { LOGIN_AUDIT_QUEUE_KIND } from '@auth/infrastructure/adapters/driven/queued-recording-login-audit.adapter'
import { logger } from '@platform/logging/logger-instance'
import { auditQueueConsumer } from '@platform/queue/composition-root'
import type { QueueMessage } from '@platform/queue/queue-message'
import { mssqlCommandGateway } from '@platform/store/composition-root'
import type { SearchAudit } from '@sysobject/domain/schemas/search-audit'
import { MssqlRecordingSearchAuditAdapter } from '@sysobject/infrastructure/adapters/driven/mssql-recording-search-audit.adapter'
import { SEARCH_AUDIT_QUEUE_KIND } from '@sysobject/infrastructure/adapters/driven/queued-recording-search-audit.adapter'

const recordingLoginAudit = new MssqlRecordingLoginAuditAdapter(mssqlCommandGateway)
const recordingSearchAudit = new MssqlRecordingSearchAuditAdapter(mssqlCommandGateway)

function toDate(value: Date | string): Date {
  return value instanceof Date ? value : new Date(value)
}

async function handleAuditMessage(message: QueueMessage): Promise<void> {
  switch (message.kind) {
    case LOGIN_AUDIT_QUEUE_KIND: {
      const audit = message.payload as LoginAudit
      const created = await recordingLoginAudit.createLoginAudit({ ...audit, accessedAt: toDate(audit.accessedAt) })
      if (!created) throw new Error('No se pudo insertar la auditoría de acceso en BD')
      return
    }

    case SEARCH_AUDIT_QUEUE_KIND: {
      const audit = message.payload as SearchAudit
      const created = await recordingSearchAudit.createSearchAudit({ ...audit, createdAt: toDate(audit.createdAt) })
      if (!created) throw new Error('No se pudo insertar la auditoría de búsqueda en BD')
      return
    }

    default:
      logger.warn('[queue] Tipo de mensaje de auditoría desconocido', { kind: message.kind })
  }
}

export function startAuditQueueConsumer(): void {
  auditQueueConsumer.start(handleAuditMessage)
}

export async function stopAuditQueueConsumer(): Promise<void> {
  await auditQueueConsumer.stop()
}
