import { ForStoringFavoritos } from '@favorito/domain/ports/driven/for-storing-favoritos.port'
import {
  FavoriteScopeContext,
  FavoriteScopeKind,
  FavoritoInput,
  FavoritoRepoResponse,
  resolveFavoriteScope,
} from '@favorito/domain/schemas/favorito'
import { Logger } from '@platform/observability/domain/logger'

export class RegisterFavoritoUseCase {
  constructor(
    private readonly storingFavoritos: ForStoringFavoritos,
    private readonly logger: Logger,
  ) {}

  async execute(
    favoritoInput: FavoritoInput,
    context: FavoriteScopeContext,
    scopeKind: FavoriteScopeKind,
  ): Promise<{ data: FavoritoRepoResponse | null; message: string }> {
    const objectRef = `${favoritoInput.schema}.${favoritoInput.objectName}`
    const scope = resolveFavoriteScope(scopeKind, context)

    const newFavorito = await this.storingFavoritos.createOrUpdate({
      ...favoritoInput,
      scope,
      date: new Date(), // fecha actual
    })

    if (!newFavorito) {
      if (favoritoInput.isActive) throw new Error('Error al insertar o updatear un favorito')

      this.logger.warn('[favorito] Se pidió desactivar un favorito inexistente', {
        actionDetails: { userId: favoritoInput.idUser, schema: favoritoInput.schema, objectName: favoritoInput.objectName },
      })

      return { data: null, message: `El favorito '${objectRef}' ya estaba quitado.` }
    }

    const message = newFavorito.data.isActive ? `Favorito '${objectRef}' agregado.` : `Favorito '${objectRef}' quitado.`

    this.logger.info('[favorito] Favorito registrado', {
      actionDetails: {
        favoritoId: newFavorito.data.id,
        userId: favoritoInput.idUser,
        schema: favoritoInput.schema,
        objectName: favoritoInput.objectName,
        type: favoritoInput.type,
        isActive: favoritoInput.isActive,
      },
    })

    return { data: newFavorito.data, message }
  }
}
