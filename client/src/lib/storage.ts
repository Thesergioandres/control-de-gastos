import type { Entry } from '../types';

export interface ExportPayload {
  version: 1;
  exported_at: string;
  app: 'control-financiero';
  entries: Entry[];
}

export function buildExport(entries: Entry[]): ExportPayload {
  return {
    version: 1,
    exported_at: new Date().toISOString(),
    app: 'control-financiero',
    entries,
  };
}

export function downloadJSON(entries: Entry[]): void {
  const payload = buildExport(entries);
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  const stamp = new Date().toISOString().slice(0, 10);
  a.download = `control-financiero-${stamp}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function readJSONFile(file: File): Promise<ExportPayload> {
  const text = await file.text();
  const data = JSON.parse(text) as ExportPayload;
  if (
    !data ||
    typeof data !== 'object' ||
    !Array.isArray(data.entries) ||
    data.version !== 1
  ) {
    throw new Error('Archivo inválido. Debe ser un export v1 del sistema.');
  }
  return data;
}