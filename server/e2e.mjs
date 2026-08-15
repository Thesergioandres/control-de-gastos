// E2E smoke test: levanta el server con MongoDB local y prueba los endpoints
import { spawn, execSync } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import { existsSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';

const PORT = 3301;
const API_KEY = 'e2e-mongo-1234567890';
const DATA_DIR = resolve('./mongo-data-e2e');
const BASE = `http://localhost:${PORT}`;

if (existsSync(DATA_DIR)) rmSync(DATA_DIR, { recursive: true, force: true });

const env = {
  ...process.env,
  PORT: String(PORT),
  MONGO_DATA_PATH: DATA_DIR,
  API_KEY,
  CORS_ORIGINS: 'http://localhost:5173',
};

function startServer() {
  const proc = spawn(process.execPath, ['dist/index.js'], {
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let log = '';
  proc.stdout?.on('data', (d) => {
    log += d.toString();
    process.stdout.write('  [srv] ' + d.toString().replace(/\n(?!$)/g, '\n  [srv] '));
  });
  proc.stderr?.on('data', (d) => {
    log += d.toString();
    process.stderr.write('  [srv-err] ' + d.toString().replace(/\n(?!$)/g, '\n  [srv-err] '));
  });
  return { proc, getLog: () => log };
}

async function waitForReady(getLog, proc, maxSec = 90) {
  for (let i = 0; i < maxSec; i += 2) {
    if (getLog().includes('Server corriendo')) return true;
    if (proc.exitCode !== null) throw new Error('server crashed: ' + getLog());
    await sleep(2000);
    process.stdout.write('.');
  }
  return false;
}

async function http(path, opts = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method: opts.method ?? 'GET',
    headers: {
      'Content-Type': 'application/json',
      'X-API-Key': API_KEY,
    },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const text = await res.text();
  return { status: res.status, data: text ? JSON.parse(text) : null };
}

function ok(label, cond, extra) {
  console.log(`${cond ? '✔' : '✘'}  ${label}${extra ? ' — ' + extra : ''}`);
  if (!cond) process.exit(1);
}

async function killMongods() {
  try {
    const out = execSync('tasklist /FI "IMAGENAME eq mongod.exe"', { encoding: 'utf8' });
    for (const line of out.split('\n')) {
      if (!line.includes('mongod.exe')) continue;
      const parts = line.split(/\s+/);
      const pid = parseInt(parts[1], 10);
      if (!isNaN(pid) && pid > 0) {
        try {
          process.kill(pid, 'SIGKILL');
        } catch {}
      }
    }
  } catch {}
}

async function cleanup() {
  await killMongods();
  try {
    execSync('taskkill /F /IM node.exe /FI "WINDOWTITLE eq node*"', { encoding: 'utf8' });
  } catch {}
}

try {
  console.log('[boot] Levantando MongoDB local + server...');
  let server = startServer();
  let ready = await waitForReady(server.getLog, server.proc);
  console.log();
  if (!ready) {
    console.error('[FAIL] Server no arrancó.\nLogs:\n' + server.getLog());
    process.exit(1);
  }
  ok(`Server arriba en :${PORT}`, true);

  // 1. Health
  const hRes = await fetch(`${BASE}/health`);
  const h = await hRes.json();
  ok(
    'Health responde con db=mongodb-local',
    h.status === 'ok' && h.db === 'mongodb-local',
    JSON.stringify(h),
  );

  // 2. Settings vacío
  const s0 = await http('/api/settings');
  ok(
    'GET /api/settings → inicializado=false',
    s0.status === 200 && s0.data.initialized === false,
  );

  // 3. PUT base inicial
  const s1 = await http('/api/settings', { method: 'PUT', body: { initial_base: 1_000_000 } });
  ok(
    'PUT /api/settings → base=1.000.000',
    s1.data.initial_base === 1_000_000,
  );

  // 4. POST entrada
  const e1 = await http('/api/entries', {
    method: 'POST',
    body: {
      date: '2026-08-06',
      total_money: 1_100_000,
      sales_amount: 200_000,
      notes: 'primer día',
      expenses: [
        { category: 'reinversion', amount: 5_000 },
        { category: 'sobrevivencia', amount: 10_000 },
      ],
    },
  });
  ok(
    'POST /api/entries → 201 con id UUID',
    e1.status === 201 && typeof e1.data.id === 'string' && e1.data.id.length > 0,
  );

  // 5. GET listado
  const list = await http('/api/entries');
  ok(
    'GET /api/entries → 1 entrada con sales_amount=200000',
    list.data.length === 1 && list.data[0].sales_amount === 200_000,
  );

  // 6. Stats (aggregations MongoDB)
  const st = await http('/api/stats');
  const data = st.data;
  ok(
    'Stats: profit_bruto = 94000 (47% de 200000)',
    data.total_profit_bruto === 94_000,
    `profit_bruto=${data.total_profit_bruto}`,
  );
  const balDeudas = data.baldes.find((b) => b.category === 'deudas');
  const balOcio = data.baldes.find((b) => b.category === 'ocio');
  ok(
    'Stats (agg): deudas 35% = 32900, ocio 10% = 9400',
    balDeudas.balance === 32_900 && balOcio.balance === 9_400,
    `baldes=${data.baldes.map((b) => `${b.category}=${b.balance}`).join(',')}`,
  );
  ok(
    'Stats: grand_total = base + profit_neto',
    data.grand_total === 1_000_000 + (94_000 - 15_000),
    `grand_total=${data.grand_total}`,
  );

  // 7. PERSISTENCIA — el test crítico
  console.log('\n[persist] Cerrando mongod LIMPIO (SIGTERM), datos deben sobrevivir...');
  server.proc.kill('SIGTERM');
  // Esperar a que el server se cierre limpiamente
  await new Promise((resolve) => {
    if (server.proc.exitCode !== null) return resolve();
    server.proc.on('exit', resolve);
    setTimeout(resolve, 30_000); // timeout duro
  });
  await sleep(2000);

  // Asegurar que no quede ningún mongod zombie con el lock
  await killMongods();
  await sleep(5000);

  // Listar qué quedó en disco
  const fs = await import('node:fs');
  console.log('\n[persist] Archivos en mongo-data-e2e/:');
  const files = fs.readdirSync(DATA_DIR);
  for (const f of files) console.log('  - ' + f);

  server = startServer();
  ready = await waitForReady(server.getLog, server.proc, 60);
  console.log();
  if (!ready) {
    console.error('[FAIL] Server no re-arrancó.\nLogs:\n' + server.getLog());
    process.exit(1);
  }

  const settingsAfter = await http('/api/settings');
  ok(
    'Persistencia: settings sigue tras reinicio (base=1M)',
    settingsAfter.data.initialized === true && settingsAfter.data.initial_base === 1_000_000,
  );

  const entriesAfter = await http('/api/entries');
  ok(
    'Persistencia: entrada del 2026-08-06 sigue tras reinicio',
    entriesAfter.data.length === 1 && entriesAfter.data[0].date === '2026-08-06',
  );

  console.log('\n✅ Todo OK con MongoDB local persistente.');
  console.log(`📁 Datos en disco: ${DATA_DIR}`);

  server.proc.kill('SIGINT');
  await sleep(1500);
} catch (err) {
  console.error('\n[FATAL]', err);
  process.exit(1);
} finally {
  await cleanup();
}
