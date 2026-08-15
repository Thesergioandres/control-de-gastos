import { useState } from 'react';
import { Rocket, Wallet } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { formatCOP, formatNumber, parseAmount, todayISO } from '../lib/format';
import { useToast } from './Toast';

interface InitialSetupProps {
  onSaved: (input: { initial_base: number; initial_base_date: string }) => void;
}

const PRESETS = [500_000, 1_000_000, 2_000_000, 5_000_000];

export function InitialSetup({ onSaved }: InitialSetupProps) {
  const [value, setValue] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const { notify } = useToast();

  const numericValue = parseAmount(value);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!Number.isFinite(numericValue) || numericValue < 0) {
      notify('err', 'Poné un número válido mayor o igual a 0');
      return;
    }
    setBusy(true);
    try {
      const rounded = Math.round(numericValue);
      await api.putSettings({ initial_base: rounded, initial_base_date: todayISO() });
      onSaved({ initial_base: rounded, initial_base_date: todayISO() });
      notify('ok', 'Base inicial configurada');
    } catch (err) {
      if (err instanceof ApiError) notify('err', err.message);
      else notify('err', 'Error al guardar');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-sm anim-fade-in">
      <div className="relative w-full max-w-md bg-gradient-to-br from-slate-900 via-slate-900 to-slate-950 border border-slate-800 rounded-2xl p-7 shadow-2xl anim-scale-in overflow-hidden">
        {/* fondo decorativo */}
        <div className="absolute -top-24 -right-24 w-64 h-64 bg-emerald-500/15 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -left-24 w-64 h-64 bg-cyan-500/15 rounded-full blur-3xl pointer-events-none" />

        <div className="relative">
          <div className="flex items-center gap-3 mb-5">
            <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-emerald-400 to-cyan-400 flex items-center justify-center text-slate-950 shadow-lg shadow-emerald-500/30">
              <Rocket size={22} />
            </div>
            <div>
              <h2 className="text-xl font-bold">Configuración inicial</h2>
              <p className="text-xs text-slate-400 mt-0.5">Tu punto de partida</p>
            </div>
          </div>

          <p className="text-sm text-slate-300 mb-5 leading-relaxed">
            Contanos con cuánto dinero arranqués. Esto define tu <strong>base inicial</strong>{' '}
            y queda registrada para siempre (podés ajustarla después).
          </p>

          <form onSubmit={submit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Base inicial (COP)
              </label>
              <div className="relative">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 text-lg">
                  $
                </span>
                <input
                  type="text"
                  inputMode="numeric"
                  autoFocus
                  value={value}
                  onChange={(e) => setValue(e.target.value)}
                  placeholder="1.000.000"
                  className="w-full pl-9 pr-4 py-3 bg-slate-950 border border-slate-700 rounded-lg text-lg font-mono tabular focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500 transition"
                />
              </div>

              {numericValue > 0 && (
                <p className="mt-2 text-xs text-slate-500 flex items-center gap-1.5">
                  <Wallet size={12} className="text-emerald-400" />
                  Vas a arrancar con{' '}
                  <strong className="text-emerald-300 font-mono tabular">
                    {formatCOP(numericValue)}
                  </strong>
                </p>
              )}
            </div>

            {/* presets */}
            <div>
              <p className="text-[10px] uppercase tracking-wider text-slate-500 mb-2 font-semibold">
                Atajos comunes
              </p>
              <div className="grid grid-cols-4 gap-2">
                {PRESETS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setValue(String(p))}
                    className="px-2 py-2 bg-slate-800/60 hover:bg-slate-700 border border-slate-700 hover:border-slate-600 rounded-lg text-xs font-mono tabular text-slate-300 transition"
                  >
                    {formatNumber(p)}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full py-3 bg-gradient-to-r from-emerald-500 to-cyan-500 hover:from-emerald-400 hover:to-cyan-400 disabled:opacity-50 text-slate-950 font-bold rounded-lg transition shadow-lg shadow-emerald-500/30"
            >
              {busy ? 'Guardando…' : 'Empezar'}
            </button>
          </form>

          <p className="mt-5 text-[11px] text-slate-500 text-center">
            Tip: la regla del 47% reparte tu profit bruto en 5 baldes.
          </p>
        </div>
      </div>
    </div>
  );
}