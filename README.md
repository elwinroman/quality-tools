# Sql Snap Monitor

Aplicacion web para gestionar tareas de Quality Assurance. Permite realizar consultas de definiciones SQL a una base de datos de pruebas y compararlos con la base de datos de pre-produccion, obtener el diccionario de las tablas de usuario, etc. Construida con Node.js y React.

## Caracteristicas
- Login a una base de datos con usuario SQL (soporte solo a SQL Server).
- Busqueda de definiciones SQL (procedimientos almacenados, vistas, funciones, etc).
- Comparacion de definiciones SQL con una base de datos de alineacion.
- Busqueda de tablas de usuario y visualizacion de su diccionario.

## Requisitos previos
- [Node.js](https://nodejs.org/) >= 20.0.18
- [pnpm](https://pnpm.io/) >= 9.0.0
- [Docker](https://www.docker.com/) (solo para produccion)

## Estructura del monorepo
```
quality-tools/
├── .env.local            # Desarrollo local
├── .env.backend          # Backend en Docker/produccion
├── .env.compose          # Variables de docker compose
├── .env.valkey           # Variables del servicio Valkey
├── docker-compose.yml
├── api/                  # Backend (Node.js + Express)
└── frontend/             # Frontend (React + Vite)
```

## Variables de entorno

El proyecto usa archivos de entorno separados por responsabilidad. Esto evita que desarrollo local herede valores de Docker/produccion por accidente.

| Archivo | Uso | Lo consume |
|---|---|---|
| `.env.local` | Desarrollo local. Credenciales planas y URLs locales. | Backend local y frontend local |
| `.env.backend` | Backend en Docker/produccion. Credenciales encriptadas. | Servicio `backend` de Docker Compose |
| `.env.compose` | Puertos, dominio y version de imagen. | Docker Compose y scripts de deploy |
| `.env.valkey` | Puerto/password del servicio Valkey. | Servicio `valkey` de Docker Compose |

Plantillas disponibles:

| Plantilla | Genera |
|---|---|
| `.env.local.example` | `.env.local` |
| `.env.backend.example` | `.env.backend` |
| `.env.compose.example` | `.env.compose` |
| `.env.valkey.example` | `.env.valkey` |

```bash
# Genera todos los archivos reales si no existen
bash setup/00_generate_environment.sh
```

El backend local carga solo `.env.local`. No hay fallback silencioso a `.env.backend`.

### Configuracion general (Docker Compose)

| Variable | Descripcion | Ejemplo |
|---|---|---|
| `BACKEND_PORT` | Puerto externo del backend en Docker | `3000` |
| `CLIENT_PORT` | Puerto externo del frontend en Docker | `80` |
| `DOMAIN` | Dominio o IP del servidor de despliegue. Se usa como `ALLOWED_ORIGINS` por defecto | `http://192.168.1.68` |

### Base de datos de pre-produccion (alineacion)

| Variable | Descripcion |
|---|---|
| `PREPROD_DBSERVER` | Servidor SQL Server. En Docker: `host.docker.internal` |
| `PREPROD_DBNAME` | Nombre de la base de datos |
| `PREPROD_DBUSERNAME` | Usuario (encriptado en produccion) |
| `PREPROD_DBPASSWORD` | Contrasena (encriptada en produccion) |

### Base de datos de la aplicacion

| Variable | Descripcion |
|---|---|
| `DBSERVER` | Servidor SQL Server. En Docker: `host.docker.internal` |
| `DBNAME` | Nombre de la base de datos |
| `DBUSERNAME` | Usuario (encriptado en produccion) |
| `DBPASSWORD` | Contrasena (encriptada en produccion) |

### Backend

| Variable | Descripcion | Default |
|---|---|---|
| `NODE_ENV` | Entorno de ejecucion (`development`, `production`, `test`) | `development` |
| `PORT` | Puerto del servidor backend | `3000` |
| `ALLOWED_ORIGINS` | Origenes permitidos (CORS), separados por comas | `DOMAIN:CLIENT_PORT` |
| `JWT_SECRET` | Clave secreta para firmar/verificar tokens JWT | - |
| `PASS_PHRASE` | Clave para encriptar/desencriptar credenciales (AES-256-GCM) | - |
| `TIMEZONE_DATABASE` | Zona horaria de la base de datos | `America/Lima` |

### JWT Token TTL

| Variable | Descripcion | Default |
|---|---|---|
| `JWT_ACCESS_TOKEN_TTL` | Tiempo de vida del access token (segundos) | `900` (15 min) |
| `JWT_REFRESH_TOKEN_TTL` | Tiempo de vida del refresh token (segundos) | `2592000` (30 dias) |
| `REFRESH_TOKEN_GRACE_SECONDS` | Ventana de gracia (segundos) para aceptar el refresh inmediatamente anterior tras una rotación (concurrencia entre pestañas); `0` la desactiva | `10` |
| `REFRESH_COOKIE_SECURE` | Marca la cookie `refresh_token` como `Secure`; habilitar **solo** cuando el despliegue use HTTPS (en HTTP el navegador descarta la cookie) | `false` |

> El refresh token rota en cada llamada a `/api/v1/auth/refresh-token`: la sesión en cache guarda el `jti` vigente y el anterior, el refresh nuevo hereda la expiración restante de la sesión y reutilizar un refresh fuera de la ventana de gracia revoca la sesión completa. Los refresh rotados no se agregan a la blacklist.

**Referencia de tiempos:**

| Tiempo | Segundos |
|---|---|
| 15 minutos | `900` |
| 30 minutos | `1800` |
| 1 hora | `3600` |
| 1 dia | `86400` |
| 7 dias | `604800` |
| 30 dias | `2592000` |

### Sentry (error tracking)

| Variable | Descripcion | Default |
|---|---|---|
| `SENTRY_REPORTING_ENABLED` | Habilita/deshabilita el envio de errores (`true`/`false`) | **obligatorio** |
| `SENTRY_DNS` | URL DSN proporcionada por Sentry | - |

### Logging de la aplicacion

| Variable | Descripcion | Default |
|---|---|---|
| `CONSOLE_LOGS_ENABLED` | Habilita/deshabilita el adaptador de consola | `true` |
| `CONSOLE_LOG_LEVEL` | Nivel minimo exclusivo de consola (`debug`, `info`, `warn`, `error`, `fatal`) | `warn` |

### Observabilidad OpenTelemetry

| Variable | Descripcion | Default |
|---|---|---|
| `OTEL_DEPLOYMENT_ENV` | Ambiente real de despliegue para OpenTelemetry (`development`, `cert`, `production`) | **obligatorio** |
| `OTEL_LOGS_ENABLED` | Habilita/deshabilita envio de logs por OTLP gRPC al Collector | `false` |
| `LOG_EXPORT_LEVEL` | Nivel minimo de logs exportados al Collector/Loki | `info` |
| `OTEL_METRICS_ENABLED` | Habilita/deshabilita metricas HTTP/autoinstrumentadas por OTLP gRPC al Collector | `false` |
| `OTEL_TRACES_ENABLED` | Habilita/deshabilita la exportacion de trazas por OTLP gRPC | `false` |
| `OTEL_SERVICE_NAME` | Nombre del servicio para OpenTelemetry | `quality-tools-api` |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | Endpoint base OTLP gRPC del Collector | `http://otel-collector:4317` |
| `OTEL_EXPORTER_OTLP_LOGS_ENDPOINT` | Endpoint especifico para logs. Si no se define, usa `OTEL_EXPORTER_OTLP_ENDPOINT` | - |
| `OTEL_EXPORTER_OTLP_METRICS_ENDPOINT` | Endpoint especifico para metricas. Si no se define, usa `OTEL_EXPORTER_OTLP_ENDPOINT` | - |
| `OTEL_EXPORTER_OTLP_TRACES_ENDPOINT` | Endpoint especifico para trazas. Si no se define, usa `OTEL_EXPORTER_OTLP_ENDPOINT` | - |
| `OTEL_EXPORTER_OTLP_TOKEN` | Token opcional del exporter OTLP; se envia como `Authorization: Bearer <token>` | - |
| `OTEL_RESOURCE_ATTRIBUTES` | Atributos adicionales de recurso OpenTelemetry de baja cardinalidad. No definir aqui `deployment.environment`; se toma de `OTEL_DEPLOYMENT_ENV` | `project=quality-tools` |
| `OTEL_METRIC_EXPORT_INTERVAL` | Intervalo de exportacion batch de metricas OTLP en ms | `15000` |
| `OTEL_METRIC_EXPORT_TIMEOUT` | Timeout de exportacion de metricas OTLP en ms | `5000` |
| `OTEL_LOG_EXPORT_INTERVAL` | Intervalo de exportacion batch de logs OTLP en ms | `5000` |
| `OTEL_LOG_EXPORT_TIMEOUT` | Timeout de exportacion de logs OTLP en ms | `5000` |

La API no envia logs directamente a Loki. Cuando `OTEL_LOGS_ENABLED=true`, envia logs al OpenTelemetry Collector y el Collector los reenvia a Loki.
`OTEL_DEPLOYMENT_ENV` es obligatorio para evitar mezclar logs de `development`, `cert` y `production` en Grafana/Loki.

Metricas propias:

- `http.server.request.duration`: se fijan los cortes del histograma del SDK de observabilidad en C# (`0.005, 0.01, 0.025, 0.05, 0.075, 0.1, 0.25, 0.5, 0.75, 1, 2.5, 5, 7.5, 10` segundos).

### Perfil recomendado para produccion

```env
# Logging de la aplicacion
CONSOLE_LOGS_ENABLED=true
CONSOLE_LOG_LEVEL=warn

# Observabilidad OpenTelemetry
OTEL_DEPLOYMENT_ENV=production
OTEL_LOGS_ENABLED=true
LOG_EXPORT_LEVEL=info

# Error tracking
SENTRY_REPORTING_ENABLED=true
```

Este perfil limita la consola a eventos recuperables o graves, conserva en Loki los eventos operativos desde `info` y mantiene Sentry para errores accionables. Si la salida estandar vuelve a afectar la latencia bajo carga, usar `CONSOLE_LOGS_ENABLED=false`; los diagnosticos de emergencia del sistema de observabilidad permanecen activos.

### Cache (Valkey/Redis)

| Variable | Descripcion | Default |
|---|---|---|
| `CACHE_HOST` | Host del servidor de cache | - |
| `CACHE_PORT` | Puerto del servidor de cache | `6379` |
| `CACHE_PASSWORD` | Contrasena de autenticacion | - |
| `CACHE_PROVIDER` | Proveedor de cache (`VALKEY`) | `VALKEY` |
| `BUSQUEDA_RECIENTE_CACHE_TTL` | TTL de cache para busquedas recientes (segundos) | `86400` (24h) |
| `BUSQUEDA_RECIENTE_CACHE_TIMEOUT_MS` | Tiempo maximo de espera de lectura de cache (ms); `0` = sin timeout | `1000` |
| `BUSQUEDA_RECIENTE_CACHE_WRITE_TIMEOUT_MS` | Tiempo maximo de espera de escritura de cache (ms); `0` = sin timeout | `250` |
| `SQL_DIAGNOSTICS_CACHE_TTL_SECONDS` | TTL de cache para las sentencias internas por objeto de Query Store (segundos) | `900` (15 min) |
| `SQL_DIAGNOSTICS_OPTIONS_CACHE_TTL_SECONDS` | TTL de cache para opciones e intervalos de Query Store (segundos) | `30` |
| `SQL_DIAGNOSTICS_CACHE_MODE` | Modo de fallo de cache: `fail_open` (degrada y registra) o `fail_closed` (propaga) | `fail_open` |
| `SQL_DIAGNOSTICS_CACHE_TIMEOUT_MS` | Tiempo maximo de espera de lectura de cache (ms); `0` = sin timeout | `1000` |
| `SQL_DIAGNOSTICS_CACHE_WRITE_TIMEOUT_MS` | Tiempo maximo de espera de escritura de cache (ms); `0` = sin timeout | `250` |

### Frontend

| Variable | Descripcion | Ejemplo |
|---|---|---|
| `VITE_API_URL` | URL base de la API a la que el frontend envia solicitudes | `http://localhost:3000` |

> **Nota:** Vite solo expone variables con prefijo `VITE_`. Las demas variables de `.env.local` son invisibles para el frontend.

## Como levantar

### Desarrollo local

```bash
# Instalar dependencias
cd api && pnpm install
cd ../frontend && pnpm install

# Levantar backend (desde api/)
pnpm run dev

# Levantar frontend (desde frontend/)
pnpm run dev
```

### Produccion con Docker (scripts de setup)

El directorio `setup/` contiene scripts numerados que representan el flujo completo de despliegue. Ejecutalos en orden desde la raiz del monorepo.

#### Paso 0: Generar archivos de entorno

```bash
bash setup/00_generate_environment.sh
```

Copia los archivos `.example` para generar `.env.local`, `.env.backend`, `.env.compose` y `.env.valkey`. Usa `cp -n`, asi que **no sobreescribe** archivos existentes. Despues de ejecutarlo, edita las credenciales en cada archivo antes de continuar.

#### Paso 1: Encriptar credenciales

```bash
bash setup/01_encrypt_credentials.sh
```

Ejecuta el CLI de criptografia del backend (`pnpm run cli:crypto`). Esto genera las credenciales encriptadas (AES-256-GCM) que se usan en produccion. Requiere tener las dependencias del backend instaladas (`cd api && pnpm install`).

#### Paso 2: Build y deploy

```bash
# Usa APP_VERSION definida en .env.compose
bash setup/02_build_and_deploy.sh

# O especifica una version manualmente
bash setup/02_build_and_deploy.sh 2.1.0
```

Detiene los contenedores de backend y frontend (preserva Valkey/Redis), hace rebuild de las imagenes y redeploy con Docker Compose. Al finalizar muestra el estado de los contenedores.

#### Paso 3: Rollback

```bash
bash setup/03_rollback.sh <version>
```

Hace rollback a una version anterior **sin rebuild**, usando una imagen Docker que ya exista localmente. Si se ejecuta sin argumentos, muestra las imagenes disponibles.

#### Comandos Docker utiles

```bash
# Detener servicios
docker compose down

# Ver contenedores activos
docker compose ps
```

### Exponer puertos en la red (modo desarrollo)

Para permitir conexiones desde direcciones externas:
```bash
# Backend
pnpm run dev -- --host

# Frontend
pnpm run dev -- --host
```

## Errores conocidos

### env.sh con terminaciones CRLF (Fixed)
Si el archivo `frontend/env.sh` tiene terminaciones de linea CRLF (Windows), Docker puede fallar al ejecutarlo. Esto se soluciono usando `dos2unix` directamente en el Dockerfile del frontend.

## Documentacion adicional
- **Backend**: Consulta [api/README.md](api/README.md) para CLI de criptografia, tests y configuracion del editor.
- **Frontend**: Consulta [frontend/README.md](frontend/README.md) para plugins de VSCode y configuracion del editor.
- **API Swagger**: Una vez levantado el backend, accede a `http://localhost:3000/api/docs`
