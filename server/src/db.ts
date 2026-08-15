/**
 * Conexión a MongoDB local (mongod corriendo en tu máquina, sin internet).
 *
 * Estrategia: usamos el binario de mongod que descarga `mongodb-memory-server`
 * (solo el binario, ~150 MB la primera vez) y lo levantamos con `spawn` directo.
 * Esto nos da:
 *  - Persistencia REAL al apagar el PC (archivos WiredTiger en mongo-data/)
 *  - Shutdown limpio controlado (SIGTERM → WiredTiger fsync → exit)
 *  - Sin instalación manual de MongoDB
 *
 * Si en algún momento quieres usar tu propia instalación de MongoDB:
 *  - Instalá MongoDB Community Edition
 *  - Configurá MONGO_URI=mongodb://localhost:27017 en .env
 *  - El server se conecta a esa URI en lugar de levantar mongod embebido
 */

import { spawn, type ChildProcess } from 'node:child_process';
import { MongoBinary } from 'mongodb-memory-server-core';
import { MongoClient, Db } from 'mongodb';
import { existsSync, mkdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const DB_PATH = resolve(process.env.MONGO_DATA_PATH ?? './mongo-data');
const MONGO_PORT = Number(process.env.MONGO_PORT ?? 27117);
const MONGO_URI = process.env.MONGO_URI; // si está, se conecta a esta URI externa

if (!existsSync(DB_PATH)) {
  mkdirSync(DB_PATH, { recursive: true });
}

let mongod: ChildProcess | null = null;
let client: MongoClient | null = null;
let dbInstance: Db | null = null;

/**
 * Devuelve la ruta al binario `mongod` que mongodb-memory-server descargó.
 * La primera vez descarga el binario (~150 MB) y lo guarda en caché.
 */
async function getMongodBinaryPath(): Promise<string> {
  return await MongoBinary.getPath();
}

/**
 * Espera a que mongod esté listo escuchando en MONGO_PORT.
 */
async function waitForMongodReady(maxMs = 30000): Promise<void> {
  const start = Date.now();
  const { createConnection } = await import('node:net');
  while (Date.now() - start < maxMs) {
    const ok = await new Promise<boolean>((resolve) => {
      const sock = createConnection({ port: MONGO_PORT, host: '127.0.0.1' });
      let resolved = false;
      const done = (v: boolean) => {
        if (resolved) return;
        resolved = true;
        sock.destroy();
        resolve(v);
      };
      sock.once('connect', () => done(true));
      sock.once('error', () => done(false));
      setTimeout(() => done(false), 1000);
    });
    if (ok) return;
    await sleep(300);
  }
  throw new Error(`mongod no se levantó en ${maxMs}ms`);
}

/**
 * Escribe un archivo de log para stdout del mongod (útil para debug).
 */
const LOG_PATH = join(DB_PATH, 'mongod.log');

async function spawnMongod(): Promise<void> {
  const binaryPath = await getMongodBinaryPath();

  // Limpiar locks stale por si hubo un cierre abrupto
  for (const lock of ['mongod.lock', 'WiredTiger.lock']) {
    const p = join(DB_PATH, lock);
    if (existsSync(p)) {
      try {
        const { unlinkSync } = await import('node:fs');
        unlinkSync(p);
      } catch {}
    }
  }

  // eslint-disable-next-line no-console
  console.log(`[mongo] Arrancando mongod (binary=${binaryPath})`);
  mongod = spawn(
    binaryPath,
    [
      '--dbpath', DB_PATH,
      '--port', String(MONGO_PORT),
      '--bind_ip', '127.0.0.1',
      '--quiet',
      '--logappend',
      '--logpath', LOG_PATH,
      '--noauth',
    ],
    { stdio: ['ignore', 'pipe', 'pipe'] },
  );

  mongod.stdout?.on('data', (d) => process.stdout.write(`[mongod] ${d}`));
  mongod.stderr?.on('data', (d) => process.stdout.write(`[mongod] ${d}`));

  mongod.on('exit', (code) => {
    if (code !== 0 && code !== null) {
      // eslint-disable-next-line no-console
      console.error(`[mongod] exited with code ${code}`);
    }
  });

  await waitForMongodReady();
}

export async function initDB(): Promise<Db> {
  if (dbInstance) return dbInstance;

  if (MONGO_URI) {
    // Modo "conectar a MongoDB externo"
    // eslint-disable-next-line no-console
    console.log(`[mongo] Conectando a ${MONGO_URI}`);
    client = new MongoClient(MONGO_URI, { directConnection: true });
    await client.connect();
  } else {
    // Modo "mongod embebido"
    await spawnMongod();
    const uri = `mongodb://127.0.0.1:${MONGO_PORT}`;
    client = new MongoClient(uri, { directConnection: true });
    await client.connect();
  }

  dbInstance = client.db('caja');

  // Índices
  const movements = dbInstance.collection('movements');
  await movements.createIndex({ date: -1 });
  await movements.createIndex({ kind: 1 });
  await movements.createIndex({ id: 1 }, { unique: true });

  // Índice único en `date` para evitar race conditions en POST /api/entries.
  // Si ya hay duplicados en la BD (BD vieja), logueamos warning y caemos a índice no-único.
  try {
    await movements.createIndex({ date: 1 }, { unique: true, name: 'date_unique' });
  } catch (err) {
    console.warn(
      '[mongo] No se pudo crear índice único en `date` (probablemente hay duplicados pre-existentes). ' +
        'Continuando con índice no-único. Corregí los duplicados manualmente para activar la protección.',
      err,
    );
    await movements.createIndex({ date: -1 });
  }

  const settings = dbInstance.collection('settings');
  await settings.createIndex({ key: 1 }, { unique: true });

  // eslint-disable-next-line no-console
  console.log(`[mongo] listo (dbPath="${DB_PATH}")`);
  return dbInstance;
}

export function getDB(): Db {
  if (!dbInstance) {
    throw new Error('DB no inicializada. ¿Llamaste a initDB() al arrancar el server?');
  }
  return dbInstance;
}

/**
 * Auto-importa el backup JSON del usuario si la BD está vacía.
 * Se llama una vez al iniciar el server.
 */
export async function autoImportIfEmpty(): Promise<boolean> {
  const db = getDB();
  const movements = db.collection('movements');
  const settings = db.collection('settings');
  const count = await movements.countDocuments();
  if (count > 0) {
    return false;
  }
  const { readFileSync, existsSync } = await import('node:fs');
  const { resolve } = await import('node:path');
  const candidates = [
    resolve(process.cwd(), '../backup-tus-datos.json'),
    resolve(process.cwd(), 'backup-tus-datos.json'),
    resolve(process.cwd(), '../../backup-tus-datos.json'),
  ];
  let backupPath: string | null = null;
  for (const c of candidates) {
    if (existsSync(c)) {
      backupPath = c;
      break;
    }
  }
  if (!backupPath) {
    // eslint-disable-next-line no-console
    console.log('[mongo] BD vacía, sin backup JSON para importar');
    return false;
  }
  // eslint-disable-next-line no-console
  console.log(`[mongo] BD vacía, importando backup: ${backupPath}`);
  const data = JSON.parse(readFileSync(backupPath, 'utf-8'));
  const movs = data.movements ?? [];
  if (movs.length === 0) return false;

  // Convertir al formato de entries (un doc por día)
  const dayMap = new Map<
    string,
    {
      date: string;
      total_money: number;
      sales_amount: number;
      notes: string | null;
      expenses: Array<{ category: string; amount: number; description: string | null }>;
      id: string;
      created_at: string;
    }
  >();
  for (const m of movs) {
    if (m.kind === 'abono_inicial') {
      dayMap.set(`abono-${m.date}`, {
        date: m.date,
        total_money: 0,
        sales_amount: m.amount,
        notes: m.description ?? null,
        expenses: [],
        id: m.id,
        created_at: m.createdAt,
      });
    } else if (m.kind === 'venta') {
      const key = `venta-${m.date}`;
      const existing = dayMap.get(key);
      if (existing) {
        existing.sales_amount += m.amount;
        if (m.description) existing.notes = m.description;
        existing.total_money = Math.max(existing.total_money, m.amount);
      } else {
        dayMap.set(key, {
          date: m.date,
          total_money: m.amount,
          sales_amount: m.amount,
          notes: m.description ?? null,
          expenses: [],
          id: m.id,
          created_at: m.createdAt,
        });
      }
    } else if (m.kind === 'gasto_bolsa') {
      const key = m.date;
      let entry = dayMap.get(`venta-${key}`) ?? dayMap.get(`abono-${key}`);
      if (!entry) {
        entry = {
          date: key,
          total_money: 0,
          sales_amount: 0,
          notes: null,
          expenses: [],
          id: `synth-${key}`,
          created_at: new Date().toISOString(),
        };
        dayMap.set(`synth-${key}`, entry);
      }
      entry.expenses.push({
        category: m.bolsa ?? 'ocio',
        amount: m.amount,
        description: m.description ?? null,
      });
      entry.total_money = Math.max(entry.total_money, m.amount);
    }
  }
  const docs = Array.from(dayMap.values()).map((d, idx) => ({
    id: d.id || `auto-${idx}-${Date.now()}`,
    date: d.date,
    total_money: d.total_money,
    sales_amount: d.sales_amount,
    notes: d.notes,
    created_at: d.created_at,
    updated_at: d.created_at,
    expenses: d.expenses.map((e, i) => ({
      id: i + 1,
      entry_id: 0,
      category: e.category,
      amount: e.amount,
      description: e.description,
    })),
  }));
  await movements.insertMany(docs);
  const base = movs.find((m: { kind: string }) => m.kind === 'abono_inicial');
  if (base) {
    await settings.updateOne(
      { key: 'initial_base' },
      {
        $set: {
          key: 'initial_base',
          value: String(base.amount),
          updatedAt: new Date().toISOString(),
        },
      },
      { upsert: true },
    );
  }
  // eslint-disable-next-line no-console
  console.log(`[mongo] ✓ Auto-importados ${docs.length} días desde backup JSON`);
  return true;
}

export async function closeDB(): Promise<void> {
  // 1. Cerrar cliente PRIMERO (suelta conexiones a mongod)
  if (client) {
    try {
      await client.close();
    } catch {}
    client = null;
  }
  dbInstance = null;
  // 2. Si levantamos un mongod, matarlo limpio y esperar
  if (mongod && !mongod.killed) {
    mongod.kill('SIGTERM');
    await new Promise<void>((resolve) => {
      if (!mongod) return resolve();
      if (mongod.exitCode !== null) return resolve();
      mongod.on('exit', () => resolve());
      // Timeout duro: 25s para que mongod termine shutdown limpio
      setTimeout(() => {
        if (mongod && !mongod.killed) mongod.kill('SIGKILL');
        resolve();
      }, 25_000);
    });
    mongod = null;
  }
}

export function newId(): string {
  return crypto.randomUUID();
}
