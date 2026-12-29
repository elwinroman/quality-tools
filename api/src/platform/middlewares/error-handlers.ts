import { BaseError } from '@platform/exceptions/base-error'
import { BusinessError } from '@platform/exceptions/business-error'
import { ValidationException } from '@platform/exceptions/http'
import { TechnicalError } from '@platform/exceptions/technical-error'
import { logger } from '@platform/logging/logger-instance'
import { ZodError } from 'zod'

import { sentryScopeError } from '../sentry/sentryScopeError'
import { formatZodErrors } from '../utils/format-zod-errors.util'
import { ErrorBody, MASKED_INTERNAL_ERROR_BODY, toHttpStatus } from './error-to-http.mapper'

/** Resultado de clasificar un error: status HTTP, cuerpo público y, si aplica, params inválidos. */
export interface ErrorHandlingResult {
  status: number
  body: ErrorBody
  invalidParams?: unknown
}

/** Un eslabón de la cadena de clasificación de errores. */
export interface ErrorHandler {
  canHandle(err: unknown): boolean
  handle(err: unknown): ErrorHandlingResult
}

function toBody(error: BaseError): ErrorBody {
  return { type: error.type, title: error.title, detail: error.detail, errorCode: error.errorCode }
}

const zodErrorHandler: ErrorHandler = {
  canHandle: err => err instanceof ZodError,
  handle: err => {
    const zod = err as ZodError
    const validation = new ValidationException(formatZodErrors(zod.issues))
    const status = toHttpStatus(validation)
    logger.warn(validation.message, { err: validation, 'http.response.status_code': status })
    return { status, body: toBody(validation), invalidParams: zod.issues }
  },
}

const businessErrorHandler: ErrorHandler = {
  canHandle: err => err instanceof BusinessError,
  handle: err => {
    const business = err as BusinessError
    const status = toHttpStatus(business)
    const level = business.metadata.logLevel ?? 'warn'
    logger[level](business.message, { err: business, 'http.response.status_code': status })
    return { status, body: toBody(business) }
  },
}

const technicalErrorHandler: ErrorHandler = {
  canHandle: err => err instanceof TechnicalError,
  handle: err => {
    sentryScopeError(err)
    const technical = err as TechnicalError
    const publicResponse = technical.publicResponse
    const status = publicResponse?.status ?? 500
    logger.error(technical.message, { err, 'http.response.status_code': status })

    if (!publicResponse) return { status, body: MASKED_INTERNAL_ERROR_BODY }

    return {
      status,
      body: {
        type: 'about:blank',
        title: publicResponse.title,
        detail: publicResponse.detail,
        errorCode: MASKED_INTERNAL_ERROR_BODY.errorCode,
        ...(publicResponse.reason && { reason: publicResponse.reason }),
      },
    }
  },
}

/** Fallback: errores no controlados, siempre enmascarados. */
const fallbackErrorHandler: ErrorHandler = {
  canHandle: () => true,
  handle: err => {
    sentryScopeError(err)
    if (err instanceof Error) {
      logger.error(`[unhandled] ${err.name}: ${err.message}`, { err, 'http.response.status_code': 500 })
    } else {
      logger.error('[unhandled] Error desconocido', { err, 'http.response.status_code': 500 })
    }
    return { status: 500, body: MASKED_INTERNAL_ERROR_BODY }
  },
}

/**
 * Cadena de clasificación de errores (Chain of Responsibility).
 * El orden importa: el primer handler que matchea es el que responde.
 */
export const ERROR_HANDLERS: readonly ErrorHandler[] = [zodErrorHandler, businessErrorHandler, technicalErrorHandler]

/** Resuelve el primer handler que puede manejar el error; si ninguno, el fallback. */
export function resolveErrorHandler(err: unknown): ErrorHandler {
  return ERROR_HANDLERS.find(handler => handler.canHandle(err)) ?? fallbackErrorHandler
}
