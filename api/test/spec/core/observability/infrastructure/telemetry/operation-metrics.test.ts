import { beforeEach, describe, expect, it, vi } from 'vitest'

const { recordMock } = vi.hoisted(() => ({ recordMock: vi.fn() }))

vi.mock('@opentelemetry/api', async importOriginal => {
  const actual = await importOriginal<typeof import('@opentelemetry/api')>()

  return {
    ...actual,
    metrics: { getMeter: () => ({ createHistogram: () => ({ record: recordMock }) }) },
  }
})

vi.mock('@platform/observability/tracer-instance', () => ({
  tracer: { trace: vi.fn((_name: string, operation: () => unknown) => operation()) },
}))

import { operationStatusFor } from '@platform/observability/opentelemetry/operation-metrics'
import { traceOperation } from '@platform/observability/trace-operation'

@traceOperation()
class OkAdapter {
  run(): string {
    return 'ok'
  }
}

@traceOperation()
class FailingAdapter {
  run(): string {
    throw new Error('boom')
  }
}

@traceOperation()
class CancelledAdapter {
  run(): string {
    const error = new Error('cancelada')
    error.name = 'AbortError'
    throw error
  }
}

@traceOperation()
class AsyncAdapter {
  async run(): Promise<string> {
    return 'ok'
  }

  async fail(): Promise<string> {
    throw new Error('boom')
  }
}

describe('métricas de operación', () => {
  beforeEach(() => {
    recordMock.mockClear()
  })

  it('debería registrar status ok en una operación síncrona', () => {
    new OkAdapter().run()

    expect(recordMock).toHaveBeenCalledWith(expect.any(Number), {
      operation: 'OkAdapter.run',
      class: 'OkAdapter',
      status: 'ok',
    })
  })

  it('debería registrar status error cuando la operación falla', () => {
    expect(() => new FailingAdapter().run()).toThrow('boom')

    expect(recordMock).toHaveBeenCalledWith(expect.any(Number), {
      operation: 'FailingAdapter.run',
      class: 'FailingAdapter',
      status: 'error',
    })
  })

  it('debería registrar status cancelled cuando la operación se cancela', () => {
    expect(() => new CancelledAdapter().run()).toThrow()

    expect(recordMock).toHaveBeenCalledWith(expect.any(Number), {
      operation: 'CancelledAdapter.run',
      class: 'CancelledAdapter',
      status: 'cancelled',
    })
  })

  it('debería medir la promesa al asentarse, no al devolverla', async () => {
    await new AsyncAdapter().run()

    expect(recordMock).toHaveBeenCalledWith(expect.any(Number), {
      operation: 'AsyncAdapter.run',
      class: 'AsyncAdapter',
      status: 'ok',
    })
  })

  it('debería registrar error cuando la promesa se rechaza', async () => {
    await expect(new AsyncAdapter().fail()).rejects.toThrow('boom')

    expect(recordMock).toHaveBeenCalledWith(expect.any(Number), {
      operation: 'AsyncAdapter.fail',
      class: 'AsyncAdapter',
      status: 'error',
    })
  })

  it('debería clasificar la cancelación por nombre o por código', () => {
    expect(operationStatusFor(Object.assign(new Error('x'), { name: 'AbortError' }))).toBe('cancelled')
    expect(operationStatusFor(Object.assign(new Error('x'), { code: 'ABORT_ERR' }))).toBe('cancelled')
    expect(operationStatusFor(new Error('x'))).toBe('error')
    expect(operationStatusFor('texto')).toBe('error')
  })
})
