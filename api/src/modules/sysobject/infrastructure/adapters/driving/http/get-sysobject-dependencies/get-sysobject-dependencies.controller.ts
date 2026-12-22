import { ForResolvingSysObjectRelations } from '@sysobject/domain/ports/driving/for-resolving-sysobject-relations.port'
import { NextFunction, Request, Response } from 'express'

import { GetSysObjectDependenciesHttpDto, GetSysObjectDependenciesQuerySchema } from './get-sysobject-dependencies.http-dto'

export class GetSysObjectDependenciesController {
  constructor(private readonly resolvingSysObjectRelations: ForResolvingSysObjectRelations) {}

  async run(req: Request, res: Response, next: NextFunction) {
    const { name, schema } = req.query

    try {
      const dto: GetSysObjectDependenciesHttpDto = GetSysObjectDependenciesQuerySchema.parse({ name, schema })
      const result = await this.resolvingSysObjectRelations.getSysObjectDependencies(dto.name, dto.schema)

      return res.status(200).json({ correlationId: req.correlationId, meta: result.meta, data: result.data })
    } catch (err) {
      next(err)
    }
  }
}
