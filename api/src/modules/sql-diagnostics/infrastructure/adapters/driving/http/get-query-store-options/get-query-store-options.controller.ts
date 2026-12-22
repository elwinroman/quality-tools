import type { ForDiagnosingQueryStore } from '@sql-diagnostics/domain/ports/driving/for-diagnosing-query-store.port'
import type { NextFunction, Request, Response } from 'express'

/**
 * Expone las opciones públicas de filtrado de Query Store.
 * Sólo publica el DTO serializable; nunca los intervalos exactos internos del snapshot.
 */
export class GetQueryStoreOptionsController {
  constructor(private readonly diagnosingQueryStore: ForDiagnosingQueryStore) {}

  async run(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await this.diagnosingQueryStore.getQueryStoreOptions()

      return res.status(200).json({ correlationId: req.correlationId, data: result.options })
    } catch (err) {
      next(err)
    }
  }
}
