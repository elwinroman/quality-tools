import { BaseError } from '@platform/exceptions/base-error'
import { BusinessError } from '@platform/exceptions/business-error'
import { TechnicalError } from '@platform/exceptions/technical-error'

/**
 * Mapa de status HTTP por tipo de error de negocio.
 *
 * Es la ÚNICA fuente de verdad del status: las excepciones de dominio no
 * conocen HTTP; el adaptador de entrada traduce type → status aquí.
 * Un error de negocio sin entrada cae en 400 (fallback conservador).
 */
export const STATUS_BY_ERROR_TYPE: Record<string, number> = {
  // Auth (401/403/409)
  InvalidCredentialsException: 401,
  NotProvidedTokenException: 401,
  TokenExpiredException: 401,
  UnauthorizedException: 401,
  PermissionDenyException: 403,
  ForbiddenException: 403,
  UserAlreadyAuthenticatedException: 409,
  SelectedDatabaseConflictException: 409,

  // Recursos no encontrados (404)
  SysObjectNotFoundException: 404,
  ProdSysObjectNotFoundException: 404,
  BusquedaRecienteNotFoundException: 404,
  RouteNotFoundException: 404,

  // Diagnóstico de SQL Server (409)
  QueryStoreUnavailableException: 409,

  // Fallos de dependencia de producción (técnicos con respuesta pública propia)
  ProdDatabaseUnavailableException: 503,
  ProdDatabaseLoginFailedException: 502,

  // Validación de entrada (422)
  ValidationException: 422,
  QueryStoreRangeException: 422,
}

/**
 * Devuelve el status HTTP que le corresponde a un error del dominio.
 * Los errores técnicos siempre se enmascaran como 500.
 */
export function toHttpStatus(error: BaseError): number {
  if (error instanceof TechnicalError) return error.publicResponse?.status ?? 500
  if (error instanceof BusinessError) return STATUS_BY_ERROR_TYPE[error.type] ?? 400
  return 500
}

/** Cuerpo de un error expuesto al cliente (sin el status). */
export interface ErrorBody {
  type: string
  title: string
  detail: string
  errorCode: number
  /** Motivo estable y accionable para distinguir casos que comparten status HTTP. */
  reason?: string
}

/**
 * Cuerpo genérico de un error interno enmascarado.
 *
 * Es la ÚNICA representación pública de los fallos técnicos o no controlados:
 * el middleware loguea el error real y expone este cuerpo, sin construir
 * excepciones de relleno.
 */
export const MASKED_INTERNAL_ERROR_BODY: ErrorBody = {
  type: 'InternalServerErrorException',
  title: 'Error interno del sistema',
  detail: 'No pudimos completar la operación. Por favor, contacta con el administrador.',
  errorCode: 1003,
}
