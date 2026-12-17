import { Logger } from '@core/observability/domain/logger'
import { ForLogRepository, SearchLog } from '@sysobject/domain/ports/driven/for-log-repository.port'
import { RegisterSearchLogErrorException } from '@sysobject/infrastructure/exceptions/register-search-log-error.exception'

export class RegisterSearchLogUseCase {
  constructor(
    private readonly logRepository: ForLogRepository,
    private readonly logger: Logger,
  ) {}

  async execute(searchLog: SearchLog): Promise<void> {
    const log = await this.logRepository.createSearchLog(searchLog)

    if (!log) throw new RegisterSearchLogErrorException(searchLog.search, searchLog.schema)

    this.logger.info('[sysobject] Log de búsqueda registrada en BD', {
      actionDetails: { search: searchLog },
    })
  }
}
