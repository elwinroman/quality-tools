import { z } from 'zod'

// NO deriva de StoreConnectionSchema: valida la BD destino (nombre de base de datos
// SQL Server, límite 128). Semánticamente distinta al `database` de conexión aunque
// compartan el mismo límite.
export const SwitchDatabaseSchema = z.object({
  database: z.string().min(1).max(128).describe('Base de datos destino'),
})
export type SwitchDatabaseHttpDto = z.infer<typeof SwitchDatabaseSchema>
