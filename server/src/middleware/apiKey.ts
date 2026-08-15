import type { Request, Response, NextFunction } from 'express';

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
 */
export const DEV_FALLBACK_API_KEY = 'dev-local-essence-2026-use-env-for-prod';

function getExpectedKey(): string {
  const fromEnv = process.env.API_KEY?.trim();
  if (fromEnv && fromEnv.length >= 8) return fromEnv;
  return DEV_FALLBACK_API_KEY;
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
  if (!provided || provided !== expected) {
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
