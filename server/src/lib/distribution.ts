import {
  ALL_EXPENSE_CATEGORIES,
  CATEGORY_SOURCE,
  DISTRIBUTION_CATEGORIES,
  DISTRIBUTION_PCT,
  PROFIT_MARGIN,
  type DistributionCategory,
  type ExpenseCategory,
} from '../types.js';

/**
 * Motor puro de distribución — testeable sin DB.
 * Toda la matemática vive acá para que los tests no toquen SQLite.
 */

export interface DistribucionDelDia {
  ventas: number;
  profit_bruto: number;
  /** Gastos que salen del bolsillo personal (47%). */
  total_gastos_personales: number;
  /** Gastos que salen directo de la caja empresa (egresos explícitos). */
  total_gastos_empresa: number;
  /** Suma de ambos (para compatibilidad / totales). */
  total_gastos: number;
  /** Profit personal neto = 47%×ventas − gastos personales. NO se afecta por gastos empresa. */
  profit_neto: number;
  /** Reparto del 47% entre los DISTRIBUTION_CATEGORIES (los EMPRESA_EGRESS siempre dan 0). */
  reparto: Record<ExpenseCategory, number>;
  /** Egresos etiquetados por categoría (ambos tipos). */
  egreso_por_balde: Record<ExpenseCategory, number>;
  /**
   * Saldos por balde.
   * - source='personal': reparto − gastos (puede ser negativo).
   * - source='empresa': acumulado de gastos (siempre >= 0, representa "reinvertido").
   */
  saldo_neto_por_balde: Record<ExpenseCategory, number>;
}

/** Redondea a entero (COP no usa centavos) */
function round(n: number): number {
  return Math.round(n);
}

/**
 * Calcula el reparto completo de un día.
 * - `profit_bruto` = ventas × 47%
 * - Cada DISTRIBUTION_CATEGORY recibe `profit_bruto * pct[categoria]`
 * - Los EMPRESA_EGRESS_CATEGORIES no reciben reparto
 * - Gastos personales (source='personal') se restan del balde
 * - Gastos empresa (source='empresa') se acumulan como "reinvertido" en su balde
 */
export function calcularDistribucion(
  ventas: number,
  gastos: Array<{ category: ExpenseCategory; amount: number }>,
): DistribucionDelDia {
  const profit_bruto = ventas * PROFIT_MARGIN;

  // Inicializar reparto y egresos por balde
  const reparto = {} as Record<ExpenseCategory, number>;
  const egreso_por_balde = {} as Record<ExpenseCategory, number>;
  const saldo_neto_por_balde = {} as Record<ExpenseCategory, number>;

  for (const cat of ALL_EXPENSE_CATEGORIES) {
    const isDistrib = (DISTRIBUTION_CATEGORIES as readonly string[]).includes(cat);
    reparto[cat] = isDistrib
      ? round(profit_bruto * DISTRIBUTION_PCT[cat as DistributionCategory])
      : 0;
    egreso_por_balde[cat] = 0;
    // Personal arranca con el reparto; empresa arranca en 0.
    saldo_neto_por_balde[cat] = isDistrib ? reparto[cat] : 0;
  }

  // Distribuir gastos por categoría
  let total_gastos_personales = 0;
  let total_gastos_empresa = 0;
  for (const g of gastos) {
    const amount = round(g.amount);
    if (amount <= 0) continue;
    egreso_por_balde[g.category] += amount;

    if (CATEGORY_SOURCE[g.category] === 'empresa') {
      // Egreso directo de caja empresa → saldo del balde = "lo reinvertido" (positivo).
      saldo_neto_por_balde[g.category] += amount;
      total_gastos_empresa += amount;
    } else {
      // Egreso del bolsillo personal → resta del saldo del balde.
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

/**
 * Acumula los balances por balde a través de múltiples días.
 * Útil para el dashboard.
 */
export interface BalanceAcumulado {
  total_in: Record<ExpenseCategory, number>;
  total_out: Record<ExpenseCategory, number>;
  balance: Record<ExpenseCategory, number>;
}

export function acumularBalances(dias: DistribucionDelDia[]): BalanceAcumulado {
  const total_in = {} as Record<ExpenseCategory, number>;
  const total_out = {} as Record<ExpenseCategory, number>;
  const balance = {} as Record<ExpenseCategory, number>;

  for (const cat of ALL_EXPENSE_CATEGORIES) {
    total_in[cat] = 0;
    total_out[cat] = 0;
    balance[cat] = 0;
  }

  for (const d of dias) {
    for (const cat of ALL_EXPENSE_CATEGORIES) {
      total_in[cat] += d.reparto[cat];
      total_out[cat] += d.egreso_por_balde[cat];
      balance[cat] += d.saldo_neto_por_balde[cat];
    }
  }

  return { total_in, total_out, balance };
}
