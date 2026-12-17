import type { ForCrypto } from '../../domain/ports'

/**
 * Use Case: Encriptar una credencial
 * Responsabilidad: Orquestar la encriptación de un texto plano
 */
export class EncryptCredentialUseCase {
  constructor(private readonly cryptoService: ForCrypto) {}

  execute(plainText: string): string {
    if (!plainText || plainText.trim().length === 0) {
      throw new Error('[cli-crypto] El texto a encriptar no puede estar vacío')
    }

    return this.cryptoService.encrypt(plainText)
  }
}
