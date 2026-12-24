import { Logger } from '@platform/logging/logger.port'
import { traceOperation } from '@platform/observability/trace-operation'
import { ForQueryingSysObject } from '@sysobject/domain/ports/driven/for-querying-sysobject.port'
import { ForSearchingSysObject } from '@sysobject/domain/ports/driving/for-searching-sysobject.port'
import { resolveTypeSysObjectValues, SysObjectSummary, TypeSysObject } from '@sysobject/domain/schemas/sysobject'

@traceOperation()
export class SearchSuggestionsUseCase implements ForSearchingSysObject {
  constructor(
    private readonly queryingSysObject: ForQueryingSysObject,
    private readonly logger: Logger,
  ) {}

  async searchSuggestions(name: string, type: TypeSysObject): Promise<SysObjectSummary[]> {
    const types = resolveTypeSysObjectValues(type)
    const suggestions = await this.queryingSysObject.findByNameAndType(name, types)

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
