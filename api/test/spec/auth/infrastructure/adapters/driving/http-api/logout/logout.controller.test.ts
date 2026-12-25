import { NotProvidedTokenException } from '@auth/application/exceptions'
import { ForAuthenticating } from '@auth/domain/ports/driving/for-authenticating.port'
import { TokenTypeEnum } from '@auth/domain/schemas/token'
import { LogoutController } from '@auth/infrastructure/adapters/driving/http-api/logout/logout.controller'
import { buildRefreshCookieClearOptions } from '@auth/infrastructure/adapters/driving/http-api/refresh-cookie'
import { NextFunction, Request, Response } from 'express'
import { describe, expect, it, vi } from 'vitest'

const clearOptions = buildRefreshCookieClearOptions({ secure: true })

function createResponse() {
  const res = {
    status: vi.fn(),
    clearCookie: vi.fn(),
    json: vi.fn(),
  }
  res.clearCookie.mockReturnValue(res)
  res.status.mockReturnValue(res)
  res.json.mockReturnValue(res)

  return res
}

describe('LogoutController', () => {
  it('debería cerrar sesión solo con refresh y limpiar la cookie con las opciones consistentes', async () => {
    const logout = vi.fn(async () => ({ message: 'Sesión cerrada correctamente.' }))
    const controller = new LogoutController({ logout } as unknown as ForAuthenticating, clearOptions)
    const req = {
      headers: {},
      cookies: { refresh_token: 'refresh-token' },
      correlationId: 'corr-1',
    } as unknown as Request
    const res = createResponse()
    const next = vi.fn() as unknown as NextFunction

    await controller.run(req, res as unknown as Response, next)

    expect(logout).toHaveBeenCalledWith({ accessToken: null, refreshToken: 'refresh-token' })
    expect(res.clearCookie).toHaveBeenCalledWith(TokenTypeEnum.Refresh, clearOptions)
    expect(res.status).toHaveBeenCalledWith(200)
    expect(res.json).toHaveBeenCalledWith({
      correlationId: 'corr-1',
      data: { message: 'Sesión cerrada correctamente.' },
    })
  })

  it('debería rechazar con NotProvidedTokenException cuando falta el refresh', async () => {
    const logout = vi.fn()
    const controller = new LogoutController({ logout } as unknown as ForAuthenticating, clearOptions)
    const req = { headers: {}, cookies: {}, correlationId: 'corr-1' } as unknown as Request
    const res = createResponse()
    const next = vi.fn()

    await controller.run(req, res as unknown as Response, next as unknown as NextFunction)

    expect(logout).not.toHaveBeenCalled()
    expect(next.mock.calls[0][0]).toBeInstanceOf(NotProvidedTokenException)
    expect(res.clearCookie).not.toHaveBeenCalled()
  })
})
