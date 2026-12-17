import cryptocodeUtil from '@core/utils/cryptocode.util'
import { CredentialOrigin } from '@shared/domain/credential-origin'
import { StoreCredentials, StoreUserSchema } from '@shared/domain/store'

import {
  DBNAME,
  DBPASSWORD,
  DBSERVER,
  DBUSERNAME,
  NODE_ENV,
  PREPROD_DBNAME,
  PREPROD_DBPASSWORD,
  PREPROD_DBSERVER,
  PREPROD_DBUSERNAME,
} from '@/config/enviroment'
import { MODE } from '@/constants/commons'

import { DatabaseName } from '../schemas/database.enum'

/** Credenciales estáticas (para uso sincrónico) */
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

/**
 * Retorna las credenciales internas de la base de datos según el nombre y el origen (Aplicación)
 * @throws {Error} Si el nombre de base de datos no existe o credenciales no disponibles
 */
export function getStaticDatabaseCredentials(name: DatabaseName): StoreCredentials {
  if (!(name in STATIC_CREDENTIALS)) throw new Error(`Nombre de base de datos no estática: ${name}`)

  const raw = STATIC_CREDENTIALS[name]

  // En producción, las credenciales estáticas del .env están encriptadas
  const credentials: StoreUserSchema =
    NODE_ENV !== MODE.development ? { ...raw, user: cryptocodeUtil.decrypt(raw.user), password: cryptocodeUtil.decrypt(raw.password) } : raw

  return { credentials, origin: CredentialOrigin.Application }
}
