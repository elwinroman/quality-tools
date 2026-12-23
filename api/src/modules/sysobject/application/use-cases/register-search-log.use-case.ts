import { Logger } from '@platform/observability/domain/logger'
import { RegisterSearchLogErrorException } from '@sysobject/application/exceptions/register-search-log-error.exception'
import { ForRecordingSearchLog } from '@sysobject/domain/ports/driven/for-recording-search-log.port'
import { SearchLog } from '@sysobject/domain/schemas/search-log'

export class RegisterSearchLogUseCase {
  constructor(
    private readonly recordingSearchLog: ForRecordingSearchLog,
    private readonly logger: Logger,
  ) {}

  async execute(searchLog: SearchLog): Promise<void> {
    const log = await this.recordingSearchLog.createSearchLog(searchLog)

    if (!log) throw new RegisterSearchLogErrorException(searchLog.search, searchLog.schema)

    this.logger.info('[sysobject] Log de búsqueda registrada en BD', {
      actionDetails: { search: searchLog },
    })
  }
}
