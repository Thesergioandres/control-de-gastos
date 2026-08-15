import { useEffect, useRef, useState } from 'react';
import {
  Download,
  Upload,
  Database,
  FileJson,
  Building2,
  Save,
  Tag,
} from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { downloadJSON, readJSONFile } from '../lib/storage';
import type { Entry } from '../types';
import { useToast } from './Toast';

interface BackupPanelProps {
  entries: Entry[];
  onImported: () => void;
}

export function BackupPanel({ entries, onImported }: BackupPanelProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const { notify } = useToast();

  // ===== Configuración del balde empresa_reinversion =====
  const [baldeLabel, setBaldeLabel] = useState('');
  const [baldeLabelOriginal, setBaldeLabelOriginal] = useState('');
  const [savingBalde, setSavingBalde] = useState(false);
  const [loadingSettings, setLoadingSettings] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const s = await api.getSettings();
        if (cancelled) return;
        const label = s.empresa_reinversion_label ?? 'Reinversión Empresa';
        setBaldeLabel(label);
        setBaldeLabelOriginal(label);
      } catch {
        // fallback silencioso
      } finally {
        if (!cancelled) setLoadingSettings(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const baldeDirty = baldeLabel.trim() !== baldeLabelOriginal && baldeLabel.trim().length > 0;

  const saveBaldeLabel = async () => {
    if (!baldeDirty) return;
    setSavingBalde(true);
    try {
      // Necesitamos mandar initial_base también porque el PUT body lo exige
      const current = await api.getSettings();
      await api.putSettings({
        initial_base: current.initial_base ?? 0,
        initial_base_date: current.initial_base_date ?? undefined,
        empresa_reinversion_label: baldeLabel.trim(),
      });
      setBaldeLabelOriginal(baldeLabel.trim());
      notify('ok', 'Etiqueta actualizada');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Error al guardar');
    } finally {
      setSavingBalde(false);
    }
  };

  // ===== Backup =====

  const exportAll = () => {
    downloadJSON(entries);
    notify('ok', `Exportadas ${entries.length} entradas a JSON`);
  };

  const importFile = async (file: File) => {
    setBusy(true);
    try {
      const data = await readJSONFile(file);
      let okCount = 0;
      let failCount = 0;
      let fatal: string | null = null;

      for (const e of data.entries) {
        try {
          await api.createEntry({
            date: e.date,
            total_money: e.total_money,
            sales_amount: e.sales_amount,
            notes: e.notes,
            expenses: e.expenses.map((x) => ({
              category: x.category,
              amount: x.amount,
              description: x.description,
            })),
          });
          okCount++;
        } catch (err) {
          if (err instanceof ApiError && (err.status === 409 || err.status === 400)) {
            failCount++;
            continue;
          }
          fatal = err instanceof Error ? err.message : 'Error al importar';
          break;
        }
      }

      if (fatal) {
        // No recargar entries: el estado del server puede estar inconsistente y no queremos
        // sobrescribir el estado local con información parcial. El usuario puede reintentar.
        notify('err', fatal);
      } else {
        // Solo refrescamos cuando toda la importación terminó sin errores fatales.
        onImported();
        const msg =
          `Importadas ${okCount} entradas` +
          (failCount > 0 ? `, ${failCount} saltadas (duplicadas o inválidas)` : '');
        notify(failCount > 0 ? 'err' : 'ok', msg);
      }
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Error al importar');
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-2xl font-bold tracking-tight mb-1">Backup &amp; Configuración</h2>
        <p className="text-sm text-slate-400">
          Exportá tus datos y personalizá los nombres de tus baldes.
        </p>
      </div>

      {/* Configuración del balde empresa */}
      <Card icon={Building2} iconColor="slate" title="Balde de egreso de empresa" subtitle="Reinversión desde la caja empresa">
        <p className="text-sm text-slate-400 mb-3">
          Este balde no reparte del 47% — registra acá plata que sale directo de la caja empresa
          para reinvertir (equipo, inventario, etc.). Renombralo a tu gusto.
        </p>
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Tag size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={baldeLabel}
              onChange={(e) => setBaldeLabel(e.target.value)}
              placeholder="Reinversión Empresa"
              maxLength={40}
              disabled={loadingSettings}
              className="w-full pl-9 pr-3 py-2.5 bg-slate-950 border border-slate-700 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500 transition disabled:opacity-50"
            />
          </div>
          <button
            type="button"
            onClick={saveBaldeLabel}
            disabled={!baldeDirty || savingBalde}
            className="flex items-center justify-center gap-1.5 px-4 py-2.5 bg-gradient-to-r from-emerald-500 to-cyan-500 hover:from-emerald-400 hover:to-cyan-400 disabled:from-slate-800 disabled:to-slate-800 disabled:text-slate-500 text-slate-950 font-bold rounded-lg text-sm transition shadow-lg shadow-emerald-500/20 disabled:shadow-none"
          >
            <Save size={14} />
            {savingBalde ? 'Guardando…' : 'Guardar'}
          </button>
        </div>
        {baldeDirty && (
          <p className="mt-2 text-[11px] text-amber-400">
            Hay cambios sin guardar
          </p>
        )}
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card
          icon={Download}
          iconColor="emerald"
          title="Exportar JSON"
          subtitle={`Snapshot de ${entries.length} entradas`}
        >
          <p className="text-sm text-slate-400 mb-4">
            Bajá un archivo <code className="text-emerald-300">.json</code> con todas tus
            entradas y gastos para restaurar en otro equipo o guardar como respaldo.
          </p>
          <PrimaryButton
            onClick={exportAll}
            disabled={entries.length === 0}
            tone="emerald"
          >
            <FileJson size={15} />
            Bajar JSON
          </PrimaryButton>
        </Card>

        <Card
          icon={Upload}
          iconColor="sky"
          title="Importar JSON"
          subtitle="Cargar un export previo"
        >
          <p className="text-sm text-slate-400 mb-4">
            Subí un archivo <code className="text-sky-300">.json</code> exportado antes. Las
            fechas duplicadas se omiten automáticamente.
          </p>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void importFile(f);
            }}
          />
          <PrimaryButton
            onClick={() => fileRef.current?.click()}
            disabled={busy}
            tone="sky"
          >
            <Upload size={15} />
            {busy ? 'Importando…' : 'Subir archivo'}
          </PrimaryButton>
        </Card>
      </div>

      <Card icon={Database} iconColor="violet" title="MongoDB local" subtitle="BD persistente a nivel archivo">
        <p className="text-sm text-slate-400 mb-3">
          La base es la carpeta{' '}
          <code className="text-emerald-300 bg-slate-950 px-1.5 py-0.5 rounded font-mono text-xs">
            server/mongo-data/
          </code>
          . Para backup manual basta con copiarla (Dropbox, USB, etc.).
        </p>
        <p className="text-xs text-slate-500">
          Tip: detené el server antes de copiar para evitar inconsistencia en el WiredTiger.
        </p>
      </Card>
    </div>
  );
}

