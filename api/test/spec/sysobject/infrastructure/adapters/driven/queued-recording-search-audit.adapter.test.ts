import type { Logger } from '@platform/logging/logger.port'
import type { ForPublishingQueueMessages } from '@platform/queue/queue.port'
import { TIPO_ACCION } from '@sysobject/application/constants/action-type.constant'
import type { ForRecordingSearchAudit } from '@sysobject/domain/ports/driven/for-recording-search-audit.port'
import type { SearchAudit } from '@sysobject/domain/schemas/search-audit'
import { TypeSysObjectEnum } from '@sysobject/domain/schemas/sysobject'
import {
  QueuedRecordingSearchAuditAdapter,
  SEARCH_AUDIT_QUEUE_KIND,
} from '@sysobject/infrastructure/adapters/driven/queued-recording-search-audit.adapter'
import { describe, expect, it, vi } from 'vitest'

const searchAudit: SearchAudit = {
  idUser: 42,
  actionType: TIPO_ACCION.BusquedaRegular,
  database: 'QualityTools',
  schema: 'dbo',
  search: 'vw_orders',
  type: TypeSysObjectEnum.VIEW,
  isProduction: false,
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  sessionId: 'session-1',
  userAgent: 'Mozilla/5.0',
  ip: '10.0.0.5',
}

function createLogger(): Logger {
  return { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn(), fatal: vi.fn() }
}

describe('QueuedRecordingSearchAuditAdapter', () => {
  it('debería encolar la auditoría y devolver true cuando la cola responde', async () => {
    const publish = vi.fn(async () => undefined)
    const queue: ForPublishingQueueMessages = { publish }
    const fallback: ForRecordingSearchAudit = { createSearchAudit: vi.fn(async () => true) }
    const adapter = new QueuedRecordingSearchAuditAdapter(queue, fallback, createLogger())

    await expect(adapter.createSearchAudit(searchAudit)).resolves.toBe(true)

    expect(publish).toHaveBeenCalledWith(expect.objectContaining({ kind: SEARCH_AUDIT_QUEUE_KIND, payload: searchAudit }))
    expect(fallback.createSearchAudit).not.toHaveBeenCalled()
  })

  it('debería insertar directo en BD si la cola falla', async () => {
    const queue: ForPublishingQueueMessages = {
      publish: vi.fn(async () => {
        throw new Error('valkey down')
      }),
    }
    const fallback: ForRecordingSearchAudit = { createSearchAudit: vi.fn(async () => true) }
    const logger = createLogger()
    const adapter = new QueuedRecordingSearchAuditAdapter(queue, fallback, logger)

    await expect(adapter.createSearchAudit(searchAudit)).resolves.toBe(true)

    expect(fallback.createSearchAudit).toHaveBeenCalledWith(searchAudit)
    expect(logger.warn).toHaveBeenCalledWith(
      '[sysobject] No se pudo encolar la auditoría de búsqueda; se registra directo en BD',
      expect.objectContaining({ error: 'valkey down' }),
    )
  })
})
