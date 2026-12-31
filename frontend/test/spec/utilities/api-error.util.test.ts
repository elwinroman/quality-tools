import { describe, expect, it } from 'vitest'

import { getApiErrorInfo, isAuthTokenError, isDatabaseUnavailableError } from '@/utilities'

function makeHttpError(status: number, error: Record<string, unknown>) {
  return {
    isAxiosError: true,
    response: { status, data: { error } },
  }
}

describe('api-error.util', () => {
  it('extrae el error del cuerpo de una respuesta HTTP', () => {
    const error = makeHttpError(503, { reason: 'database_unavailable', title: 'Service Unavailable', detail: 'detalle' })

    expect(getApiErrorInfo(error)).toEqual({ reason: 'database_unavailable', title: 'Service Unavailable', detail: 'detalle' })
  })

  it('devuelve null cuando el error no tiene el cuerpo esperado', () => {
    expect(getApiErrorInfo(new Error('boom'))).toBeNull()
    expect(getApiErrorInfo({ response: { data: {} } })).toBeNull()
    expect(getApiErrorInfo(null)).toBeNull()
  })

  it('identifica el error de base de datos no disponible por reason', () => {
    expect(isDatabaseUnavailableError(makeHttpError(503, { reason: 'database_unavailable' }))).toBe(true)
    expect(isDatabaseUnavailableError(makeHttpError(401, { type: 'InvalidCredentialsException' }))).toBe(false)
  })

  it('identifica solo los errores de token como errores de autenticación refrescables', () => {
    expect(isAuthTokenError(makeHttpError(401, { type: 'TokenExpiredException' }))).toBe(true)
    expect(isAuthTokenError(makeHttpError(401, { type: 'UnauthorizedException' }))).toBe(true)
    expect(isAuthTokenError(makeHttpError(401, { type: 'NotProvidedTokenException' }))).toBe(true)
    expect(isAuthTokenError(makeHttpError(401, { type: 'InvalidCredentialsException' }))).toBe(false)
    expect(isAuthTokenError(makeHttpError(503, { reason: 'database_unavailable' }))).toBe(false)
  })
})
