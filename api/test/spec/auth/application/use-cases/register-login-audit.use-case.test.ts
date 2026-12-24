import { RegisterLoginAuditUseCase } from '@auth/application/use-cases/register-login-audit.use-case'
import { ForRecordingLoginAudit } from '@auth/domain/ports/driven/for-recording-login-audit.port'
import { LoginAudit } from '@auth/domain/schemas/login-audit'
import { Logger } from '@platform/logging/logger.port'
import { describe, expect, it, vi } from 'vitest'

const loginAudit: LoginAudit = {
  idUser: 42,
  database: 'QualityTools',
  accessedAt: new Date('2026-01-01T00:00:00.000Z'),
  sessionId: 'session-1',
  userAgent: 'Mozilla/5.0',
  ip: '10.0.0.5',
}

function createLogger() {
  const errorCalls: Array<{ message: string; context?: Record<string, unknown> }> = []
  const logger: Logger = {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: (message, context) => {
      errorCalls.push({ message, context })
    },
    fatal: vi.fn(),
  }
  return { logger, errorCalls }
}

describe('RegisterLoginAuditUseCase (best-effort)', () => {
  it('no lanza y registra error cuando la persistencia devuelve false', async () => {
    const port: ForRecordingLoginAudit = { createLoginAudit: vi.fn(async () => false) }
    const { logger, errorCalls } = createLogger()
    const useCase = new RegisterLoginAuditUseCase(port, logger)

    await expect(useCase.execute(loginAudit)).resolves.toBeUndefined()

    expect(errorCalls).toEqual([
      {
        message: '[auth] No se pudo registrar la auditoría de acceso',
        context: { actionDetails: { loginAudit } },
      },
    ])
  })

  it('no propaga errores del repositorio y los registra', async () => {
    const port: ForRecordingLoginAudit = {
      createLoginAudit: vi.fn(async () => {
        throw new Error('connection lost')
      }),
    }
    const { logger, errorCalls } = createLogger()
    const useCase = new RegisterLoginAuditUseCase(port, logger)

    await expect(useCase.execute(loginAudit)).resolves.toBeUndefined()

    expect(errorCalls).toEqual([
      {
        message: '[auth] Error al registrar la auditoría de acceso',
        context: { actionDetails: { loginAudit }, error: 'connection lost' },
      },
    ])
  })

  it('no registra error cuando la persistencia es exitosa', async () => {
    const port: ForRecordingLoginAudit = { createLoginAudit: vi.fn(async () => true) }
    const { logger, errorCalls } = createLogger()
    const useCase = new RegisterLoginAuditUseCase(port, logger)

    await expect(useCase.execute(loginAudit)).resolves.toBeUndefined()

    expect(errorCalls).toHaveLength(0)
  })
})
