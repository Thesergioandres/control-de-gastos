import {
  CATEGORY_LABELS,
  CATEGORY_COLORS,
  CATEGORY_ICONS,
  CATEGORY_SOURCE,
  type BaldeBalance,
} from '../types';
import { formatCOP, formatPercent } from '../lib/format';

interface BalanceCardsProps {
  baldes: BaldeBalance[];
  loading?: boolean;
  /** Etiqueta dinámica del balde empresa_reinversion (si fue renombrada). */
  empresaReinversionLabel?: string;
}

export function BalanceCards({ baldes, loading, empresaReinversionLabel }: BalanceCardsProps) {
  const labelFor = (b: BaldeBalance): string => {
    if (b.category === 'empresa_reinversion' && empresaReinversionLabel?.trim()) {
      return empresaReinversionLabel.trim();
    }
    return CATEGORY_LABELS[b.category];
  };

  return (
    <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3">
      {baldes.map((b) => {
        const colors = CATEGORY_COLORS[b.category];
        const icon = CATEGORY_ICONS[b.category];
        const isEmpresa = CATEGORY_SOURCE[b.category] === 'empresa';
        const spentPct = b.total_in > 0 ? (b.total_out / b.total_in) * 100 : 0;
        const label = labelFor(b);

        return (
          <div
            key={b.category}
            className={`relative overflow-hidden rounded-2xl border border-slate-800/80 ring-1 ${colors.ring} bg-slate-900/40 backdrop-blur-sm p-4 hover:bg-slate-900/70 transition`}
          >
            <div className="flex items-start justify-between mb-2">
              <div className="flex items-center gap-2">
                <span className="text-xl">{icon}</span>
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                    {isEmpresa ? 'Egreso de empresa' : formatPercent(b.pct ?? 0)}
                  </p>
                  <h3 className="text-xs font-semibold text-slate-200 leading-tight mt-0.5">
                    {label}
                  </h3>
                </div>
              </div>
            </div>

            {loading ? (
              <div className="h-8 skeleton rounded-md" />
            ) : (
              <>
                <p className="text-xl md:text-2xl font-bold font-mono tabular tracking-tight">
                  {formatCOP(b.balance)}
                </p>
                <div className="flex justify-between text-[10px] mt-2 text-slate-500 font-mono">
                  {isEmpresa ? (
                    <>
                      <span className="text-slate-500">↓ caja empresa</span>
                      <span>{formatCOP(b.total_out)}</span>
                    </>
                  ) : (
                    <>
                      <span>↑ {formatCOP(b.total_in)}</span>
                      <span>↓ {formatCOP(b.total_out)}</span>
                    </>
                  )}
                </div>
              </>
            )}

            {/* mini barra — solo para baldes personales con ingresos */}
            {!loading && !isEmpresa && b.total_in > 0 && (
              <div className="mt-3 h-1 bg-slate-800/60 rounded-full overflow-hidden">
                <div
                  className={`h-full ${colors.bar} transition-all duration-700`}
                  style={{ width: `${Math.min(100, spentPct)}%` }}
                />
              </div>
            )}
            {!loading && isEmpresa && b.total_out > 0 && (
              <div className="mt-3 h-1 bg-slate-800/60 rounded-full overflow-hidden">
                <div
                  className={`h-full ${colors.bar} transition-all duration-700`}
                  style={{ width: '100%' }}
                />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
