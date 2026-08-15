import { useCallback, useEffect, useMemo, useState } from 'react';
import { X, Plus, Trash2, Save, Calculator, AlertTriangle, Building2 } from 'lucide-react';
import clsx from 'clsx';
import {
  ALL_EXPENSE_CATEGORIES,
  CATEGORY_LABELS,
  CATEGORY_COLORS,
  CATEGORY_SOURCE,
  type ExpenseCategory,
  type Entry,
} from '../types';
import { calcularDistribucion } from '../lib/distribution';
import { api, ApiError, type NewEntryBody } from '../lib/api';
import {
  formatCOP,
  formatDate,
  formatNumber,
  parseAmount,
  todayISO,
} from '../lib/format';
import { useToast } from './Toast';
import { ExpenseRow } from './ExpenseRow';

interface DailyEntryFormProps {
  initialDate: string;
  existingByDate: Map<string, Entry>;
  onClose: () => void;
  onSaved: (entry: Entry, isNew: boolean) => void;
  onDeleted: (date: string) => void;
  /** Etiqueta dinámica del balde empresa_reinversion (si fue renombrada). */
  empresaReinversionLabel?: string;
}

interface DraftExpense {
  key: string;
  category: ExpenseCategory;
  amount: string;
  description: string;
}

const newKey = () => Math.random().toString(36).slice(2, 10);

