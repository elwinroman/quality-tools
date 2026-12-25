import type { CookieOptions } from 'express'

export interface RefreshCookieConfig {
  secure: boolean
  maxAgeSeconds: number
}

const REFRESH_COOKIE_PATH = '/'
const REFRESH_COOKIE_SAME_SITE = 'strict' as const

/** Opciones de la cookie httpOnly que transporta el refresh token. */
export function buildRefreshCookieOptions(config: RefreshCookieConfig): CookieOptions {
  return {
    httpOnly: true,
    secure: config.secure,
    sameSite: REFRESH_COOKIE_SAME_SITE,
    path: REFRESH_COOKIE_PATH,
    maxAge: config.maxAgeSeconds * 1000,
  }
}

/** Opciones para eliminar la cookie; mismas banderas de path/site/secure, sin `maxAge`. */
export function buildRefreshCookieClearOptions(config: Pick<RefreshCookieConfig, 'secure'>): CookieOptions {
  return {
    httpOnly: true,
    secure: config.secure,
    sameSite: REFRESH_COOKIE_SAME_SITE,
    path: REFRESH_COOKIE_PATH,
  }
}
