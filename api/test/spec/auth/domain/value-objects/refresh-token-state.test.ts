import { RefreshTokenState } from '@auth/domain/value-objects/refresh-token-state'
import { describe, expect, it } from 'vitest'

const NOW = 1_767_225_600
const GRACE_SECONDS = 10

function rotated(rotatedAt = NOW - 5): RefreshTokenState {
  const state = RefreshTokenState.fromSnapshot({
    currentJti: 'jti-2',
    currentExp: NOW + 500,
    previousJti: 'jti-1',
    rotatedAt,
  })
  if (!state) throw new Error('snapshot inválido')

  return state
}

describe('RefreshTokenState', () => {
  it('debería emitir el estado inicial y rotarlo actualizando expiración, anterior e instante', () => {
    const initial = RefreshTokenState.issue('jti-1', 600, NOW)

    expect(initial.toSnapshot()).toEqual({
      currentJti: 'jti-1',
      currentExp: NOW + 600,
      previousJti: null,
      rotatedAt: null,
    })
    expect(initial.rotate('jti-2', NOW + 300, NOW + 10).toSnapshot()).toEqual({
      currentJti: 'jti-2',
      currentExp: NOW + 300,
      previousJti: 'jti-1',
      rotatedAt: NOW + 10,
    })
  })

  it('debería aceptar solo el jti inmediatamente anterior dentro de la ventana de gracia', () => {
    const state = rotated(NOW - 5)

    expect(state.isPreviousWithinGrace('jti-1', NOW, GRACE_SECONDS)).toBe(true)
    // fuera de ventana, reloj hacia atrás, vigente, desconocido o sin rotación previa
    expect(state.isPreviousWithinGrace('jti-1', NOW + 6, GRACE_SECONDS)).toBe(false)
    expect(state.isPreviousWithinGrace('jti-1', NOW - 6, GRACE_SECONDS)).toBe(false)
    expect(state.isPreviousWithinGrace('jti-2', NOW, GRACE_SECONDS)).toBe(false)
    expect(state.isPreviousWithinGrace('jti-0', NOW, GRACE_SECONDS)).toBe(false)
    expect(RefreshTokenState.issue('jti-1', 600, NOW).isPreviousWithinGrace('jti-1', NOW, GRACE_SECONDS)).toBe(false)
  })

  it('debería rechazar un snapshot inválido o inconsistente', () => {
    expect(RefreshTokenState.fromSnapshot(null)).toBeNull()
    expect(RefreshTokenState.fromSnapshot({ currentJti: '', currentExp: NOW, previousJti: null, rotatedAt: null })).toBeNull()
    expect(RefreshTokenState.fromSnapshot({ currentJti: 'jti-1', currentExp: NOW, previousJti: null, rotatedAt: NOW })).toBeNull()
    expect(RefreshTokenState.fromSnapshot({ currentJti: 'jti-1', currentExp: NOW, previousJti: 'jti-0', rotatedAt: null })).toBeNull()
  })
})
