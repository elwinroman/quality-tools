import { getRequestContext, type RequestContext, runWithRequestContext, updateRequestContext } from '@platform/context'
import type { Request } from 'express'
import { describe, expect, it } from 'vitest'

function createContext(): RequestContext {
  return {
    correlationId: 'correlation-1',
    source: { method: 'GET', url: '/test', userAgent: 'vitest', ip: '127.0.0.1' },
    auth: { status: 'anonymous' },
    request: {} as Request,
  }
}

describe('request-context.storage', () => {
  it('debería propagar al caller las actualizaciones hechas dentro de una función async', async () => {
    const context = createContext()
    let observedStatus: string | undefined

    await new Promise<void>((resolve, reject) => {
      runWithRequestContext(context, () => {
        void (async () => {
          try {
            await (async () => {
              await Promise.resolve()
              updateRequestContext({ auth: { status: 'authenticated' }, identity: { userId: 7, sessionId: 'session-1' } })
            })()

            observedStatus = getRequestContext()?.auth.status
            resolve()
          } catch (error) {
            reject(error)
          }
        })()
      })
    })

    expect(observedStatus).toBe('authenticated')
    expect(context.auth.status).toBe('authenticated')
    expect(context.identity).toEqual({ userId: 7, sessionId: 'session-1' })
  })

  it('debería lanzar si no hay un contexto de request activo', () => {
    expect(() => updateRequestContext({ correlationId: 'other' })).toThrow(
      '[context] No hay contexto de request activo. Usa el middleware inicial para crear uno.',
    )
  })
})
