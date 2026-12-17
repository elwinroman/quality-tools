/** Etiqueta de la operación de base de datos que falló. */
export type DatabaseOperation = 'query' | 'execute'

/**
 * Anotación de diagnóstico que el ejecutor adjunta al error crudo del driver:
 * qué operación y qué statement (o procedimiento) fallaron.
 *
 * Se anota directamente sobre la instancia del error (sin reemplazarla) para que
 * el reporte pueda leer el SQL que falló sin necesitar un contexto de request
 * separado. Las credenciales y los valores de parámetros nunca se anotan.
 */
export interface DatabaseErrorAnnotation {
  operation: DatabaseOperation
  statement: string
}

/** Anota el error crudo del driver sin reemplazarlo: la instancia se propaga intacta. */
export function annotateDatabaseError(err: unknown, operation: DatabaseOperation, statement: string): void {
  if (err instanceof Error) {
    Object.assign(err, { operation, statement })
  }
}

/** Lee la anotación si el error la porta; `undefined` en caso contrario. */
export function getDatabaseErrorAnnotation(err: unknown): DatabaseErrorAnnotation | undefined {
  if (err instanceof Error && typeof (err as Partial<DatabaseErrorAnnotation>).statement === 'string') {
    const annotation = err as Error & DatabaseErrorAnnotation
    return { operation: annotation.operation, statement: annotation.statement }
  }

  return undefined
}
