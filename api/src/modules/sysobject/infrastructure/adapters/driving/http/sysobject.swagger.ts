import { extendZodWithOpenApi } from '@asteasolutions/zod-to-openapi'
import { registry } from '@platform/swagger/openapi-registry'
import { errorResponses, registerException, SuccessResponseSchema } from '@platform/swagger/schemas'
import { ProdDatabaseLoginFailedException } from '@sysobject/domain/exceptions/prod-database-login-failed.exception'
import { ProdDatabaseUnavailableException } from '@sysobject/domain/exceptions/prod-database-unavailable.exception'
import { ProdSysObjectNotFoundException } from '@sysobject/domain/exceptions/prod-sysobject-not-found.exception'
import { SysObjectNotFoundException } from '@sysobject/domain/exceptions/sysobject-not-found.exception'
import { z } from 'zod'

import { GetProdSysObjectParamsSchema } from './get-prod-sysobject/get-prod-sysobject.http-dto'
import { GetSysObjectQuerySchema } from './get-sysobject/get-sysobject.http-dto'
import { GetSysObjectDependenciesQuerySchema } from './get-sysobject-dependencies/get-sysobject-dependencies.http-dto'
import { GetSysObjectDependentsQuerySchema } from './get-sysobject-dependents/get-sysobject-dependents.http-dto'
import { GetSysUsertableQuerySchema } from './get-sysusertable/get-sysusertable.http-dto'
import { SearchSuggestionQuerySchema } from './search-suggestions/search-suggestion.http-dto'

extendZodWithOpenApi(z)

// Registro de excepciones de sysobject para la documentación OpenAPI.
registerException('SysObjectNotFoundException', SysObjectNotFoundException, 'No se ha encontrado el objeto SQL solicitado.')
registerException('ProdSysObjectNotFoundException', ProdSysObjectNotFoundException, 'No se ha encontrado el objeto en producción.')
registerException(
  'ProdDatabaseUnavailableException',
  ProdDatabaseUnavailableException,
  'La base de datos de producción no está disponible en este momento.',
)
registerException(
  'ProdDatabaseLoginFailedException',
  ProdDatabaseLoginFailedException,
  'No se pudo iniciar sesión en el servidor de producción.',
)

// GET /api/v1/sysobject/search
registry.registerPath({
  method: 'get',
  path: '/api/v1/sysobject/search',
  tags: ['SysObject'],
  summary: 'Buscar sugerencias de objetos SQL',
  description: 'Busca objetos SQL Server por nombre parcial y tipo. Requiere autenticación.',
  security: [{ BearerAuth: [] }],
  request: {
    query: SearchSuggestionQuerySchema,
  },
  responses: {
    200: {
      description: 'Lista de sugerencias encontradas',
      content: { 'application/json': { schema: SuccessResponseSchema } },
    },
    ...errorResponses('UnauthorizedException', 'ValidationException'),
  },
})

// GET /api/v1/sysobject/prod
registry.registerPath({
  method: 'get',
  path: '/api/v1/sysobject/prod',
  tags: ['SysObject'],
  summary: 'Obtener objeto SQL de producción',
  description: 'Obtiene la definición de un objeto SQL desde el servidor de producción. No requiere autenticación obligatoria.',
  request: {
    query: GetProdSysObjectParamsSchema,
  },
  responses: {
    200: {
      description: 'Definición del objeto SQL de producción',
      content: { 'application/json': { schema: SuccessResponseSchema } },
    },
    ...errorResponses(
      'ProdSysObjectNotFoundException',
      'ProdDatabaseUnavailableException',
      'ProdDatabaseLoginFailedException',
      'ValidationException',
    ),
  },
})

// GET /api/v1/sysobject/by-name
registry.registerPath({
  method: 'get',
  path: '/api/v1/sysobject/by-name',
  tags: ['SysObject'],
  summary: 'Obtener objeto SQL por esquema y nombre',
  description: 'Obtiene la definición completa de un objeto SQL por esquema y nombre. Requiere autenticación.',
  security: [{ BearerAuth: [] }],
  request: {
    query: GetSysObjectQuerySchema,
  },
  responses: {
    200: {
      description: 'Definición del objeto SQL',
      content: { 'application/json': { schema: SuccessResponseSchema } },
    },
    ...errorResponses('SysObjectNotFoundException', 'UnauthorizedException', 'ValidationException'),
  },
})

// GET /api/v1/sysobject/references
registry.registerPath({
  method: 'get',
  path: '/api/v1/sysobject/references',
  tags: ['SysObject'],
  summary: 'Obtener referencias de un objeto SQL',
  description: 'Obtiene los objetos que referencian al objeto SQL indicado por esquema y nombre. Requiere autenticación.',
  security: [{ BearerAuth: [] }],
  request: {
    query: GetSysObjectDependentsQuerySchema,
  },
  responses: {
    200: {
      description: 'Lista de objetos que referencian al objeto SQL',
      content: { 'application/json': { schema: SuccessResponseSchema } },
    },
    ...errorResponses('UnauthorizedException', 'ValidationException'),
  },
})

// GET /api/v1/sysobject/dependencies
registry.registerPath({
  method: 'get',
  path: '/api/v1/sysobject/dependencies',
  tags: ['SysObject'],
  summary: 'Obtener dependencias de un objeto SQL',
  description: 'Obtiene los objetos usados por el objeto SQL indicado por esquema y nombre. Requiere autenticación.',
  security: [{ BearerAuth: [] }],
  request: {
    query: GetSysObjectDependenciesQuerySchema,
  },
  responses: {
    200: {
      description: 'Lista de dependencias del objeto SQL',
      content: { 'application/json': { schema: SuccessResponseSchema } },
    },
    ...errorResponses('UnauthorizedException', 'ValidationException'),
  },
})

// GET /api/v1/sysobject/usertable/by-name
registry.registerPath({
  method: 'get',
  path: '/api/v1/sysobject/usertable/by-name',
  tags: ['SysObject'],
  summary: 'Obtener tabla de usuario por esquema y nombre',
  description: 'Obtiene la estructura de una tabla de usuario (USER_TABLE) por esquema y nombre. Requiere autenticación.',
  security: [{ BearerAuth: [] }],
  request: {
    query: GetSysUsertableQuerySchema,
  },
  responses: {
    200: {
      description: 'Estructura de la tabla de usuario',
      content: { 'application/json': { schema: SuccessResponseSchema } },
    },
    ...errorResponses('SysObjectNotFoundException', 'UnauthorizedException', 'ValidationException'),
  },
})
