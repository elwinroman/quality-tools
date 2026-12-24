import { createHash } from 'node:crypto'

import { ForStoringBusquedaReciente } from '@busqueda-reciente/domain/ports/driven/for-storing-busqueda-reciente.port'
import {
  BusquedaReciente,
  BusquedaRecienteContext,
  BusquedaRecienteFilter,
  BusquedaRecienteInput,
  BusquedaRecienteRepoResponse,
} from '@busqueda-reciente/domain/schemas/busqueda-reciente'
import { KeyValueStore } from '@platform/cache/key-value-store.port'
import { traceOperation } from '@platform/observability/trace-operation'
import type { Meta } from '@shared/domain/schemas/meta'
import { resolveTypeSysObjectValues } from '@sysobject/domain/schemas/sysobject'

import { BUSQUEDA_RECIENTE_CACHE_TTL } from '@/config/enviroment'

interface CacheEntry {
  id: string
  idUser: number
  database: string
  schema: string
  objectName: string
  type: string
  dateSearch: string
  isActive: boolean
}

const CACHE_PREFIX = 'busqueda-reciente'
const MAX_ENTRIES_PER_KEY = 30

@traceOperation({ exclude: ['buildKey', 'generateId', 'readEntries', 'writeEntries'] })
export class CacheBusquedaRecienteAdapter implements ForStoringBusquedaReciente {
  constructor(private readonly keyValueStore: KeyValueStore) {}

  async createOrUpdate(input: BusquedaRecienteInput): Promise<void> {
    const key = this.buildKey(input.idUser, input.database)
    const id = this.generateId(input.idUser, input.database, input.schema, input.objectName)
    const entries = await this.readEntries(key)

    const existingIndex = entries.findIndex(e => e.id === id)

    const entry: CacheEntry = {
      id,
      idUser: input.idUser,
      database: input.database,
      schema: input.schema,
      objectName: input.objectName,
      type: input.type,
      dateSearch: new Date(input.dateSearch).toISOString(),
      isActive: input.isActive,
    }

    if (existingIndex >= 0) {
      entries[existingIndex] = entry
    } else {
      entries.push(entry)
    }

    entries.sort((a, b) => new Date(b.dateSearch).getTime() - new Date(a.dateSearch).getTime())
    await this.writeEntries(key, entries.slice(0, MAX_ENTRIES_PER_KEY))
  }

  async deleteById(id: string): Promise<boolean> {
    const keys = await this.keyValueStore.keys(`${CACHE_PREFIX}:*`)

    for (const key of keys) {
      const entries = await this.readEntries(key)
      const index = entries.findIndex(e => e.id === id)

      if (index >= 0) {
        entries.splice(index, 1)
        await this.writeEntries(key, entries)
        return true
      }
    }

    return false
  }

  async findMany(filter: BusquedaRecienteFilter, limit: number): Promise<{ data: BusquedaRecienteRepoResponse[]; meta: Meta }> {
    const key = this.buildKey(filter.idUser, filter.database)
    const entries = await this.readEntries(key)

    const typeValues = new Set<string>(resolveTypeSysObjectValues(filter.type))

    const filtered = entries
      .filter(e => e.isActive && typeValues.has(e.type))
      .sort((a, b) => new Date(b.dateSearch).getTime() - new Date(a.dateSearch).getTime())

    const total = filtered.length
    const limited = filtered.slice(0, limit)

    const data: BusquedaRecienteRepoResponse[] = limited.map(e => ({
      id: e.id,
      schema: e.schema,
      objectName: e.objectName,
      dateSearch: e.dateSearch,
    }))

    return { data, meta: { total, limit } }
  }

  async getById(id: string, context: BusquedaRecienteContext): Promise<BusquedaReciente | null> {
    const key = this.buildKey(context.idUser, context.database)
    const entries = await this.readEntries(key)
    const entry = entries.find(e => e.id === id)

    if (!entry) return null

    return {
      id: entry.id,
      idUser: entry.idUser,
      database: entry.database,
      schema: entry.schema,
      objectName: entry.objectName,
      type: entry.type,
      dateSearch: entry.dateSearch,
      isActive: entry.isActive,
    }
  }

  private buildKey(userId: number, database: string): string {
    return `${CACHE_PREFIX}:${userId}:${database.toLowerCase()}`
  }

  private generateId(userId: number, database: string, schema: string, objectName: string): string {
    const raw = `${userId}:${database.toLowerCase()}:${schema.toLowerCase()}:${objectName.toLowerCase()}`
    return createHash('md5').update(raw).digest('hex')
  }

  private async readEntries(key: string): Promise<CacheEntry[]> {
    const raw = await this.keyValueStore.get(key)
    if (!raw) return []
    return JSON.parse(raw) as CacheEntry[]
  }

  private async writeEntries(key: string, entries: CacheEntry[]): Promise<void> {
    if (entries.length === 0) {
      await this.keyValueStore.delete(key)
      return
    }
    await this.keyValueStore.set(key, JSON.stringify(entries), BUSQUEDA_RECIENTE_CACHE_TTL)
  }
}
