import { RefreshRotationStatus, type RefreshTokenState } from '@auth/domain/value-objects/refresh-token-state'
import { StoreCredentials, StoreUserSchema } from '@shared/domain/store'

/** Credenciales de sesión con su origen (siempre usuario, en este almacén). */
export type SessionCredentials = StoreCredentials

/** Metadatos que identifican la sesión (dispositivo/origen del login). */
export interface SessionMetadata {
  userAgent: string
  ip: string
  createdAt: Date
}

/** Refresh que reemplaza al vigente cuando la rotación es exitosa. */
export interface RefreshReplacement {
  jti: string
  exp: number
}

/**
 * Resultado de rotar el refresh de una sesión.
 * - `rotated`: el `jti` presentado era el vigente y se reemplazó.
 * - `grace`: el `jti` presentado es el inmediatamente anterior dentro de la ventana de gracia;
 *   no se rota, se informa el refresh vigente para re-firmarlo.
 * - `reused`: el `jti` presentado no es el vigente ni el anterior en gracia (posible robo).
 * - `missing`: la sesión no existe o no tiene estado de rotación (formato previo).
 * - `conflict`: se agotaron los reintentos por escrituras concurrentes.
 */
export type RefreshRotationResult =
  | { status: RefreshRotationStatus.Rotated }
  | { status: RefreshRotationStatus.Grace; current: RefreshTokenState }
  | { status: RefreshRotationStatus.Reused }
  | { status: RefreshRotationStatus.Missing }
  | { status: RefreshRotationStatus.Conflict }

/**
 * Resultado de un reemplazo preparado de la base de datos seleccionada.
 * `committed` es `false` cuando el blob de sesión cambió entre la preparación
 * y la confirmación, así que el llamador decide cómo traducir el conflicto; el
 * adaptador nunca lanza excepción por ello.
 */
export interface SelectedDatabaseUpdateResult {
  committed: boolean
}

/**
 * Difiere un reemplazo de la base de datos seleccionada después de verificar que la
 * sesión sigue viva. La actualización preparada es estado de una sola sesión: los
 * llamadores validan la base de datos antes de confirmar, y los fallos de
 * confirmación se propagan.
 */
export interface PreparedSelectedDatabaseUpdate {
  commit(credentials: StoreUserSchema): Promise<SelectedDatabaseUpdateResult>
}

/**
 * Es responsable de la persistencia y recuperación de credenciales ligadas a
 * una sesión autenticada, aplicando en el límite de almacenamiento la política
 * de transformación de credenciales seleccionada en la composición. Esa
 * política puede ser de paso directo o criptográfica.
 *
 * Las credenciales guardadas viven durante el tiempo de vida configurado de la
 * sesión. Las lecturas devuelven copias en texto plano o `null` cuando no
 * existe sesión. Preparar una actualización debe rechazar sesiones expiradas o
 * inexistentes, y el almacenamiento conserva la expiración propia de la sesión
 * cuando se confirma el reemplazo. Los fallos de almacenamiento y de la
 * transformación configurada se propagan sin respaldo alternativo.
 *
 * La sesión es la única fuente de verdad del refresh: guarda el `jti` vigente y el
 * inmediatamente anterior. `rotateRefreshToken` reemplaza el estado de forma atómica
 * y conserva la expiración de la sesión; la ventana de gracia solo cubre al anterior.
 */
export interface ForStoringSessionCredentials {
  save(
    userId: number,
    sessionId: string,
    credentials: StoreUserSchema,
    metadata: SessionMetadata,
    refresh: RefreshTokenState,
  ): Promise<void>
  find(userId: number, sessionId: string): Promise<SessionCredentials | null>
  delete(userId: number, sessionId: string): Promise<void>
  prepareSelectedDatabaseUpdate(userId: number, sessionId: string): Promise<PreparedSelectedDatabaseUpdate>
  rotateRefreshToken(
    userId: number,
    sessionId: string,
    presentedJti: string,
    replacement: RefreshReplacement,
    graceSeconds: number,
  ): Promise<RefreshRotationResult>
}
