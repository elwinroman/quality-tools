# Backend (API)

## Requisitos previos
- [Node.js](https://nodejs.org/) >= 20.0.18
- [pnpm](https://pnpm.io/) >= 9.0.0

## Instalacion

```bash
cd api
pnpm install
```

## Variables de entorno

Las variables de entorno se gestionan desde archivos en la raiz del monorepo. En desarrollo local la API carga `.env.local`; en Docker recibe `.env.backend` desde Docker Compose. Consulta [README.md](../README.md#variables-de-entorno) para la documentacion completa.

## Como empezar

### Desarrollo
```bash
pnpm run dev
```

### Pre-produccion
```bash
pnpm run build
pnpm run start
```

### Exponer puerto en la red
```bash
pnpm run dev -- --host
# o
pnpm run start -- --host
```

### Documentacion de la API (Swagger)
Una vez levantada la aplicacion, accede a:
```
http://localhost:3000/api/docs
```

### Produccion con Docker
Ver [README.md](../README.md#produccion-con-docker) de la raiz del repositorio.

## Configuracion del editor

Las configuraciones de editor estan incluidas en `.vscode/settings.json`:
```json
{
  "editor.codeActionsOnSave": {
    "source.fixAll.eslint": "explicit"
  },
  "eslint.validate": [
    "javascript",
    "typescript"
  ]
}
```

### Plugin necesario
- [ESLint](https://marketplace.visualstudio.com/items?itemName=dbaeumer.vscode-eslint)

El proyecto usa **Prettier** integrado con ESLint como formateador. No es necesario instalar el plugin de Prettier.

## Tests

[Vitest](https://vitest.dev/guide/)

```bash
# Modo watch
pnpm run test

# Reporte detallado
pnpm run test --reporter=verbose

# Coverage
pnpm run coverage
```
