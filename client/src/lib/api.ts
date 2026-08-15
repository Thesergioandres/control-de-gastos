import type { Entry, Settings, StatsResponse, ExpenseCategory } from '../types';

const API_BASE = import.meta.env.VITE_API_BASE ?? '';

/**
 * Fallback dev: si no se setea VITE_API_KEY en client/.env, usa esta clave.
 * Debe coincidir con `DEV_FALLBACK_API_KEY` del server.
 * Para producción, configurá la misma clave en server/.env y client/.env.
 */
export const DEV_FALLBACK_API_KEY = 'dev-local-essence-2026-use-env-for-prod';

const API_KEY = import.meta.env.VITE_API_KEY?.trim() || DEV_FALLBACK_API_KEY;

export class ApiError extends Error {
  status: number;
  details?: unknown;
  constructor(status: number, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.details = details;
    this.name = 'ApiError';
  }
}

async function http<T>(
  path: string,
  opts: { method?: string; body?: unknown; signal?: AbortSignal } = {},
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-API-Key': API_KEY,
  };

  const init: RequestInit = {
    method: opts.method ?? 'GET',
    headers,
  };
  if (opts.body !== undefined) init.body = JSON.stringify(opts.body);
  if (opts.signal) init.signal = opts.signal;

  const res = await fetch(`${API_BASE}${path}`, init);

  if (res.status === 204) return null as T;
  const text = await res.text();
  const data: unknown = text ? JSON.parse(text) : null;

  if (!res.ok) {
    const errPayload = data as { error?: unknown; details?: unknown } | null;
    const msg =
      errPayload && typeof errPayload.error === 'string'
        ? errPayload.error
        : `HTTP ${res.status}`;
    throw new ApiError(res.status, msg, errPayload?.details);
  }
  return data as T;
}

export interface NewExpenseInput {
  category: ExpenseCategory;
  amount: number;
  description?: string | null;
}

export interface NewEntryBody {
  date: string;
  total_money: number;
  sales_amount: number;
  notes?: string | null;
  expenses: NewExpenseInput[];
}

export interface PutSettingsInput {
  initial_base: number;
  initial_base_date?: string;
  empresa_reinversion_label?: string;
}

export const api = {
  getSettings: () => http<Settings>('/api/settings'),
  putSettings: (input: PutSettingsInput) =>
    http<Settings>('/api/settings', { method: 'PUT', body: input }),
  deleteSettings: () => http<null>('/api/settings', { method: 'DELETE' }),

  listEntries: (opts?: { from?: string; to?: string }) => {
    const qs = new URLSearchParams();
    if (opts?.from) qs.set('from', opts.from);
    if (opts?.to) qs.set('to', opts.to);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return http<Entry[]>(`/api/entries${suffix}`);
  },
  getEntryByDate: (date: string) => http<Entry>(`/api/entries/${date}`),
  createEntry: (body: NewEntryBody) =>
    http<Entry>('/api/entries', { method: 'POST', body }),
  updateEntry: (id: string, body: Omit<NewEntryBody, 'date'>) =>
    http<Entry>(`/api/entries/${id}`, { method: 'PUT', body }),
  deleteEntry: (id: string) =>
    http<null>(`/api/entries/${id}`, { method: 'DELETE' }),

  getStats: () => http<StatsResponse>('/api/stats'),
  health: () => http<{ status: string; uptime: number; db: string }>('/health'),
};