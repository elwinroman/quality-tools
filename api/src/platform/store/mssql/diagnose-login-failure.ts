import type { StoreCredentials } from '@shared/domain/store'

/** Resultado de diagnosticar un fallo de login SQL (`ELOGIN`). */
export type LoginFailureDiagnosis = 'credentials_rejected' | 'database_unavailable'

/** Ejecuta una operación contra `master` con las mismas credenciales; debe rechazar si el login falla. */
export type MasterLoginProbe = (masterStore: StoreCredentials) => Promise<unknown>

/**
 * Un `ELOGIN` de SQL Server puede significar credenciales inválidas o una base de datos
 * no disponible (offline, en restauración, sin acceso). Se sondea el login contra `master`
 * con las mismas credenciales: si responde, el servidor acepta las credenciales y el
 * problema es la base de datos destino.
 */
export async function diagnoseLoginFailure(store: StoreCredentials, probe: MasterLoginProbe): Promise<LoginFailureDiagnosis> {
  const masterStore: StoreCredentials = {
    credentials: { ...store.credentials, database: 'master' },
    origin: store.origin,
  }

  try {
    await probe(masterStore)
    return 'database_unavailable'
  } catch {
    return 'credentials_rejected'
  }
}