/* ---------- helpers ---------- */

function Card({
  icon: Icon,
  iconColor,
  title,
  subtitle,
  children,
}: {
  icon: typeof Database;
  iconColor: 'emerald' | 'sky' | 'violet' | 'slate';
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  const tints = {
    emerald: 'bg-emerald-500/10 text-emerald-400',
    sky: 'bg-sky-500/10 text-sky-400',
    violet: 'bg-violet-500/10 text-violet-400',
    slate: 'bg-slate-500/15 text-slate-300',
  } as const;
  return (
    <div className="bg-slate-900/40 border border-slate-800/80 rounded-2xl p-5">
      <div className="flex items-center gap-3 mb-4">
        <div className={`p-2 rounded-lg ${tints[iconColor]}`}>
          <Icon size={18} />
        </div>
        <div>
          <h3 className="font-bold text-base">{title}</h3>
          <p className="text-xs text-slate-500">{subtitle}</p>
        </div>
      </div>
      {children}
    </div>
  );
}

function PrimaryButton({
  children,
  onClick,
  disabled,
  tone,
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  tone: 'emerald' | 'sky';
}) {
  const styles = {
    emerald:
      'bg-emerald-500/10 hover:bg-emerald-500/20 border-emerald-500/30 text-emerald-200',
    sky: 'bg-sky-500/10 hover:bg-sky-500/20 border-sky-500/30 text-sky-200',
  } as const;
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`w-full flex items-center justify-center gap-2 px-4 py-2.5 border font-medium rounded-lg text-sm transition disabled:opacity-40 ${styles[tone]}`}
    >
      {children}
    </button>
  );
}
