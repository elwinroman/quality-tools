import { InvalidCredentialsException } from '@auth/domain/exceptions/invalid-credentials.exception'
import { authConnectionErrorTranslator } from '@auth/infrastructure/connection-error.translator'
import { CredentialOrigin } from '@shared/domain/credential-origin'
import sql from 'mssql'
import { describe, expect, it } from 'vitest'

describe('authConnectionErrorTranslator', () => {
  it('traduce ELOGIN de credenciales de usuario en InvalidCredentialsException con el motivo de credenciales', () => {
    const error = authConnectionErrorTranslator.translate(new sql.ConnectionError('Login failed', 'ELOGIN'), {
      origin: CredentialOrigin.User,
      code: 'ELOGIN',
    })

    expect(error).toBeInstanceOf(InvalidCredentialsException)
    expect((error as InvalidCredentialsException).detail).toContain('Verifique sus credenciales.')
  })

  it('traduce ESOCKET de credenciales de usuario en InvalidCredentialsException con el motivo de servidor no encontrado', () => {
    const error = authConnectionErrorTranslator.translate(new sql.ConnectionError('Failed to connect', 'ESOCKET'), {
      origin: CredentialOrigin.User,
      code: 'ESOCKET',
    })

    expect(error).toBeInstanceOf(InvalidCredentialsException)
    expect((error as InvalidCredentialsException).detail).toContain('No se encontró el servidor.')
  })

  it('propaga el error crudo cuando las credenciales son de la aplicación', () => {
    const original = new sql.ConnectionError('Login failed', 'ELOGIN')

    const error = authConnectionErrorTranslator.translate(original, { origin: CredentialOrigin.Application, code: 'ELOGIN' })

    expect(error).toBe(original)
  })

  it('propaga el error crudo cuando no es un ConnectionError', () => {
    const original = new Error('boom')

    const error = authConnectionErrorTranslator.translate(original, { origin: CredentialOrigin.User })

    expect(error).toBe(original)
  })
})
