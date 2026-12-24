import { DecryptionException, ValidationException } from '@platform/exceptions'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { getTracer, span, startActiveSpan } = vi.hoisted(() => ({
  getTracer: vi.fn(),
  span: {
    setStatus: vi.fn(),
    recordException: vi.fn(),
    end: vi.fn(),
  },
  startActiveSpan: vi.fn(),
}))

vi.mock('@opentelemetry/api', () => ({
  SpanStatusCode: { OK: 1, ERROR: 2 },
  trace: { getTracer },
}))

import { OpenTelemetryTracer } from '@platform/observability/opentelemetry/opentelemetry-tracer'

describe('OpenTelemetryTracer', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    getTracer.mockReturnValue({ startActiveSpan })
    startActiveSpan.mockImplementation((_name: string, callback: (activeSpan: typeof span) => unknown) => callback(span))
  })

  it('debería ejecutar una operación asíncrona en un span activo y cerrarlo en éxito', async () => {
    const tracer = new OpenTelemetryTracer()

    await expect(tracer.trace('GetSysObjectUseCase.executeBySchemaAndName', async () => 'resultado')).resolves.toBe('resultado')

    expect(getTracer).toHaveBeenCalledWith('quality-tools-api')
    expect(startActiveSpan).toHaveBeenCalledWith('GetSysObjectUseCase.executeBySchemaAndName', expect.any(Function))
    expect(span.setStatus).toHaveBeenCalledWith({ code: 1 })
    expect(span.recordException).not.toHaveBeenCalled()
    expect(span.end).toHaveBeenCalledOnce()
  })

  it('debería conservar el retorno síncrono sin convertirlo en promesa', () => {
    const tracer = new OpenTelemetryTracer()

    expect(tracer.trace('CryptoCode.encrypt', () => 'cifrado')).toBe('cifrado')

    expect(startActiveSpan).toHaveBeenCalledWith('CryptoCode.encrypt', expect.any(Function))
    expect(span.setStatus).toHaveBeenCalledWith({ code: 1 })
    expect(span.recordException).not.toHaveBeenCalled()
    expect(span.end).toHaveBeenCalledOnce()
  })

  it('debería marcar como error un error desconocido, sin registrar excepción, y relanzarlo', async () => {
    const tracer = new OpenTelemetryTracer()
    const error = new Error('fallo de sql')

    await expect(
      tracer.trace('MssqlQueryGateway.query', async () => {
        throw error
      }),
    ).rejects.toBe(error)

    expect(span.setStatus).toHaveBeenCalledWith({ code: 2 })
    expect(span.recordException).not.toHaveBeenCalled()
    expect(span.end).toHaveBeenCalledOnce()
  })

  it('no debería marcar como error un error de negocio esperado', async () => {
    const tracer = new OpenTelemetryTracer()
    const error = new ValidationException(['campo inválido'])

    await expect(
      tracer.trace('GetSysObjectUseCase.executeBySchemaAndName', async () => {
        throw error
      }),
    ).rejects.toBe(error)

    expect(span.setStatus).not.toHaveBeenCalled()
    expect(span.recordException).not.toHaveBeenCalled()
    expect(span.end).toHaveBeenCalledOnce()
  })

  it('debería registrar una excepción sanitizada para un error técnico', async () => {
    const tracer = new OpenTelemetryTracer()
    const error = new DecryptionException('ciphertext-ficticio')

    await expect(
      tracer.trace('CryptoCode.decrypt', async () => {
        throw error
      }),
    ).rejects.toBe(error)

    expect(span.setStatus).toHaveBeenCalledWith({ code: 2 })
    expect(span.recordException).toHaveBeenCalledWith({ name: 'DecryptionException', message: '5200' })
    expect(span.end).toHaveBeenCalledOnce()
  })

  it('debería propagar el error síncrono original', () => {
    const tracer = new OpenTelemetryTracer()
    const error = new Error('fallo de descifrado')

    expect(() =>
      tracer.trace('CryptoCode.decrypt', () => {
        throw error
      }),
    ).toThrow(error)

    expect(span.end).toHaveBeenCalledOnce()
  })

  it('no debería romper la operación si el span falla al cerrarse', () => {
    span.end.mockImplementation(() => {
      throw new Error('span.end roto')
    })

    const tracer = new OpenTelemetryTracer()

    expect(tracer.trace('CryptoCode.encrypt', () => 'cifrado')).toBe('cifrado')
  })
})
