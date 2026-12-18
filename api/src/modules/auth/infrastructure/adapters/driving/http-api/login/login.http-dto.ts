import { z } from 'zod'

import { StoreConnectionSchema } from '../store-connection.schema'

// El body de login ES una conexión de store completa.
export const LoginUserSchema = StoreConnectionSchema
export type LoginUserHttpDto = z.infer<typeof LoginUserSchema>
