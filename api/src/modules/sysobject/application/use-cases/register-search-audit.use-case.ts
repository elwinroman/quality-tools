import { Logger } from '@platform/logging/logger.port'
import { ForRecordingSearchAudit } from '@sysobject/domain/ports/driven/for-recording-search-audit.port'
import { SearchAudit } from '@sysobject/domain/schemas/search-audit'

export class RegisterSearchAuditUseCase {
  constructor(
    private readonly recordingSearchAudit: ForRecordingSearchAudit,
    private readonly logger: Logger,
  ) {}

  async execute(searchAudit: SearchAudit): Promise<void> {
    try {
      const created = await this.recordingSearchAudit.createSearchAudit(searchAudit)

      if (!created) {
        this.logger.error('[sysobject] No se pudo registrar la auditoría de búsqueda', {
          actionDetails: { search: searchAudit },
        })
        return
      }

      this.logger.info('[sysobject] Log de búsqueda registrada en BD', {
        actionDetails: { search: searchAudit },
      })
    } catch (err) {
      // Best-effort
      this.logger.error('[sysobject] Error al registrar la auditoría de búsqueda', {
        actionDetails: { search: searchAudit },
        error: err instanceof Error ? err.message : String(err),
      })
    }
  }
}
