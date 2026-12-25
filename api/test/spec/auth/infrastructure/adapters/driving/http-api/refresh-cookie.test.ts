import { buildRefreshCookieClearOptions, buildRefreshCookieOptions } from '@auth/infrastructure/adapters/driving/http-api/refresh-cookie'
import { describe, expect, it } from 'vitest'

describe('refresh-cookie', () => {
  it('debería armar la cookie httpOnly con secure, path raíz y maxAge, y el borrado con las mismas banderas sin maxAge', () => {
    expect(buildRefreshCookieOptions({ secure: true, maxAgeSeconds: 2_592_000 })).toEqual({
      httpOnly: true,
      secure: true,
      sameSite: 'strict',
      path: '/',
      maxAge: 2_592_000_000,
    })

    const clearOptions = buildRefreshCookieClearOptions({ secure: true })
    expect(clearOptions).toEqual({
      httpOnly: true,
      secure: true,
      sameSite: 'strict',
      path: '/',
    })
    expect(clearOptions).not.toHaveProperty('maxAge')
  })
})
