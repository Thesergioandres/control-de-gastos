import { useMemo, useState } from 'react';
import {
  Trash2,
  ChevronLeft,
  ChevronRight,
  Calendar,
  Search,
  Sparkles,
  Pencil,
  ArrowDown,
  ArrowUp,
} from 'lucide-react';
import clsx from 'clsx';
import { api, ApiError } from '../lib/api';
import {
  CATEGORY_LABELS,
  DISTRIBUTION_CATEGORIES,
  type ExpenseCategory,
  type Entry,
} from '../types';
import { calcularDistribucion } from '../lib/distribution';
import { formatCOP, formatDate, formatNumber, formatLongDate, weekdayName } from '../lib/format';
import { useToast } from './Toast';

interface HistoryTableProps {
  entries: Entry[];
  initialBase: number | null;
  initialBaseDate: string | null;
  onDeleted: (date: string) => void;
  onSelect: (date: string) => void;
  onEditInitialBase: () => void;
  currentDate?: string;
}

const PAGE_SIZE = 10;

type SortDir = 'desc' | 'asc';

export function HistoryTable({
  entries,
  initialBase,
  initialBaseDate,
  onDeleted,
  onSelect,
  onEditInitialBase,
  currentDate,
}: HistoryTableProps) {
  const [page, setPage] = useState(0);
  const [filter, setFilter] = useState('');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const { notify } = useToast();

  const sorted = useMemo(
    () =>
      [...entries].sort((a, b) =>
        sortDir === 'desc' ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date),
      ),
    [entries, sortDir],
  );

  const filtered = useMemo(() => {
    const raw = filter.trim();
    if (!raw) return sorted;
    const f = raw.toLowerCase();
    const fNoSep = f.replace(/[/-]/g, '');
    return sorted.filter((e) => {
      if ((e.notes ?? '').toLowerCase().includes(f)) return true;
      // Búsqueda en múltiples formatos: ISO, dd/MM/yyyy, ddMMyyyy, yyyyMMdd, mes en texto
      if (e.date.toLowerCase().includes(f)) return true;
      const ddMMyyyy = formatDate(e.date);
      if (ddMMyyyy.includes(f) || ddMMyyyy.replace(/[/-]/g, '').includes(fNoSep)) return true;
      if (e.date.replace(/[/-]/g, '').includes(fNoSep)) return true;
      const monthName = formatLongDate(e.date).toLowerCase();
      if (monthName.includes(f)) return true;
      return false;
    });
  }, [sorted, filter]);

  // Insertar item virtual "Capital semilla" al principio si hay base
  const showSeedCard = initialBase !== null && initialBase > 0 && !filter.trim();
  const totalCount = filtered.length + (showSeedCard ? 1 : 0);
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const startIdx = safePage * PAGE_SIZE;
  const endIdx = startIdx + PAGE_SIZE;
  const showSeedOnPage = showSeedCard && startIdx === 0;
  const pageEntries = useMemo(
    () =>
      filtered.slice(
        Math.max(0, startIdx - (showSeedCard ? 1 : 0)),
        endIdx - (showSeedOnPage ? 1 : 0),
      ),
    [filtered, startIdx, endIdx, showSeedOnPage, showSeedCard],
  );

  // Memo de distribuciones por entry (evita recalcular en cada render y para cambios
  // de filtro/página que no tocan al entry).
  const distByEntryId = useMemo(() => {
    const m = new Map<
      string,
      { dist: ReturnType<typeof calcularDistribucion>; topCat: ExpenseCategory; topAmt: number }
    >();
    for (const e of pageEntries) {
      const dist = calcularDistribucion(
        e.sales_amount,
        e.expenses.map((x) => ({ category: x.category, amount: x.amount })),
      );
      let topCat: ExpenseCategory = 'ocio';
      let topAmt = 0;
      for (const cat of DISTRIBUTION_CATEGORIES) {
        if (dist.egreso_por_balde[cat] > topAmt) {
          topAmt = dist.egreso_por_balde[cat];
          topCat = cat;
        }
      }
      m.set(e.id, { dist, topCat, topAmt });
    }
    return m;
  }, [pageEntries]);

  const handleDelete = async (entry: Entry) => {
    if (!confirm(`¿Eliminar la entrada del ${formatDate(entry.date)}? No se puede deshacer.`)) {
      return;
    }
    try {
      await api.deleteEntry(entry.id);
      onDeleted(entry.date);
      notify('ok', `Entrada del ${formatDate(entry.date)} eliminada`);
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Error al eliminar';
      notify('err', msg);
    }
  };

  if (entries.length === 0 && !showSeedCard) {
    return (
      <div className="bg-slate-900/40 border border-dashed border-slate-800 rounded-2xl p-10 text-center">
        <Calendar size={32} className="mx-auto text-slate-700 mb-3" />
        <p className="text-slate-400 mb-1">Aún no hay entradas.</p>
        <p className="text-xs text-slate-600">
          Andá a <strong className="text-slate-400">Resumen</strong> y cargá tu primer día.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-end justify-between gap-3 flex-wrap">
        <div>
          <h2 className="text-2xl font-bold tracking-tight mb-1">Historial</h2>
          <p className="text-sm text-slate-400">
            {filtered.length + (showSeedCard ? 1 : 0)}{' '}
            {filtered.length + (showSeedCard ? 1 : 0) === 1 ? 'evento' : 'eventos'} · página{' '}
            {safePage + 1} de {totalPages}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'))}
            className="flex items-center gap-1.5 px-3 py-2 bg-slate-900 border border-slate-800 hover:border-slate-700 rounded-lg text-xs text-slate-300 transition"
            aria-label={`Cambiar orden (actual: ${sortDir === 'desc' ? 'más reciente primero' : 'más antiguo primero'})`}
            title={`Cambiar orden (actual: ${sortDir === 'desc' ? 'descendente' : 'ascendente'})`}
          >
            {sortDir === 'desc' ? <ArrowDown size={13} /> : <ArrowUp size={13} />}
            <span className="hidden sm:inline">
              {sortDir === 'desc' ? 'Reciente → antiguo' : 'Antiguo → reciente'}
            </span>
          </button>
          <div className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={filter}
              onChange={(e) => {
                setFilter(e.target.value);
                setPage(0);
              }}
              placeholder="Buscar fecha o nota…"
              className="pl-9 pr-3 py-2 bg-slate-900 border border-slate-800 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500 transition w-56"
            />
          </div>
        </div>
      </div>

      <div className="space-y-2">
        {pageEntries.length === 0 && !showSeedOnPage ? (
          <p className="text-center text-sm text-slate-500 py-8">Sin resultados para "{filter}".</p>
        ) : (
          <>
            {/* Capital semilla (item virtual) */}
            {showSeedOnPage && initialBase !== null && (
              <SeedCard base={initialBase} date={initialBaseDate} onEdit={onEditInitialBase} />
            )}

            {/* Entries normales */}
            {pageEntries.map((entry) => {
              const memo = distByEntryId.get(entry.id);
              if (!memo) return null;
              const { dist, topCat, topAmt } = memo;

              const topCatLabel = CATEGORY_LABELS[topCat];

              const isCurrent = entry.date === currentDate;

              return (
                <div
                  key={entry.id}
                  className={clsx(
                    'group bg-slate-900/40 hover:bg-slate-900/70 border rounded-xl p-3 sm:p-4 transition cursor-pointer',
                    isCurrent
                      ? 'border-emerald-500/40 ring-1 ring-emerald-500/20'
                      : 'border-slate-800/80 hover:border-slate-700',
                  )}
                  onClick={() => onSelect(entry.date)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelect(entry.date);
                    }
                  }}
                >
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-semibold text-base">
                          {formatDate(entry.date)}
                        </span>
                        {isCurrent && (
                          <span className="text-[10px] uppercase tracking-wider text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 px-1.5 py-0.5 rounded">
                            cargado
                          </span>
                        )}
                      </div>
                      {entry.notes && (
                        <p className="text-xs text-slate-500 mt-1 truncate max-w-md">
                          {entry.notes}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleDelete(entry);
                      }}
                      className="p-1.5 text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 rounded-md transition opacity-0 group-hover:opacity-100"
                      aria-label="Eliminar entrada"
                      title="Eliminar"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>

                  <div
                    className={
                      dist.total_gastos_empresa > 0
                        ? 'grid grid-cols-2 sm:grid-cols-5 gap-2'
                        : 'grid grid-cols-2 sm:grid-cols-4 gap-2'
                    }
                  >
                    <Cell label="Ventas" value={formatCOP(entry.sales_amount)} />
                    <Cell label="Profit 47%" value={formatCOP(dist.profit_bruto)} tone="emerald" />
                    <Cell
                      label={dist.total_gastos_empresa > 0 ? 'Gastos pers.' : 'Gastos'}
                      value={
                        dist.total_gastos_personales > 0
                          ? `− ${formatCOP(dist.total_gastos_personales)}`
                          : '$0'
                      }
                      tone={dist.total_gastos_personales > 0 ? 'rose' : 'slate'}
                    />
                    {dist.total_gastos_empresa > 0 && (
                      <Cell
                        label="A empresa"
                        value={`− ${formatCOP(dist.total_gastos_empresa)}`}
                        tone="rose"
                      />
                    )}
                    <Cell
                      label="Neto"
                      value={formatCOP(dist.profit_neto)}
                      tone={dist.profit_neto >= 0 ? 'cyan' : 'rose'}
                      bold
                    />
                  </div>

                  {topAmt > 0 && (
                    <div className="mt-2 pt-2 border-t border-slate-800/60 flex items-center justify-between text-xs text-slate-500">
                      <span>Top balde gastado</span>
                      <span className="font-mono">
                        {topCatLabel} ·{' '}
                        <span className="text-slate-300">{formatNumber(topAmt)}</span>
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </>
        )}
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between px-1 text-sm">
          <button
            onClick={() => setPage((p) => Math.max(0, p - 1))}
            disabled={safePage === 0}
            className="flex items-center gap-1 px-3 py-1.5 bg-slate-800 disabled:opacity-30 rounded-md hover:bg-slate-700 transition"
          >
            <ChevronLeft size={14} />
            Anterior
          </button>
          <span className="text-slate-400">
            {safePage * PAGE_SIZE + 1}–{Math.min((safePage + 1) * PAGE_SIZE, totalCount)} de{' '}
            {totalCount}
          </span>
          <button
            onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
            disabled={safePage >= totalPages - 1}
            className="flex items-center gap-1 px-3 py-1.5 bg-slate-800 disabled:opacity-30 rounded-md hover:bg-slate-700 transition"
          >
            Siguiente
            <ChevronRight size={14} />
          </button>
        </div>
      )}
    </div>
  );
}

/* ----------------- helpers ----------------- */

function Cell({
  label,
  value,
  tone = 'slate',
  bold = false,
}: {
  label: string;
  value: string;
  tone?: 'slate' | 'emerald' | 'rose' | 'cyan';
  bold?: boolean;
}) {
  const colors = {
    slate: 'text-slate-100',
    emerald: 'text-emerald-300',
    rose: 'text-rose-300',
    cyan: 'text-cyan-300',
  } as const;
  return (
    <div className="bg-slate-950/50 rounded-lg p-2 border border-slate-800/60">
      <p className="text-[10px] uppercase tracking-wider text-slate-500 mb-0.5">{label}</p>
      <p
        className={clsx(
          'font-mono tabular',
          bold ? 'font-semibold text-sm' : 'text-sm',
          colors[tone],
        )}
      >
        {value}
      </p>
    </div>
  );
}

/** Item virtual al inicio del historial — el capital semilla. */
function SeedCard({
  base,
  date,
  onEdit,
}: {
  base: number;
  date: string | null;
  onEdit: () => void;
}) {
  const prettyDate = date ?? null;
  return (
    <div className="group relative overflow-hidden rounded-xl border border-emerald-500/30 bg-gradient-to-br from-emerald-500/10 via-slate-900/40 to-cyan-500/10 p-4 hover:border-emerald-500/50 transition">
      <div className="absolute -top-12 -right-12 w-40 h-40 bg-emerald-500/15 rounded-full blur-3xl pointer-events-none" />

      <div className="relative flex items-start justify-between gap-3 mb-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Sparkles size={14} className="text-emerald-400" />
            <span className="font-semibold text-base text-emerald-200">Capital inicial</span>
            <span className="text-[10px] uppercase tracking-wider text-emerald-400/80 bg-emerald-500/10 border border-emerald-500/30 px-1.5 py-0.5 rounded">
              arranque
            </span>
          </div>
          {prettyDate && (
            <p className="text-xs text-slate-400 mt-1">
              {weekdayName(prettyDate)}, {formatLongDate(prettyDate)}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={onEdit}
          className="p-1.5 text-slate-400 hover:text-emerald-300 hover:bg-emerald-500/10 rounded-md transition"
          aria-label="Editar capital inicial"
          title="Editar capital inicial"
        >
          <Pencil size={13} />
        </button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
        <Cell label="Base inicial" value={formatCOP(base)} tone="emerald" bold />
        <Cell label="Ventas del día" value="$0" />
        <Cell label="Profit 47%" value="$0" />
      </div>

      <p className="mt-3 text-[11px] text-slate-500 italic">
        Este es tu punto de partida. El reparto del 47% empieza a aplicarse desde tu primera venta.
      </p>
    </div>
  );
}
