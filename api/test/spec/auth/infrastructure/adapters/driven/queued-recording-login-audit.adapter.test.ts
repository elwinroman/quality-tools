import type { ForRecordingLoginAudit } from '@auth/domain/ports/driven/for-recording-login-audit.port'
import type { LoginAudit } from '@auth/domain/schemas/login-audit'
import {
  LOGIN_AUDIT_QUEUE_KIND,
  QueuedRecordingLoginAuditAdapter,
} from '@auth/infrastructure/adapters/driven/queued-recording-login-audit.adapter'
import type { Logger } from '@platform/logging/logger.port'
import type { ForPublishingQueueMessages } from '@platform/queue/queue.port'
import { describe, expect, it, vi } from 'vitest'

const loginAudit: LoginAudit = {
  idUser: 42,
  database: 'QualityTools',
  accessedAt: new Date('2026-01-01T00:00:00.000Z'),
  sessionId: 'session-1',
  userAgent: 'Mozilla/5.0',
  ip: '10.0.0.5',
}

function createLogger(): Logger {
  return { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn(), fatal: vi.fn() }
}

describe('QueuedRecordingLoginAuditAdapter', () => {
  it('debería encolar la auditoría y devolver true cuando la cola responde', async () => {
    const publish = vi.fn(async () => undefined)
    const queue: ForPublishingQueueMessages = { publish }
    const fallback: ForRecordingLoginAudit = { createLoginAudit: vi.fn(async () => true) }
    const adapter = new QueuedRecordingLoginAuditAdapter(queue, fallback, createLogger())

    await expect(adapter.createLoginAudit(loginAudit)).resolves.toBe(true)

    expect(publish).toHaveBeenCalledTimes(1)
    expect(publish).toHaveBeenCalledWith(expect.objectContaining({ kind: LOGIN_AUDIT_QUEUE_KIND, payload: loginAudit }))
    expect(fallback.createLoginAudit).not.toHaveBeenCalled()
  })

  it('debería insertar directo en BD si la cola falla', async () => {
    const queue: ForPublishingQueueMessages = {
      publish: vi.fn(async () => {
        throw new Error('valkey down')
      }),
    }
    const fallback: ForRecordingLoginAudit = { createLoginAudit: vi.fn(async () => true) }
    const logger = createLogger()
    const adapter = new QueuedRecordingLoginAuditAdapter(queue, fallback, logger)

    await expect(adapter.createLoginAudit(loginAudit)).resolves.toBe(true)

    expect(fallback.createLoginAudit).toHaveBeenCalledWith(loginAudit)
    expect(logger.warn).toHaveBeenCalledWith(
      '[auth] No se pudo encolar la auditoría de acceso; se registra directo en BD',
      expect.objectContaining({ error: 'valkey down' }),
    )
  })

  it('debería propagar el fallo del fallback para que el use case aplique best-effort', async () => {
    const queue: ForPublishingQueueMessages = {
      publish: vi.fn(async () => {
        throw new Error('valkey down')
      }),
    }
    const fallback: ForRecordingLoginAudit = {
      createLoginAudit: vi.fn(async () => {
        throw new Error('db down')
      }),
    }
    const adapter = new QueuedRecordingLoginAuditAdapter(queue, fallback, createLogger())

    await expect(adapter.createLoginAudit(loginAudit)).rejects.toThrow('db down')
  })
})
