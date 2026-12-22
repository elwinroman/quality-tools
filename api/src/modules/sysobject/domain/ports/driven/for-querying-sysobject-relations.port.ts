import { SysObjectDependency, SysObjectDependent, SysObjectRelationsResult } from '@sysobject/domain/schemas/sysobject'

/**
 * Puerto driven para consultar las relaciones de un objeto del sistema.
 */
export interface ForQueryingSysObjectRelations {
  /**
   * Busca los objetos que dependen del objeto indicado por esquema y nombre.
   *
   * Este contrato representa dependencias entrantes: objetos que referencian al objeto consultado.
   * Sirve para analizar impacto antes de modificar o eliminar un objeto SQL.
   *
   * @param name - Nombre del objeto consultado.
   * @param schema - Nombre del esquema al que pertenece el objeto consultado.
   * @returns Una promesa que resuelve con los objetos dependientes.
   */
  findDependentsBySchemaAndName(name: string, schema: string): Promise<SysObjectRelationsResult<SysObjectDependent>>

  /**
   * Busca los objetos usados por el objeto indicado por esquema y nombre.
   *
   * Este contrato representa dependencias salientes: objetos que el objeto consultado referencia.
   * Sirve para entender que necesita un objeto SQL para compilar o ejecutarse correctamente.
   *
   * @param name - Nombre del objeto consultado.
   * @param schema - Nombre del esquema al que pertenece el objeto consultado.
   * @returns Una promesa que resuelve con las dependencias del objeto.
   */
  findDependenciesBySchemaAndName(name: string, schema: string): Promise<SysObjectRelationsResult<SysObjectDependency>>
}
