import { LogObjectContext, LogProdObjectContext } from '@sysobject/domain/schemas/log-object-context'
import { PermissionRol } from '@sysobject/domain/schemas/permission-rol'
import { SysObject } from '@sysobject/domain/schemas/sysobject'
import { Usertable } from '@sysobject/domain/schemas/usertable'

/**
 * Puerto driving para recuperar objetos del sistema y sus permisos.
 * Expone la recuperación de un objeto, una tabla de usuario o un objeto de producción,
 * independiente del mecanismo de entrada que lo consuma.
 */
export interface ForRetrievingSysObject {
  /**
   * Recupera un objeto del sistema por esquema y nombre, incluyendo los roles con permisos sobre él.
   *
   * @param schema - Nombre del esquema.
   * @param name - Nombre del objeto.
   * @param log - Contexto para el registro de trazabilidad.
   * @returns Una promesa que resuelve con el objeto y sus permisos asociados.
   */
  getSysObjectBySchemaAndName(schema: string, name: string, log: LogObjectContext): Promise<SysObject & { permission: PermissionRol[] }>

  /**
   * Recupera una tabla de usuario por esquema y nombre.
   *
   * @param schema - Nombre del esquema.
   * @param name - Nombre de la tabla.
   * @param log - Contexto para el registro de trazabilidad.
   * @returns Una promesa que resuelve con la tabla de usuario correspondiente.
   */
  getSysUsertableBySchemaAndName(schema: string, name: string, log: LogObjectContext): Promise<Usertable>

  /**
   * Recupera un objeto del sistema desde el entorno de producción, incluyendo los roles con permisos sobre él.
   *
   * @param name - Nombre del objeto a recuperar.
   * @param schema - Nombre del esquema al que pertenece el objeto.
   * @param actionType - Tipo de acción realizado (recuperación por comparación, recuperación por búsqueda normal).
   * @param log - Contexto para el registro de trazabilidad.
   * @returns Una promesa que resuelve con el objeto y sus permisos asociados.
   */
  getProdSysObject(
    name: string,
    schema: string,
    actionType: number,
    log: LogProdObjectContext,
  ): Promise<SysObject & { permission: PermissionRol[] }>
}