export function DailyEntryForm({
  initialDate,
  existingByDate,
  onClose,
  onSaved,
  onDeleted,
  empresaReinversionLabel,
}: DailyEntryFormProps) {
  const { notify } = useToast();

  const [currentDate, setCurrentDate] = useState(initialDate);
  const existing = existingByDate.get(currentDate) ?? null;
  const isEditing = !!existing;

  const [totalMoney, setTotalMoney] = useState('');
  const [sales, setSales] = useState('');
  const [notes, setNotes] = useState('');
  const [expenses, setExpenses] = useState<DraftExpense[]>([]);
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [showFutureWarning, setShowFutureWarning] = useState(false);

  // Cargar campos cuando cambia la fecha objetivo.
  // Solo depende de `currentDate` (no de `existingByDate`, porque es un Map nuevo en cada
  // render del padre y eso reseteaba el form incluso cuando el usuario estaba editando).
  // Si los datos del día cambian externamente (ej: import de backup), el padre debe
  // remontar este componente cambiando la `key` (ver App.tsx).
  useEffect(() => {
    const e = existingByDate.get(currentDate);
    setTotalMoney(e ? String(e.total_money) : '');
    setSales(e ? String(e.sales_amount) : '');
    setNotes(e?.notes ?? '');
    setExpenses(
      e?.expenses.map((x) => ({
        key: newKey(),
        category: x.category,
        amount: String(x.amount),
        description: x.description ?? '',
      })) ?? [],
    );
    setShowFutureWarning(currentDate > todayISO());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentDate]);

  // ESC para cerrar + beforeunload si hay cambios sin guardar
  const dirty = useMemo(() => {
    const t = parseAmount(totalMoney);
    const s = parseAmount(sales);
    const origSales = existing?.sales_amount ?? 0;
    const origTotal = existing?.total_money ?? 0;
    const origNotes = existing?.notes ?? '';
    const origExpensesCount = existing?.expenses.length ?? 0;
    if (existing) {
      // Modo edición: comparar con los originales.
      if (Math.round(t) !== origTotal || Math.round(s) !== origSales) return true;
      if ((notes ?? '') !== origNotes) return true;
    } else {
      // Modo creación: dirty si hay cualquier valor cargado.
      if (t > 0 || s > 0 || (notes ?? '').trim().length > 0) return true;
    }
    if (expenses.length !== origExpensesCount) return true;
    for (const g of expenses) {
      if (parseAmount(g.amount) > 0 || g.description.trim().length > 0) return true;
    }
    return false;
  }, [totalMoney, sales, notes, expenses, existing]);

  // Helper: pide confirmación si hay cambios sin guardar antes de cerrar.
  const requestClose = useCallback(() => {
    if (busy) return;
    if (dirty && !confirm('Tenés cambios sin guardar. ¿Cerrar igual?')) return;
    onClose();
  }, [busy, dirty, onClose]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) {
        if (dirty && !confirm('Tenés cambios sin guardar. ¿Cerrar igual?')) return;
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [busy, dirty, onClose]);

  useEffect(() => {
    if (!dirty || busy) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      // Chrome ignora el mensaje custom pero requiere que returnValue esté seteado.
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty, busy]);

  const ventasNum = parseAmount(sales);

  const gastosParsed = expenses
    .map((e) => ({
      key: e.key,
      category: e.category,
      description: e.description,
      amount: parseAmount(e.amount),
    }))
    .filter((e) => e.amount > 0);

  const dist = calcularDistribucion(ventasNum, gastosParsed);

  const addExpense = () =>
    setExpenses((prev) => [
      ...prev,
      { key: newKey(), category: 'reinversion', amount: '', description: '' },
    ]);

  const updateExpense = (key: string, patch: Partial<DraftExpense>) =>
    setExpenses((prev) => prev.map((e) => (e.key === key ? { ...e, ...patch } : e)));

  const removeExpense = (key: string) =>
    setExpenses((prev) => prev.filter((e) => e.key !== key));

  const submit = async () => {
    const total = parseAmount(totalMoney);
    if (!Number.isFinite(total) || total < 0) {
      notify('err', 'Total money inválido');
      return;
    }
    if (!Number.isFinite(ventasNum) || ventasNum < 0) {
      notify('err', 'Ventas inválidas');
      return;
    }

    const body: NewEntryBody = {
      date: currentDate,
      total_money: Math.round(total),
      sales_amount: Math.round(ventasNum),
      notes: notes.trim() || null,
      expenses: gastosParsed.map((g) => ({
        category: g.category,
        amount: Math.round(g.amount),
        description: g.description?.trim() ? g.description.trim() : null,
      })),
    };

    setBusy(true);
    try {
      if (existing) {
        const updated = await api.updateEntry(existing.id, body);
        onSaved(updated, false);
        notify('ok', `Entrada del ${formatDate(currentDate)} actualizada`);
      } else {
        const created = await api.createEntry(body);
        onSaved(created, true);
        notify('ok', `Entrada del ${formatDate(currentDate)} guardada`);
      }
      onClose();
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        // Otro día fue creado en paralelo → recargar mapa
        notify('err', 'Ya existe una entrada para esa fecha');
      } else {
        notify('err', err instanceof Error ? err.message : 'Error al guardar');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!existing) return;
    if (
      !confirm(
        `¿Eliminar la entrada del ${formatDate(currentDate)}? No se puede deshacer.`,
      )
    ) {
      return;
    }
    setDeleting(true);
    try {
      await api.deleteEntry(existing.id);
      onDeleted(currentDate);
      notify('ok', `Entrada del ${formatDate(currentDate)} eliminada`);
      onClose();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Error al eliminar');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/80 backdrop-blur-sm anim-fade-in"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) {
          if (dirty && !confirm('Tenés cambios sin guardar. ¿Cerrar igual?')) return;
          onClose();
        }
      }}
    >
      <div
        className="relative w-full sm:max-w-2xl sm:max-h-[90vh] max-h-[95vh] flex flex-col bg-slate-900 border border-slate-800 sm:rounded-2xl rounded-t-2xl shadow-2xl anim-slide-up overflow-hidden"
        role="dialog"
        aria-modal="true"
      >
        {/* header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800 shrink-0">
          <div>
            <h2 className="text-lg font-bold tracking-tight">
              {isEditing ? 'Editar entrada' : 'Nueva entrada'}
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              {isEditing
                ? 'modificando datos existentes'
                : 'crear registro del día'}
            </p>
          </div>
          <button
            type="button"
            onClick={requestClose}
            disabled={busy}
            className="p-2 text-slate-400 hover:text-slate-100 hover:bg-slate-800 rounded-lg transition"
            aria-label="Cerrar"
          >
            <X size={18} />
          </button>
        </div>

        {/* body scrollable */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
          {/* Fecha + montos */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Fecha
              </label>
              <input
                type="date"
                value={currentDate}
                onChange={(e) => setCurrentDate(e.target.value)}
                className="w-full px-3 py-2.5 bg-slate-950 border border-slate-700 rounded-lg font-mono text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500 transition"
              />
              {showFutureWarning && (
                <p className="mt-1.5 text-[11px] text-amber-400 flex items-center gap-1">
                  <AlertTriangle size={11} />
                  Fecha futura
                </p>
              )}
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Ventas del día
              </label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500">$</span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={sales}
                  onChange={(e) => setSales(e.target.value)}
                  placeholder="200.000"
                  className="w-full pl-7 pr-3 py-2.5 bg-slate-950 border border-slate-700 rounded-lg font-mono text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500 transition"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Dinero total que tengo
              </label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500">$</span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={totalMoney}
                  onChange={(e) => setTotalMoney(e.target.value)}
                  placeholder="1.000.000"
                  className="w-full pl-7 pr-3 py-2.5 bg-slate-950 border border-slate-700 rounded-lg font-mono text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500 transition"
                />
              </div>
            </div>
          </div>

          {/* Notas */}
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Notas <span className="text-slate-500 font-normal">(opcional)</span>
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Día tranquilo, vendí más por redes…"
              maxLength={500}
              className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500 transition"
            />
          </div>

          {/* Preview en vivo */}
          {ventasNum > 0 && (
            <div className="rounded-2xl border border-emerald-500/30 bg-gradient-to-br from-emerald-500/10 to-cyan-500/10 p-4">
              <div className="flex items-center gap-2 mb-3">
                <Calculator size={14} className="text-emerald-400" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                  Reparto en vivo
                </h3>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {ALL_EXPENSE_CATEGORIES.map((cat) => {
                  const c = CATEGORY_COLORS[cat];
                  const ingreso = dist.reparto[cat];
                  const egreso = dist.egreso_por_balde[cat];
                  const saldo = dist.saldo_neto_por_balde[cat];
                  const isEmpresa = CATEGORY_SOURCE[cat] === 'empresa';
                  const label =
                    cat === 'empresa_reinversion' && empresaReinversionLabel?.trim()
                      ? empresaReinversionLabel.trim()
                      : CATEGORY_LABELS[cat];
                  return (
                    <div
                      key={cat}
                      className={clsx('rounded-lg p-2 border bg-slate-950/60', c.ring)}
                    >
                      <div className="flex items-center gap-1 text-[10px] text-slate-400 mb-0.5 truncate">
                        {isEmpresa && <Building2 size={9} className="shrink-0" />}
                        <span className="truncate">{label}</span>
                      </div>
                      {!isEmpresa ? (
                        <>
                          <div className={clsx('text-[10px] font-medium mb-0.5', c.text)}>
                            + {formatCOP(ingreso)}
                          </div>
                          {egreso > 0 && (
                            <div className="text-[10px] font-medium mb-0.5 text-rose-300">
                              − {formatCOP(egreso)}
                            </div>
                          )}
                        </>
                      ) : (
                        egreso > 0 && (
                          <div className="text-[10px] font-medium mb-0.5 text-rose-300">
                            − {formatCOP(egreso)} caja empresa
                          </div>
                        )
                      )}
                      <div className="text-sm font-bold font-mono tabular">
                        {formatCOP(saldo)}
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="grid grid-cols-3 gap-2 pt-3 mt-3 border-t border-emerald-500/20">
                <KpiMini label="Profit bruto" value={formatCOP(dist.profit_bruto)} tone="emerald" />
                <KpiMini
                  label="Gastos personales"
                  value={`− ${formatCOP(dist.total_gastos_personales)}`}
                  tone="rose"
                />
                <KpiMini label="Neto" value={formatCOP(dist.profit_neto)} tone="cyan" />
              </div>
              {dist.total_gastos_empresa > 0 && (
                <div className="mt-2 pt-2 border-t border-emerald-500/10 flex items-center gap-1.5 text-[11px] text-slate-500">
                  <Building2 size={11} />
                  <span>
                    Egreso de caja empresa hoy:{' '}
                    <strong className="text-rose-300 font-mono tabular">
                      {formatCOP(dist.total_gastos_empresa)}
                    </strong>
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Gastos */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-200">Gastos del día</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Etiquetá cada gasto para descontarlo del balde correspondiente.
                </p>
              </div>
              <button
                type="button"
                onClick={addExpense}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 rounded-lg text-xs font-medium text-slate-200 transition"
              >
                <Plus size={13} />
                Agregar
              </button>
            </div>

            {expenses.length === 0 ? (
              <p className="text-center text-xs text-slate-500 py-6 border border-dashed border-slate-800 rounded-xl">
                Sin gastos para este día. Sumá uno con el botón de arriba.
              </p>
            ) : (
              <div className="space-y-2">
                {expenses.map((g, i) => (
                  <ExpenseRow
                    key={g.key}
                    index={i}
                    category={g.category}
                    amount={g.amount}
                    description={g.description}
                    onCategoryChange={(v) => updateExpense(g.key, { category: v })}
                    onAmountChange={(v) => updateExpense(g.key, { amount: v })}
                    onDescriptionChange={(v) => updateExpense(g.key, { description: v })}
                    onRemove={() => removeExpense(g.key)}
                    empresaReinversionLabel={empresaReinversionLabel}
                  />
                ))}
                <p className="pt-2 text-xs text-slate-500 flex flex-wrap justify-between gap-x-4 gap-y-1">
                  <span>
                    Gastos personales:{' '}
                    <strong className="text-slate-300 font-mono tabular">
                      {formatNumber(dist.total_gastos_personales)}
                    </strong>
                  </span>
                  {dist.total_gastos_empresa > 0 && (
                    <span>
                      Egreso empresa:{' '}
                      <strong className="text-rose-300 font-mono tabular">
                        {formatNumber(dist.total_gastos_empresa)}
                      </strong>
                    </span>
                  )}
                  <span className="text-slate-600">
                    Profit neto:{' '}
                    <strong className="text-emerald-300 font-mono tabular">
                      {formatCOP(dist.profit_neto)}
                    </strong>
                  </span>
                </p>
              </div>
            )}
          </div>
        </div>

        {/* footer */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-t border-slate-800 bg-slate-950/40 shrink-0">
          <div>
            {isEditing && (
              <button
                type="button"
                onClick={handleDelete}
                disabled={busy || deleting}
                className="flex items-center gap-1.5 px-3 py-2 text-rose-300 hover:bg-rose-500/10 rounded-lg text-xs font-medium transition disabled:opacity-30"
              >
                <Trash2 size={13} />
                {deleting ? 'Eliminando…' : 'Eliminar'}
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
<button
            type="button"
            onClick={requestClose}
            disabled={busy}
            className="px-4 py-2 text-sm font-medium text-slate-300 hover:bg-slate-800 rounded-lg transition disabled:opacity-30"
          >
            Cancelar
          </button>
            <button
              type="button"
              onClick={submit}
              disabled={busy}
              className="flex items-center gap-1.5 px-4 py-2 bg-gradient-to-r from-emerald-500 to-cyan-500 hover:from-emerald-400 hover:to-cyan-400 disabled:opacity-50 text-slate-950 font-bold rounded-lg text-sm transition shadow-lg shadow-emerald-500/20"
            >
              <Save size={14} />
              {busy ? 'Guardando…' : isEditing ? 'Actualizar' : 'Guardar'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function KpiMini({ label, value, tone }: { label: string; value: string; tone: 'emerald' | 'rose' | 'cyan' }) {
  const colors = {
    emerald: 'text-emerald-300',
    rose: 'text-rose-300',
    cyan: 'text-cyan-300',
  } as const;
  return (
    <div>
      <p className="text-[10px] text-slate-400 uppercase tracking-wider">{label}</p>
      <p className={clsx('text-base font-bold font-mono tabular', colors[tone])}>{value}</p>
    </div>
  );
}