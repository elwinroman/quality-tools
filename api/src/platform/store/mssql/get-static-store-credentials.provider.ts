import { credentialCipher } from '@platform/crypto'
import { CredentialOrigin } from '@shared/domain/credential-origin'
import { StoreCredentials, StoreUserSchema } from '@shared/domain/store'

import {
  DBNAME,
  DBPASSWORD,
  DBSERVER,
  DBUSERNAME,
  PREPROD_DBNAME,
  PREPROD_DBPASSWORD,
  PREPROD_DBSERVER,
  PREPROD_DBUSERNAME,
} from '@/config/enviroment'

import { DatabaseName } from '../schemas/database.enum'

/** Credenciales estáticas cifradas tal como llegan del entorno. */
const STATIC_CREDENTIALS: Record<DatabaseName, StoreUserSchema> = {
  [DatabaseName.PREPROD]: {
    host: PREPROD_DBSERVER,
    database: PREPROD_DBNAME,
    user: PREPROD_DBUSERNAME,
    password: PREPROD_DBPASSWORD,
  },
  [DatabaseName.APP]: {
    host: DBSERVER,
    database: DBNAME,
    user: DBUSERNAME,
    password: DBPASSWORD,
  },
}

const staticCredentialsCache = new Map<DatabaseName, StoreCredentials>()

/**
 * Retorna las credenciales internas de la base de datos según el nombre y el origen (Aplicación).
 * Se descifran una sola vez por BD y quedan en memoria para el resto del proceso.
 * @throws {Error} Si el nombre de base de datos no existe o credenciales no disponibles
 */
export function getStaticDatabaseCredentials(name: DatabaseName): StoreCredentials {
  if (!(name in STATIC_CREDENTIALS)) throw new Error(`Nombre de base de datos no estática: ${name}`)

  const cached = staticCredentialsCache.get(name)
  if (cached) return cached

  const raw = STATIC_CREDENTIALS[name]

  // El cipher aplica la política según el entorno: texto plano en desarrollo,
  // cryptocode (desencriptado) en el resto.
  const credentials: StoreUserSchema = {
    ...raw,
    user: credentialCipher.decrypt(raw.user),
    password: credentialCipher.decrypt(raw.password),
  }

  const store: StoreCredentials = { credentials, origin: CredentialOrigin.Application }
  staticCredentialsCache.set(name, store)
  return store
}
