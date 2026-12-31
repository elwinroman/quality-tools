import { NotProvidedTokenException } from '@auth/application/exceptions/not-provided-token.exception'
import { SelectedDatabaseConflictException } from '@auth/application/exceptions/selected-database-conflict.exception'
import { TokenExpiredException } from '@auth/application/exceptions/token-expired.exception'
import { UserAlreadyAuthenticatedException } from '@auth/application/exceptions/user-already-authenticated.exception'
import { InvalidCredentialsException } from '@auth/domain/exceptions/invalid-credentials.exception'
import { PermissionDenyException } from '@auth/domain/exceptions/permission-deny.exceptions'
import { BusquedaRecienteNotFoundException } from '@busqueda-reciente/domain/exceptions/busqueda-reciente-not-found.exception'
import { BaseError } from '@platform/exceptions/base-error'
import { BusinessError } from '@platform/exceptions/business-error'
import { CacheConnectionErrorException } from '@platform/exceptions/cache/cache-connection-error.exception'
import { CacheCredentialNotFoundException } from '@platform/exceptions/cache/cache-credential-not-found.exception'
import { DecryptionException } from '@platform/exceptions/decryption.exception'
import { ForbiddenException } from '@platform/exceptions/http/forbidden.exception'
import { RouteNotFoundException } from '@platform/exceptions/http/route-not-found.exception'
import { UnauthorizedException } from '@platform/exceptions/http/unauthorized.exception'
import { ValidationException } from '@platform/exceptions/http/validation.exception'
import { DatabaseConnectionErrorException } from '@platform/exceptions/store/database-connection-error.exception'
import { DatabaseErrorMappingException } from '@platform/exceptions/store/database-error-mapping.exception'
import { DatabasePreparedStatementErrorException } from '@platform/exceptions/store/database-prepared-statement-error.exception'
import { DatabaseRequestErrorException } from '@platform/exceptions/store/database-request-error.exception'
import { DatabaseTransactionErrorException } from '@platform/exceptions/store/database-transaction-error.exception'
import { DatabaseUnavailableException } from '@platform/exceptions/store/database-unavailable.exception'
import { SysobjectIdsInconsistencyException } from '@platform/exceptions/store/sysobject-ids-inconsistency.exception'
import { TechnicalError } from '@platform/exceptions/technical-error'
import { STATUS_BY_ERROR_TYPE, toHttpStatus } from '@platform/middlewares/error-to-http.mapper'
import { QueryStoreRangeException } from '@sql-diagnostics/application/exceptions/query-store-range.exception'
import { QueryStoreUnavailableException } from '@sql-diagnostics/application/exceptions/query-store-unavailable.exception'
import { ProdDatabaseLoginFailedException } from '@sysobject/domain/exceptions/prod-database-login-failed.exception'
import { ProdDatabaseUnavailableException } from '@sysobject/domain/exceptions/prod-database-unavailable.exception'
import { ProdSysObjectNotFoundException } from '@sysobject/domain/exceptions/prod-sysobject-not-found.exception'
import { SysObjectNotFoundException } from '@sysobject/domain/exceptions/sysobject-not-found.exception'
import { describe, expect, it } from 'vitest'

/**
 * Base classes the global error middleware routes on.
 *
 * `business` errors are exposed to the client with their own
 * `errorCode`/`detail`; `technical` errors are masked behind a generic 500 body.
 * Extending the wrong base silently changes
 * whether `detail` reaches the client, so every case asserts both the expected
 * base and the absence of the other one.
 */
const BASE_CLASSES = {
  business: BusinessError,
  technical: TechnicalError,
} as const

type ErrorNature = keyof typeof BASE_CLASSES

const ERROR_NATURES = Object.keys(BASE_CLASSES) as ErrorNature[]

interface ErrorContractCase {
  /** Test label; also used as the describe.each section title. */
  name: string
  /** Nature whose base class decides the middleware routing. */
  nature: ErrorNature
  /** Builds a fresh instance with deterministic constructor arguments. */
  create: () => BaseError
  status: number
  errorCode: number
  title: string
  type: string
  detail: string
  message: string
  logLevel?: 'error' | 'warn' | 'info' | 'debug'
}

