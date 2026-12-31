import { CheckSessionUseCase } from '@auth/application/use-cases/check-session.use-case'
import { ForQueryingStore } from '@auth/domain/ports/driven/for-querying-store.port'
import { Logger } from '@platform/logging/logger.port'
import { StoreUserSchema } from '@shared/domain/store'
import { describe, expect, it } from 'vitest'

function createFakeStoreRepository(overrides: Partial<ForQueryingStore> = {}): ForQueryingStore {
  return {
    getDetails: async () => {
      throw new Error('getDetails no debería invocarse')
    },
    getPermission: async () => ({ viewdefinitionPermission: false }),
    getDatabases: async () => [],
    ...overrides,
  }
}

function createFakeLogger() {
  const debugCalls: string[] = []
  const infoCalls: string[] = []

  const logger: Logger = {
    debug: message => {
      debugCalls.push(message)
    },
    info: message => {
      infoCalls.push(message)
    },
    warn: () => undefined,
    error: () => undefined,
    fatal: () => undefined,
  }

  return { logger, debugCalls, infoCalls }
}

const CREDENTIALS: StoreUserSchema = {
  host: 'db-host',
  database: 'QualityTools',
  user: 'analista',
  password: 'secret',
}

describe('CheckSessionUseCase', () => {
  describe('verificación correcta', () => {
    it('debería delegar las credenciales y mapear el permiso de VIEW DEFINITION', async () => {
      const received: StoreUserSchema[] = []
      const queryingStore = createFakeStoreRepository({
        getPermission: async credential => {
          received.push(credential)
          return { viewdefinitionPermission: true }
        },
      })
      const useCase = new CheckSessionUseCase(queryingStore, createFakeLogger().logger)

      const status = await useCase.execute(CREDENTIALS)

      expect(received).toEqual([CREDENTIALS])
      expect(status.databaseConnection).toBe('connected')
      expect(status.viewdefinitionPermission).toBe(true)
      expect(status.checkedAt).toBeInstanceOf(Date)
      expect(status.database).toBe('QualityTools')
    })

    it('debería exponer la base de datos activa recibida en las credenciales', async () => {
      const queryingStore = createFakeStoreRepository()
      const useCase = new CheckSessionUseCase(queryingStore, createFakeLogger().logger)
      const credentials: StoreUserSchema = { ...CREDENTIALS, database: 'OtraBase' }

      const status = await useCase.execute(credentials)

      expect(status.database).toBe('OtraBase')
    })

    it('debería pedir diagnóstico de disponibilidad al verificar la sesión', async () => {
      const receivedOptions: unknown[] = []
      const queryingStore = createFakeStoreRepository({
        getPermission: async (_credential, options) => {
          receivedOptions.push(options)
          return { viewdefinitionPermission: true }
        },
      })
      const useCase = new CheckSessionUseCase(queryingStore, createFakeLogger().logger)

      await useCase.execute(CREDENTIALS)

      expect(receivedOptions).toEqual([{ diagnoseUnavailable: true }])
    })

    it('debería registrar la verificación de sesión sólo en nivel debug', async () => {
      const queryingStore = createFakeStoreRepository()
      const { logger, debugCalls, infoCalls } = createFakeLogger()
      const useCase = new CheckSessionUseCase(queryingStore, logger)

      await useCase.execute(CREDENTIALS)

      expect(debugCalls).toEqual(['[auth] Sesión verificada'])
      expect(infoCalls).toEqual([])
    })
  })
})
