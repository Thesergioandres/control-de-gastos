import { useMemo } from 'react';
import {
  TrendingUp,
  TrendingDown,
  Wallet,
  Activity,
  Plus,
  Edit3,
  ArrowUpRight,
} from 'lucide-react';
import clsx from 'clsx';
import type { StatsResponse, Entry, ExpenseCategory } from '../types';
import { DISTRIBUTION_CATEGORIES } from '../types';
import {
  formatCOP,
  formatNumber,
  formatPercent,
  formatRelativeDate,
  formatLongDate,
  formatDate,
  weekdayName,
} from '../lib/format';
import { calcularDistribucion } from '../lib/distribution';
import { BalanceCards } from './BalanceCards';
import { useApiResource } from '../hooks/useApiResource';
import { api } from '../lib/api';

interface DashboardProps {
  entries: Entry[];
  baseInicial: number;
  baseInicialDate: string | null;
  onNewEntry: () => void;
  onEditEntry: (date: string) => void;
  /** Etiqueta dinámica del balde empresa_reinversion (si fue renombrada). */
  empresaReinversionLabel?: string;
}

export function Dashboard({
  entries,
  baseInicial,
  baseInicialDate,
  onNewEntry,
  onEditEntry,
  empresaReinversionLabel,
}: DashboardProps) {
  const {
    data: stats,
    loading,
    error,
    reload,
  } = useApiResource<StatsResponse>(() => api.getStats(), []);

  // Ordenar entries por fecha desc
  const sorted = useMemo(
    () => [...entries].sort((a, b) => b.date.localeCompare(a.date)),
    [entries],
  );

  const today = sorted[0];
  const recent = sorted.slice(0, 5);

  // Memo de distribuciones para recent (evita recalcular al re-renderizar Dashboard
  // cuando cambian stats u otros estados).
  const recentDists = useMemo(() => {
    return new Map(
      recent.map((e) => [
        e.id,
        {
          dist: calcularDistribucion(
            e.sales_amount,
            e.expenses.map((x) => ({ category: x.category, amount: x.amount })),
          ),
          topCat: ((): ExpenseCategory => {
            const d = calcularDistribucion(
              e.sales_amount,
              e.expenses.map((x) => ({ category: x.category, amount: x.amount })),
            );
            let cat: ExpenseCategory = 'ocio';
            let amt = 0;
            for (const c of DISTRIBUTION_CATEGORIES) {
              if (d.egreso_por_balde[c] > amt) {
                amt = d.egreso_por_balde[c];
                cat = c;
              }
            }
            return cat;
          })(),
          topAmt: 0,
        },
      ]),
    );
  }, [recent]);

  // Calcular distribución del día actual si existe
  const todayDist = useMemo(() => {
    if (!today) return null;
    return calcularDistribucion(
      today.sales_amount,
      today.expenses.map((x) => ({ category: x.category, amount: x.amount })),
    );
  }, [today]);

  if (error) {
    return (
      <div className="bg-rose-500/10 border border-rose-500/30 rounded-2xl p-5 text-rose-300 text-sm">
        Error cargando resumen: {error}
        <button onClick={() => void reload()} className="ml-3 underline">
          Reintentar
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* HERO: Caja total (Empresa + Personal) */}
      <div className="relative overflow-hidden rounded-3xl border border-slate-800/80 bg-gradient-to-br from-slate-900 via-slate-900 to-slate-950 p-5 sm:p-7">
        <div className="absolute -top-24 -right-24 w-72 h-72 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -left-24 w-72 h-72 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="relative">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2 text-slate-400 text-xs">
              <Wallet size={14} className="text-emerald-400" />
              <span className="font-semibold uppercase tracking-wider">Caja total</span>
              <span className="text-slate-600 hidden sm:inline">·</span>
              <span className="text-slate-500 hidden sm:inline">
                lo que debés tener físicamente
              </span>
            </div>
            {today && (
              <span className="text-xs text-slate-500">
                {weekdayName(today.date)}, {formatLongDate(today.date).replace(/^[\d]+ de /, '')}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-end gap-3 sm:gap-5">
            <p className="text-4xl sm:text-5xl font-bold font-mono tabular tracking-tight">
              {stats ? (
                formatCOP(stats.caja_total)
              ) : (
                <span className="inline-block w-48 h-10 skeleton rounded-lg align-middle" />
              )}
            </p>
          </div>

          {/* Barra de proporción Empresa | Personal */}
          {stats && stats.caja_total > 0 && (
            <SplitBar empresa={stats.total_empresa} personal={stats.total_personal_neto} />
          )}

          {/* Sub-stats: Empresa vs Personal */}
          {stats && (
            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2">
              <SubStat
                icon="🏢"
                label="Caja empresa"
                value={formatCOP(stats.total_empresa)}
                hint={
                  <>
                    base{' '}
                    <strong className="text-slate-200 font-mono tabular">
                      {formatCOP(baseInicial)}
                    </strong>{' '}
                    +{' '}
                    <strong className="text-slate-200 font-mono tabular">
                      {formatCOP(stats.empresa_acumulado)}
                    </strong>{' '}
                    <span className="text-slate-500">(53% ventas)</span>
                    {stats.gastos_empresa > 0 && (
                      <>
                        <br />
                        <span className="text-rose-300">
                          − {formatCOP(stats.gastos_empresa)}
                        </span>{' '}
                        <span className="text-slate-500">
                          egresos {empresaReinversionLabel ?? 'reinversión empresa'}
                        </span>
                      </>
                    )}
                  </>
                }
                tone="cyan"
              />
              <SubStat
                icon="👤"
                label="Personal"
                value={formatCOP(stats.total_personal_neto)}
                hint={
                  stats.gastos_personales > 0 ? (
                    <>
                      47% ventas{' '}
                      <strong className="text-slate-200 font-mono tabular">
                        {formatCOP(stats.total_profit_bruto)}
                      </strong>{' '}
                      <span className="text-rose-300">
                        − {formatCOP(stats.gastos_personales)} gastos personales
                      </span>
                    </>
                  ) : (
                    <>
                      47% ventas ·{' '}
                      <strong className="text-slate-200 font-mono tabular">
                        {formatCOP(stats.total_profit_bruto)}
                      </strong>{' '}
                      sin gastos
                    </>
                  )
                }
                tone={stats.total_personal_neto >= 0 ? 'emerald' : 'rose'}
              />
            </div>
          )}

          <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-500 border-t border-slate-800/60 pt-3">
            <span>
              {stats?.entries_count ?? 0}{' '}
              {(stats?.entries_count ?? 0) === 1 ? 'día registrado' : 'días registrados'}
            </span>
            {baseInicialDate && (
              <span>
                Desde el <strong className="text-slate-400">{formatDate(baseInicialDate)}</strong>
              </span>
            )}
          </div>
        </div>
      </div>

      {/* 3 KPIs principales */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <KpiCard
          label="Ventas acumuladas"
          value={stats ? formatCOP(stats.total_sales) : null}
          sub={stats ? `${formatNumber(stats.total_sales)} bruto` : null}
          icon={Activity}
          loading={loading}
        />
        <KpiCard
          label="Profit bruto · 47%"
          value={stats ? formatCOP(stats.total_profit_bruto) : null}
          sub="Sobre ventas"
          icon={TrendingUp}
          tone="positive"
          loading={loading}
        />
        <KpiCard
          label="Profit neto"
          value={stats ? formatCOP(stats.total_profit_neto) : null}
          sub={
            stats
              ? stats.gastos_empresa > 0
                ? `Menos ${formatCOP(stats.gastos_personales)} personales · ${formatCOP(stats.gastos_empresa)} a empresa`
                : stats.gastos_personales > 0
                  ? `Menos ${formatCOP(stats.gastos_personales)} personales`
                  : 'Sin gastos'
              : null
          }
          icon={stats && stats.total_profit_neto >= 0 ? TrendingUp : TrendingDown}
          tone={stats && stats.total_profit_neto >= 0 ? 'positive' : 'negative'}
          loading={loading}
        />
      </div>

      {/* DÍA DE HOY */}
      <section className="rounded-2xl border border-slate-800/80 bg-slate-900/40 p-5">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-base font-bold flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 anim-pulse-soft" />
              {today ? 'Última entrada' : 'Sin entradas aún'}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {today
                ? `${formatRelativeDate(today.date)} · ${formatLongDate(today.date)}`
                : 'Empezá registrando tu primer día'}
            </p>
          </div>
          <button
            type="button"
            onClick={today ? () => onEditEntry(today.date) : onNewEntry}
            className="flex items-center gap-1.5 px-3 py-2 bg-gradient-to-r from-emerald-500/20 to-cyan-500/20 hover:from-emerald-500/30 hover:to-cyan-500/30 border border-emerald-500/40 text-emerald-200 font-medium rounded-lg text-xs transition"
          >
            {today ? <Edit3 size={13} /> : <Plus size={13} />}
            {today ? 'Editar' : 'Registrar hoy'}
          </button>
        </div>

        {today && todayDist ? (
          <div
            className={
              todayDist.total_gastos_empresa > 0
                ? 'grid grid-cols-2 sm:grid-cols-5 gap-3'
                : 'grid grid-cols-2 sm:grid-cols-4 gap-3'
            }
          >
            <MiniStat label="Ventas" value={formatCOP(today.sales_amount)} />
            <MiniStat label="Profit 47%" value={formatCOP(todayDist.profit_bruto)} tone="emerald" />
            <MiniStat
              label={todayDist.total_gastos_empresa > 0 ? 'Gastos pers.' : 'Gastos'}
              value={
                todayDist.total_gastos_personales > 0
                  ? `− ${formatCOP(todayDist.total_gastos_personales)}`
                  : '$0'
              }
              tone={todayDist.total_gastos_personales > 0 ? 'rose' : 'slate'}
            />
            {todayDist.total_gastos_empresa > 0 && (
              <MiniStat
                label="A empresa"
                value={`− ${formatCOP(todayDist.total_gastos_empresa)}`}
                tone="rose"
              />
            )}
            <MiniStat
              label="Neto"
              value={formatCOP(todayDist.profit_neto)}
              tone={todayDist.profit_neto >= 0 ? 'cyan' : 'rose'}
            />
          </div>
        ) : (
          <div className="border border-dashed border-slate-800 rounded-xl p-8 text-center">
            <p className="text-sm text-slate-400 mb-3">
              Registrá tus ventas y gastos del día para ver el reparto en vivo.
            </p>
            <button
              type="button"
              onClick={onNewEntry}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-gradient-to-r from-emerald-500 to-cyan-500 hover:from-emerald-400 hover:to-cyan-400 text-slate-950 font-bold rounded-lg text-sm transition"
            >
              <Plus size={14} />
              Registrar primer día
            </button>
          </div>
        )}

        {today?.notes && (
          <p className="mt-3 text-xs text-slate-500 italic border-l-2 border-slate-700 pl-3">
            {today.notes}
          </p>
        )}
      </section>

      {/* BALDES */}
      <section>
        <div className="flex items-center justify-between mb-3">
          <div>
            <h3 className="text-base font-bold">Distribución por balde</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Saldo = ingresos por reparto − gastos etiquetados
            </p>
          </div>
        </div>
        {stats ? (
          <BalanceCards baldes={stats.baldes} empresaReinversionLabel={empresaReinversionLabel} />
        ) : (
          <BalanceCards loading baldes={DISTRIBUTION_PLACEHOLDER} />
        )}
      </section>

      {/* HISTORIAL RECIENTE */}
      {recent.length > 0 && (
        <section>
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-base font-bold">Últimos días</h3>
            <button
              type="button"
              onClick={() => onEditEntry('')}
              className="text-xs text-emerald-300 hover:text-emerald-200 flex items-center gap-1"
              data-tab="history"
            >
              Ver todos <ArrowUpRight size={12} className="rotate-45" />
            </button>
          </div>
          <div className="space-y-2">
            {recent.map((entry) => {
              const memo = recentDists.get(entry.id);
              if (!memo) return null;
              const { dist: d, topCat, topAmt } = memo;

              return (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => onEditEntry(entry.date)}
                  className="w-full text-left bg-slate-900/40 hover:bg-slate-900/80 border border-slate-800/80 hover:border-slate-700 rounded-xl p-3 transition group"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="font-mono text-sm font-medium">
                          {formatRelativeDate(entry.date)}
                        </span>
                        <span className="text-xs text-slate-500">
                          {formatPercent(0.47)} · {formatNumber(entry.sales_amount)}
                        </span>
                      </div>
                      <div className="flex items-center gap-3 text-xs font-mono tabular flex-wrap">
                        <span className="text-slate-400">bruto {formatCOP(d.profit_bruto)}</span>
                        {d.total_gastos_personales > 0 && (
                          <span className="text-rose-300">
                            − {formatCOP(d.total_gastos_personales)} pers.
                          </span>
                        )}
                        {d.total_gastos_empresa > 0 && (
                          <span className="text-rose-300">
                            − {formatCOP(d.total_gastos_empresa)} emp.
                          </span>
                        )}
                        <span
                          className={clsx(
                            'font-semibold',
                            d.profit_neto >= 0 ? 'text-cyan-300' : 'text-rose-300',
                          )}
                        >
                          = {formatCOP(d.profit_neto)}
                        </span>
                      </div>
                    </div>
                    {topAmt > 0 && (
                      <div className="text-xs text-slate-400 hidden sm:block">
                        {iconFor(topCat)} {formatNumber(topAmt)}
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}

/* ---------------- helpers ---------------- */

const DISTRIBUTION_PLACEHOLDER: import('../types').BaldeBalance[] = [
  {
    category: 'deudas',
    label: 'Deudas',
    pct: 0.35,
    source: 'personal',
    total_in: 0,
    total_out: 0,
    balance: 0,
  },
  {
    category: 'reinversion',
    label: 'Reinversión',
    pct: 0.2,
    source: 'personal',
    total_in: 0,
    total_out: 0,
    balance: 0,
  },
  {
    category: 'sobrevivencia',
    label: 'Sobrevivir',
    pct: 0.2,
    source: 'personal',
    total_in: 0,
    total_out: 0,
    balance: 0,
  },
  {
    category: 'ahorro',
    label: 'Ahorro',
    pct: 0.15,
    source: 'personal',
    total_in: 0,
    total_out: 0,
    balance: 0,
  },
  {
    category: 'ocio',
    label: 'Ocio',
    pct: 0.1,
    source: 'personal',
    total_in: 0,
    total_out: 0,
    balance: 0,
  },
  {
    category: 'empresa_reinversion',
    label: 'Reinversión Empresa',
    pct: null,
    source: 'empresa',
    total_in: 0,
    total_out: 0,
    balance: 0,
  },
];

function iconFor(c: ExpenseCategory): string {
  const map: Record<ExpenseCategory, string> = {
    deudas: '🏦',
    reinversion: '🚀',
    sobrevivencia: '🛵',
    ahorro: '🐷',
    ocio: '🎉',
    empresa_reinversion: '💼',
  };
  return map[c];
}

function KpiCard({
  label,
  value,
  sub,
  icon: Icon,
  tone = 'default',
  loading,
}: {
  label: string;
  value: string | null;
  sub?: string | null;
  icon: typeof Activity;
  tone?: 'default' | 'positive' | 'negative';
  loading?: boolean;
}) {
  const tones = {
    default: 'border-slate-800/80 bg-slate-900/40 text-slate-100',
    positive: 'border-emerald-500/30 bg-emerald-500/5 text-emerald-100',
    negative: 'border-rose-500/30 bg-rose-500/5 text-rose-100',
  } as const;

  return (
    <div className={clsx('rounded-2xl border p-4 backdrop-blur-sm', tones[tone])}>
      <div className="flex items-start justify-between mb-2">
        <p className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">{label}</p>
        <div className="p-1.5 bg-slate-800/60 rounded-lg">
          <Icon size={13} className="opacity-70" />
        </div>
      </div>
      {loading || value === null ? (
        <div className="h-7 w-32 skeleton rounded-md" />
      ) : (
        <p className="text-2xl font-bold font-mono tabular tracking-tight">{value}</p>
      )}
      {sub && <p className="text-[11px] text-slate-500 mt-1">{sub}</p>}
    </div>
  );
}

function MiniStat({
  label,
  value,
  tone = 'slate',
}: {
  label: string;
  value: string;
  tone?: 'slate' | 'emerald' | 'rose' | 'cyan';
}) {
  const colors = {
    slate: 'text-slate-100',
    emerald: 'text-emerald-300',
    rose: 'text-rose-300',
    cyan: 'text-cyan-300',
  } as const;
  return (
    <div className="bg-slate-950/60 rounded-lg p-2.5 border border-slate-800/60">
      <p className="text-[10px] uppercase tracking-wider text-slate-500 mb-0.5">{label}</p>
      <p className={clsx('text-base font-bold font-mono tabular', colors[tone])}>{value}</p>
    </div>
  );
}

/** Barra horizontal que muestra la proporción Empresa vs Personal. */
function SplitBar({ empresa, personal }: { empresa: number; personal: number }) {
  const total = empresa + Math.max(0, personal);
  if (total <= 0) return null;
  const empresaPct = (empresa / total) * 100;
  const personalPct = 100 - empresaPct;
  const personalNegativo = personal < 0;

  return (
    <div className="mt-4">
      <div className="relative h-2.5 bg-slate-800/80 rounded-full overflow-hidden flex">
        <div
          className="h-full bg-gradient-to-r from-cyan-500 to-cyan-400 transition-all duration-700"
          style={{ width: `${empresaPct}%` }}
          title={`Empresa ${empresaPct.toFixed(0)}%`}
        />
        <div
          className={clsx(
            'h-full transition-all duration-700',
            personalNegativo
              ? 'bg-gradient-to-r from-rose-500 to-rose-400'
              : 'bg-gradient-to-r from-emerald-500 to-emerald-400',
          )}
          style={{ width: `${personalPct}%` }}
          title={`Personal ${personalPct.toFixed(0)}%`}
        />
      </div>
      <div className="mt-1.5 flex justify-between text-[10px] font-mono tabular">
        <span className="text-cyan-300">{empresaPct.toFixed(0)}% empresa</span>
        <span className={clsx(personalNegativo ? 'text-rose-300' : 'text-emerald-300')}>
          {personalPct.toFixed(0)}% personal
        </span>
      </div>
    </div>
  );
}

/** Sub-stat con ícono + label + valor + hint desglosado. */
function SubStat({
  icon,
  label,
  value,
  hint,
  tone = 'slate',
}: {
  icon: string;
  label: string;
  value: string;
  hint: React.ReactNode;
  tone?: 'slate' | 'emerald' | 'rose' | 'cyan';
}) {
  const tints = {
    slate: 'border-slate-800/80 bg-slate-950/50',
    emerald: 'border-emerald-500/25 bg-emerald-500/5',
    rose: 'border-rose-500/25 bg-rose-500/5',
    cyan: 'border-cyan-500/25 bg-cyan-500/5',
  } as const;
  const valueColors = {
    slate: 'text-slate-100',
    emerald: 'text-emerald-300',
    rose: 'text-rose-300',
    cyan: 'text-cyan-300',
  } as const;
  return (
    <div className={clsx('rounded-xl border p-3 backdrop-blur-sm', tints[tone])}>
      <div className="flex items-center gap-2 mb-1.5">
        <span className="text-lg leading-none">{icon}</span>
        <p className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">{label}</p>
      </div>
      <p className={clsx('text-xl font-bold font-mono tabular tracking-tight', valueColors[tone])}>
        {value}
      </p>
      <p className="text-[11px] text-slate-500 mt-1 leading-snug">{hint}</p>
    </div>
  );
}
