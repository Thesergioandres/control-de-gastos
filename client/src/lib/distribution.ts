/* Espejo de server/src/lib/distribution.ts — matemática pura, testeable */

import {
  ALL_EXPENSE_CATEGORIES,
  CATEGORY_SOURCE,
  DISTRIBUTION_CATEGORIES,
  DISTRIBUTION_PCT,
  PROFIT_MARGIN,
  type DistributionCategory,
  type ExpenseCategory,
} from '../types';

export interface DistribucionDelDia {
  ventas: number;
  profit_bruto: number;
  total_gastos_personales: number;
  total_gastos_empresa: number;
  total_gastos: number;
  profit_neto: number;
  reparto: Record<ExpenseCategory, number>;
  egreso_por_balde: Record<ExpenseCategory, number>;
  saldo_neto_por_balde: Record<ExpenseCategory, number>;
}

const round = (n: number): number => Math.round(n);

export function calcularDistribucion(
  ventas: number,
  gastos: Array<{ category: ExpenseCategory; amount: number }>,
): DistribucionDelDia {
  const profit_bruto = ventas * PROFIT_MARGIN;

  const reparto = {} as Record<ExpenseCategory, number>;
  const egreso_por_balde = {} as Record<ExpenseCategory, number>;
  const saldo_neto_por_balde = {} as Record<ExpenseCategory, number>;

  for (const cat of ALL_EXPENSE_CATEGORIES) {
    const isDistrib = (DISTRIBUTION_CATEGORIES as readonly string[]).includes(cat);
    reparto[cat] = isDistrib
      ? round(profit_bruto * DISTRIBUTION_PCT[cat as DistributionCategory])
      : 0;
    egreso_por_balde[cat] = 0;
    saldo_neto_por_balde[cat] = isDistrib ? reparto[cat] : 0;
  }

  let total_gastos_personales = 0;
  let total_gastos_empresa = 0;
  for (const g of gastos) {
    const amount = round(g.amount);
    if (amount <= 0) continue;
    egreso_por_balde[g.category] += amount;

    if (CATEGORY_SOURCE[g.category] === 'empresa') {
      saldo_neto_por_balde[g.category] += amount;
      total_gastos_empresa += amount;
    } else {
      saldo_neto_por_balde[g.category] -= amount;
      total_gastos_personales += amount;
    }
  }

  return {
    ventas: round(ventas),
    profit_bruto: round(profit_bruto),
    total_gastos_personales,
    total_gastos_empresa,
    total_gastos: total_gastos_personales + total_gastos_empresa,
    profit_neto: round(profit_bruto - total_gastos_personales),
    reparto,
    egreso_por_balde,
    saldo_neto_por_balde,
  };
}
