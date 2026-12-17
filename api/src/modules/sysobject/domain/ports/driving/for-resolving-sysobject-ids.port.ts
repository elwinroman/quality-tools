/**
 * Objeto del sistema identificado por esquema y nombre, usado para resolver
 * su ID interno. Es estructuralmente compatible con el `SysObject` de cada
 * contexto consumidor, de modo que ningún contexto depende del dominio de sysobject.
 */
export interface SysObjectIdentifier {
  schema: string
  name: string
}

/**
 * Puerto driving que publica la resolución de IDs internos de objetos del
 * sistema por esquema y nombre, para que otros módulos la consuman sin
 * conocer el adaptador que la implementa.
 */
export interface ForResolvingSysObjectIds {
  findIDsByNameAndSchema(objects: SysObjectIdentifier[]): Promise<(number | null)[]>
}