const errorContractCases: ErrorContractCase[] = [
  // Technical nature: masked by the middleware.
  {
    name: 'CacheConnectionErrorException',
    nature: 'technical',
    create: () => new CacheConnectionErrorException('timeout'),
    status: 500,
    errorCode: 5100,
    title: 'Error de conexión a caché',
    type: 'CacheConnectionErrorException',
    detail: 'Ha ocurrido un error al intentar conectar con el sistema de caché: timeout',
    message: '[cache] Conexión fallida con Valkey: timeout',
  },
  {
    name: 'CacheCredentialNotFoundException',
    nature: 'technical',
    create: () => new CacheCredentialNotFoundException(42),
    status: 500,
    errorCode: 5101,
    title: 'Credenciales no encontradas en caché',
    type: 'CacheCredentialNotFoundException',
    detail:
      "No se encontraron las credenciales de base de datos para el usuario con ID '42' en la caché. Este es un error interno inesperado y puede deberse a una limpieza involuntaria o una falla en el mecanismo de almacenamiento en caché.",
    message: '[cache] Credenciales no encontradas para usuario: 42',
  },
  {
    name: 'DecryptionException con preview largo',
    nature: 'technical',
    create: () => new DecryptionException('abcdefgh'),
    status: 500,
    errorCode: 5200,
    title: 'Error de desencriptación',
    type: 'DecryptionException',
    detail:
      'No se pudo completar la operación de desencriptación. Probablemente no se está encriptando correctamente las variables de entorno. Preview: "abc****gh"',
    message: "[crypto] Desencriptación fallida para 'abc****gh'",
  },
  {
    name: 'DecryptionException con preview corto',
    nature: 'technical',
    create: () => new DecryptionException('abc'),
    status: 500,
    errorCode: 5200,
    title: 'Error de desencriptación',
    type: 'DecryptionException',
    detail:
      'No se pudo completar la operación de desencriptación. Probablemente no se está encriptando correctamente las variables de entorno. Preview: "[No disponible - Preview corto]"',
    message: "[crypto] Desencriptación fallida para '[No disponible - Preview corto]'",
  },
  {
    name: 'DatabaseConnectionErrorException',
    nature: 'technical',
    create: () => new DatabaseConnectionErrorException('ECONNCLOSED', 'Connection is closed'),
    status: 500,
    errorCode: 5000,
    title: 'Error de conexión a base de datos',
    type: 'DatabaseConnectionErrorException',
    detail: 'Hubo un error relacionado con la conexión y el pool de conexiones. ECONNCLOSED - Connection is closed',
    message: '[db] Error de conexión: ECONNCLOSED - Connection is closed',
  },
  {
    name: 'DatabaseRequestErrorException',
    nature: 'technical',
    create: () => new DatabaseRequestErrorException('EREQUEST', 'Invalid request'),
    status: 500,
    errorCode: 5002,
    title: 'Error en consulta de base de datos',
    type: 'DatabaseRequestErrorException',
    detail: 'Hubo un error relacionado con la ejecución de consultas y procedimientos almacenados. EREQUEST - Invalid request',
    message: '[db] Error en consulta: EREQUEST - Invalid request',
  },
  {
    name: 'DatabasePreparedStatementErrorException',
    nature: 'technical',
    create: () => new DatabasePreparedStatementErrorException('EPREPARE', 'Invalid prepared statement'),
    status: 500,
    errorCode: 5003,
    title: 'Error en sentencia preparada',
    type: 'DatabasePreparedStatementErrorException',
    detail: 'Hubo un error relacionado con las sentencias preparadas. EPREPARE - Invalid prepared statement',
    message: '[db] Error en sentencia preparada: EPREPARE - Invalid prepared statement',
  },
  {
    name: 'DatabaseTransactionErrorException',
    nature: 'technical',
    create: () => new DatabaseTransactionErrorException('ETRAN', 'Invalid transaction'),
    status: 500,
    errorCode: 5004,
    title: 'Error en transacción de base de datos',
    type: 'DatabaseTransactionErrorException',
    detail: 'Hubo un error relacionado con la creación, confirmación y anulación de transacciones. ETRAN - Invalid transaction',
    message: '[db] Error en transacción: ETRAN - Invalid transaction',
  },
  {
    name: 'DatabaseUnavailableException',
    nature: 'technical',
    create: () => new DatabaseUnavailableException('external_db', 'ELOGIN', "Login failed for user 'external_user'."),
    status: 503,
    errorCode: 5006,
    title: 'Base de datos no disponible',
    type: 'DatabaseUnavailableException',
    detail:
      "No se pudo acceder a la base de datos 'external_db'. Puede estar en restauración o se hayan perdido los permisos de acceso. Intenta cambiar a otra base de datos o reintentar más tarde.",
    message: "[db] Base de datos no disponible (base: external_db): ELOGIN - Login failed for user 'external_user'.",
  },
  {
    name: 'DatabaseErrorMappingException',
    nature: 'technical',
    create: () => new DatabaseErrorMappingException('EMAP', 'Unmapped error'),
    status: 500,
    errorCode: 5005,
    title: 'Error de base de datos no clasificado',
    type: 'DatabaseErrorMappingException',
    detail: 'No se pudo clasificar el error de base de datos. EMAP - Unmapped error',
    message: '[db] Error de base de datos no clasificado: EMAP - Unmapped error',
  },
  {
    name: 'SysobjectIdsInconsistencyException',
    nature: 'technical',
    create: () => new SysobjectIdsInconsistencyException(2, 1),
    status: 500,
    errorCode: 5300,
    title: 'Inconsistencia en los IDs de objetos',
    type: 'SysobjectIdsInconsistencyException',
    detail: 'El repositorio de objetos devolvió una cantidad de IDs distinta a la esperada. Se esperaban 2 IDs y se recibieron 1.',
    message: '[store] Inconsistencia en la recuperación de IDs: se esperaban 2 IDs y se recibieron 1',
  },
  // Former domain-layer exceptions: classified by nature (see each case).
  {
    name: 'SysObjectNotFoundException',
    nature: 'business',
    create: () => new SysObjectNotFoundException(123),
    status: 404,
    errorCode: 3000,
    title: 'Objeto no encontrado',
    type: 'SysObjectNotFoundException',
    detail: 'No se ha encontrado el objeto sql: 123.',
    message: '[sysobject] Objeto SQL no encontrado: 123',
  },
  {
    name: 'ProdSysObjectNotFoundException',
    nature: 'business',
    create: () => new ProdSysObjectNotFoundException('vwOrders', 'dbo'),
    status: 404,
    errorCode: 3001,
    title: 'Objeto no encontrado',
    type: 'ProdSysObjectNotFoundException',
    detail: 'No se ha encontrado el objeto `[dbo].[vwOrders]` en producción.',
    message: '[sysobject] Objeto no encontrado en preprod: [dbo].[vwOrders]',
  },
  {
    name: 'ProdDatabaseUnavailableException',
    nature: 'technical',
    create: () => new ProdDatabaseUnavailableException('prod-host', 'ProdDB', 'usuarioSql'),
    status: 503,
    errorCode: 3002,
    title: 'Base de datos de producción no disponible',
    type: 'ProdDatabaseUnavailableException',
    detail: "La base de datos de producción 'ProdDB' no está disponible temporalmente en 'prod-host' para el usuario SQL 'usuarioSql'.",
    message:
      '[sysobject] Base de datos de producción no disponible temporalmente (servidor: prod-host, base: ProdDB, usuario SQL: usuarioSql)',
  },
  {
    name: 'ProdDatabaseLoginFailedException',
    nature: 'technical',
    create: () =>
      new ProdDatabaseLoginFailedException('ELOGIN', "Login failed for user 'usuarioSql'.", 'prod-host', 'ProdDB', 'usuarioSql'),
    status: 502,
    errorCode: 3003,
    title: 'Error de conexión con la base de datos de producción',
    type: 'ProdDatabaseLoginFailedException',
    detail:
      "No se pudo iniciar sesión en producción (servidor: prod-host, base: ProdDB, usuario SQL: usuarioSql): ELOGIN - Login failed for user 'usuarioSql'.",
    message:
      "[sysobject] Error de inicio de sesión en el servidor de producción (servidor: prod-host, base: ProdDB, usuario SQL: usuarioSql): ELOGIN - Login failed for user 'usuarioSql'.",
  },
  {
    name: 'BusquedaRecienteNotFoundException',
    nature: 'business',
    create: () => new BusquedaRecienteNotFoundException('abc'),
    status: 404,
    errorCode: 4000,
    title: 'Búsqueda reciente no encontrada',
    type: 'BusquedaRecienteNotFoundException',
    detail: "La búsqueda reciente con id 'abc' no fue encontrada.",
    message: '[busqueda-reciente] Búsqueda reciente no encontrada: abc',
  },
  {
    name: 'PermissionDenyException',
    nature: 'business',
    create: () => new PermissionDenyException(),
    status: 403,
    errorCode: 2005,
    title: 'Acceso denegado',
    type: 'PermissionDenyException',
    detail:
      'Tu cuenta está inactiva. No puedes acceder al sistema. Por favor, contacta al administrador para más información o para reactivar tu cuenta.',
    message: '[auth] Usuario sin permisos',
  },
  {
    name: 'InvalidCredentialsException',
    nature: 'business',
    create: () => new InvalidCredentialsException('El usuario no existe.'),
    status: 401,
    errorCode: 2000,
    title: 'Autenticación fallida',
    type: 'InvalidCredentialsException',
    detail: 'No se pudo establecer conexión con el servidor. El usuario no existe.',
    message: '[auth] Credenciales inválidas',
  },

  // Application layer exceptions: classified by nature (see each case).
  {
    name: 'ValidationException',
    nature: 'business',
    create: () => new ValidationException(['body.database: Required']),
    status: 422,
    errorCode: 1000,
    title: 'Parámetros inválidos',
    type: 'ValidationException',
    detail: 'Algunos campos no cumplen con el formato esperado. Por favor, revise los campos y vuelva a intentarlo.',
    message: '[validation] Parámetros inválidos en el payload: body.database: Required',
  },
  {
    name: 'RouteNotFoundException',
    nature: 'business',
    create: () => new RouteNotFoundException('/api/foo'),
    status: 404,
    errorCode: 1001,
    title: 'Ruta no encontrada',
    type: 'RouteNotFoundException',
    detail:
      'La dirección solicitada no existe o no está disponible en este momento. Verifica que la URL sea correcta e inténtalo nuevamente.',
    message: '[route] Ruta no encontrada: /api/foo',
  },
  {
    name: 'UnauthorizedException',
    nature: 'business',
    create: () => new UnauthorizedException(),
    status: 401,
    errorCode: 1004,
    title: 'Acceso denegado',
    type: 'UnauthorizedException',
    detail: 'No tienes los permisos necesarios para acceder a este recurso. Por favor, inicia sesión para continuar.',
    message: '[auth] Acceso denegado por falta de autorización',
  },
  {
    name: 'ForbiddenException',
    nature: 'business',
    create: () => new ForbiddenException(),
    status: 403,
    errorCode: 1005,
    title: 'Acceso prohibido',
    type: 'ForbiddenException',
    detail: 'Tu cuenta no tiene permisos suficientes para realizar esta acción o acceder a este recurso.',
    message: '[auth] Acceso prohibido por falta de permisos',
  },
  {
    name: 'NotProvidedTokenException',
    nature: 'business',
    create: () => new NotProvidedTokenException('access token'),
    status: 401,
    errorCode: 2004,
    title: 'Token de autenticación requerido',
    type: 'NotProvidedTokenException',
    detail: "Debes proporcionar el 'access token' para acceder a este recurso.",
    message: '[auth] Token no proporcionado: access token',
  },
  {
    name: 'TokenExpiredException',
    nature: 'business',
    create: () => new TokenExpiredException('refresh token'),
    status: 401,
    errorCode: 2003,
    title: 'Autenticación expirada',
    type: 'TokenExpiredException',
    detail: 'El refresh token ha expirado.',
    message: '[auth] Token expirado: refresh token',
    logLevel: 'info',
  },
  {
    name: 'UserAlreadyAuthenticatedException',
    nature: 'business',
    create: () => new UserAlreadyAuthenticatedException(),
    status: 409,
    errorCode: 2001,
    title: 'Sesión ya iniciada',
    type: 'UserAlreadyAuthenticatedException',
    detail: 'Ya tienes una sesión activa. Cierra la sesión actual antes de iniciar una nueva.',
    message: '[auth] Usuario ya autenticado',
  },
  {
    name: 'SelectedDatabaseConflictException',
    nature: 'business',
    create: () => new SelectedDatabaseConflictException(),
    status: 409,
    errorCode: 2002,
    title: 'Cambio de base de datos en conflicto',
    type: 'SelectedDatabaseConflictException',
    detail: 'La sesión cambió en otra pestaña o dispositivo antes de confirmar el cambio. Vuelve a intentar el cambio de base de datos.',
    message: '[auth] Conflicto al cambiar de base de datos: la sesión fue modificada durante la operación',
  },
  {
    name: 'QueryStoreUnavailableException',
    nature: 'business',
    create: () => new QueryStoreUnavailableException('missing_configuration'),
    status: 409,
    errorCode: 6000,
    title: 'Query Store no disponible',
    type: 'QueryStoreUnavailableException',
    detail: 'No se pudo obtener la configuración de Query Store para la base de datos actual.',
    message: '[sql-diagnostics] Query Store no disponible: missing_configuration',
  },
  {
    name: 'QueryStoreRangeException',
    nature: 'business',
    create: () => new QueryStoreRangeException('invalid_range'),
    status: 422,
    errorCode: 6002,
    title: 'Rango de consulta inválido',
    type: 'QueryStoreRangeException',
    detail: 'El rango UTC solicitado no es válido: debe ser finito, creciente y provenir de opciones confiables de Query Store.',
    message: '[sql-diagnostics] Rango de consulta inválido: invalid_range',
  },
]

