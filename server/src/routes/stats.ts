import { Router } from 'express';
import { getDB } from '../db.js';
import {
  ALL_EXPENSE_CATEGORIES,
  CATEGORY_LABELS,
  CATEGORY_SOURCE,
  DISTRIBUTION_CATEGORIES,
  DISTRIBUTION_PCT,
  PROFIT_MARGIN,
  type BaldeBalance,
  type ExpenseCategory,
} from '../types.js';

/** Margen de la caja empresa (sobre ventas). Complemento del 47% personal. */
export const EMPRESA_MARGIN = 1 - PROFIT_MARGIN; // 0.53

export const statsRouter: Router = Router();

statsRouter.get('/', async (_req, res) => {
  const settingsRow = await getDB()
    .collection('settings')
    .findOne({ key: 'initial_base' });
  const initialBase = settingsRow ? Number(settingsRow.value) : 0;

  const movements = getDB().collection('movements');

  // Una sola pipeline con $facet: 3 ramas en paralelo, una sola pasada por la colección.
  // (antes eran 3 aggregations separadas → 3 pasadas).
  type FacetOut = {
    sales: { total: number; count: number };
    expenses_total: { total: number };
    by_category: Array<{ _id: ExpenseCategory; total: number }>;
  };

  const [agg] = await movements
    .aggregate<{ facets: FacetOut[] }>([
      {
        $facet: {
          sales: [
            { $group: { _id: null, total: { $sum: '$sales_amount' }, count: { $sum: 1 } } },
          ],
          expenses_total: [
            { $unwind: '$expenses' },
            { $group: { _id: null, total: { $sum: '$expenses.amount' } } },
          ],
          by_category: [
            { $unwind: '$expenses' },
            {
              $group: {
                _id: '$expenses.category',
                total: { $sum: '$expenses.amount' },
              },
            },
          ],
        },
      },
    ])
    .toArray();

  const facets: FacetOut = agg?.facets[0] ?? {
    sales: { total: 0, count: 0 },
    expenses_total: { total: 0 },
    by_category: [],
  };
  const sales = facets.sales;
  const expensesTotal = facets.expenses_total.total;

  const outByCategory = new Map<ExpenseCategory, number>();
  for (const cat of ALL_EXPENSE_CATEGORIES) {
    outByCategory.set(cat, 0);
  }
  for (const r of facets.by_category) {
    // Tipos viejos en la BD podrían tener categorías fuera del enum actual; las ignoramos
    if (outByCategory.has(r._id)) {
      outByCategory.set(r._id, r.total);
    }
  }

  // ===== Separar gastos: personales (del 47%) vs empresa (egreso directo) =====
  let gastosEmpresaDirectos = 0;
  let gastosPersonales = 0;
  for (const cat of ALL_EXPENSE_CATEGORIES) {
    const total = outByCategory.get(cat) ?? 0;
    if (CATEGORY_SOURCE[cat] === 'empresa') {
      gastosEmpresaDirectos += total;
    } else {
      gastosPersonales += total;
    }
  }

  // ===== Cuentas =====
  // 🏢 Empresa  = base + 53%×ventas − gastos_empresa_directos
  //               (los egresos del balde empresa_reinversion salen del capital de la empresa)
  // 👤 Personal = 47%×ventas − gastos_personales
  //               (los gastos personales NO incluyen los egresos de empresa)
  // 💰 Caja total = empresa + personal = base + ventas − gastos_personales − gastos_empresa_directos
  const totalEmpresaAcumulado = sales.total * EMPRESA_MARGIN;
  const totalEmpresa = initialBase + totalEmpresaAcumulado - gastosEmpresaDirectos;

  const totalProfitBruto = sales.total * PROFIT_MARGIN;
  const totalPersonalNeto = totalProfitBruto - gastosPersonales;
  const cajaTotal = totalEmpresa + totalPersonalNeto;

  // Baldes: incluye las 5 categorías de distribución + la nueva categoría de egreso empresa
  const baldes: BaldeBalance[] = ALL_EXPENSE_CATEGORIES.map((cat) => {
    const isDistrib = (DISTRIBUTION_CATEGORIES as readonly string[]).includes(cat);
    const totalIn = isDistrib ? totalProfitBruto * DISTRIBUTION_PCT[cat as never] : 0;
    const totalOut = outByCategory.get(cat) ?? 0;
    const source = CATEGORY_SOURCE[cat];
    // Para source='personal': balance = reparto - gastos (puede ser negativo, descuadre).
    // Para source='empresa': balance = total reinvertido (siempre >= 0).
    const balance = source === 'empresa' ? totalOut : Math.round(totalIn - totalOut);
    return {
      category: cat,
      label: CATEGORY_LABELS[cat],
      pct: isDistrib ? DISTRIBUTION_PCT[cat as never] : null,
      source,
      total_in: Math.round(totalIn),
      total_out: totalOut,
      balance,
    };
  });

  res.json({
    initial_base: initialBase,
    total_sales: sales.total,
    total_empresa: Math.round(totalEmpresa),
    empresa_acumulado: Math.round(totalEmpresaAcumulado),
    empresa_transferencias: gastosEmpresaDirectos,
    total_profit_bruto: Math.round(totalProfitBruto),
    total_profit_neto: Math.round(totalPersonalNeto),
    total_personal_neto: Math.round(totalPersonalNeto),
    total_expenses: expensesTotal,
    gastos_empresa: gastosEmpresaDirectos,
    gastos_personales: gastosPersonales,
    caja_total: Math.round(cajaTotal),
    baldes,
    grand_total: Math.round(cajaTotal), // alias retrocompatible
    entries_count: sales.count,
  });
});
