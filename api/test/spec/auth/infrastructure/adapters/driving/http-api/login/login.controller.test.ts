import { ForVerifyingTokens } from '@auth/domain/ports/driven/for-verifying-tokens.port'
import { ForAuthenticating } from '@auth/domain/ports/driving/for-authenticating.port'
import { TokenTypeEnum } from '@auth/domain/schemas/token'
import { LoginController } from '@auth/infrastructure/adapters/driving/http-api/login/login.controller'
import { buildRefreshCookieOptions } from '@auth/infrastructure/adapters/driving/http-api/refresh-cookie'
import { NextFunction, Request, Response } from 'express'
import { describe, expect, it, vi } from 'vitest'

const cookieOptions = buildRefreshCookieOptions({ secure: true, maxAgeSeconds: 900 })

function createResponse() {
  const res = {
    status: vi.fn(),
    cookie: vi.fn(),
    json: vi.fn(),
  }
  res.status.mockReturnValue(res)
  res.cookie.mockReturnValue(res)
  res.json.mockReturnValue(res)

  return res
}

const verifiedTokens = {
  verifyAccessToken: vi.fn(),
  verifyRefreshToken: vi.fn(),
} as unknown as ForVerifyingTokens

describe('LoginController', () => {
  it('debería setear la cookie del refresh con las opciones configuradas y no exponerla en el body', async () => {
    const login = vi.fn(async () => ({
      id: 17,
      user: 'analyst',
      aliasHost: 'database.local',
      token: { accessToken: 'access-token', refreshToken: 'refresh-token' },
      storeDetails: { name: 'quality' },
    }))
    const controller = new LoginController({ login } as unknown as ForAuthenticating, verifiedTokens, cookieOptions)
    const req = {
      headers: { 'user-agent': 'Mozilla/5.0' },
      ip: '10.0.0.5',
      body: { host: 'database.local', database: 'quality', user: 'analyst', password: 'secret' },
      correlationId: 'corr-1',
    } as unknown as Request
    const res = createResponse()
    const next = vi.fn() as unknown as NextFunction

    await controller.run(req, res as unknown as Response, next)

    expect(login).toHaveBeenCalledWith(
      { host: 'database.local', database: 'quality', user: 'analyst', password: 'secret' },
      { userAgent: 'Mozilla/5.0', ip: '10.0.0.5' },
    )
    expect(res.cookie).toHaveBeenCalledWith(TokenTypeEnum.Refresh, 'refresh-token', cookieOptions)
    const body = vi.mocked(res.json).mock.calls[0][0]
    expect(body.data.accessToken).toBe('access-token')
    expect(body.data).not.toHaveProperty('refreshToken')
    expect(body.data).not.toHaveProperty('token')
    expect(next).not.toHaveBeenCalled()
  })
})
