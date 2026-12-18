/**
 * Cipher de credenciales: transforma valores entre texto plano y cifrado según
 * la política seleccionada en la composición (texto plano en desarrollo,
 * criptográfica en el resto). Los fallos de la transformación configurada se
 * propagan al llamador.
 */
export interface CredentialCipher {
  encrypt(value: string): string
  decrypt(value: string): string
}
