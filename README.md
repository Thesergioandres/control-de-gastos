# Control Financiero

App web personal para **control de flujo de caja diario** con **reparto automático del 47%** según tu regla. Mobile-first, sin login.

## La regla

Cada día ingresás tus **ventas brutas** y el sistema calcula automáticamente:

1. **Primer nivel** (sobre la venta):
   - **53%** → Caja Empresa
   - **47%** → Ganancia Bruta Personal
2. **Segundo nivel** (sobre los 47% personales):
   - **35%** → 🏦 Pagar Deudas
   - **20%** → 🚀 Reinversión
   - **20%** → 🛵 Sobrevivir
   - **15%** → 🐷 Ahorro
   - **10%** → 🎉 Gastos Libres
3. **Gastos del día** se etiquetan contra uno de los 5 baldes y se **descuantan** del saldo.

## Stack

- **Frontend:** React 19 + Vite 6 + TypeScript + Tailwind CSS 4
- **Backend:** Express 4 + TypeScript + Zod
- **BD:** **MongoDB local embebido** (`mongod` se levanta con el server, persiste en `server/mongo-data/`)
- **Sin login** — uso personal, la API se protege con una `X-API-Key` configurable

## Cómo arrancar

```powershell
cd "C:\Users\sergu\OneDrive\Desktop\CONTROL FINANCIERO"
npm install
npm run dev
```

Esto levanta **server (`:3001`) + cliente (`:5173`)** en paralelo.

Abre **http://localhost:5173**.

### Primera vez

Al entrar, te va a pedir tu **base inicial** (ej. `$1.000.000`). Después ya podés empezar a registrar días.

## Estructura

```
control-financiero/
├── client/                     Frontend (Vite + React + TS)
│   ├── src/
│   │   ├── components/         UI: Layout, Dashboard, DailyEntryForm,
│   │   │                       HistoryTable, BalanceCards, ExpenseRow,
│   │   │                       BackupPanel, Toast, InitialSetup
│   │   ├── hooks/              useApiResource (mini-fetch hook)
│   │   ├── lib/                api.ts, distribution.ts (motor), format.ts,
│   │   │                       storage.ts (export/import JSON)
│   │   ├── types.ts            tipos compartidos del dominio
│   │   └── App.tsx             orquestador + tabs + modal
│   └── tests/                  tests del motor de distribución
│
├── server/                     Backend (Express + TS + MongoDB embebido)
│   ├── src/
│   │   ├── routes/             entries.ts (CRUD), settings.ts, stats.ts
│   │   ├── middleware/         apiKey.ts (X-API-Key)
│   │   ├── lib/                distribution.ts (motor puro)
│   │   ├── db.ts               spawn mongod embebido + MongoClient
│   │   ├── seed.ts             importa backup-tus-datos.json
│   │   ├── types.ts            categorías, Entry, Settings, BaldeBalance
│   │   └── index.ts            Express + middleware + graceful shutdown
│   ├── mongo-data/             BD persistente (WiredTiger)
│   ├── tests/                  tests del motor (mismo algoritmo)
│   └── e2e.mjs                 smoke test con persistencia
│
├── package.json                npm workspaces (dev = ambos en paralelo)
└── README.md
```

## Comandos

| Comando                   | Qué hace                                             |
| ------------------------- | ---------------------------------------------------- |
| `npm run dev`             | **Server (`:3001`) + cliente (`:5173`)** en paralelo |
| `npm run dev:server`      | Solo el server                                       |
| `npm run dev:client`      | Solo el cliente                                      |
| `npm run build`           | Build de producción de ambos                         |
| `npm test`                | Tests unitarios (server + cliente)                   |
| `npm run test:e2e`        | Smoke E2E con mongod real (requiere `npm run build`) |
| `npm run typecheck`       | TypeScript check en ambos paquetes                   |
| `npm run lint`            | ESLint en todo el repo                               |
| `npm run lint:fix`        | ESLint con autofix                                   |
| `npm run format`          | Prettier --write                                     |
| `npm run format:check`    | Prettier --check                                     |
| `npm run ci`              | typecheck + lint + format:check + tests + build      |
| `npm run seed`            | Importa `backup-tus-datos.json` (pide confirmación)  |
| `npm run seed -- --force` | Igual sin pedir confirmación                         |

