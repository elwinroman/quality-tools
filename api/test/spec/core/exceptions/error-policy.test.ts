import { TokenExpiredException } from '@auth/application/exceptions/token-expired.exception'
import { BusinessError } from '@platform/exceptions/business-error'
import { CacheConnectionErrorException } from '@platform/exceptions/cache/cache-connection-error.exception'
import { TechnicalError } from '@platform/exceptions/technical-error'
import { logger } from '@platform/logging/logger-instance'
import { handleErrorMiddleware } from '@platform/middlewares/handle-error.middleware'
import { sentryScopeError } from '@platform/sentry/sentryScopeError'
import { SysObjectNotFoundException } from '@sysobject/domain/exceptions/sysobject-not-found.exception'
import { Request, Response } from 'express'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@platform/sentry/sentryScopeError', () => ({ sentryScopeError: vi.fn() }))
vi.mock('@platform/logging/logger-instance', () => ({
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() },
}))

/** Doble mínimo de Express: sólo se observa el status y el cuerpo de la respuesta. */
function crearRespuesta(): { res: Response; status: ReturnType<typeof vi.fn>; json: ReturnType<typeof vi.fn> } {
  const json = vi.fn()
  const status = vi.fn(() => ({ json }))
  return { res: { status } as unknown as Response, status, json }
}

const req = { correlationId: 'corr-policy' } as unknown as Request
const next = vi.fn()

/**
 * Política de errores por NATURALEZA (no por capa):
 * - BusinessError → SE EXPONE al cliente con su propio status/errorCode y se loguea como warning (o su logLevel).
 * - TechnicalError → SE ENMASCARA ante el cliente (cuerpo genérico de 500) y se loguea como error.
 */
describe('Política de errores: BusinessError vs TechnicalError', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('expone una excepción de negocio concreta con su propio status, errorCode y detail', () => {
    const error = new SysObjectNotFoundException(123)
    const { res, status, json } = crearRespuesta()

    expect(error).toBeInstanceOf(BusinessError)

    handleErrorMiddleware(error, req, res, next)

    expect(status).toHaveBeenCalledWith(404)
    const body = json.mock.calls[0]?.[0] as {
      error: { type: string; status: number; errorCode: number; title: string; detail: string }
    }
    expect(body.error.type).toBe('SysObjectNotFoundException')
    expect(body.error.status).toBe(404)
    expect(body.error.errorCode).toBe(3000)
    expect(body.error.title).toBe('Objeto no encontrado')
    expect(body.error.detail).toBe('No se ha encontrado el objeto sql: 123.')
    expect(sentryScopeError).not.toHaveBeenCalled()
    expect(vi.mocked(logger.warn)).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ err: error, 'http.response.status_code': 404 }),
    )
  })

  it('respeta el logLevel propio de una excepción de negocio en lugar del warning por defecto', () => {
    const error = new TokenExpiredException('refresh token')
    const { res } = crearRespuesta()

    handleErrorMiddleware(error, req, res, next)

    expect(vi.mocked(logger.info)).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ err: error, 'http.response.status_code': 401 }),
    )
    expect(vi.mocked(logger.warn)).not.toHaveBeenCalled()
    expect(vi.mocked(logger.error)).not.toHaveBeenCalled()
  })

  it('enmascara una excepción técnica concreta con un cuerpo genérico de 500 sin filtrar su detail', () => {
    const error = new CacheConnectionErrorException('timeout')
    const { res, status, json } = crearRespuesta()

    expect(error).toBeInstanceOf(TechnicalError)

    handleErrorMiddleware(error, req, res, next)

    expect(status).toHaveBeenCalledWith(500)
    const body = json.mock.calls[0]?.[0] as {
      error: { type: string; status: number; errorCode: number; detail: string }
    }
    expect(body.error.type).toBe('InternalServerErrorException')
    expect(body.error.status).toBe(500)
    expect(body.error.errorCode).toBe(1003)
    expect(body.error.detail).toBe('No pudimos completar la operación. Por favor, contacta con el administrador.')
    expect(JSON.stringify(body)).not.toContain('Valkey')
    expect(vi.mocked(logger.error)).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ err: error, 'http.response.status_code': 500 }),
    )
    expect(sentryScopeError).toHaveBeenCalledWith(error)
  })
})
