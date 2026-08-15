import type { Request, Response, NextFunction } from 'express';
import { timingSafeEqual } from 'node:crypto';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      apiKeyValidated?: boolean;
    }
  }
}

/**
 * Clave de respaldo cuando no existe `server/.env`.
 * Solo se usa en dev / uso personal local. Cambiala en producción
 * configurando `API_KEY` en `server/.env` (y la misma en `client/.env`).
 *
 * IMPORTANTE: este string está embebido en el bundle JS del cliente
 * (DEV_FALLBACK_API_KEY en client/src/lib/api.ts). Si deployás sin
 * configurar API_KEY/VITE_API_KEY en ambos lados, esta clave es la
 * única "protección". Úsala solo para dev local.
 */
export const DEV_FALLBACK_API_KEY = 'dev-local-essence-2026-use-env-for-prod';

function getExpectedKey(): string {
  const fromEnv = process.env.API_KEY?.trim();
  if (fromEnv && fromEnv.length >= 8) return fromEnv;
  return DEV_FALLBACK_API_KEY;
}

/**
 * Comparación constant-time entre la clave provista y la esperada.
 * Evita timing attacks incluso cuando las claves difieren en longitud.
 */
function safeKeyEquals(provided: string, expected: string): boolean {
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  // Pad al mismo largo para que timingSafeEqual no falle por longitudes distintas.
  const len = Math.max(a.length, b.length, 1);
  const aPad = Buffer.alloc(len);
  const bPad = Buffer.alloc(len);
  a.copy(aPad);
  b.copy(bPad);
  const eq = timingSafeEqual(aPad, bPad);
  // Verificamos longitud por separado (sin filtrar información por timing
  // porque la longitud esperada es pública / fija).
  return eq && a.length === b.length;
}

/**
 * Middleware: requiere header `X-API-Key` con la clave configurada.
 * Sin login (uso personal), pero evita escrituras de terceros.
 *
 * Si no hay `API_KEY` en `.env`, usa una clave fallback local y la imprime
 * al iniciar el server para que sepas qué esperar.
 */
export function requireApiKey(req: Request, res: Response, next: NextFunction): void {
  if (req.path === '/health') {
    next();
    return;
  }

  const expected = getExpectedKey();

  const provided = req.header('x-api-key');
  if (!provided || !safeKeyEquals(provided, expected)) {
    res.status(401).json({
      error:
        'API key inválida o faltante. ' +
        'Asegurate de que VITE_API_KEY (cliente) == API_KEY (server). ' +
        'Header requerido: X-API-Key',
    });
    return;
  }

  req.apiKeyValidated = true;
  next();
}

export function getActiveApiKey(): string {
  return getExpectedKey();
}

export function isUsingFallbackKey(): boolean {
  const fromEnv = process.env.API_KEY?.trim();
  return !fromEnv || fromEnv.length < 8;
}
