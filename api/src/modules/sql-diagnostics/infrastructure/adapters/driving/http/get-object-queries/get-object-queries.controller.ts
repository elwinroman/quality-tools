import type { ForReportingObjectQueries } from '@sql-diagnostics/domain/ports/driving/for-reporting-object-queries.port'
import type { NextFunction, Request, Response } from 'express'

import { QueryStoreWindowQuerySchema } from '../query-store-window.http-dto'

/**
 * Expone las sentencias internas de un objeto con sus métricas observadas de Query Store.
 * La ventana se ajusta hacia dentro a los intervalos cerrados reales; los huecos se informan aparte.
 */
export class GetObjectQueriesController {
  constructor(private readonly reportingObjectQueries: ForReportingObjectQueries) {}

  async run(req: Request, res: Response, next: NextFunction) {
    try {
      const { objectId, fromUtc, toUtc } = QueryStoreWindowQuerySchema.parse(req.query)
      const result = await this.reportingObjectQueries.getObjectQueries({ fromUtc, toUtcExclusive: toUtc }, objectId)

      return res.status(200).json({ correlationId: req.correlationId, data: result })
    } catch (err) {
      next(err)
    }
  }
}
