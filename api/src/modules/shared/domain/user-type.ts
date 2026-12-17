/**
 * Tipo de usuario que condiciona la conexión al store.
 * Es un concepto de dominio (usuario interno vs externo) compartido entre
 * el dominio de auth y la infraestructura de store, por eso vive en shared/domain.
 */
export enum UserTypeEnum {
  Internal = 'internal',
  External = 'external',
}

/** Tipo que deriva de los valores del enum UserType. */
export type UserType = UserTypeEnum
