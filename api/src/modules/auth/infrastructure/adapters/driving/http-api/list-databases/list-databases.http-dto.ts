import { z } from 'zod'

import { StoreConnectionSchema } from '../store-connection.schema'

// Modo pre-login: conexión SIN database (el cliente manda credenciales directas).
export const ListDatabasesSchema = StoreConnectionSchema.omit({ database: true })
export type ListDatabasesHttpDto = z.infer<typeof ListDatabasesSchema>
