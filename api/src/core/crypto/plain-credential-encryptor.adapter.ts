import { CredentialEncryptor } from './credential-encryptor'

export class PlainCredentialEncryptor implements CredentialEncryptor {
  encrypt(value: string): string {
    return value
  }
}
