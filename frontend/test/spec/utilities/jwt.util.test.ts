import { describe, expect, it } from 'vitest'

import { getJwtExpirationMs, isJwtExpiring } from '@/utilities/jwt.util'

function encodeBase64Url(value: object): string {
  return btoa(JSON.stringify(value)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function makeToken(payload: object): string {
  return `${encodeBase64Url({ alg: 'HS256', typ: 'JWT' })}.${encodeBase64Url(payload)}.signature`
}

describe('jwt.util', () => {
  it('debería obtener la expiración en milisegundos desde el claim exp', () => {
    const token = makeToken({ exp: 1_700_000_000 })

    expect(getJwtExpirationMs(token)).toBe(1_700_000_000_000)
  })

  it('debería devolver null si el token no tiene exp o es inválido', () => {
    expect(getJwtExpirationMs(makeToken({ sub: 'user' }))).toBeNull()
    expect(getJwtExpirationMs('no-es-un-jwt')).toBeNull()
    expect(getJwtExpirationMs('')).toBeNull()
  })

  it('debería indicar expirado cuando el reloj supera el exp', () => {
    const token = makeToken({ exp: 100 })

    expect(isJwtExpiring(token, 0, 100_000)).toBe(true)
    expect(isJwtExpiring(token, 0, 99_000)).toBe(false)
  })

  it('debería considerar expirando cuando falta menos que el margen', () => {
    const token = makeToken({ exp: 100 })

    expect(isJwtExpiring(token, 10_000, 91_000)).toBe(true)
    expect(isJwtExpiring(token, 10_000, 89_000)).toBe(false)
  })

  it('no debería asumir expirado un token sin exp o malformado para dejar que el 401 decida', () => {
    expect(isJwtExpiring(makeToken({ sub: 'user' }), 10_000, Date.now())).toBe(false)
    expect(isJwtExpiring('no-es-un-jwt', 10_000, Date.now())).toBe(false)
  })
})
