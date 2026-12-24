import { Logger } from '@platform/logging/logger.port'
import { TIPO_ACCION } from '@sysobject/application/constants/action-type.constant'
import { GetProdSysObjectUseCase } from '@sysobject/application/use-cases/get-prod-sysobject.use-case'
import { RegisterSearchAuditUseCase } from '@sysobject/application/use-cases/register-search-audit.use-case'
import { ProdSysObjectNotFoundException } from '@sysobject/domain/exceptions/prod-sysobject-not-found.exception'
import { ForQueryingProdSysObject } from '@sysobject/domain/ports/driven/for-querying-prod-sysobject.port'
import { ForRecordingSearchAudit } from '@sysobject/domain/ports/driven/for-recording-search-audit.port'
import { LogProdObjectContext } from '@sysobject/domain/schemas/log-object-context'
import { PermissionRol } from '@sysobject/domain/schemas/permission-rol'
import { SearchAudit } from '@sysobject/domain/schemas/search-audit'
import { SysObject, TypeSysObjectEnum } from '@sysobject/domain/schemas/sysobject'
import { describe, expect, it } from 'vitest'

interface LogEntry {
  message: string
  context?: Record<string, unknown>
}

function createFakeLogger() {
  const infoCalls: LogEntry[] = []

  const logger: Logger = {
    debug: () => undefined,
    info: (message, context) => {
      infoCalls.push({ message, context })
    },
    warn: () => undefined,
    error: () => undefined,
    fatal: () => undefined,
  }

  return { logger, infoCalls }
}

function createFakeProdSysObjectRepository(overrides: Partial<ForQueryingProdSysObject> = {}): ForQueryingProdSysObject {
  return {
    getByNameAndSchema: async () => null,
    getRolesById: async () => [],
    ...overrides,
  }
}

function createFakeLogRepository() {
  const created: SearchAudit[] = []

  const repository: ForRecordingSearchAudit = {
    createSearchAudit: async searchAudit => {
      created.push(searchAudit)
      return true
    },
  }

  return { repository, created }
}

const SYS_OBJECT: SysObject = {
  id: 501,
  name: 'vw_orders',
  type: TypeSysObjectEnum.VIEW,
  typeDesc: 'VIEW',
  schemaId: 1,
  schemaName: 'dbo',
  createDate: new Date('2025-01-01T00:00:00.000Z'),
  modifyDate: new Date('2025-02-01T00:00:00.000Z'),
  definition: 'CREATE VIEW dbo.vw_orders AS SELECT 1',
}

const ROLES: PermissionRol[] = [{ stateDesc: 'GRANT', permissionName: 'SELECT', name: 'analista' }]

function buildUseCase(
  repository: ForQueryingProdSysObject,
  logRepository: ForRecordingSearchAudit,
  logger: Logger,
): GetProdSysObjectUseCase {
  return new GetProdSysObjectUseCase(repository, new RegisterSearchAuditUseCase(logRepository, createFakeLogger().logger), logger)
}

describe('GetProdSysObjectUseCase', () => {
  describe('objeto inexistente en producción', () => {
    it('debería lanzar ProdSysObjectNotFoundException y no registrar log', async () => {
      const { repository: logRepository, created } = createFakeLogRepository()
      const useCase = buildUseCase(createFakeProdSysObjectRepository(), logRepository, createFakeLogger().logger)

      await expect(
        useCase.execute(SYS_OBJECT.name, SYS_OBJECT.schemaName, TIPO_ACCION.Comparacion, {
          idUser: 42,
          databaseName: 'ProdDB',
          sessionId: 'session-1',
          userAgent: 'Mozilla/5.0',
          ip: '10.0.0.5',
        }),
      ).rejects.toBeInstanceOf(ProdSysObjectNotFoundException)
      expect(created).toHaveLength(0)
    })
  })

  describe('objeto existente en producción', () => {
    it('debería devolver el objeto con permisos y registrar el log con el actionType recibido', async () => {
      const { repository: logRepository, created } = createFakeLogRepository()
      const { logger, infoCalls } = createFakeLogger()
      const context: LogProdObjectContext = {
        idUser: 42,
        databaseName: 'ProdDB',
        sessionId: 'session-1',
        userAgent: 'Mozilla/5.0',
        ip: '10.0.0.5',
      }
      const useCase = buildUseCase(
        createFakeProdSysObjectRepository({ getByNameAndSchema: async () => SYS_OBJECT, getRolesById: async () => ROLES }),
        logRepository,
        logger,
      )

      const result = await useCase.execute(SYS_OBJECT.name, SYS_OBJECT.schemaName, TIPO_ACCION.Comparacion, context)

      expect(result).toEqual({ ...SYS_OBJECT, permission: ROLES })
      expect(created).toHaveLength(1)
      expect(created[0].createdAt).toBeInstanceOf(Date)
      expect(created[0]).toMatchObject({
        idUser: context.idUser,
        actionType: TIPO_ACCION.Comparacion,
        database: context.databaseName,
        schema: SYS_OBJECT.schemaName,
        search: SYS_OBJECT.name,
        type: SYS_OBJECT.type,
        isProduction: true,
        sessionId: context.sessionId,
        userAgent: context.userAgent,
        ip: context.ip,
      })
      expect(infoCalls).toHaveLength(1)
      expect(infoCalls[0].context).toMatchObject({ actionDetails: { isAnonymous: false, rolesCount: ROLES.length } })
    })

    it('debería registrar el log como anónimo cuando el idUser es null', async () => {
      const { repository: logRepository, created } = createFakeLogRepository()
      const { logger, infoCalls } = createFakeLogger()
      const context: LogProdObjectContext = {
        idUser: null,
        databaseName: 'ProdDB',
        sessionId: null,
        userAgent: 'Mozilla/5.0',
        ip: '10.0.0.5',
      }
      const useCase = buildUseCase(
        createFakeProdSysObjectRepository({ getByNameAndSchema: async () => SYS_OBJECT, getRolesById: async () => ROLES }),
        logRepository,
        logger,
      )

      await useCase.execute(SYS_OBJECT.name, SYS_OBJECT.schemaName, TIPO_ACCION.BusquedaRegular, context)

      expect(created).toHaveLength(1)
      expect(created[0].idUser).toBeNull()
      expect(infoCalls[0].context).toMatchObject({ actionDetails: { isAnonymous: true } })
    })
  })
})
