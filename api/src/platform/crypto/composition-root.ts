import { NODE_ENV } from '@/config/enviroment'
import { MODE } from '@/constants/commons'

import type { CredentialCipher } from './credential-cipher.port'
import { cryptocode } from './cryptocode'
import { PlainCredentialCipher } from './plain-credential-cipher'

const isDevelopment = NODE_ENV === MODE.development

/**
 * Selección de la política de credenciales según el entorno: texto plano en
 * desarrollo, cryptocode en el resto. Única fuente de esta decisión (NODE_ENV).
 */
const selectedCipher: CredentialCipher = isDevelopment ? new PlainCredentialCipher() : cryptocode

export const credentialCipher: CredentialCipher = selectedCipher
