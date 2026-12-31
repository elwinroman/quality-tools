import { beforeEach, describe, expect, it, vi } from 'vitest'

const { axiosPost, requestUse, responseUse, apiRequest, getAccessToken, setAccessToken, getClearSession } = vi.hoisted(() => ({
  axiosPost: vi.fn(),
  requestUse: vi.fn(),
  responseUse: vi.fn(),
  apiRequest: vi.fn(),
  getAccessToken: vi.fn(),
  setAccessToken: vi.fn(),
  getClearSession: vi.fn(),
}))

function createApiInstance() {
  return Object.assign(apiRequest, {
    interceptors: {
      request: { use: requestUse },
      response: { use: responseUse },
    },
  })
}

vi.mock('axios', () => ({
  default: {
    create: vi.fn(createApiInstance),
    post: axiosPost,
  },
}))

vi.mock('@/enviroment/enviroment', () => ({ API_URL: 'http://api.test' }))

vi.mock('@/zustand/auth.store', () => ({
  getAccessToken,
  setAccessToken,
  getClearSession,
}))

function encodeBase64Url(value: object): string {
  return btoa(JSON.stringify(value)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function makeToken(expSeconds: number): string {
  return `${encodeBase64Url({ alg: 'HS256', typ: 'JWT' })}.${encodeBase64Url({ exp: expSeconds })}.signature`
}

function createConfig() {
  const headers = new Map<string, string>()

  return {
    headers: {
      set: (name: string, value: string) => headers.set(name, value),
      get: (name: string) => headers.get(name),
    },
  }
}

async function loadRequestHandler() {
  vi.resetModules()
  await import('@/interceptors/auth-token.interceptor')

  return requestUse.mock.calls[0][0] as (config: ReturnType<typeof createConfig>) => Promise<ReturnType<typeof createConfig>>
}

async function loadResponseHandler() {
  vi.resetModules()
  await import('@/interceptors/auth-token.interceptor')

  return responseUse.mock.calls[0][1] as (error: unknown) => Promise<unknown>
}

function makeHttpError(status: number, error: Record<string, unknown>) {
  return {
    isAxiosError: true,
    config: { _retry: false, headers: {} as Record<string, string> },
    response: { status, data: { error: { status, ...error } } },
  }
}

describe('auth-token.interceptor', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('debería adjuntar el Bearer sin refrescar cuando el token está vigente', async () => {
    const token = makeToken(Math.floor(Date.now() / 1000) + 300)
    getAccessToken.mockReturnValue(token)
    const requestHandler = await loadRequestHandler()
    const config = createConfig()

    await requestHandler(config)

    expect(config.headers.get('Authorization')).toBe(`Bearer ${token}`)
    expect(axiosPost).not.toHaveBeenCalled()
  })

  it('debería renovar el token antes de enviar cuando ya expiró o está por expirar', async () => {
    const expiredToken = makeToken(Math.floor(Date.now() / 1000) - 1)
    const freshToken = makeToken(Math.floor(Date.now() / 1000) + 900)
    getAccessToken.mockReturnValue(expiredToken)
    axiosPost.mockResolvedValue({ data: { data: { accessToken: freshToken } } })
    const requestHandler = await loadRequestHandler()
    const config = createConfig()

    await requestHandler(config)

    expect(axiosPost).toHaveBeenCalledWith('http://api.test/api/v1/auth/refresh-token', {}, { withCredentials: true })
    expect(setAccessToken).toHaveBeenCalledWith(freshToken)
    expect(config.headers.get('Authorization')).toBe(`Bearer ${freshToken}`)
  })

  it('debería compartir una sola renovación entre requests concurrentes', async () => {
    const expiredToken = makeToken(Math.floor(Date.now() / 1000) - 1)
    const freshToken = makeToken(Math.floor(Date.now() / 1000) + 900)
    let resolveRefresh: (value: unknown) => void = () => undefined
    getAccessToken.mockReturnValue(expiredToken)
    axiosPost.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveRefresh = resolve
        }),
    )
    const requestHandler = await loadRequestHandler()
    const firstConfig = createConfig()
    const secondConfig = createConfig()

    const first = requestHandler(firstConfig)
    const second = requestHandler(secondConfig)
    resolveRefresh({ data: { data: { accessToken: freshToken } } })
    await Promise.all([first, second])

    expect(axiosPost).toHaveBeenCalledOnce()
    expect(firstConfig.headers.get('Authorization')).toBe(`Bearer ${freshToken}`)
    expect(secondConfig.headers.get('Authorization')).toBe(`Bearer ${freshToken}`)
  })

  it('debería enviar el token actual si la renovación proactiva falla para que el 401 haga su fallback', async () => {
    const expiredToken = makeToken(Math.floor(Date.now() / 1000) - 1)
    getAccessToken.mockReturnValue(expiredToken)
    axiosPost.mockRejectedValueOnce(new Error('network'))
    const requestHandler = await loadRequestHandler()
    const config = createConfig()

    await requestHandler(config)

    expect(config.headers.get('Authorization')).toBe(`Bearer ${expiredToken}`)
    expect(getClearSession).not.toHaveBeenCalled()
  })

  it('no debería refrescar ni adjuntar Authorization cuando no hay token', async () => {
    getAccessToken.mockReturnValue(null)
    const requestHandler = await loadRequestHandler()
    const config = createConfig()

    await requestHandler(config)

    expect(config.headers.get('Authorization')).toBeUndefined()
    expect(axiosPost).not.toHaveBeenCalled()
  })

  it('debería refrescar y reintentar cuando el 401 es de un token expirado', async () => {
    const freshToken = makeToken(Math.floor(Date.now() / 1000) + 900)
    getAccessToken.mockReturnValue('old-token')
    axiosPost.mockResolvedValue({ data: { data: { accessToken: freshToken } } })
    apiRequest.mockResolvedValue({ data: {} })
    const responseHandler = await loadResponseHandler()
    const error = makeHttpError(401, { type: 'TokenExpiredException' })

    await responseHandler(error)

    expect(axiosPost).toHaveBeenCalledWith('http://api.test/api/v1/auth/refresh-token', {}, { withCredentials: true })
    expect(setAccessToken).toHaveBeenCalledWith(freshToken)
    expect(apiRequest).toHaveBeenCalledWith(
      expect.objectContaining({ headers: expect.objectContaining({ Authorization: `Bearer ${freshToken}` }) }),
    )
  })

  it('no debería refrescar ni limpiar la sesión ante un 401 de credenciales inválidas', async () => {
    getAccessToken.mockReturnValue('valid-token')
    const responseHandler = await loadResponseHandler()
    const error = makeHttpError(401, { type: 'InvalidCredentialsException' })

    await expect(responseHandler(error)).rejects.toBe(error)

    expect(axiosPost).not.toHaveBeenCalled()
    expect(getClearSession).not.toHaveBeenCalled()
  })

  it('no debería refrescar ni limpiar la sesión ante un 503 de base de datos no disponible', async () => {
    getAccessToken.mockReturnValue('valid-token')
    const responseHandler = await loadResponseHandler()
    const error = makeHttpError(503, { reason: 'database_unavailable' })

    await expect(responseHandler(error)).rejects.toBe(error)

    expect(axiosPost).not.toHaveBeenCalled()
    expect(getClearSession).not.toHaveBeenCalled()
  })

  it('debería limpiar la sesión si el refresh falla ante un 401 de token', async () => {
    getAccessToken.mockReturnValue('old-token')
    axiosPost.mockRejectedValue(new Error('refresh failed'))
    const responseHandler = await loadResponseHandler()
    const error = makeHttpError(401, { type: 'TokenExpiredException' })

    await expect(responseHandler(error)).rejects.toThrow('refresh failed')

    expect(getClearSession).toHaveBeenCalled()
  })
})
