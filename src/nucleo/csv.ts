/**
 * Geração de CSV (separador vírgula, ponto decimal) para análise externa.
 */

function celula(v: unknown): string {
  if (v === null || v === undefined) return '';
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : '';
  if (typeof v === 'boolean') return v ? '1' : '0';
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function paraCSV(colunas: string[], linhas: unknown[][]): string {
  return [colunas.map(celula).join(','), ...linhas.map((l) => l.map(celula).join(','))].join('\n') + '\n';
}

/** CSV a partir de uma lista de objetos com as mesmas chaves. */
export function objetosParaCSV(objetos: Record<string, unknown>[], colunas?: string[]): string {
  const cols = colunas ?? (objetos.length ? Object.keys(objetos[0]) : []);
  return paraCSV(cols, objetos.map((o) => cols.map((c) => o[c])));
}
