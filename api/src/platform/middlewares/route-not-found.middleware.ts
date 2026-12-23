import { RouteNotFoundException } from '@platform/exceptions/http'
import { NextFunction, Request, Response } from 'express'

export function routeNotFoundMiddleware(_req: Request, _res: Response, next: NextFunction) {
  next(new RouteNotFoundException())
}
