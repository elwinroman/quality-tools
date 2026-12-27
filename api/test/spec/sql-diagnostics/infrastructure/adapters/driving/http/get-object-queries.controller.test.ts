import { QueryStoreRangeException } from '@sql-diagnostics/application/exceptions/query-store-range.exception'
import type { ForReportingObjectQueries } from '@sql-diagnostics/domain/ports/driving/for-reporting-object-queries.port'
import { GetObjectQueriesController } from '@sql-diagnostics/infrastructure/adapters/driving/http/get-object-queries/get-object-queries.controller'
import type { NextFunction, Request, Response } from 'express'
import { describe, expect, it, vi } from 'vitest'
import { ZodError } from 'zod'

const RESPONSE = {
  requestedRange: { fromUtc: new Date('2026-09-22T00:00:00.000Z'), toUtcExclusive: new Date('2026-09-22T01:00:00.000Z') },
  status: 'complete' as const,
  hasData: true,
  effectiveRanges: [],
  missingRanges: [],
  observedAtUtc: new Date('2026-09-22T04:00:00.000Z'),
  consistency: 'best_effort' as const,
  queryStoreConfiguration: {},
  items: [],
}

function buildResponse() {
  const json = vi.fn()
  const status = vi.fn(() => ({ json }))
  return { res: { status } as unknown as Response, status, json }
}

describe('GetObjectQueriesController', () => {
  it('debería parsear la ventana y responder 200 con las queries del objeto', async () => {
    const getObjectQueries = vi.fn(async () => RESPONSE)
    const controller = new GetObjectQueriesController({ getObjectQueries } as unknown as ForReportingObjectQueries)
    const { res, status, json } = buildResponse()
    const req = {
      correlationId: 'corr-1',
      query: { objectId: '1243372440', fromUtc: '2026-09-22T00:00:00.000Z', toUtc: '2026-09-22T01:00:00+00:00' },
    } as unknown as Request
    const next = vi.fn()

    await controller.run(req, res, next as unknown as NextFunction)

    expect(getObjectQueries).toHaveBeenCalledWith(
      { fromUtc: new Date('2026-09-22T00:00:00.000Z'), toUtcExclusive: new Date('2026-09-22T01:00:00.000Z') },
      1243372440,
    )
    expect(status).toHaveBeenCalledWith(200)
    expect(json).toHaveBeenCalledWith({ correlationId: 'corr-1', data: RESPONSE })
    expect(next).not.toHaveBeenCalled()
  })

  it('debería propagar a next los errores de validación y de aplicación', async () => {
    const error = new QueryStoreRangeException('invalid_range')
    const getObjectQueries = vi.fn(async () => {
      throw error
    })
    const controller = new GetObjectQueriesController({ getObjectQueries } as unknown as ForReportingObjectQueries)
    const { res, status } = buildResponse()
    const next = vi.fn()

    await controller.run(
      { correlationId: 'c', query: { objectId: 'abc', fromUtc: 'x', toUtc: 'y' } } as unknown as Request,
      res,
      next as unknown as NextFunction,
    )
    expect(next.mock.calls[0][0]).toBeInstanceOf(ZodError)

    await controller.run(
      {
        correlationId: 'c',
        query: { objectId: '1', fromUtc: '2026-09-22T00:00:00.000Z', toUtc: '2026-09-22T01:00:00.000Z' },
      } as unknown as Request,
      res,
      next as unknown as NextFunction,
    )
    expect(next.mock.calls[1][0]).toBe(error)
    expect(status).not.toHaveBeenCalled()
  })
})
