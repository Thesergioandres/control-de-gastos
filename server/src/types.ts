/**
 * Tipos compartidos del dominio financiero.
 * El frontend importa estos mismos tipos vía archivo equivalente.
 */

/**
 * Baldes que reciben reparto del 47% del profit personal.
 * Cada uno tiene un % fijo definido en DISTRIBUTION_PCT.
 */
export const DISTRIBUTION_CATEGORIES = [
  'deudas',
  'reinversion',
  'sobrevivencia',
  'ahorro',
  'ocio',
] as const;

/**
 * Baldes de egreso DIRECTO de la caja empresa.
 * NO reciben reparto del 47% — son salidas explícitas del capital de la empresa.
 * Lo registrado acá resta de caja empresa y caja total (no toca bolsillo personal).
 */
export const EMPRESA_EGRESS_CATEGORIES = [
  'empresa_reinversion',
] as const;

/** Todas las categorías que se aceptan como `category` de un gasto. */
export const ALL_EXPENSE_CATEGORIES = [
  ...DISTRIBUTION_CATEGORIES,
  ...EMPRESA_EGRESS_CATEGORIES,
] as const;

export type DistributionCategory = (typeof DISTRIBUTION_CATEGORIES)[number];
export type EmpresaEgressCategory = (typeof EMPRESA_EGRESS_CATEGORIES)[number];
export type ExpenseCategory = DistributionCategory | EmpresaEgressCategory;

/**
 * Porcentajes del reparto (en fracción, ej: 0.35 = 35%).
 * Solo aplica a las DISTRIBUTION_CATEGORIES. Los EMPRESA_EGRESS_CATEGORIES no entran acá.
 */
export const DISTRIBUTION_PCT: Readonly<Record<DistributionCategory, number>> = {
  deudas: 0.35,
  reinversion: 0.2,
  sobrevivencia: 0.2,
  ahorro: 0.15,
  ocio: 0.1,
} as const;

/**
 * Fuente del dinero para cada categoría.
 * - 'personal': sale del bolsillo personal (del 47%)
 * - 'empresa': sale directo de la caja empresa (de los 53%)
 */
export const CATEGORY_SOURCE: Readonly<Record<ExpenseCategory, 'personal' | 'empresa'>> = {
  deudas: 'personal',
  reinversion: 'personal',
  sobrevivencia: 'personal',
  ahorro: 'personal',
  ocio: 'personal',
  empresa_reinversion: 'empresa',
};

/** Margen de ganancia bruta (47%). */
export const PROFIT_MARGIN = 0.47;

/** Etiqueta legible para cada categoría. */
export const CATEGORY_LABELS: Readonly<Record<ExpenseCategory, string>> = {
  deudas: 'Pagar Deudas',
  reinversion: 'Reinversión Essence',
  sobrevivencia: 'Sobrevivir + Fondo Moto',
  ahorro: 'Ahorro Personal',
  ocio: 'Gastos Libres / Ocio',
  empresa_reinversion: 'Reinversión Empresa',
} as const;

/** Ícono emoji sugerido para cada balde (UI). */
export const CATEGORY_ICONS: Readonly<Record<ExpenseCategory, string>> = {
  deudas: '🏦',
  reinversion: '🚀',
  sobrevivencia: '🛵',
  ahorro: '🐷',
  ocio: '🎉',
  empresa_reinversion: '💼',
} as const;

export const CATEGORY_COLORS: Readonly<Record<ExpenseCategory, string>> = {
  deudas: 'bg-red-500/15 text-red-700 ring-red-500/30',
  reinversion: 'bg-purple-500/15 text-purple-700 ring-purple-500/30',
  sobrevivencia: 'bg-amber-500/15 text-amber-700 ring-amber-500/30',
  ahorro: 'bg-emerald-500/15 text-emerald-700 ring-emerald-500/30',
  ocio: 'bg-sky-500/15 text-sky-700 ring-sky-500/30',
  empresa_reinversion: 'bg-slate-500/15 text-slate-200 ring-slate-500/30',
} as const;

export interface Expense {
  id: number;
  entry_id: number;
  category: ExpenseCategory;
  amount: number;
  description: string | null;
}

export interface Entry {
  id: string; // UUID generado por el server
  date: string; // YYYY-MM-DD
  total_money: number;
  sales_amount: number;
  notes: string | null;
  created_at: string;
  updated_at: string;
  expenses: Expense[];
}

export interface Settings {
  initial_base: number | null;
  initial_base_date: string | null; // YYYY-MM-DD
  profit_margin: number;
  initialized: boolean;
}

export interface BaldeBalance {
  category: ExpenseCategory;
  label: string;
  pct: number | null; // % del reparto (ej 0.35 = 35%). null = no reparte del 47%.
  source: 'personal' | 'empresa'; // de dónde sale el dinero del gasto
  total_in: number; // dinero que entró por reparto (0 si source=empresa)
  total_out: number; // dinero que salió por gastos etiquetados a este balde
  /**
   * Para source='personal': total_in - total_out (puede ser negativo).
   * Para source='empresa': monto acumulado reinvertido (siempre >= 0).
   */
  balance: number;
}

export interface StatsResponse {
  initial_base: number;
  total_sales: number;
  total_profit_bruto: number;
  total_profit_neto: number;
  total_expenses: number;
  baldes: BaldeBalance[];
  grand_total: number; // base + profit_neto - total_expenses_ya_contado_en_baldes
  entries_count: number;
}
