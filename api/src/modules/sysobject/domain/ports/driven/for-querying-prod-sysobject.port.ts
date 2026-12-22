import { PermissionRol } from '@sysobject/domain/schemas/permission-rol'
import { SysObject } from '@sysobject/domain/schemas/sysobject'

/**
 * Puerto driven para consultar objetos del sistema desde el entorno de producción.
 */
export interface ForQueryingProdSysObject {
  /**
   * Obtiene un objeto del sistema (`SysObject`) por su nombre y esquema. No incluye el objeto de tipo USER_TABLE.
   *
   * @param name - Nombre del objeto.
   * @param schema - Nombre del esquema.
   * @returns Una promesa que resuelve con el objeto si existe, o `null` si no se encuentra.
   */
  getByNameAndSchema(name: string, schema: string): Promise<SysObject | null>

  /**
   * Recupera la lista de roles con permisos asociados a un objeto determinado.
   *
   * @param id - Identificador del objeto.
   * @returns Una promesa que resuelve con un arreglo de `PermissionRol`.
   */
  getRolesById(id: number): Promise<PermissionRol[]>
}
