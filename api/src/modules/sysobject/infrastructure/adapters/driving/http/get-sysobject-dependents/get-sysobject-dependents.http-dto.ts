import { z } from 'zod'

export const GetSysObjectDependentsQuerySchema = z.object({
  name: z.string().trim().min(1),
  schema: z.string().trim().min(1),
})

export type GetSysObjectDependentsHttpDto = z.infer<typeof GetSysObjectDependentsQuerySchema>
