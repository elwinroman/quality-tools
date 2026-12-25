/** Resultado de evaluar o rotar el refresh de una sesión. */
export enum RefreshRotationStatus {
  Rotated = 'rotated',
  Grace = 'grace',
  Reused = 'reused',
  Missing = 'missing',
  Conflict = 'conflict',
}

/** Forma persistida del estado de rotación del refresh token en la sesión. */
export interface RefreshTokenStateSnapshot {
  currentJti: string
  currentExp: number
  previousJti: string | null
  rotatedAt: number | null
}

/**
 * Estado de rotación del refresh token ligado a una sesión.
 *
 * Encapsula las reglas del jti vigente, el anterior y la ventana de gracia. Los
 * tiempos se manejan en segundos Unix; el almacenamiento solo serializa/restaura
 * el snapshot y decide la persistencia (p. ej. `compareAndSet`).
 */
export class RefreshTokenState {
  private constructor(
    readonly currentJti: string,
    /** Expiración absoluta del refresh vigente (segundos Unix). */
    readonly currentExp: number,
    /** `jti` inmediatamente anterior; solo se acepta dentro de la ventana de gracia. */
    readonly previousJti: string | null,
    /** Momento de la última rotación (segundos Unix). */
    readonly rotatedAt: number | null,
  ) {}

  /** Estado inicial de una sesión recién creada: el refresh vigente es el emitido en el login. */
  static issue(jti: string, ttlSeconds: number, issuedAtSeconds: number): RefreshTokenState {
    if (jti.length === 0) throw new Error('[auth] El jti del refresh token no puede estar vacío.')
    if (!Number.isFinite(ttlSeconds) || ttlSeconds <= 0) throw new Error('[auth] El TTL del refresh token debe ser positivo.')
    if (!Number.isFinite(issuedAtSeconds)) throw new Error('[auth] El instante de emisión del refresh token es inválido.')

    return new RefreshTokenState(jti, issuedAtSeconds + ttlSeconds, null, null)
  }

  /** Restaura el estado desde su forma persistida; devuelve `null` si el snapshot es inválido. */
  static fromSnapshot(value: unknown): RefreshTokenState | null {
    if (!value || typeof value !== 'object') return null

    const candidate = value as Record<string, unknown>
    if (typeof candidate.currentJti !== 'string' || candidate.currentJti.length === 0) return null
    if (typeof candidate.currentExp !== 'number' || !Number.isFinite(candidate.currentExp)) return null

    const previousJti = candidate.previousJti ?? null
    if (previousJti !== null && (typeof previousJti !== 'string' || previousJti.length === 0)) return null

    const rotatedAt = candidate.rotatedAt ?? null
    if (rotatedAt !== null && (typeof rotatedAt !== 'number' || !Number.isFinite(rotatedAt))) return null

    // El estado inicial no tiene anterior ni rotación; tras rotar ambos existen.
    if ((previousJti === null) !== (rotatedAt === null)) return null

    return new RefreshTokenState(candidate.currentJti, candidate.currentExp, previousJti, rotatedAt)
  }

  /** Indica si el `jti` presentado es el refresh vigente. */
  matchesCurrent(jti: string): boolean {
    return this.currentJti === jti
  }

  /**
   * Indica si el `jti` presentado es el inmediatamente anterior y sigue dentro de
   * la ventana de gracia. Un jti de generaciones anteriores nunca entra en gracia.
   */
  isPreviousWithinGrace(jti: string, nowSeconds: number, graceSeconds: number): boolean {
    if (this.previousJti !== jti || this.rotatedAt === null) return false

    const elapsed = nowSeconds - this.rotatedAt

    return elapsed >= 0 && elapsed <= graceSeconds
  }

  /** Produce el estado siguiente tras consumir el refresh vigente. */
  rotate(nextJti: string, nextExp: number, nowSeconds: number): RefreshTokenState {
    return new RefreshTokenState(nextJti, nextExp, this.currentJti, nowSeconds)
  }

  /** Segundos restantes del refresh vigente respecto de `nowSeconds`. */
  remainingSeconds(nowSeconds: number): number {
    return this.currentExp - nowSeconds
  }

  /** Forma persistible del estado (solo datos planos). */
  toSnapshot(): RefreshTokenStateSnapshot {
    return {
      currentJti: this.currentJti,
      currentExp: this.currentExp,
      previousJti: this.previousJti,
      rotatedAt: this.rotatedAt,
    }
  }
}
