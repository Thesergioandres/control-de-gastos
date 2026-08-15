import type { ReactNode } from 'react';
import { Wallet, LineChart, ListChecks, ArrowLeftRight, Sparkles } from 'lucide-react';
import clsx from 'clsx';

export type Tab = 'today' | 'history' | 'backup';

interface LayoutProps {
  current: Tab;
  onChange: (tab: Tab) => void;
  children: ReactNode;
}

const TABS: Array<{ id: Tab; label: string; short: string; icon: typeof Wallet }> = [
  { id: 'today', label: 'Resumen', short: 'Hoy', icon: LineChart },
  { id: 'history', label: 'Historial', short: 'Hist.', icon: ListChecks },
  { id: 'backup', label: 'Backup', short: 'Backup', icon: ArrowLeftRight },
];

export function Layout({ current, onChange, children }: LayoutProps) {
  return (
    <div className="min-h-full">
      <header className="sticky top-0 z-30 border-b border-slate-800/80 glass">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 shrink-0 rounded-xl bg-gradient-to-br from-emerald-400 to-cyan-400 flex items-center justify-center text-slate-950 font-black text-base shadow-lg shadow-emerald-500/20">
              $
            </div>
            <div className="min-w-0">
              <h1 className="text-base font-bold tracking-tight truncate">
                Control Financiero
              </h1>
              <p className="text-[11px] text-slate-400 -mt-0.5 truncate flex items-center gap-1">
                <Sparkles size={10} className="text-emerald-400" />
                Regla del 47% · activo
              </p>
            </div>
          </div>

          <nav className="flex items-center gap-1 bg-slate-900/70 p-1 rounded-xl border border-slate-800/80">
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const active = tab.id === current;
              return (
                <button
                  key={tab.id}
                  onClick={() => onChange(tab.id)}
                  className={clsx(
                    'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition',
                    active
                      ? 'bg-gradient-to-r from-emerald-500/20 to-cyan-500/20 text-emerald-200 ring-1 ring-emerald-500/30'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60',
                  )}
                >
                  <Icon size={14} />
                  <span className="hidden sm:inline">{tab.label}</span>
                  <span className="sm:hidden">{tab.short}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 anim-fade-in">{children}</main>
    </div>
  );
}