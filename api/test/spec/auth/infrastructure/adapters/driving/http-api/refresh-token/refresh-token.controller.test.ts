import { ForAuthenticating } from '@auth/domain/ports/driving/for-authenticating.port'
import { TokenTypeEnum } from '@auth/domain/schemas/token'
import { buildRefreshCookieClearOptions, buildRefreshCookieOptions } from '@auth/infrastructure/adapters/driving/http-api/refresh-cookie'
import { RefreshTokenController } from '@auth/infrastructure/adapters/driving/http-api/refresh-token/refresh-token.controller'
import { CacheCredentialNotFoundException } from '@platform/exceptions/cache/cache-credential-not-found.exception'
import { ForbiddenException } from '@platform/exceptions/http'
import { NextFunction, Request, Response } from 'express'
import { describe, expect, it, vi } from 'vitest'

const cookieOptions = buildRefreshCookieOptions({ secure: true, maxAgeSeconds: 900 })
const clearOptions = buildRefreshCookieClearOptions({ secure: true })

function createResponse() {
  const res = {
    status: vi.fn(),
    cookie: vi.fn(),
    clearCookie: vi.fn(),
    json: vi.fn(),
  }
  res.status.mockReturnValue(res)
  res.cookie.mockReturnValue(res)
  res.clearCookie.mockReturnValue(res)
  res.json.mockReturnValue(res)

  return res
}

function createAuthenticator(refreshToken = vi.fn(async () => ({ accessToken: 'new-access', refreshToken: 'new-refresh' }))) {
  const authenticator = { refreshToken } as unknown as ForAuthenticating

  return { authenticator, refreshToken }
}

describe('RefreshTokenController', () => {
  it('debería rota el refresh en la cookie httpOnly y devolver solo el access token en el body', async () => {
    const { authenticator, refreshToken } = createAuthenticator()
    const controller = new RefreshTokenController(authenticator, cookieOptions, clearOptions)
    const req = { cookies: { refresh_token: 'old-refresh' }, correlationId: 'corr-1' } as unknown as Request
    const res = createResponse()
    const next = vi.fn() as unknown as NextFunction

    await controller.run(req, res as unknown as Response, next)

    expect(refreshToken).toHaveBeenCalledWith('old-refresh')
    expect(res.status).toHaveBeenCalledWith(200)
    expect(res.cookie).toHaveBeenCalledWith(TokenTypeEnum.Refresh, 'new-refresh', cookieOptions)
    expect(res.json).toHaveBeenCalledWith({ correlationId: 'corr-1', data: { accessToken: 'new-access' } })
    expect(res.clearCookie).not.toHaveBeenCalled()
    expect(next).not.toHaveBeenCalled()
  })

  it('debería limpiar la cookie cuando la sesión no existe o el refresh fue reutilizado', async () => {
    for (const error of [new CacheCredentialNotFoundException(17), new ForbiddenException()]) {
      const { authenticator } = createAuthenticator(
        vi.fn(async () => {
          throw error
        }),
      )
      const controller = new RefreshTokenController(authenticator, cookieOptions, clearOptions)
      const req = { cookies: { refresh_token: 'old-refresh' }, correlationId: 'corr-1' } as unknown as Request
      const res = createResponse()
      const next = vi.fn()

      await controller.run(req, res as unknown as Response, next as unknown as NextFunction)

      expect(res.clearCookie).toHaveBeenCalledWith(TokenTypeEnum.Refresh, clearOptions)
      expect(next).toHaveBeenCalledWith(error)
      expect(res.status).not.toHaveBeenCalled()
    }
  })
})
