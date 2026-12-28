import type { RequestContext } from '@platform/context'
import { runWithRequestContext } from '@platform/context'
import { randomUUID } from 'crypto'
import { NextFunction, Request, Response } from 'express'

const CORRELATION_ID_HEADER = 'X-Correlation-Id'

/**
 * Middleware que abre el contexto de request (AsyncLocalStorage) y le asigna
 * correlationId/fuente. Toda request inicia sin identidad; auth la promueve al
 * validar el token.
 */
export function requestContextMiddleware(req: Request, res: Response, next: NextFunction) {
  // Genera un nuevo correlation_id
  const correlationId = req.get(CORRELATION_ID_HEADER) || randomUUID()
  req.correlationId = correlationId
  res.set(CORRELATION_ID_HEADER, correlationId)

  const context: RequestContext = {
    correlationId,
    source: {
      method: req.method,
      url: req.originalUrl,
      userAgent: req.headers['user-agent'] ?? 'N/A',
      ip: req.ip ?? 'N/A',
    },
    auth: {
      status: 'anonymous',
    },
    request: req,
  }

  // Al inicio de la petición en middleware se usa "run" para establecer un contexto global que persista incluso con asincronia
  runWithRequestContext(context, () => {
    next()
  })
}
