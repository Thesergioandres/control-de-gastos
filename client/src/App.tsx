import { useEffect, useState } from 'react';
import { Layout, type Tab } from './components/Layout';
import { InitialSetup } from './components/InitialSetup';
import { Dashboard } from './components/Dashboard';
import { DailyEntryForm } from './components/DailyEntryForm';
import { HistoryTable } from './components/HistoryTable';
import { BackupPanel } from './components/BackupPanel';
import { EditInitialBase } from './components/EditInitialBase';
import { ToastProvider } from './components/Toast';
import { api } from './lib/api';
import type { Entry, Settings } from './types';
import { todayISO } from './lib/format';

type Modal = { kind: 'entry'; date: string } | { kind: 'edit-base' } | null;

function AppShell() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [settingsError, setSettingsError] = useState<string | null>(null);
  const [settingsLoading, setSettingsLoading] = useState(true);

  const [entries, setEntries] = useState<Entry[]>([]);
  const [entriesError, setEntriesError] = useState<string | null>(null);

  const [tab, setTab] = useState<Tab>('today');
  const [modal, setModal] = useState<Modal>(null);

  const loadSettings = () => {
    setSettingsLoading(true);
    setSettingsError(null);
    api
      .getSettings()
      .then((s) => {
        setSettings(s);
      })
      .catch((e) => setSettingsError(e instanceof Error ? e.message : String(e)))
      .finally(() => setSettingsLoading(false));
  };

  // Cargar settings al montar
  useEffect(() => {
    loadSettings();
  }, []);

  // Cargar entries una vez inicializado
  useEffect(() => {
    if (!settings?.initialized) return;
    api
      .listEntries()
      .then(setEntries)
      .catch((e) => setEntriesError(e instanceof Error ? e.message : String(e)));
  }, [settings?.initialized]);

  const existingByDate = new Map(entries.map((e) => [e.date, e]));

  const openNew = () => setModal({ kind: 'entry', date: todayISO() });
  const openEdit = (date: string) => {
    if (!date) {
      setTab('history');
      return;
    }
    setModal({ kind: 'entry', date });
  };
  const openEditBase = () => setModal({ kind: 'edit-base' });
  const closeModal = () => setModal(null);

  const handleSaved = (entry: Entry) => {
    setEntries((prev) => {
      const others = prev.filter((p) => p.date !== entry.date);
      return [entry, ...others];
    });
  };

  const handleDeleted = (date: string) => {
    setEntries((prev) => prev.filter((p) => p.date !== date));
  };

  // -------- render --------

  if (settingsError) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="bg-rose-500/10 border border-rose-500/30 rounded-xl p-6 max-w-md">
          <h2 className="text-rose-300 font-bold mb-2">Error de conexión</h2>
          <p className="text-sm text-slate-300 mb-3">{settingsError}</p>
          <p className="text-xs text-slate-500 mb-4">
            Verificá que el server esté corriendo en <code>http://localhost:3001</code> y que la API
            key coincida.
          </p>
          <button
            type="button"
            onClick={loadSettings}
            disabled={settingsLoading}
            className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 rounded text-sm disabled:opacity-50"
          >
            {settingsLoading ? 'Reintentando…' : 'Reintentar'}
          </button>
        </div>
      </div>
    );
  }

  if (!settings) {
    return (
      <div className="min-h-screen flex items-center justify-center text-slate-500 text-sm">
        Conectando al servidor…
      </div>
    );
  }

  if (!settings.initialized) {
    return (
      <>
        <div className="min-h-screen flex items-center justify-center text-slate-500 text-sm">
          Esperando configuración inicial…
        </div>
        <InitialSetup
          onSaved={(input) =>
            setSettings({
              initial_base: input.initial_base,
              initial_base_date: input.initial_base_date,
              profit_margin: 0.47,
              initialized: true,
            })
          }
        />
      </>
    );
  }

  return (
    <>
      <Layout current={tab} onChange={setTab}>
        {tab === 'today' && (
          <Dashboard
            entries={entries}
            baseInicial={settings.initial_base ?? 0}
            baseInicialDate={settings.initial_base_date}
            onNewEntry={openNew}
            onEditEntry={openEdit}
            empresaReinversionLabel={settings.empresa_reinversion_label}
          />
        )}

        {tab === 'history' && (
          <HistoryTable
            entries={entries}
            initialBase={settings.initial_base}
            initialBaseDate={settings.initial_base_date}
            onDeleted={handleDeleted}
            onSelect={openEdit}
            onEditInitialBase={openEditBase}
          />
        )}

        {tab === 'backup' && (
          <BackupPanel entries={entries} onImported={() => api.listEntries().then(setEntries)} />
        )}
      </Layout>

      {/* FAB: Registrar día (solo en tabs Resumen / Historial) */}
      {tab !== 'backup' && !modal && (
        <button
          type="button"
          onClick={openNew}
          className="fixed bottom-6 right-6 z-40 flex items-center gap-2 px-5 py-3 bg-gradient-to-r from-emerald-500 to-cyan-500 hover:from-emerald-400 hover:to-cyan-400 text-slate-950 font-bold rounded-full shadow-2xl shadow-emerald-500/40 anim-pulse-soft hover:anim-none transition"
          aria-label="Registrar día"
          title="Registrar día"
        >
          <span className="text-lg leading-none">+</span>
          <span className="hidden sm:inline">Registrar</span>
        </button>
      )}

      {/* Modal: edición de una entrada */}
      {modal?.kind === 'entry' && (
        <DailyEntryForm
          initialDate={modal.date}
          existingByDate={existingByDate}
          onClose={closeModal}
          onSaved={(entry) => handleSaved(entry)}
          onDeleted={handleDeleted}
          empresaReinversionLabel={settings.empresa_reinversion_label}
        />
      )}

      {/* Modal: editar capital inicial */}
      {modal?.kind === 'edit-base' && settings.initial_base !== null && (
        <EditInitialBase
          currentBase={settings.initial_base}
          currentDate={settings.initial_base_date}
          onClose={closeModal}
          onSaved={(next) =>
            setSettings((prev) =>
              prev
                ? {
                    ...prev,
                    initial_base: next.initial_base,
                    initial_base_date: next.initial_base_date,
                  }
                : prev,
            )
          }
        />
      )}

      {entriesError && (
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs px-3 py-2 rounded-lg">
          {entriesError}
        </div>
      )}
    </>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <AppShell />
    </ToastProvider>
  );
}
