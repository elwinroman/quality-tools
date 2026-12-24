import { ForRecordingLoginAudit } from '@auth/domain/ports/driven/for-recording-login-audit.port'
import { LoginAudit } from '@auth/domain/schemas/login-audit'
import { Logger } from '@platform/logging/logger.port'

export class RegisterLoginAuditUseCase {
  constructor(
    private readonly recordingLoginAudit: ForRecordingLoginAudit,
    private readonly logger: Logger,
  ) {}

  async execute(loginAudit: LoginAudit): Promise<void> {
    try {
      const created = await this.recordingLoginAudit.createLoginAudit(loginAudit)

      if (!created) {
        this.logger.error('[auth] No se pudo registrar la auditoría de acceso', {
          actionDetails: { loginAudit },
        })
      }
    } catch (err) {
      // Best-effort
      this.logger.error('[auth] Error al registrar la auditoría de acceso', {
        actionDetails: { loginAudit },
        error: err instanceof Error ? err.message : String(err),
      })
    }
  }
}
