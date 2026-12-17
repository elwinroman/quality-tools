import type { ForCrypto } from '../../domain/ports'

/**
 * Use Case: Desencriptar una credencial
 * Responsabilidad: Orquestar la desencriptación de un texto encriptado
 */
export class DecryptCredentialUseCase {
  constructor(private readonly cryptoService: ForCrypto) {}

  execute(encryptedText: string): string {
    if (!encryptedText || encryptedText.trim().length === 0) {
      throw new Error('[cli-crypto] El texto a desencriptar no puede estar vacío')
    }

    const decrypted = this.cryptoService.decrypt(encryptedText)

    if (decrypted === undefined) {
      throw new Error('[cli-crypto] No se pudo desencriptar el texto. Verifica que el texto esté correctamente encriptado.')
    }

    return decrypted
  }
}
