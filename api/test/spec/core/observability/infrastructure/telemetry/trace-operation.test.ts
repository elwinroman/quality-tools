import { traceOperation } from '@platform/observability/trace-operation'
import { tracer } from '@platform/observability/tracer-instance'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@platform/observability/tracer-instance', () => ({
  tracer: { trace: vi.fn((_name: string, operation: () => unknown) => operation()) },
}))

@traceOperation()
class SampleAdapter {
  query(id: string): string {
    return `q:${id}`
  }

  async load(id: string): Promise<string> {
    return `l:${id}`
  }

  helper(): string {
    return 'private'
  }
}

@traceOperation({ name: 'CustomPrefix' })
class NamedAdapter {
  execute(): string {
    return 'ok'
  }
}

@traceOperation({ exclude: ['helper'] })
class ExcludedAdapter {
  execute(): string {
    return 'ok'
  }

  helper(): string {
    return 'private'
  }
}

@traceOperation({ include: ['execute'] })
class IncludedAdapter {
  execute(): string {
    return 'ok'
  }

  helper(): string {
    return 'private'
  }
}

describe('traceOperation', () => {
  it('debería instrumentar los métodos públicos con el nombre Clase.método', () => {
    const adapter = new SampleAdapter()

    expect(adapter.query('42')).toBe('q:42')

    expect(tracer.trace).toHaveBeenCalledWith('SampleAdapter.query', expect.any(Function))
  })

  it('debería conservar el retorno asíncrono', async () => {
    const adapter = new SampleAdapter()

    await expect(adapter.load('7')).resolves.toBe('l:7')

    expect(tracer.trace).toHaveBeenCalledWith('SampleAdapter.load', expect.any(Function))
  })

  it('debería usar el nombre explícito cuando se indica', () => {
    const adapter = new NamedAdapter()

    expect(adapter.execute()).toBe('ok')

    expect(tracer.trace).toHaveBeenCalledWith('CustomPrefix.execute', expect.any(Function))
  })

  it('debería conservar el `this` dentro del método', () => {
    const adapter = new SampleAdapter()

    expect(adapter.helper()).toBe('private')
  })

  it('debería excluir los métodos indicados', () => {
    const adapter = new ExcludedAdapter()

    expect(adapter.execute()).toBe('ok')
    expect(adapter.helper()).toBe('private')

    expect(tracer.trace).toHaveBeenCalledWith('ExcludedAdapter.execute', expect.any(Function))
    expect(tracer.trace).not.toHaveBeenCalledWith('ExcludedAdapter.helper', expect.any(Function))
  })

  it('debería instrumentar solo los métodos incluidos', () => {
    const adapter = new IncludedAdapter()

    expect(adapter.execute()).toBe('ok')
    expect(adapter.helper()).toBe('private')

    expect(tracer.trace).toHaveBeenCalledWith('IncludedAdapter.execute', expect.any(Function))
    expect(tracer.trace).not.toHaveBeenCalledWith('IncludedAdapter.helper', expect.any(Function))
  })
})
