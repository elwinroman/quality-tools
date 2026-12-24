import crypto from 'node:crypto'

import { cryptocode } from '@platform/crypto'
import { DecryptionException } from '@platform/exceptions'
import { describe, expect, it } from 'vitest'

import { PASS_PHRASE } from '@/config/enviroment'

const APP_SALT_B64 = 'n459bFtKOSgXBvXk08KxoA=='

function decryptLegacy(encrypted: string): string {
  const [cipherTextB64, saltB64, nonceB64, tagB64] = encrypted.split('*')
  const salt = Buffer.from(saltB64, 'base64')
  const key = crypto.scryptSync(PASS_PHRASE, salt, 32, { cost: 2 ** 14, blockSize: 8, parallelization: 1 })
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(nonceB64, 'base64'))
  decipher.setAuthTag(Buffer.from(tagB64, 'base64'))

  return Buffer.concat([decipher.update(Buffer.from(cipherTextB64, 'base64')), decipher.final()]).toString('utf8')
}

describe('CryptoCode', () => {
  const messages = [
    'uMonitor', // texto simple en minúsculas y mayúsculas
    ' password separado ', // texto con espacios al inicio y final
    'paswordConAcentosYTíldes', // texto con caracteres con tilde/acentos
    '1234567890', // solo números
    'Texto_con_guiones-bajos-y-medios', // texto con guiones bajos y medios
    'Texto!@#$%^&*()_+{}[]<>?', // texto con símbolos especiales
    'Texto\ncon\nsaltos\nde\nlínea', // texto con saltos de línea
    'Texto\tcon\ttabulaciones', // texto con tabulaciones
    '', // cadena vacía (password - sql server)
    '🧪🔐🚀🌐🎉', // emojis y caracteres unicode
    'áéíóúÁÉÍÓÚñÑçÇ', // caracteres del español extendido
    '漢字かなカナ', // caracteres japoneses (Unicode multibyte)
    'long'.repeat(1000), // texto muy largo (para estrés)
  ]

  it('debe cifrar y descifrar correctamente', () => {
    messages.forEach(content => {
      const encrypted = cryptocode.encrypt(content)
      const decrypted = cryptocode.decrypt(encrypted)
      expect(decrypted).toBe(content) // verifica que el texto descifrado es el mismo que el original
    })
  })

  it('debería generar cifrados distintos para el mismo contenido', () => {
    const content = 'credencial-secreta'
    const firstEncrypted = cryptocode.encrypt(content)
    const secondEncrypted = cryptocode.encrypt(content)

    expect(firstEncrypted).not.toBe(secondEncrypted)
    expect(cryptocode.decrypt(firstEncrypted)).toBe(content)
    expect(cryptocode.decrypt(secondEncrypted)).toBe(content)
  })

  it('debería devolver un string encriptado con 4 partes y el salt de aplicación', () => {
    messages
      .filter(content => content !== '')
      .forEach(content => {
        const encrypted = cryptocode.encrypt(content)
        const parts = encrypted.split('*')

        // El formato conserva las 4 partes de legacy: cipherText, saltAplicación, nonce y tag.
        expect(parts.length).toBe(4)
        expect(parts[1]).toBe(APP_SALT_B64)
        parts.forEach(part => {
          expect(typeof part).toBe('string')
          expect(part.length).toBeGreaterThan(0)
        })
      })

    const emptyParts = cryptocode.encrypt('').split('*')

    expect(emptyParts).toHaveLength(4)
    expect(emptyParts[0]).toBe('')
    expect(emptyParts[1]).toBe(APP_SALT_B64)
    emptyParts.slice(2).forEach(part => expect(part.length).toBeGreaterThan(0))
  })

  it('debería descifrar los valores nuevos con el algoritmo legacy original', () => {
    const encrypted = cryptocode.encrypt('credencial-compatible')

    expect(decryptLegacy(encrypted)).toBe('credencial-compatible')
  })

  it('debería lanzar DecryptionException sin exponer el string malformado', () => {
    const fakeEncrypted = 'mal*formado*texto'
    let thrown: unknown

    try {
      cryptocode.decrypt(fakeEncrypted)
    } catch (error) {
      thrown = error
    }

    expect(thrown).toBeInstanceOf(DecryptionException)
    if (!(thrown instanceof DecryptionException)) throw thrown

    expect(thrown.message).not.toContain(fakeEncrypted)
    expect(thrown.detail).not.toContain(fakeEncrypted)
  })

  it('debería lanzar DecryptionException si el contenido es alterado', () => {
    messages.forEach(content => {
      const encrypted = cryptocode.encrypt(content)
      const parts = encrypted.split('*')

      // manipula el nonce para invalidar el cifrado
      parts[2] = Buffer.from('nonceinvalido1').toString('base64')
      const tampered = parts.join('*')

      expect(() => cryptocode.decrypt(tampered)).toThrow(DecryptionException)
    })
  })
})
