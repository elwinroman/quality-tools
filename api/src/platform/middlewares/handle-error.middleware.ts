import { BaseError } from '@platform/exceptions/base-error'
import { NextFunction, Request, Response } from 'express'

import { NODE_ENV } from '@/config/enviroment'
import { MODE } from '@/constants/commons'

import { resolveErrorHandler } from './error-handlers'

/**
 * Middleware global de errores.
 *
 * La clasificación por naturaleza y el mapeo a HTTP viven en la cadena de handlers
 * (Chain of Responsibility): ZodError → 422; MSSQL crudo → 500 enmascarado;
 * BusinessError → expuesto con su status vía mapper; TechnicalError / no controlado → 500.
 */
export function handleErrorMiddleware(err: unknown, req: Request, res: Response, _next: NextFunction) {
  const { status, body, invalidParams } = resolveErrorHandler(err).handle(err)

  return res.status(status).json({
    correlationId: req.correlationId,
    error: {
      type: body.type,
      ...(body.reason && { reason: body.reason }),
      title: body.title,
      status,
      detail: body.detail,
      errorCode: body.errorCode,
      invalidParams,
      // Stack trace solo en desarrollo
      ...(NODE_ENV === MODE.development &&
        err instanceof Error && {
          stack: err.stack,
          cause: err instanceof BaseError ? err.cause?.message : undefined,
        }),
    },
  })
}
