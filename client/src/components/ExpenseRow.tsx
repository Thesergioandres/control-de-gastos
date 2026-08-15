import { Trash2, Building2 } from 'lucide-react';
import clsx from 'clsx';
import {
  ALL_EXPENSE_CATEGORIES,
  CATEGORY_LABELS,
  CATEGORY_ICONS,
  CATEGORY_COLORS,
  CATEGORY_SOURCE,
  type ExpenseCategory,
} from '../types';

interface ExpenseRowProps {
  index: number;
  category: ExpenseCategory;
  amount: string;
  description: string;
  onCategoryChange: (v: ExpenseCategory) => void;
  onAmountChange: (v: string) => void;
  onDescriptionChange: (v: string) => void;
  onRemove: () => void;
  /** Etiqueta dinámica para empresa_reinversion (si fue renombrada por el usuario). */
  empresaReinversionLabel?: string;
}

export function ExpenseRow({
  index,
  category,
  amount,
  description,
  onCategoryChange,
  onAmountChange,
  onDescriptionChange,
  onRemove,
  empresaReinversionLabel,
}: ExpenseRowProps) {
  const colors = CATEGORY_COLORS[category];
  const isEmpresa = CATEGORY_SOURCE[category] === 'empresa';

  const labelFor = (cat: ExpenseCategory): string => {
    if (cat === 'empresa_reinversion' && empresaReinversionLabel?.trim()) {
      return empresaReinversionLabel.trim();
    }
    return CATEGORY_LABELS[cat];
  };

  return (
    <div
      className={clsx(
        'group relative grid grid-cols-12 gap-2 items-center rounded-lg p-2 border transition',
        isEmpresa
          ? 'bg-slate-900/60 border-slate-700/80 hover:border-slate-600'
          : 'bg-slate-950/50 border-slate-800 hover:border-slate-700',
      )}
    >
      {/* índice */}
      <div className="hidden sm:flex col-span-1 items-center justify-center text-xs text-slate-600 font-mono">
        #{index + 1}
      </div>

      {/* categoría */}
      <div className="col-span-12 sm:col-span-3">
        <div className={clsx('rounded-md ring-1', colors.bg, colors.ring)}>
          <select
            value={category}
            onChange={(e) => onCategoryChange(e.target.value as ExpenseCategory)}
            className={clsx(
              'w-full px-2 py-2 bg-transparent text-sm focus:outline-none appearance-none cursor-pointer',
              colors.text,
            )}
          >
            {ALL_EXPENSE_CATEGORIES.map((c) => (
              <option key={c} value={c} className="bg-slate-900 text-slate-100">
                {CATEGORY_ICONS[c]} {labelFor(c)}
                {CATEGORY_SOURCE[c] === 'empresa' ? ' · caja empresa' : ''}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* monto */}
      <div className="col-span-6 sm:col-span-3">
        <div className="relative">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 text-sm">$</span>
          <input
            type="text"
            inputMode="numeric"
            value={amount}
            onChange={(e) => onAmountChange(e.target.value)}
            placeholder="0"
            className="w-full pl-7 pr-2 py-2 bg-slate-900 border border-slate-700 rounded-md text-sm font-mono tabular focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500/60 transition"
          />
        </div>
      </div>

      {/* descripción */}
      <div className="col-span-6 sm:col-span-4">
        <input
          type="text"
          value={description}
          onChange={(e) => onDescriptionChange(e.target.value)}
          placeholder={
            isEmpresa
              ? 'Ej: Compra equipo / inventario'
              : 'Descripción (opcional)'
          }
          maxLength={200}
          className="w-full px-2 py-2 bg-slate-900 border border-slate-700 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500/60 transition"
        />
      </div>

      {/* borrar */}
      <div className="col-span-12 sm:col-span-1 flex justify-end">
        <button
          type="button"
          onClick={onRemove}
          className="p-2 text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 rounded-md transition"
          aria-label="Eliminar gasto"
          title="Eliminar gasto"
        >
          <Trash2 size={14} />
        </button>
      </div>

      {/* hint empresa */}
      {isEmpresa && (
        <div className="col-span-12 -mt-1 text-[10px] text-slate-500 flex items-center gap-1 px-1">
          <Building2 size={10} />
          Sale de la caja empresa — no afecta el bolsillo personal
        </div>
      )}
    </div>
  );
}
