import { SysObjectDependency, SysObjectDependent, SysObjectRelationsResult } from '@sysobject/domain/schemas/sysobject'

/**
 * Puerto driving para resolver las relaciones de un objeto del sistema:
 * los objetos que dependen de él y los objetos que él usa.
 */
export interface ForResolvingSysObjectRelations {
  /**
   * Recupera los objetos que dependen del objeto indicado.
   *
   * En SQL Server este concepto corresponde a las entidades que referencian al objeto
   * consultado (`sys.dm_sql_referencing_entities`). Es decir, responde la pregunta:
   * "si cambio este objeto, que otros objetos podrian verse afectados?".
   *
   * @param name - Nombre del objeto consultado.
   * @param schema - Nombre del esquema al que pertenece el objeto consultado.
   * @returns Una promesa que resuelve con los objetos dependientes.
   */
  getSysObjectDependents(name: string, schema: string): Promise<SysObjectRelationsResult<SysObjectDependent>>

  /**
   * Recupera los objetos usados por el objeto indicado.
   *
   * En SQL Server este concepto corresponde a las entidades referenciadas por el objeto
   * consultado (`sys.dm_sql_referenced_entities`). Es decir, responde la pregunta:
   * "que objetos necesita este objeto para funcionar?".
   *
   * @param name - Nombre del objeto consultado.
   * @param schema - Nombre del esquema al que pertenece el objeto consultado.
   * @returns Una promesa que resuelve con las dependencias del objeto.
   */
  getSysObjectDependencies(name: string, schema: string): Promise<SysObjectRelationsResult<SysObjectDependency>>
}
