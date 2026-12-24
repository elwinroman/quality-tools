/**
 * Puerto de dominio para trazar operaciones.
 *
 * Ejecuta la operación dentro de un span activo con el nombre indicado y conserva el
 * tipo de retorno exacto: un resultado síncrono sigue siendo síncrono y una promesa
 * sigue siendo una promesa. El adapter registra el fallo según su política y relanza
 * la excepción original cuando la operación falla.
 */
export abstract class Tracer {
  abstract trace<T>(name: string, operation: () => T): T
}
