import { handleErrorMiddleware } from '@platform/middlewares/handle-error.middleware'
import { sentryScopeError } from '@platform/sentry/sentryScopeError'
import { Request, Response } from 'express'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@platform/sentry/sentryScopeError', () => ({ sentryScopeError: vi.fn() }))
vi.mock('@platform/observability/infrastructure/logging/logger-instance', () => ({
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() },
}))

/** Doble mínimo de Express: sólo se observa el status y el cuerpo de la respuesta. */
function crearRespuesta(): { res: Response; status: ReturnType<typeof vi.fn>; json: ReturnType<typeof vi.fn> } {
  const json = vi.fn()
  const status = vi.fn(() => ({ json }))
  return { res: { status } as unknown as Response, status, json }
}

const req = { correlationId: 'corr-test' } as unknown as Request
const next = vi.fn()

describe('handleErrorMiddleware', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('clasifica un error no controlado como 500 enmascarado', () => {
    const error = new Error('fallo inesperado en la operación de base de datos')
    const { res, status, json } = crearRespuesta()

    handleErrorMiddleware(error, req, res, next)

    expect(status).toHaveBeenCalledWith(500)
    const body = json.mock.calls[0]?.[0] as { error: { status: number; detail: string } }
    expect(body.error.status).toBe(500)
    expect(body.error.detail).not.toContain('fallo inesperado en la operación de base de datos')
    expect(sentryScopeError).toHaveBeenCalledWith(error)
  })
})
