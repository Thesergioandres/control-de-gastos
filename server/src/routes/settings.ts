import { Router } from 'express';
import { z } from 'zod';
import { getDB } from '../db.js';

export const settingsRouter: Router = Router();

const PutBody = z.object({
  initial_base: z.number().int().nonnegative(),
  initial_base_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Formato YYYY-MM-DD')
    .optional(),
  /** Etiqueta editable del balde empresa_reinversion (default "Reinversión Empresa"). */
  empresa_reinversion_label: z.string().min(1).max(40).optional(),
});

const settingsKey = 'initial_base';
const empresaLabelKey = 'empresa_reinversion_label';

/** Etiqueta por defecto si nunca se configuró. */
export const DEFAULT_EMPRESA_REINVERSION_LABEL = 'Reinversión Empresa';

settingsRouter.get('/', async (_req, res) => {
  const settingsCol = getDB().collection('settings');

  const [baseRow, labelRow] = await Promise.all([
    settingsCol.findOne({ key: settingsKey }),
    settingsCol.findOne({ key: empresaLabelKey }),
  ]);

  const initialBase = baseRow ? Number(baseRow.value) : null;
  const initialBaseDate =
    baseRow && typeof baseRow.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(baseRow.date)
      ? baseRow.date
      : null;

  res.json({
    initial_base: initialBase,
    initial_base_date: initialBaseDate,
    profit_margin: 0.47,
    initialized: initialBase !== null,
    empresa_reinversion_label:
      labelRow && typeof labelRow.value === 'string' && labelRow.value.trim()
        ? labelRow.value.trim()
        : DEFAULT_EMPRESA_REINVERSION_LABEL,
  });
});

settingsRouter.put('/', async (req, res) => {
  const parsed = PutBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Body inválido', details: parsed.error.flatten() });
    return;
  }

  const { initial_base, initial_base_date, empresa_reinversion_label } = parsed.data;

  const settingsCol = getDB().collection('settings');
  const now = new Date().toISOString();

  await settingsCol.updateOne(
    { key: settingsKey },
    {
      $set: {
        key: settingsKey,
        value: String(initial_base),
        date: initial_base_date ?? null,
        updatedAt: now,
      },
    },
    { upsert: true },
  );

  if (typeof empresa_reinversion_label === 'string') {
    await settingsCol.updateOne(
      { key: empresaLabelKey },
      {
        $set: {
          key: empresaLabelKey,
          value: empresa_reinversion_label.trim(),
          updatedAt: now,
        },
      },
      { upsert: true },
    );
  }

  res.json({
    initial_base,
    initial_base_date: initial_base_date ?? null,
    profit_margin: 0.47,
    initialized: true,
    empresa_reinversion_label:
      empresa_reinversion_label?.trim() ?? DEFAULT_EMPRESA_REINVERSION_LABEL,
  });
});

settingsRouter.delete('/', async (_req, res) => {
  const settingsCol = getDB().collection('settings');
  // Solo reseteamos el capital inicial — el label del balde lo conservamos.
  await settingsCol.deleteOne({ key: settingsKey });
  res.status(204).end();
});
