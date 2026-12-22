import { ForResolvingSysObjectRelations } from '@sysobject/domain/ports/driving/for-resolving-sysobject-relations.port'
import { NextFunction, Request, Response } from 'express'

import { GetSysObjectDependentsHttpDto, GetSysObjectDependentsQuerySchema } from './get-sysobject-dependents.http-dto'

export class GetSysObjectDependentsController {
  constructor(private readonly resolvingSysObjectRelations: ForResolvingSysObjectRelations) {}

  async run(req: Request, res: Response, next: NextFunction) {
    const { name, schema } = req.query

    try {
      const dto: GetSysObjectDependentsHttpDto = GetSysObjectDependentsQuerySchema.parse({ name, schema })
      const result = await this.resolvingSysObjectRelations.getSysObjectDependents(dto.name, dto.schema)

      return res.status(200).json({ correlationId: req.correlationId, meta: result.meta, data: result.data })
    } catch (err) {
      next(err)
    }
  }
}
