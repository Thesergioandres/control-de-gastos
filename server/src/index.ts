import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import cors from 'cors';
import { initDB, closeDB, autoImportIfEmpty } from './db.js';
import { requireApiKey, isUsingFallbackKey } from './middleware/apiKey.js';
import { settingsRouter } from './routes/settings.js';
import { entriesRouter } from './routes/entries.js';
import { statsRouter } from './routes/stats.js';

const app = express();
const PORT = Number(process.env.PORT ?? 3001);

const allowedOrigins = (process.env.CORS_ORIGINS ?? 'http://localhost:5173')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      if (allowedOrigins.includes(origin)) return callback(null, true);
      callback(new Error(`CORS: origen no permitido: ${origin}`));
    },
    credentials: false,
  }),
);
app.use(express.json({ limit: '256kb' }));

app.use((req: Request, _res: Response, next: NextFunction) => {
  if (process.env.NODE_ENV !== 'production') {
    // eslint-disable-next-line no-console
    console.log(`${new Date().toISOString()} ${req.method} ${req.path}`);
  }
  next();
});

app.get('/health', (_req: Request, res: Response) => {
  res.json({
    status: 'ok',
    uptime: process.uptime(),
    db: 'mongodb-local',
  });
});

app.use('/api/settings', requireApiKey, settingsRouter);
app.use('/api/entries', requireApiKey, entriesRouter);
app.use('/api/stats', requireApiKey, statsRouter);

app.use((_req: Request, res: Response) => {
  res.status(404).json({ error: 'Ruta no encontrada' });
});

app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  // eslint-disable-next-line no-console
  console.error('[ERROR]', err);
  res.status(500).json({ error: err.message || 'Error interno del servidor' });
});

async function main() {
  // eslint-disable-next-line no-console
  console.log('[boot] Inicializando MongoDB local...');
  await initDB();
  // eslint-disable-next-line no-console
  console.log('[boot] MongoDB listo.');

  // Si la BD está vacía y hay un backup JSON, auto-importar
  await autoImportIfEmpty();

  const server = app.listen(PORT, () => {
    // eslint-disable-next-line no-console
    console.log(`✅ Server corriendo en http://localhost:${PORT}`);
    // eslint-disable-next-line no-console
    console.log(`🔐 CORS permitidos: ${allowedOrigins.join(', ')}`);
    if (isUsingFallbackKey()) {
      // eslint-disable-next-line no-console
      console.warn(
        '⚠️  Usando API KEY DEV FALLBACK. Configurá API_KEY en server/.env (y VITE_API_KEY en client/.env) para producción.',
      );
    }
  });

  // Graceful shutdown
  const shutdown = async () => {
    // eslint-disable-next-line no-console
    console.log('\n[shutdown] cerrando...');
    server.close();
    await closeDB();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

void main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error('[FATAL]', err);
  process.exit(1);
});
