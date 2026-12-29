import { extendZodWithOpenApi } from '@asteasolutions/zod-to-openapi'
import { BusinessError } from '@platform/exceptions/business-error'
import { CacheCredentialNotFoundException } from '@platform/exceptions/cache/cache-credential-not-found.exception'
import { ForbiddenException, RouteNotFoundException, UnauthorizedException, ValidationException } from '@platform/exceptions/http'
import { STATUS_BY_ERROR_TYPE } from '@platform/middlewares/error-to-http.mapper'
import { z } from 'zod'

extendZodWithOpenApi(z)

/** Schema de error estándar — refleja exactamente lo que devuelve handleErrorMiddleware */
export const ErrorResponseSchema = z
  .object({
    correlationId: z.string().uuid(),
    error: z.object({
      type: z.string().openapi({ example: 'ValidationException' }),
      reason: z.string().optional().openapi({
        example: 'retry_later',
        description: 'Motivo estable para casos que comparten status HTTP',
      }),
      title: z.string().openapi({ example: 'Error de validación' }),
      status: z.number().openapi({ example: 422 }),
      detail: z.string().openapi({ example: 'Los parámetros proporcionados no son válidos' }),
      errorCode: z.number().openapi({ example: 1000 }),
      invalidParams: z.array(z.any()).optional().openapi({
        description: 'Solo presente en errores de validación Zod (422)',
      }),
    }),
  })
  .openapi('ErrorResponse')

/** Schema de respuesta exitosa estándar */
export const SuccessResponseSchema = z
  .object({
    correlationId: z.string().uuid(),
    data: z.any(),
  })
  .openapi('SuccessResponse')

/** Schema de respuesta exitosa con metadata (para listas paginadas) */
export const SuccessListResponseSchema = z
  .object({
    correlationId: z.string().uuid(),
    meta: z.any(),
    data: z.array(z.any()),
  })
  .openapi('SuccessListResponse')

/** Schema de respuesta exitosa con mensaje (para operaciones de escritura) */
export const SuccessMessageResponseSchema = z
  .object({
    correlationId: z.string().uuid(),
    message: z.string(),
    data: z.any(),
  })
  .openapi('SuccessMessageResponse')

/** Schema de respuesta de eliminación */
export const DeleteResponseSchema = z
  .object({
    correlationId: z.string().uuid(),
    data: z.object({ msg: z.string() }),
  })
  .openapi('DeleteResponse')

type ErrorResponseConfig = Record<
  number,
  {
    description: string
    content: { 'application/json': { schema: typeof ErrorResponseSchema } }
  }
>

/**
 * Tipo base para excepciones con metadata estática.
 * Todas las excepciones del sistema deben tener esta estructura.
 */
interface ExceptionClass {
  readonly metadata: { errorCode: number; logLevel?: unknown }
  readonly title: string
  prototype: object
}

/** Registro de excepciones del sistema, poblado por core y por cada módulo. */
const exceptionRegistry = new Map<string, { class: ExceptionClass; detail: string }>()

/**
 * Registra una excepción (clase + detalle) para que `errorResponses` lea su metadata.
 * Core registra sus excepciones globales; cada módulo registra las suyas en su `.swagger.ts`.
 */
export function registerException(name: string, exceptionClass: ExceptionClass, detail: string): void {
  exceptionRegistry.set(name, { class: exceptionClass, detail })
}

// --- Excepciones globales de core ---
registerException('ValidationException', ValidationException, 'Algunos campos no cumplen con el formato esperado.')
registerException('RouteNotFoundException', RouteNotFoundException, 'La dirección solicitada no existe o no está disponible.')
registerException('UnauthorizedException', UnauthorizedException, 'No tienes los permisos necesarios para acceder a este recurso.')
registerException('ForbiddenException', ForbiddenException, 'Tu cuenta no tiene permisos suficientes para esta acción.')
registerException(
  'CacheCredentialNotFoundException',
  CacheCredentialNotFoundException,
  'No se encontraron las credenciales de base de datos en caché para la sesión.',
)

/**
 * Genera respuestas de error para OpenAPI a partir de los nombres de excepciones.
 * Agrupa automáticamente por status code y genera descripciones legibles.
 *
 * @example
 * errorResponses('InvalidCredentialsException', 'ValidationException')
 * // → { 401: { description: '**Autenticación fallida** — ...' }, 422: { description: '...' } }
 */
export function errorResponses(...exceptionNames: string[]): ErrorResponseConfig {
  const statusGroups: Record<number, string[]> = {}

  for (const name of exceptionNames) {
    const entry = exceptionRegistry.get(name)
    if (!entry) throw new Error(`[swagger] La excepción "${name}" no está registrada.`)

    const prototype = entry.class.prototype
    const defaultStatus = prototype instanceof BusinessError ? 400 : 500
    const status = STATUS_BY_ERROR_TYPE[name] ?? defaultStatus

    const info = {
      status,
      errorCode: entry.class.metadata.errorCode,
      title: entry.class.title,
      detail: entry.detail,
    }

    const label = `**${info.title}** — ${info.detail} \`errorCode: ${info.errorCode}\``

    if (!statusGroups[info.status]) statusGroups[info.status] = []
    statusGroups[info.status].push(label)
  }

  const responses: ErrorResponseConfig = {}
  for (const [status, descriptions] of Object.entries(statusGroups)) {
    responses[Number(status)] = {
      description: descriptions.join(' | '),
      content: { 'application/json': { schema: ErrorResponseSchema } },
    }
  }

  return responses
}
