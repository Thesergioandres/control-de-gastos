const COP = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  maximumFractionDigits: 0,
});

export function formatCOP(n: number): string {
  if (!Number.isFinite(n)) return '$0';
  return COP.format(n);
}

export function formatNumber(n: number): string {
  if (!Number.isFinite(n)) return '0';
  return new Intl.NumberFormat('es-CO').format(Math.round(n));
}

export function formatPercent(n: number): string {
  return `${Math.round(n * 100)}%`;
}

/** Compacto: 1.2M, 540k, etc. */
export function formatCompact(n: number): string {
  if (!Number.isFinite(n)) return '0';
  const abs = Math.abs(n);
  if (abs >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${(n / 1_000).toFixed(0)}k`;
  return String(Math.round(n));
}

/** "Hoy", "Ayer", o "Hace 3d" / fecha dd/MM */
export function formatRelativeDate(iso: string, today = todayISO()): string {
  if (iso === today) return 'Hoy';
  // Ayer
  const t = new Date(today + 'T00:00:00');
  t.setDate(t.getDate() - 1);
  const yesterday = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
  if (iso === yesterday) return 'Ayer';

  // Hace N días
  const diffDays = Math.round((new Date(today).getTime() - new Date(iso).getTime()) / 86_400_000);
  if (diffDays > 0 && diffDays <= 7) return `Hace ${diffDays}d`;
  return formatDate(iso);
}

export function formatDate(iso: string): string {
  // YYYY-MM-DD → dd/MM/yyyy
  const [y, m, d] = iso.split('-');
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y}`;
}

export function formatLongDate(iso: string): string {
  // dd de <mes> de yyyy — sin usar libs para mantener bundle pequeño
  const [y, m, d] = iso.split('-');
  if (!y || !m || !d) return iso;
  const monthNames = [
    'enero',
    'febrero',
    'marzo',
    'abril',
    'mayo',
    'junio',
    'julio',
    'agosto',
    'septiembre',
    'octubre',
    'noviembre',
    'diciembre',
  ];
  const monthIdx = Number(m) - 1;
  const monthName = monthNames[monthIdx] ?? m;
  return `${Number(d)} de ${monthName} de ${y}`;
}

export function todayISO(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Convierte "1.000.000" o "1,000,000" o "1000000" → 1000000. */
export function parseAmount(input: string): number {
  const clean = input.replace(/[^\d.-]/g, '');
  const n = Number(clean);
  return Number.isFinite(n) ? n : 0;
}

/** Formatea un número con separadores de miles mientras se escribe (es-CO). */
export function formatAmountInput(n: number): string {
  if (!Number.isFinite(n) || n === 0) return '';
  return new Intl.NumberFormat('es-CO').format(Math.round(n));
}

/** Largo del nombre del día ("miércoles"). */
export function weekdayName(iso: string): string {
  const days = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  const d = new Date(iso + 'T00:00:00');
  return days[d.getDay()] ?? iso;
}
