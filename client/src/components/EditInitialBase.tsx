import { useEffect, useState } from 'react';
import { X, Save, Pencil, Wallet } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { formatCOP, parseAmount, todayISO } from '../lib/format';
import { useToast } from './Toast';

interface EditInitialBaseProps {
  currentBase: number;
  currentDate: string | null;
  onClose: () => void;
  onSaved: (next: { initial_base: number; initial_base_date: string | null }) => void;
}

export function EditInitialBase({
  currentBase,
  currentDate,
  onClose,
  onSaved,
}: EditInitialBaseProps) {
  const { notify } = useToast();
  const [base, setBase] = useState(String(currentBase));
  // Default: si ya hay fecha guardada, usarla; sino hoy. Antes siempre era hoy,
  // pisando accidentalmente la fecha previa al primer edit.
  const [date, setDate] = useState(currentDate ?? todayISO());
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [busy, onClose]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const n = parseAmount(base);
    if (!Number.isFinite(n) || n < 0) {
      notify('err', 'Base inválida');
      return;
    }
    setBusy(true);
    try {
      const rounded = Math.round(n);
      const updated = await api.putSettings({ initial_base: rounded, initial_base_date: date });
      onSaved({
        initial_base: updated.initial_base ?? rounded,
        initial_base_date: updated.initial_base_date,
      });
      notify('ok', 'Capital inicial actualizado');
      onClose();
    } catch (err) {
      if (err instanceof ApiError) notify('err', err.message);
      else notify('err', 'Error al guardar');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/80 backdrop-blur-sm anim-fade-in"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div
        className="relative w-full sm:max-w-md sm:rounded-2xl rounded-t-2xl bg-slate-900 border border-slate-800 shadow-2xl anim-scale-in overflow-hidden"
        role="dialog"
        aria-modal="true"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-400 to-cyan-400 flex items-center justify-center text-slate-950">
              <Pencil size={18} />
            </div>
            <div>
              <h2 className="text-base font-bold">Capital inicial</h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Ajustá el monto y la fecha de arranque
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="p-2 text-slate-400 hover:text-slate-100 hover:bg-slate-800 rounded-lg transition"
            aria-label="Cerrar"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={submit} className="px-5 py-5 space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Monto (COP)
            </label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 text-lg">
                $
              </span>
              <input
                type="text"
                inputMode="numeric"
                value={base}
                onChange={(e) => setBase(e.target.value)}
                autoFocus
                className="w-full pl-9 pr-4 py-2.5 bg-slate-950 border border-slate-700 rounded-lg font-mono tabular focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500 transition"
              />
            </div>
            {parseAmount(base) > 0 && parseAmount(base) !== currentBase && (
              <p className="mt-1.5 text-[11px] text-slate-500 flex items-center gap-1.5">
                <Wallet size={11} className="text-amber-400" />
                Antes:{' '}
                <span className="line-through text-slate-500 font-mono tabular">
                  {formatCOP(currentBase)}
                </span>{' '}
                →{' '}
                <strong className="text-emerald-300 font-mono tabular">
                  {formatCOP(parseAmount(base))}
                </strong>
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Fecha de arranque
            </label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              max={todayISO()}
              className="w-full px-3 py-2.5 bg-slate-950 border border-slate-700 rounded-lg font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500 transition"
            />
            <p className="mt-1.5 text-[11px] text-slate-500">
              Desde esta fecha arranca tu historial financiero.
            </p>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={busy}
              className="px-4 py-2 text-sm font-medium text-slate-300 hover:bg-slate-800 rounded-lg transition disabled:opacity-30"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={busy}
              className="flex items-center gap-1.5 px-4 py-2 bg-gradient-to-r from-emerald-500 to-cyan-500 hover:from-emerald-400 hover:to-cyan-400 disabled:opacity-50 text-slate-950 font-bold rounded-lg text-sm transition shadow-lg shadow-emerald-500/20"
            >
              <Save size={14} />
              {busy ? 'Guardando…' : 'Guardar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}