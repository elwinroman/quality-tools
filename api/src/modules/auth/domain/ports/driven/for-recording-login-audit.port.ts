import { LoginAudit } from '@auth/domain/schemas/login-audit'

/**
 * Puerto driven para registrar la auditoría de accesos (login).
 */
export interface ForRecordingLoginAudit {
  /**
   * Registra un acceso en la auditoría.
   *
   * @param loginAudit - Datos del acceso a registrar.
   * @returns `true` si el registro se escribió correctamente, `false` si no.
   */
  createLoginAudit(loginAudit: LoginAudit): Promise<boolean>
}