## Configuración (`.env`)

Por defecto **funciona out-of-the-box** con una clave dev fallback. Para producción o uso compartido:

```bash
# server/.env
PORT=3001
MONGO_DATA_PATH=./mongo-data
API_KEY=poné-acá-una-clave-larga-y-segura-2026
CORS_ORIGINS=http://localhost:5173

# client/.env (la MISMA clave)
VITE_API_KEY=poné-acá-una-clave-larga-y-segura-2026
VITE_API_BASE=
```

`VITE_API_BASE` vacío = el cliente hace proxy vía Vite a `localhost:3001` (recomendado).

## Endpoints

| Método   | Ruta                 | Descripción                      |
| -------- | -------------------- | -------------------------------- |
| `GET`    | `/health`            | Liveness (no requiere API key)   |
| `GET`    | `/api/settings`      | Config + base inicial            |
| `PUT`    | `/api/settings`      | Configurar base inicial          |
| `DELETE` | `/api/settings`      | Reset                            |
| `GET`    | `/api/entries`       | Listado (`?from=YYYY-MM-DD&to=`) |
| `GET`    | `/api/entries/:date` | Entrada de un día                |
| `POST`   | `/api/entries`       | Crear entrada del día            |
| `PUT`    | `/api/entries/:id`   | Editar entrada existente         |
| `DELETE` | `/api/entries/:id`   | Eliminar entrada                 |
| `GET`    | `/api/stats`         | Saldos por balde + profit total  |

Todos requieren header `X-API-Key: <clave>` salvo `/health`.

## Persistencia y backup

- Los datos viven en **`server/mongo-data/`** (archivos WiredTiger del mongod embebido).
- Para hacer backup a nivel archivo: copiá esa carpeta a otro lado con el server **detenido**.
- Para portabilidad: usá el botón **Backup → Exportar JSON** del UI. El archivo se puede re-importar después.
- El server **auto-importa** un `backup-tus-datos.json` si la BD está vacía al arrancar (útil la primera vez).

## Tests

```bash
npm test           # unit tests (Vitest, server + cliente)
npm run test:e2e   # E2E con persistencia real (necesita build previo)
```

Cubren:

- **Motor de distribución** (server + cliente, mismo algoritmo)
- **Sync-check** (`server/tests/sync.test.ts`): garantiza que los valores críticos del dominio (`DISTRIBUTION_PCT`, `CATEGORY_SOURCE`, `PROFIT_MARGIN`, categorías) y la salida del motor coincidan entre cliente y server. Si cambias un lado sin actualizar el otro, los tests fallan.
- **E2E** (`server/e2e.mjs`): flujo completo con persistencia real, incluye kill + reinicio del mongod y verifica que los datos sobrevivan.

Hay CI en `.github/workflows/ci.yml` que corre typecheck + lint + format + unit tests + build en cada push/PR. El E2E se dispara solo en push a `main` o manual.

## Calidad de código

- ESLint flat config (`eslint.config.js`) con reglas por contexto (server, cliente, tests, scripts CLI)
- Prettier (`npm run format`) — formateo consistente
- TypeScript estricto (`strict`, `noUncheckedIndexedAccess`, `noUnusedLocals`)
- API key comparada con `crypto.timingSafeEqual` (no timing attacks)
- Índice único en `date` previene duplicados por race condition en POST
- Validación de UUID en `:id` de entries
- Aviso de cambios sin guardar (`beforeunload` + confirmación al cerrar modal)
