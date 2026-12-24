import { ForManagingFavoritos } from '@favorito/domain/ports/driving/for-managing-favoritos.port'
import {
  FavoriteScopeContext,
  FavoriteScopeKind,
  FavoritoFilter,
  FavoritoInput,
  FavoritoRepoResponse,
  FavoritoResponse,
} from '@favorito/domain/schemas/favorito'
import { traceOperation } from '@platform/observability/trace-operation'
import { Meta } from '@shared/domain/schemas/meta'

import { GetAllFavoritosUseCase } from './use-cases/get-all-favorito.use-case'
import { RegisterFavoritoUseCase } from './use-cases/register-favorito.use-case'

/**
 * Servicio de aplicación de favorito: implementa el puerto driving y orquesta
 * los casos de uso. No contiene lógica de negocio; si una operación necesita
 * coordinar varios casos de uso (o una transacción), vive aquí.
 */
@traceOperation()
export class FavoritoService implements ForManagingFavoritos {
  constructor(
    private readonly registerFavoritoUC: RegisterFavoritoUseCase,
    private readonly getAllFavoritosUC: GetAllFavoritosUseCase,
  ) {}

  async registerFavorito(
    favoritoInput: FavoritoInput,
    context: FavoriteScopeContext,
    scopeKind: FavoriteScopeKind,
  ): Promise<{ data: FavoritoRepoResponse | null; message: string }> {
    return this.registerFavoritoUC.execute(favoritoInput, context, scopeKind)
  }

  async getAllFavoritos(filter: FavoritoFilter, limit: number): Promise<{ data: FavoritoResponse[]; meta: Meta }> {
    return this.getAllFavoritosUC.execute(filter, limit)
  }
}
