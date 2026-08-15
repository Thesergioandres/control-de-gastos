import { Router } from 'express';
import { z } from 'zod';
import { getDB, newId } from '../db.js';
import { ALL_EXPENSE_CATEGORIES } from '../types.js';

export const entriesRouter: Router = Router();

const CategoryEnum = z.enum(ALL_EXPENSE_CATEGORIES);

// UUID v4 simple (suficiente para validar el formato de IDs que generamos con crypto.randomUUID).
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function isUuid(s: string): boolean {
  return UUID_RE.test(s);
}

const ExpenseInput = z.object({
  category: CategoryEnum,
  amount: z.number().int().positive(),
  description: z.string().max(200).nullable().optional(),
});

const EntryInput = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Formato YYYY-MM-DD'),
  total_money: z.number().int().nonnegative(),
  sales_amount: z.number().int().nonnegative(),
  notes: z.string().max(500).nullable().optional(),
  expenses: z.array(ExpenseInput).max(50),
});

const EntryUpdate = z.object({
  total_money: z.number().int().nonnegative(),
  sales_amount: z.number().int().nonnegative(),
  notes: z.string().max(500).nullable().optional(),
  expenses: z.array(ExpenseInput).max(50),
});

/* ----------------- helpers ----------------- */

interface MovementDoc {
  id: string;
  date: string;
  total_money: number;
  sales_amount: number;
  notes: string | null;
  created_at: string;
  updated_at: string;
  expenses: Array<{
    id: number;
    entry_id?: number;
    category: string;
    amount: number;
    description: string | null;
  }>;
}

function toApi(doc: MovementDoc | null): Record<string, unknown> | null {
  if (!doc) return null;
  const { id, date, total_money, sales_amount, notes, created_at, updated_at, expenses } =
    doc;
  return {
    id,
    date,
    total_money,
    sales_amount,
    notes: notes ?? null,
    created_at,
    updated_at,
    expenses: (expenses ?? []).map((e) => ({
      id: typeof e.id === 'number' ? e.id : 0,
      entry_id: typeof e.entry_id === 'number' ? e.entry_id : 0,
      category: e.category,
      amount: e.amount,
      description: e.description ?? null,
    })),
  };
}

/* ----------------- routes ----------------- */

entriesRouter.get('/', async (req, res) => {
  const { from, to } = req.query;
  const query: Record<string, unknown> = {};
  if (typeof from === 'string' && typeof to === 'string') {
    query.date = { $gte: from, $lte: to };
  } else if (typeof from === 'string') {
    query.date = { $gte: from };
  } else if (typeof to === 'string') {
    query.date = { $lte: to };
  }

  const docs = await getDB()
    .collection<MovementDoc>('movements')
    .find(query)
    .sort({ date: -1, created_at: -1 })
    .limit(5000)
    .toArray();

  const out = docs
    .map(toApi)
    .filter((x): x is Record<string, unknown> => x !== null);

  res.json(out);
});

entriesRouter.get('/:date', async (req, res) => {
  const date = req.params.date;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    res.status(400).json({ error: 'Fecha inválida' });
    return;
  }
  const doc = await getDB()
    .collection<MovementDoc>('movements')
    .findOne({ date });
  if (!doc) {
    res.status(404).json({ error: `No existe entrada para ${date}` });
    return;
  }
  res.json(toApi(doc));
});

entriesRouter.post('/', async (req, res) => {
  const parsed = EntryInput.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Body inválido', details: parsed.error.flatten() });
    return;
  }
  const { date, total_money, sales_amount, notes, expenses } = parsed.data;

  const now = new Date().toISOString();
  const doc: MovementDoc = {
    id: newId(),
    date,
    total_money,
    sales_amount,
    notes: notes ?? null,
    created_at: now,
    updated_at: now,
    expenses: expenses.map((e, idx) => ({
      id: idx + 1,
      entry_id: 0,
      category: e.category,
      amount: e.amount,
      description: e.description ?? null,
    })),
  };

  // El índice único en `date` previene duplicados atómicamente (incluido race conditions).
  try {
    await getDB().collection('movements').insertOne(doc);
  } catch (err: unknown) {
    if (err && typeof err === 'object' && 'code' in err && (err as { code: number }).code === 11000) {
      res.status(409).json({ error: `Ya existe entrada para ${date}` });
      return;
    }
    throw err;
  }

  res.status(201).json(toApi(doc));
});

entriesRouter.put('/:id', async (req, res) => {
  const id = req.params.id;
  if (!id || typeof id !== 'string' || !isUuid(id)) {
    res.status(400).json({ error: 'ID inválido (debe ser UUID)' });
    return;
  }
  const parsed = EntryUpdate.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Body inválido', details: parsed.error.flatten() });
    return;
  }
  const { total_money, sales_amount, notes, expenses } = parsed.data;

  const existing = await getDB()
    .collection<MovementDoc>('movements')
    .findOne({ id });
  if (!existing) {
    res.status(404).json({ error: 'Entrada no encontrada' });
    return;
  }

  const updated: MovementDoc = {
    ...existing,
    total_money,
    sales_amount,
    notes: notes ?? null,
    updated_at: new Date().toISOString(),
    expenses: expenses.map((e, idx) => ({
      id: idx + 1,
      entry_id: 0,
      category: e.category,
      amount: e.amount,
      description: e.description ?? null,
    })),
  };

  await getDB()
    .collection('movements')
    .updateOne({ id }, { $set: updated });

  res.json(toApi(updated));
});

entriesRouter.delete('/:id', async (req, res) => {
  const id = req.params.id;
  if (!id || !isUuid(id)) {
    res.status(400).json({ error: 'ID inválido (debe ser UUID)' });
    return;
  }
  const result = await getDB().collection('movements').deleteOne({ id });
  if (result.deletedCount === 0) {
    res.status(404).json({ error: 'Entrada no encontrada' });
    return;
  }
  res.status(204).end();
});
