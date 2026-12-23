import { CredentialCipher } from './credential-cipher.port'

/**
 * Implementación para entornos donde las credenciales viajan en texto plano.
 * No hay transformación: los valores se devuelven tal cual.
 */
export class PlainCredentialCipher implements CredentialCipher {
  encrypt(value: string): string {
    return value
  }

  decrypt(value: string): string {
    return value
  }
}
