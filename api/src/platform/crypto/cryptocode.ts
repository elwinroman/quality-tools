/**
 *
 * Encriptador/desencriptador basado en criptocode (python package)
 * https://github.com/gdavid7/cryptocode
 *
 */

import crypto from 'node:crypto'

import { DecryptionException } from '@platform/exceptions'

import { PASS_PHRASE } from '@/config/enviroment'

import { CredentialCipher } from './credential-cipher.port'

const passPhrase = PASS_PHRASE

interface ScryptOptions {
  N: number // trabajo (CPU/memoria)
  r: number // bloques
  p: number // paralelismo
  keyLen: number // longitud de la clave
}

// Salt de aplicación fijo entre reinicios (base64). Se escribe en el ciphertext para
// mantener compatibilidad con cryptocode 0.1 y se usa para derivar la master key.
const APP_SALT = 'n459bFtKOSgXBvXk08KxoA=='

class CryptoCode implements CredentialCipher {
  private readonly AES_BLOCK_SIZE: number
  private readonly SCRYPT_OPTIONS: ScryptOptions
  private readonly masterKey: Buffer

  constructor() {
    this.AES_BLOCK_SIZE = 16 // tamaño del bloque para AES
    this.SCRYPT_OPTIONS = {
      N: 2 ** 14, // trabajo (CPU/memoria)
      r: 8, // bloques
      p: 1, // paralelismo
      keyLen: 32, // longitud de la clave
    }
    this.masterKey = this.deriveMasterKey()
  }

  encrypt(message: string): string {
    // Formato compatible con cryptocode: cipherText*saltAplicación*nonce*tag.
    // El salt se escribe en el ciphertext para que el original también pueda descifrarlo.
    const nonce = crypto.randomBytes(this.AES_BLOCK_SIZE)
    const cipher = crypto.createCipheriv('aes-256-gcm', this.masterKey, nonce)
    const cipherText = Buffer.concat([cipher.update(message, 'utf8'), cipher.final()])
    const tag = cipher.getAuthTag()

    return [cipherText.toString('base64'), APP_SALT, nonce.toString('base64'), tag.toString('base64')].join('*')
  }

  decrypt(encryptedString: string): string {
    try {
      const parts = encryptedString.split('*')
      if (parts.length !== 4) throw new Error('Formato invalido')

      const [cipherTextB64, saltB64, nonceB64, tagB64] = parts
      if (saltB64 !== APP_SALT) throw new Error('Salt invalido')

      const cipherText = Buffer.from(cipherTextB64, 'base64')
      const nonce = Buffer.from(nonceB64, 'base64')
      const tag = Buffer.from(tagB64, 'base64')

      const decipher = crypto.createDecipheriv('aes-256-gcm', this.masterKey, nonce)
      decipher.setAuthTag(tag)

      const decrypted = Buffer.concat([decipher.update(cipherText), decipher.final()])
      return decrypted.toString('utf8')
    } catch (_err: unknown) {
      // se devuelve un error de dominio para evitar exponer data sensible (credenciales)
      throw new DecryptionException(encryptedString)
    }
  }

  private deriveMasterKey(): Buffer {
    return crypto.scryptSync(passPhrase, Buffer.from(APP_SALT, 'base64'), this.SCRYPT_OPTIONS.keyLen, {
      cost: this.SCRYPT_OPTIONS.N,
      blockSize: this.SCRYPT_OPTIONS.r,
      parallelization: this.SCRYPT_OPTIONS.p,
    })
  }
}

export const cryptocode = new CryptoCode()
