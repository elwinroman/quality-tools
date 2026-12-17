import { Logger } from '@core/observability/domain/logger'
import { ForSysObjectRepository } from '@sysobject/domain/ports/driven/for-sysobject-repository.port'
import { resolveTypeSysObjectValues, SysObjectSummary, TypeSysObject } from '@sysobject/domain/schemas/sysobject'

export class SearchSuggestionsUseCase {
  constructor(
    private readonly sysObjectRepository: ForSysObjectRepository,
    private readonly logger: Logger,
  ) {}

  async execute(name: string, type: TypeSysObject): Promise<SysObjectSummary[]> {
    const types = resolveTypeSysObjectValues(type)
    const suggestions = await this.sysObjectRepository.findByNameAndType(name, types)

    this.logger.info('[sysobject] Resultados de búsqueda de objetos obtenidos', {
      actionDetails: {
        searchTerm: name,
        type,
        resultsCount: suggestions.length,
      },
    })

    return suggestions
  }
}
