import { z } from 'zod'

const SQL_INT_MAX = 2_147_483_647

/** Query params comunes de los reportes por objeto de Query Store. */
export const QueryStoreWindowQuerySchema = z.object({
  objectId: z.coerce.number().int().positive().max(SQL_INT_MAX).describe('object_id del objeto a diagnosticar'),
  fromUtc: z.iso
    .datetime({ offset: true })
    .transform(value => new Date(value))
    .describe('Inicio UTC inclusivo de la ventana'),
  toUtc: z.iso
    .datetime({ offset: true })
    .transform(value => new Date(value))
    .describe('Fin UTC exclusivo de la ventana'),
})

export type QueryStoreWindowHttpDto = z.infer<typeof QueryStoreWindowQuerySchema>
