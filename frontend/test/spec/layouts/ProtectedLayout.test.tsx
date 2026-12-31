import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ProtectedLayout } from '@/layouts/ProtectedLayout'
import type { AuthContext } from '@/models'
import { useAuthStore } from '@/zustand'

const { checkSessionService } = vi.hoisted(() => ({ checkSessionService: vi.fn() }))

vi.mock('@/services', () => ({ checkSessionService }))
vi.mock('@/components/SessionExpiredAlert', () => ({
  SessionExpiredAlert: () => <div data-testid="session-expired" />,
}))
vi.mock('@/pages', () => ({ Error500: () => <div data-testid="error-500" /> }))

function makeHttpError(status: number, error: Record<string, unknown>) {
  return {
    isAxiosError: true,
    status,
    response: { status, data: { error: { status, ...error } } },
  }
}

function failedCall(error: unknown) {
  return { call: Promise.reject(error), controller: new AbortController() }
}

function successfulCall(database: string) {
  return {
    call: Promise.resolve({
      data: { statusDatabaseConn: 'connected', statusViewDefinition: true, database },
    }),
    controller: new AbortController(),
  }
}

function renderLayout() {
  return render(
    <MemoryRouter>
      <ProtectedLayout>
        <div>contenido</div>
      </ProtectedLayout>
    </MemoryRouter>,
  )
}

describe('ProtectedLayout', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    useAuthStore.setState({
      authContext: { database: 'ProdDB' } as AuthContext,
      token: 'access-token',
      errorApiConnection: false,
    })
  })

  it('muestra un banner de base de datos no disponible sin marcar la sesión como expirada', async () => {
    const detail =
      "La base de datos 'ProdDB' no está disponible temporalmente. Puede estar en proceso de restauración. Intenta cambiar a otra base de datos o reintentar más tarde."
    checkSessionService.mockReturnValue(failedCall(makeHttpError(503, { reason: 'database_unavailable', detail })))

    renderLayout()

    expect(await screen.findByText(detail)).toBeInTheDocument()
    expect(screen.queryByTestId('session-expired')).not.toBeInTheDocument()
    expect(useAuthStore.getState().authContext?.database).toBe('ProdDB')
    expect(useAuthStore.getState().token).toBe('access-token')
  })

  it('limpia el banner cuando el reintento de check-session funciona', async () => {
    const detail = "La base de datos 'ProdDB' no está disponible temporalmente."
    checkSessionService
      .mockReturnValueOnce(failedCall(makeHttpError(503, { reason: 'database_unavailable', detail })))
      .mockReturnValueOnce(successfulCall('ProdDB'))

    renderLayout()

    expect(await screen.findByText(detail)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))

    await waitFor(() => {
      expect(screen.queryByText(detail)).not.toBeInTheDocument()
    })
    expect(checkSessionService).toHaveBeenCalledTimes(2)
  })

  it('muestra la alerta de sesión expirada ante un 401 de autenticación', async () => {
    checkSessionService.mockReturnValue(failedCall(makeHttpError(401, { type: 'TokenExpiredException' })))

    renderLayout()

    expect(await screen.findByTestId('session-expired')).toBeInTheDocument()
  })
})
