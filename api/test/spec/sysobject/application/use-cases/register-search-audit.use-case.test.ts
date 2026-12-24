import { Logger } from '@platform/logging/logger.port'
import { TIPO_ACCION } from '@sysobject/application/constants/action-type.constant'
import { RegisterSearchAuditUseCase } from '@sysobject/application/use-cases/register-search-audit.use-case'
import { ForRecordingSearchAudit } from '@sysobject/domain/ports/driven/for-recording-search-audit.port'
import { SearchAudit } from '@sysobject/domain/schemas/search-audit'
import { TypeSysObjectEnum } from '@sysobject/domain/schemas/sysobject'
import { describe, expect, it } from 'vitest'

interface LogEntry {
  message: string
  context?: Record<string, unknown>
}

function createFakeLogger() {
  const infoCalls: LogEntry[] = []
  const errorCalls: LogEntry[] = []

  const logger: Logger = {
    debug: () => undefined,
    info: (message, context) => {
      infoCalls.push({ message, context })
    },
    warn: () => undefined,
    error: (message, context) => {
      errorCalls.push({ message, context })
    },
    fatal: () => undefined,
  }

  return { logger, infoCalls, errorCalls }
}

function createFakeLogRepository(result: boolean) {
  const created: SearchAudit[] = []

  const repository: ForRecordingSearchAudit = {
    createSearchAudit: async searchAudit => {
      created.push(searchAudit)
      return result
    },
  }

  return { repository, created }
}

const SEARCH_AUDIT: SearchAudit = {
  idUser: 42,
  actionType: TIPO_ACCION.BusquedaRegular,
  database: 'QualityTools',
  schema: 'dbo',
  search: 'vw_orders',
  type: TypeSysObjectEnum.VIEW,
  isProduction: false,
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  sessionId: 'session-1',
  userAgent: 'Mozilla/5.0',
  ip: '10.0.0.5',
}

describe('RegisterSearchAuditUseCase', () => {
  describe('registro correcto', () => {
    it('debería delegar el log de búsqueda y registrar el evento', async () => {
      const { repository, created } = createFakeLogRepository(true)
      const { logger, infoCalls, errorCalls } = createFakeLogger()
      const useCase = new RegisterSearchAuditUseCase(repository, logger)

      await expect(useCase.execute(SEARCH_AUDIT)).resolves.toBeUndefined()

      expect(created).toEqual([SEARCH_AUDIT])
      expect(errorCalls).toHaveLength(0)
      // El arreglo sólo captura nivel `info`: fija a la vez el nivel, el mensaje y el payload del evento.
      expect(infoCalls).toEqual([
        {
          message: '[sysobject] Log de búsqueda registrada en BD',
          context: { actionDetails: { search: SEARCH_AUDIT } },
        },
      ])
    })
  })

  describe('fallo de persistencia (best-effort)', () => {
    it('no lanza y registra error cuando la persistencia devuelve false', async () => {
      const { repository, created } = createFakeLogRepository(false)
      const { logger, infoCalls, errorCalls } = createFakeLogger()
      const useCase = new RegisterSearchAuditUseCase(repository, logger)

      await expect(useCase.execute(SEARCH_AUDIT)).resolves.toBeUndefined()

      expect(created).toEqual([SEARCH_AUDIT])
      expect(infoCalls).toHaveLength(0)
      expect(errorCalls).toEqual([
        {
          message: '[sysobject] No se pudo registrar la auditoría de búsqueda',
          context: { actionDetails: { search: SEARCH_AUDIT } },
        },
      ])
    })

    it('no propaga errores del repositorio y los registra', async () => {
      const repository: ForRecordingSearchAudit = {
        createSearchAudit: async () => {
          throw new Error('connection lost')
        },
      }
      const { logger, infoCalls, errorCalls } = createFakeLogger()
      const useCase = new RegisterSearchAuditUseCase(repository, logger)

      await expect(useCase.execute(SEARCH_AUDIT)).resolves.toBeUndefined()

      expect(infoCalls).toHaveLength(0)
      expect(errorCalls).toEqual([
        {
          message: '[sysobject] Error al registrar la auditoría de búsqueda',
          context: { actionDetails: { search: SEARCH_AUDIT }, error: 'connection lost' },
        },
      ])
    })
  })
})
