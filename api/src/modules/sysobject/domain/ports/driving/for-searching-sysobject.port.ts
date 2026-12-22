import { SysObjectSummary, TypeSysObject } from '@sysobject/domain/schemas/sysobject'

/**
 * Puerto driving para buscar sugerencias de objetos del sistema,
 * independiente del mecanismo de entrada que lo consuma.
 */
export interface ForSearchingSysObject {
  /**
   * Realiza una búsqueda de sugerencias de objetos del sistema, basada en el nombre parcial y tipo.
   *
   * @param name - Nombre parcial o completo del objeto a buscar.
   * @param type - Tipo de objeto (por ejemplo, 'P', 'FN', 'V', etc.).
   * @returns Una promesa que resuelve con una lista de objetos que coinciden con el criterio.
   */
  searchSuggestions(name: string, type: TypeSysObject): Promise<SysObjectSummary[]>
}
