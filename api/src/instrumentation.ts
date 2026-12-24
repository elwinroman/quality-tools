import { register } from 'node:module'

/**
 * Bootstrap de autoinstrumentación para ESM.
 *
 * Las instrumentaciones de OpenTelemetry parchean los módulos CommonJS mediante
 * require-in-the-middle. Como la API compila a ESM, los `import` directos de
 * librerías CJS (por ejemplo ioredis) no pasan por ese hook. Registrar el loader
 * oficial de OTel antes de cargar la aplicación permite que también instrumente
 * los imports ESM.
 */
register('@opentelemetry/instrumentation/hook.mjs', import.meta.url)
