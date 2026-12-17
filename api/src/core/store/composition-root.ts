import { MssqlCommandGateway } from './mssql/mssql-command-gateway.adapter'
import { MSSQLDatabaseConnection } from './mssql/mssql-database-connection'
import { MssqlQueryGateway } from './mssql/mssql-query-gateway.adapter'

/**
 * Conexión única compartida por los adapters de lectura y escritura: el caché de
 * pools no se duplica y, con credenciales iguales, todos comparten un único pool.
 */
const mssqlConnection = new MSSQLDatabaseConnection()

/** Adapter mssql del puerto de LECTURA (`ForQuerying`). */
export const mssqlQueryGateway = new MssqlQueryGateway(mssqlConnection)

/** Adapter mssql del puerto de ESCRITURA (`ForCommanding`). */
export const mssqlCommandGateway = new MssqlCommandGateway(mssqlConnection)
