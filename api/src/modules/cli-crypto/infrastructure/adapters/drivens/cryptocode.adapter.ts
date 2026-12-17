import CryptoCode from '@core/utils/cryptocode.util'

import type { ForCrypto } from '../../../domain/ports'

/**
 * Adapter para el servicio de criptografía usando CryptoCode
 * Implementa el puerto ForCrypto
 */
export class CryptoCodeAdapter implements ForCrypto {
  encrypt(plainText: string): string {
    return CryptoCode.encrypt(plainText)
  }

  decrypt(encryptedText: string): string | undefined {
    return CryptoCode.decrypt(encryptedText)
  }
}
