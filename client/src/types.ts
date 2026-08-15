/**
 * Tipos del dominio financiero (espejo de server/src/types.ts).
 * Se duplican intencionalmente para evitar el monorepo package.
 * Si cambiás algo acá, cambiálo también en el server.
 */

/** Baldes que reciben reparto del 47% del profit personal. */
export const DISTRIBUTION_CATEGORIES = [
  'deudas',
  'reinversion',
  'sobrevivencia',
  'ahorro',
  'ocio',
] as const;

/** Balde de egreso directo de la caja empresa (no reparte del 47%). */
export const EMPRESA_EGRESS_CATEGORIES = [
  'empresa_reinversion',
] as const;

/** Todas las categorías aceptadas como `category` de un gasto. */
export const ALL_EXPENSE_CATEGORIES = [
  ...DISTRIBUTION_CATEGORIES,
  ...EMPRESA_EGRESS_CATEGORIES,
] as const;

export type DistributionCategory = (typeof DISTRIBUTION_CATEGORIES)[number];
export type EmpresaEgressCategory = (typeof EMPRESA_EGRESS_CATEGORIES)[number];
export type ExpenseCategory = DistributionCategory | EmpresaEgressCategory;

/** Porcentajes del segundo nivel (sobre el profit bruto). */
export const DISTRIBUTION_PCT: Readonly<Record<DistributionCategory, number>> = {
  deudas: 0.35,
  reinversion: 0.2,
  sobrevivencia: 0.2,
  ahorro: 0.15,
  ocio: 0.1,
} as const;

/** Fuente del dinero para cada categoría. */
export const CATEGORY_SOURCE: Readonly<Record<ExpenseCategory, 'personal' | 'empresa'>> = {
  deudas: 'personal',
  reinversion: 'personal',
  sobrevivencia: 'personal',
  ahorro: 'personal',
  ocio: 'personal',
  empresa_reinversion: 'empresa',
} as const;

/** Margen de ganancia bruta (sobre las ventas). */
export const PROFIT_MARGIN = 0.47;

/** Etiquetas legibles para UI (defaults — el de empresa_reinversion es editable). */
export const CATEGORY_LABELS: Readonly<Record<ExpenseCategory, string>> = {
  deudas: 'Pagar Deudas',
  reinversion: 'Reinversión',
  sobrevivencia: 'Sobrevivir',
  ahorro: 'Ahorro',
  ocio: 'Gastos Libres',
  empresa_reinversion: 'Reinversión Empresa',
} as const;

export const CATEGORY_ICONS: Readonly<Record<ExpenseCategory, string>> = {
  deudas: '🏦',
  reinversion: '🚀',
  sobrevivencia: '🛵',
  ahorro: '🐷',
  ocio: '🎉',
  empresa_reinversion: '💼',
} as const;

/** Tokens de color Tailwind para cada balde (chip / ring). */
export const CATEGORY_COLORS: Readonly<
  Record<ExpenseCategory, { bg: string; text: string; ring: string; bar: string }>
> = {
  deudas: {
    bg: 'bg-rose-500/10',
    text: 'text-rose-300',
    ring: 'ring-rose-500/30',
    bar: 'bg-rose-400',
  },
  reinversion: {
    bg: 'bg-violet-500/10',
    text: 'text-violet-300',
    ring: 'ring-violet-500/30',
    bar: 'bg-violet-400',
  },
  sobrevivencia: {
    bg: 'bg-amber-500/10',
    text: 'text-amber-300',
    ring: 'ring-amber-500/30',
    bar: 'bg-amber-400',
  },
  ahorro: {
    bg: 'bg-emerald-500/10',
    text: 'text-emerald-300',
    ring: 'ring-emerald-500/30',
    bar: 'bg-emerald-400',
  },
  ocio: {
    bg: 'bg-sky-500/10',
    text: 'text-sky-300',
    ring: 'ring-sky-500/30',
    bar: 'bg-sky-400',
  },
  empresa_reinversion: {
    bg: 'bg-slate-500/15',
    text: 'text-slate-200',
    ring: 'ring-slate-500/40',
    bar: 'bg-slate-400',
  },
} as const;

export interface Expense {
  id?: number;
  category: ExpenseCategory;
  amount: number;
  description?: string | null;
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
  /** Etiqueta editable del balde empresa_reinversion (default "Reinversión Empresa"). */
  empresa_reinversion_label?: string;
}

export interface BaldeBalance {
  category: ExpenseCategory;
  label: string;
  /** % del reparto del 47%. null si el balde no reparte (ej: empresa_reinversion). */
  pct: number | null;
  /** De dónde sale el dinero del gasto: bolsillo personal o caja empresa. */
  source: 'personal' | 'empresa';
  total_in: number;
  total_out: number;
  /** Para source='personal': in − out. Para source='empresa': monto acumulado reinvertido. */
  balance: number;
}

export interface StatsResponse {
  initial_base: number;
  total_sales: number;
  /** Caja empresa = base + 53% ventas − gastos_empresa (egresos directos del balde empresa_reinversion). */
  total_empresa: number;
  /** 53% acumulado de las ventas (sin contar la base inicial, sin restar egresos). */
  empresa_acumulado: number;
  /** Total de gastos en el balde empresa_reinversion (alias de gastos_empresa). */
  empresa_transferencias: number;
  total_profit_bruto: number;
  /** Profit personal neto = 47% ventas − gastos_personales. NO se afecta por gastos empresa. */
  total_profit_neto: number;
  /** Alias de total_profit_neto. */
  total_personal_neto: number;
  /** Suma de TODOS los gastos (personales + empresa). */
  total_expenses: number;
  /** Gastos directos de la caja empresa (balde empresa_reinversion). */
  gastos_empresa: number;
  /** Gastos del bolsillo personal (todos los demás baldes). */
  gastos_personales: number;
  /** Caja total = empresa + personal. */
  caja_total: number;
  baldes: BaldeBalance[];
  /** Alias retrocompatible de caja_total. */
  grand_total: number;
  entries_count: number;
}

/** Línea de la distribución calculada para un solo día (preview en vivo). */
export interface DistribucionDelDia {
  ventas: number;
  profit_bruto: number;
  /** Gastos que salen del bolsillo personal (no incluye egresos de empresa). */
  total_gastos_personales: number;
  /** Gastos que salen directo de la caja empresa. */
  total_gastos_empresa: number;
  /** Suma de ambos. */
  total_gastos: number;
  /** Profit personal neto = 47% ventas − gastos_personales. */
  profit_neto: number;
  reparto: Record<ExpenseCategory, number>;
  egreso_por_balde: Record<ExpenseCategory, number>;
  saldo_neto_por_balde: Record<ExpenseCategory, number>;
}