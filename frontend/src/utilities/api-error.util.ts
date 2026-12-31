export const DATABASE_UNAVAILABLE_REASON = 'database_unavailable'

export interface ApiErrorInfo {
  type?: string
  reason?: string
  title?: string
  detail?: string
}

const AUTH_TOKEN_ERROR_TYPES = new Set(['TokenExpiredException', 'NotProvidedTokenException', 'UnauthorizedException'])

interface HttpErrorLike {
  response?: {
    data?: {
      error?: unknown
    }
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

/** Extrae el bloque `error` del cuerpo de una respuesta HTTP fallida. */
export function getApiErrorInfo(error: unknown): ApiErrorInfo | null {
  if (!isObject(error)) return null
  const data = (error as HttpErrorLike).response?.data
  if (!isObject(data) || !isObject(data.error)) return null

  return data.error as ApiErrorInfo
}

export function isDatabaseUnavailableError(error: unknown): boolean {
  return getApiErrorInfo(error)?.reason === DATABASE_UNAVAILABLE_REASON
}

/** 401 de token/autenticación que el interceptor puede intentar renovar; excluye 401 de negocio. */
export function isAuthTokenError(error: unknown): boolean {
  const type = getApiErrorInfo(error)?.type
  return type !== undefined && AUTH_TOKEN_ERROR_TYPES.has(type)
}
