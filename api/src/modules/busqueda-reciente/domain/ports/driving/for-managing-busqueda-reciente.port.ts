import {
  BusquedaRecienteContext,
  BusquedaRecienteFilter,
  BusquedaRecienteResponse,
} from '@busqueda-reciente/domain/schemas/busqueda-reciente'
import { Meta } from '@shared/domain/schemas/meta'

/**
 * Puerto driving para gestionar búsquedas recientes.
 * Expone las operaciones de consulta y eliminación de búsquedas recientes,
 * independiente del mecanismo de entrada que lo consuma.
 */
export interface ForManagingBusquedaReciente {
  /**
   * Recupera una lista de búsquedas recientes filtradas según los criterios proporcionados.
   *
   * @param filter - Filtros para aplicar a la búsqueda (usuario, base de datos, tipo de objeto, etc.).
   * @param limit - Límite máximo de resultados a devolver.
   * @returns Una promesa que resuelve a un objeto con la lista de búsquedas recientes (`data`)
   *          y metainformación como el total de registros (`meta`).
   */
  getAllBusquedaReciente(filter: BusquedaRecienteFilter, limit: number): Promise<{ data: BusquedaRecienteResponse[]; meta: Meta }>

  /**
   * Elimina una búsqueda reciente por su ID.
   *
   * @param id - ID de la búsqueda reciente a eliminar.
   * @param context - Contexto de ejecución que incluye el ID del usuario y la base de datos.
   * @returns Una promesa que resuelve a un string con un mensaje de confirmación o estado.
   */
  deleteBusquedaReciente(id: string, context: BusquedaRecienteContext): Promise<string>
}
