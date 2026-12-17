import { BaseError } from '@core/exceptions/base-error'
import { BusinessError } from '@core/exceptions/business-error'
import { SafeInternalServerErrorException, ValidationException } from '@core/exceptions/http'
import { TechnicalError } from '@core/exceptions/technical-error'
import { logger } from '@core/observability/infrastructure/logging/logger-instance'
import { isMSSQLError, mapMSSQLError } from '@core/store/mssql/map-mssql-error.mapper'
import { NextFunction, Request, Response } from 'express'
import { ZodError } from 'zod'

import { NODE_ENV } from '@/config/enviroment'

import { sentryScopeError } from '../sentry/sentryScopeError'
import { formatZodErrors } from '../utils/format-zod-errors.util'

/**
 * Middleware global para manejo de errores.
 *
 * Los errores son AUTO-CONTENIDOS: cada excepción define su propio
 * status HTTP y código de error en la propiedad `metadata`.
 * La clasificación es por NATURALEZA, no por capa.
 *
 * Flujo:
 * - ZodError → ValidationException (422)
 * - Error crudo de MSSQL (RequestError/ConnectionError/PreparedStatementError/TransactionError)
 *   → excepción técnica mapeada y SafeInternalServerErrorException (500, enmascarado).
 *   El ejecutor ya no envuelve errores: la clasificación de errores de base de datos vive aquí.
 * - BusinessError (reglas de negocio, validaciones, auth) → Se expone al cliente (status/code del error)
 * - TechnicalError (fallos del servidor o de una dependencia) → SafeInternalServerErrorException (500, enmascarado)
 * - Otros → SafeInternalServerErrorException (500, fallback, enmascarado)
 */
export function handleErrorMiddleware(err: unknown, req: Request, res: Response, _next: NextFunction) {
  let error: BaseError
  let invalidParams: unknown = undefined

  switch (true) {
    // Errores de validación (Zod)
    case err instanceof ZodError: {
      invalidParams = err.errors
      const messages = formatZodErrors(err.errors)
      error = new ValidationException(messages)
      logger.warn(error.message, { err: error })
      break
    }

    // Errores crudos de MSSQL: el ejecutor no los transforma, la clasificación es global
    case isMSSQLError(err): {
      sentryScopeError(err)
      const infraError = mapMSSQLError(err)
      logger.error(infraError.message, { err: infraError })

      // Enmascara detalles técnicos para el cliente
      error = new SafeInternalServerErrorException(
        'No se pudo completar la operación con la base de datos. Si el problema persiste, contacte con el administrador.',
      )
      break
    }

    // Errores de negocio: el cliente/usuario/config puede corregirlos - SE EXPONEN al cliente
    case err instanceof BusinessError: {
      const level = err.metadata.logLevel ?? 'warn'
      logger[level](err.message, { err })
      error = err
      break
    }

    // Errores técnicos (fallos del servidor o de una dependencia, incluye los fallos
    // de base de datos no clasificados) - SE ENMASCARAN
    case err instanceof TechnicalError:
      sentryScopeError(err)
      logger.error(err.message, { err })
      error = new SafeInternalServerErrorException()
      break

    // Errores no controlados - SE ENMASCARAN
    default: {
      sentryScopeError(err)
      if (err instanceof Error) {
        logger.error(`[unhandled] ${err.name}: ${err.message}`, { err })
      } else {
        logger.error('[unhandled] Error desconocido', { err })
      }
      error = new SafeInternalServerErrorException()
      break
    }
  }

  // Construye respuesta usando metadata del error (AUTO-CONTENIDO)
  const errorApiResponse = {
    correlationId: req.correlationId,
    error: {
      type: error.type,
      title: error.title,
      status: error.status,
      detail: error.detail,
      errorCode: error.errorCode,
      invalidParams,
      // Stack trace solo en desarrollo
      ...(NODE_ENV === 'development' && {
        stack: error.stack,
        cause: error.cause?.message,
      }),
    },
  }

  return res.status(error.status).json(errorApiResponse)
}
