import type { ObjectQueryPerformance } from '../../object-query'

/** Ventana semiabierta sobre el inicio UTC de intervalos de Query Store para el objeto solicitado. */
export interface ObjectQueriesQuery {
  objectId: number
  fromIntervalStartUtc: Date
  toIntervalStartUtcExclusive: Date
}

export interface ForQueryingObjectQueries {
  findObjectQueriesByIntervalStartWindow(query: ObjectQueriesQuery): Promise<ObjectQueryPerformance[]>
}
