/**
 * Identificador estructural de un objeto del sistema (esquema + nombre),
 * en término del contexto consumidor; no depende del dominio de sysobject.
 */
export interface ObjectIdentifier {
  schema: string
  name: string
}

/**
 * Puerto driven (secundario) del contexto: resuelve el ID interno de un objeto
 * del sistema a partir de su esquema y nombre. El adaptador traduce hacia el
 * módulo sysobject, manteniendo el límite entre ambos hexágonos.
 */
export interface ForResolvingObjectIds {
  /**
   * Recupera los IDs internos de los objetos del sistema a partir de su esquema y nombre.
   *
   * @param objects - Lista de objetos del sistema, con esquema y nombre, para los cuales se desea obtener el ID.
   * @returns Una promesa que resuelve a un array con un ID por objeto proporcionado, en el mismo orden.
   *          El ID es `null` cuando `OBJECT_ID(...)` no encuentra el objeto porque ya no existe.
   */
  findIDsByNameAndSchema(objects: ObjectIdentifier[]): Promise<(number | null)[]>
}
