import { describe, expect, it, vi } from 'vitest'

const { requireAuthentication, optionsControllerRun, queriesControllerRun } = vi.hoisted(() => ({
  requireAuthentication: vi.fn(),
  optionsControllerRun: vi.fn(),
  queriesControllerRun: vi.fn(),
}))

vi.mock('@sql-diagnostics/infrastructure/adapters/driving/http/composition-root', () => ({
  getQueryStoreOptionsController: { run: optionsControllerRun },
  getObjectQueriesController: { run: queriesControllerRun },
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
  it('aplica requireAuthentication a nivel de router y registra las rutas de Query Store', () => {
    const router = sqlDiagnosticsRouter(requireAuthentication)

    expect(typeof router).toBe('function')
    expect(Array.isArray(readStack(router))).toBe(true)
    expect(readStack(router).find(candidate => candidate.handle === requireAuthentication)).toBeDefined()

    for (const path of ['/query-store/options', '/query-store/object-queries']) {
      const layer = readStack(router).find(candidate => candidate.route?.path === path)
      const getHandlers = layer?.route?.stack.filter(entry => entry.method === 'get') ?? []
      expect(getHandlers).toHaveLength(1)
      expect(typeof getHandlers[0].handle).toBe('function')
    }
  })
})
