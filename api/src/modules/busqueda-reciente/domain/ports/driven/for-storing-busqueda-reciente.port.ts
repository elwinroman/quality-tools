import {
  BusquedaReciente,
  BusquedaRecienteContext,
  BusquedaRecienteFilter,
  BusquedaRecienteInput,
  BusquedaRecienteRepoResponse,
} from '@busqueda-reciente/domain/schemas/busqueda-reciente'
import { Meta } from '@shared/domain/schemas/meta'

/**
 * Puerto para el almacén de búsquedas recientes.
 * Guarda, lee y elimina las búsquedas recientes de un usuario en una base de datos.
 */
export interface ForStoringBusquedaReciente {
  /**
   * Crea o actualiza una búsqueda reciente.
   * @param busquedaRecienteInput - Datos de entrada de la búsqueda reciente.
   */
  createOrUpdate(busquedaRecienteInput: BusquedaRecienteInput): Promise<void>

  /**
   * Elimina una búsqueda reciente por su ID (hash MD5).
   * @param id - Hash ID de la búsqueda reciente a eliminar.
   * @returns `true` si se eliminó correctamente, `false` si no existía.
   */
  deleteById(id: string): Promise<boolean>

  /**
   * Recupera múltiples búsquedas recientes según un filtro y un límite.
   *
   * @param filter - Criterios de búsqueda, como ID de usuario, base de datos y tipo.
   * @param limit - Número máximo de resultados a retornar.
   * @returns Un objeto con el array de búsquedas recientes y metainformación de paginación.
   */
  findMany(filter: BusquedaRecienteFilter, limit: number): Promise<{ data: BusquedaRecienteRepoResponse[]; meta: Meta }>

  /**
   * Recupera una búsqueda reciente por su ID (hash MD5).
   *
   * @param id - Hash ID de la búsqueda reciente a recuperar.
   * @param context - Contexto que identifica al usuario y la base de datos.
   * @returns Un objeto `BusquedaReciente` si se encuentra, o `null` si no existe.
   */
  getById(id: string, context: BusquedaRecienteContext): Promise<BusquedaReciente | null>
}
