import { describe, expect, it, vi } from 'vitest'

const { requireAuthentication, controllerRun } = vi.hoisted(() => ({
  requireAuthentication: vi.fn(),
  controllerRun: vi.fn(),
}))

vi.mock('@sql-diagnostics/infrastructure/adapters/driving/http/composition-root', () => ({
  getQueryStoreOptionsController: { run: controllerRun },
}))

import { sqlDiagnosticsRouter } from '@sql-diagnostics/infrastructure/adapters/driving/http/sql-diagnostics.router'

interface RouteStackEntry {
  method: string
  handle: unknown
}

interface RouteLayer {
  route?: { path: string; stack: RouteStackEntry[] }
  handle?: unknown
}

function readStack(router: unknown): RouteLayer[] {
  return (router as unknown as { stack: RouteLayer[] }).stack
}

describe('sqlDiagnosticsRouter', () => {
  it('aplica requireAuthentication a nivel de router y registra la ruta de Query Store options', () => {
    const router = sqlDiagnosticsRouter(requireAuthentication)

    expect(typeof router).toBe('function')
    expect(Array.isArray(readStack(router))).toBe(true)

    // el guard se aplica como capa "use" del router (no por ruta)
    const middlewareLayer = readStack(router).find(candidate => candidate.handle === requireAuthentication)
    expect(middlewareLayer).toBeDefined()

    // la ruta existe con su controller
    const layer = readStack(router).find(candidate => candidate.route?.path === '/query-store/options')
    expect(layer?.route).toBeDefined()

    const getHandlers = layer!.route!.stack.filter(entry => entry.method === 'get')
    expect(getHandlers).toHaveLength(1)
    expect(typeof getHandlers[0].handle).toBe('function')
  })
})