describe('Contrato de errores de la API', () => {
  describe.each(errorContractCases)('$name', ({ nature, create, status, errorCode, title, type, detail, message, logLevel }) => {
    it('expone errorCode, título y tipo propios', () => {
      const error = create()

      expect(error.errorCode).toBe(errorCode)
      expect(error.title).toBe(title)
      expect(error.type).toBe(type)
      expect(error.metadata).toEqual(logLevel === undefined ? { errorCode } : { errorCode, logLevel })
    })

    it('mapea a su status HTTP vía el mapper del adaptador', () => {
      const error = create()

      expect(toHttpStatus(error)).toBe(status)
    })

    it('construye el detail público y el mensaje interno esperados', () => {
      const error = create()

      expect(error.detail).toBe(detail)
      expect(error.message).toBe(message)
    })

    it('hereda de la base que define si su detail se expone o se enmascara', () => {
      const error = create()

      expect(error instanceof BASE_CLASSES[nature]).toBe(true)
      for (const otherNature of ERROR_NATURES) {
        if (otherNature === nature) continue
        expect(error instanceof BASE_CLASSES[otherNature]).toBe(false)
      }
    })
  })

  it('todo error de negocio tiene una entrada explícita en el mapper (sin caer en el fallback 400)', () => {
    const businessTypes = errorContractCases.filter(c => c.nature === 'business').map(c => c.type)

    for (const type of businessTypes) {
      expect(STATUS_BY_ERROR_TYPE[type]).toBeDefined()
    }
  })
})
