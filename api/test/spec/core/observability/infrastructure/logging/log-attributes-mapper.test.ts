import { buildLogContext, flattenLogAttributes } from '@platform/logging/log-attributes.mapper'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { getRequestContext } = vi.hoisted(() => ({ getRequestContext: vi.fn() }))

vi.mock('@platform/context', () => ({ getRequestContext }))

describe('flattenLogAttributes', () => {
  it('debería aplastar objetos anidados y omitir los valores undefined', () => {
    expect(flattenLogAttributes({ user: { id: 7, role: 'analista' }, missing: undefined })).toEqual({
      'user.id': 7,
      'user.role': 'analista',
    })
  })

  it('debería serializar los arreglos como JSON', () => {
    expect(flattenLogAttributes({ roles: ['admin', 'auditor'] })).toEqual({ roles: '["admin","auditor"]' })
  })

  it('debería convertir las fechas a ISO', () => {
    expect(flattenLogAttributes({ checkedAt: new Date('2026-01-15T10:00:00.000Z') })).toEqual({
      checkedAt: '2026-01-15T10:00:00.000Z',
    })
  })

  it('debería exponer exception.type, exception.message y exception.stacktrace de un Error', () => {
    const error = new Error('fallo de negocio')

    expect(flattenLogAttributes({ err: error })).toEqual({
      'exception.type': 'Error',
      'exception.message': 'fallo de negocio',
      'exception.stacktrace': error.stack,
    })
  })

  it('debería omitir exception.stacktrace cuando el Error no lo tiene', () => {
    const error = new Error('sin stack')
    error.stack = undefined

    expect(flattenLogAttributes({ err: error })).toEqual({ 'exception.type': 'Error', 'exception.message': 'sin stack' })
  })

  it('debería conservar los primitivos y convertir el resto a texto', () => {
    expect(flattenLogAttributes({ text: 'a', count: 2, ok: true, empty: null })).toEqual({
      text: 'a',
      count: 2,
      ok: true,
      empty: 'null',
    })
  })
})

describe('buildLogContext', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    getRequestContext.mockReturnValue(undefined)
  })

  it('debería devolver el contexto explícito cuando no hay contexto de request', () => {
    expect(buildLogContext({ action: 'save' })).toEqual({ action: 'save' })
  })

  it('debería combinar el contexto de la request mapeado y excluir request, identity y store', () => {
    getRequestContext.mockReturnValue({
      correlationId: 'correlation-1',
      auth: { status: 'authenticated' },
      request: { encabezado: 'no debería propagarse' },
      identity: { userId: 7, sessionId: 'session-1' },
      store: { credentials: { host: 'h', database: 'd', user: 'u', password: 'secreto' }, origin: 'user' },
    })

    expect(flattenLogAttributes(buildLogContext({ action: 'save' }))).toEqual({
      'app.correlation_id': 'correlation-1',
      'app.auth.status': 'authenticated',
      action: 'save',
    })
  })

  it('debería mapear source, usuario y sesión a atributos semánticos y app.*', () => {
    getRequestContext.mockReturnValue({
      correlationId: 'correlation-1',
      source: { method: 'GET', url: '/api/v1/sysobject?q=abc', userAgent: 'jest', ip: '127.0.0.1' },
      auth: { status: 'failed', reason: 'expired_token' },
      user: { userId: 7, username: 'analista', role: 'admin' },
      session: { id: 'session-1', jti: 'jti-1', type: 'access_token', expirationCountdown: 300 },
      request: {},
      identity: { userId: 7, sessionId: 'session-1' },
      store: { credentials: { host: 'h', database: 'd', user: 'u', password: 'secreto' }, origin: 'user' },
    })

    expect(flattenLogAttributes(buildLogContext())).toEqual({
      'app.correlation_id': 'correlation-1',
      'http.request.method': 'GET',
      'url.path': '/api/v1/sysobject',
      'url.query': 'q=abc',
      'user_agent.original': 'jest',
      'client.address': '127.0.0.1',
      'app.auth.status': 'failed',
      'app.auth.reason': 'expired_token',
      'app.user.id': 7,
      'app.user.name': 'analista',
      'app.user.role': 'admin',
      'app.session.id': 'session-1',
      'app.session.jti': 'jti-1',
      'app.session.type': 'access_token',
      'app.session.expiration_seconds': 300,
    })
  })

  it('debería priorizar el contexto explícito sobre el de la request', () => {
    getRequestContext.mockReturnValue({ correlationId: 'correlation-1', auth: { status: 'anonymous' } })

    expect(flattenLogAttributes(buildLogContext({ 'app.correlation_id': 'correlation-2' }))).toEqual({
      'app.auth.status': 'anonymous',
      'app.correlation_id': 'correlation-2',
    })
  })
})
