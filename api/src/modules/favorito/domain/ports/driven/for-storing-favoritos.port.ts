import { Favorito, FavoritoFilter, FavoritoRepoInput, FavoritoRepoResponse } from '@favorito/domain/schemas/favorito'
import { Meta } from '@shared/domain/schemas/meta'

/**
 * Puerto para almacenar y consultar objetos favoritos.
 */
export interface ForStoringFavoritos {
  /**
   * Crea un nuevo favorito o actualiza uno existente si ya fue registrado previamente
   * por el mismo usuario y con las mismas propiedades clave
   * (usuario + alcance + esquema + nombre de objeto).
   *
   * El alcance llega ya resuelto por la capa de aplicación.
   *
   * @param favoritoRepoInput - Datos del favorito, incluyendo el alcance concreto y el estado deseado (`isActive`).
   * @returns Un objeto con los datos persistidos, o `null` si no se escribió nada: porque se
   *          pidió desactivar un favorito que no existía, o porque la escritura no afectó filas.
   */
  createOrUpdate(favoritoRepoInput: FavoritoRepoInput): Promise<{ data: FavoritoRepoResponse } | null>

  /**
   * Recupera una lista paginada de favoritos según los criterios de búsqueda.
   *
   * @param filter - Filtros a aplicar (usuario, tipo de objeto, etc.).
   * @param limit - Cantidad máxima de resultados a retornar.
   * @returns Un objeto que contiene:
   *          - `data`: lista de favoritos encontrados.
   *          - `meta`: metainformación como total de registros o página actual.
   */
  findMany(filter: FavoritoFilter, limit: number): Promise<{ data: FavoritoRepoResponse[]; meta: Meta }>

  /**
   * Recupera un favorito por su ID. (sin consumidor actual)
   *
   * @param id - ID del favorito a recuperar.
   * @returns Un objeto `Favorito` si se encuentra, o `null` si no existe.
   */
  getById(id: number): Promise<Favorito | null>
}
