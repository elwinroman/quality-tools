import { PermissionRol } from '@sysobject/domain/schemas/permission-rol'
import { SysObject, SysObjectSummary, ValidTypeSysObject } from '@sysobject/domain/schemas/sysobject'

/**
 * Puerto driven para consultar objetos del sistema (sin tablas de usuario).
 */
export interface ForQueryingSysObject {
  /**
   * Obtiene un objeto del sistema por esquema y nombre. No incluye el objeto de tipo USER_TABLE.
   *
   * @param schema - Nombre del esquema.
   * @param name - Nombre del objeto.
   * @returns Una promesa que resuelve con el objeto si existe, o `null` si no se encuentra.
   */
  getBySchemaAndName(schema: string, name: string): Promise<SysObject | null>

  /**
   * Recupera la lista de roles con permisos asociados a un objeto determinado.
   *
   * @param id - Identificador del objeto.
   * @returns Una promesa que resuelve con un arreglo de `PermissionRol`.
   */
  getRolesById(id: number): Promise<PermissionRol[]>

  /**
   * Busca objetos del sistema por nombre parcial y tipo (ej. procedimiento, vista, función, etc.).
   *
   * @param name - Nombre o parte del nombre del objeto.
   * @param types - Tipos válidos del objeto (ej. 'P', 'FN', 'V', etc.).
   * @returns Una promesa que resuelve con una lista de objetos coincidentes.
   */
  findByNameAndType(name: string, types: ValidTypeSysObject[]): Promise<SysObjectSummary[]>
}
