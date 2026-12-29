import { beforeEach, describe, expect, it, vi } from 'vitest'

const { axiosPost, requestUse, responseUse, getAccessToken, setAccessToken, getClearSession } = vi.hoisted(() => ({
  axiosPost: vi.fn(),
  requestUse: vi.fn(),
  responseUse: vi.fn(),
  getAccessToken: vi.fn(),
  setAccessToken: vi.fn(),
  getClearSession: vi.fn(),
}))

function createApiInstance() {
  return {
    interceptors: {
      request: { use: requestUse },
      response: { use: responseUse },
    },
  }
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
})
