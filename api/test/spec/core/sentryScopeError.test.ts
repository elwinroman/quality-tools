import { LoggerRequestContext, requestLogContextStorage } from '@platform/observability/infrastructure/context/request-log-context.storage'
import {
  SENTRY_DATABASE_OPERATION_CONTEXT,
  SENTRY_STATEMENT_MAX_LENGTH,
  SENTRY_STATEMENT_TRUNCATION_MARKER,
  sentryScopeError,
} from '@platform/sentry/sentryScopeError'
import { annotateDatabaseError } from '@platform/store/schemas/database-error'
import sql from 'mssql'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { sentryControl } = vi.hoisted(() => ({
  sentryControl: {
    captureException: vi.fn(),
    withScope: vi.fn(),
    setContext: vi.fn(),
  },
}))

vi.mock('@sentry/node', () => {
  const scope = {
    addEventProcessor: vi.fn(),
    setTag: vi.fn(),
    setTransactionName: vi.fn(),
    setUser: vi.fn(),
    setContext: sentryControl.setContext,
    setExtra: vi.fn(),
  }

  return {
    withScope: (callback: (scope: unknown) => void) => {
      sentryControl.withScope()
      callback(scope)
    },
    captureException: sentryControl.captureException,
  }
})

vi.mock('@/config/enviroment', () => ({ SENTRY_REPORTING_ENABLED: true }))

/** Contexto mínimo de request con los campos que lee `sentryScopeError`. */
function crearContextoDeRequest(): LoggerRequestContext {
  return {
    correlationId: 'test-correlation',
    source: { method: 'GET', url: '/list-databases', userAgent: 'vitest', ip: '127.0.0.1' },
    auth: { status: 'authenticated' },
    request: { headers: {} } as unknown as LoggerRequestContext['request'],
  }
}

describe('sentryScopeError', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('reporta la misma instancia cruda, sin proxy', () => {
    const error = new sql.RequestError('fallo de base de datos', 'EREQUEST')
    annotateDatabaseError(error, 'query', 'SELECT name FROM sys.databases')
    const contexto = crearContextoDeRequest()

    requestLogContextStorage.run(contexto, () => sentryScopeError(error))

    expect(sentryControl.captureException).toHaveBeenCalledWith(error)
  })

  it('reporta el error crudo aunque no haya anotación de base de datos', () => {
    const error = new sql.ConnectionError('conexión cerrada', 'ECONNCLOSED')
    const contexto = crearContextoDeRequest()

    requestLogContextStorage.run(contexto, () => sentryScopeError(error))

    expect(sentryControl.captureException).toHaveBeenCalledWith(error)
  })

  it('adjunta el statement anotado como contexto, truncado y marcado', () => {
    const statementLargo = `SELECT '${'x'.repeat(SENTRY_STATEMENT_MAX_LENGTH + 200)}'`
    const error = new sql.RequestError('fallo de base de datos', 'EREQUEST')
    annotateDatabaseError(error, 'query', statementLargo)
    const contexto = crearContextoDeRequest()

    requestLogContextStorage.run(contexto, () => sentryScopeError(error))

    const llamada = sentryControl.setContext.mock.calls.find(([nombre]) => nombre === SENTRY_DATABASE_OPERATION_CONTEXT)
    expect(llamada).toBeDefined()

    const payload = llamada?.[1] as { operation: string; statement: string }
    expect(payload.operation).toBe('query')
    expect(payload.statement).toContain(SENTRY_STATEMENT_TRUNCATION_MARKER)
    expect(payload.statement.length).toBe(SENTRY_STATEMENT_MAX_LENGTH + SENTRY_STATEMENT_TRUNCATION_MARKER.length)

    // el statement nunca viaja en el mensaje del error
    expect(error.message).toBe('fallo de base de datos')
  })

  it('envía un statement corto sin marca de truncado', () => {
    const error = new sql.RequestError('fallo de base de datos', 'EREQUEST')
    annotateDatabaseError(error, 'execute', 'dbo.Procedimiento')
    const contexto = crearContextoDeRequest()

    requestLogContextStorage.run(contexto, () => sentryScopeError(error))

    const llamada = sentryControl.setContext.mock.calls.find(([nombre]) => nombre === SENTRY_DATABASE_OPERATION_CONTEXT)
    expect(llamada?.[1]).toEqual({ operation: 'execute', statement: 'dbo.Procedimiento' })
    expect(JSON.stringify(llamada?.[1])).not.toContain(SENTRY_STATEMENT_TRUNCATION_MARKER)
  })
})
