/**
 * Seed: importa los datos del backup JSON al MongoDB del server.
 * Ejecutar con: `npm run seed` desde server/ o `npm run seed` desde raíz.
 *
 * Lee ../backup-tus-datos.json y crea los documents correspondientes
 * en la colección `movements` y `settings` de MongoDB.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import { initDB, closeDB } from './db.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const BACKUP_PATH = resolve(__dirname, '../../backup-tus-datos.json');

interface BackupMovement {
  id: string;
  kind: 'abono_inicial' | 'venta' | 'gasto_bolsa' | 'gasto_empresa';
  date: string;
  amount: number;
  description?: string | null;
  bolsa?: 'deudas' | 'reinversion' | 'sobrevivencia' | 'ahorro' | 'ocio';
  createdAt: string;
}

interface Backup {
  app: string;
  schemaVersion: 1;
  movements: BackupMovement[];
}

async function main() {
  // 1. Leer el backup
  console.log(`[seed] Leyendo ${BACKUP_PATH}`);
  const raw = readFileSync(BACKUP_PATH, 'utf-8');
  const backup = JSON.parse(raw) as Backup;
  console.log(`[seed] ${backup.movements.length} movimientos a importar`);

  // 2. Inicializar DB
  console.log('[seed] Conectando a MongoDB...');
  const db = await initDB();
  const movements = db.collection('movements');
  const settings = db.collection('settings');

  // 3. Pedir confirmación antes de borrar todo
  //    (salteable con --force o --yes en la línea de comandos, o si la BD ya está vacía)
  const currentCount = await movements.countDocuments();
  const skipPrompt = process.argv.includes('--force') || process.argv.includes('--yes');
  if (currentCount > 0 && !skipPrompt) {
    console.warn(`\n⚠️  ATENCIÓN: la BD actual tiene ${currentCount} entradas.`);
    console.warn('Este script BORRA TODO y lo reemplaza con el contenido del backup.');
    const rl = createInterface({ input, output });
    try {
      const answer = await rl.question('¿Continuar? Escribí "si" para confirmar: ');
      if (answer.trim().toLowerCase() !== 'si') {
        console.log('[seed] Cancelado por el usuario.');
        await closeDB();
        process.exit(0);
      }
    } finally {
      rl.close();
    }
  }

  // 4. Limpiar BD
  console.log('[seed] Limpiando BD actual...');
  await movements.deleteMany({});
  await settings.deleteMany({});

  // 5. Convertir formato app-local → formato server
  // app-local: movimientos individuales (venta o gasto_bolsa)
  // server: entries con ventas + gastos embebidos
  //
  // Estrategia: un entry por DÍA que tenga VENTA.
  // Los gastos se embeben en su día. Los abonos_inicial van a su propio día.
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

  for (const m of backup.movements) {
    if (m.kind === 'abono_inicial') {
      // Lo registramos como un entry con sales_amount = monto (lo reparte igual que venta)
      const id = m.id;
      dayMap.set(`abono-${m.date}`, {
        date: m.date,
        total_money: 0,
        sales_amount: m.amount,
        notes: m.description ?? null,
        expenses: [],
        id,
        created_at: m.createdAt,
      });
    } else if (m.kind === 'venta') {
      const existing = dayMap.get(`venta-${m.date}`);
      if (existing) {
        existing.sales_amount += m.amount;
        if (m.description) existing.notes = m.description;
        existing.total_money = Math.max(existing.total_money, m.amount);
      } else {
        dayMap.set(`venta-${m.date}`, {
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
        // Si hay un gasto pero no venta/abono, crear entry vacío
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

  // 5. Asignar IDs únicos y timestamps
  const docs = Array.from(dayMap.values()).map((d, idx) => ({
    id: d.id || `seed-${idx}-${Date.now()}`,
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

  // 6. Insertar
  if (docs.length > 0) {
    await movements.insertMany(docs);
  }

  // 7. Configurar initial_base (suma del capital semilla)
  const baseMovement = backup.movements.find((m) => m.kind === 'abono_inicial');
  if (baseMovement) {
    await settings.updateOne(
      { key: 'initial_base' },
      {
        $set: {
          key: 'initial_base',
          value: String(baseMovement.amount),
          updatedAt: new Date().toISOString(),
        },
      },
      { upsert: true },
    );
    console.log(`[seed] Base inicial configurada: $${baseMovement.amount.toLocaleString('es-CO')}`);
  }

  console.log(`[seed] ✓ Importados ${docs.length} días con sus gastos`);

  // 8. Cerrar
  await closeDB();
}

main().catch((err) => {
  console.error('[seed] FATAL', err);
  process.exit(1);
});
