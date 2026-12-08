/**
 * Teste de Wilcoxon dos postos sinalizados, pareado e bilateral, com a
 * distribuição exata (calculada por programação dinâmica, válida com empates).
 * Diferenças nulas são descartadas.
 */
export function wilcoxon(x: number[], y: number[]): { n: number; wMais: number; wMenos: number; p: number; medianaDiferenca: number } {
  const todas = x.map((v, i) => v - y[i]);
  const ordenadas = [...todas].sort((a, b) => a - b);
  const meio = Math.floor(ordenadas.length / 2);
  const medianaDiferenca = ordenadas.length % 2 ? ordenadas[meio] : (ordenadas[meio - 1] + ordenadas[meio]) / 2;

  const d = todas.filter((v) => v !== 0).sort((a, b) => Math.abs(a) - Math.abs(b));
  const n = d.length;
  if (n === 0) return { n, wMais: 0, wMenos: 0, p: 1, medianaDiferenca };
  // Postos dobrados, para que empates (postos médios) continuem inteiros.
  const postos = new Array<number>(n);
  for (let i = 0; i < n; ) {
    let j = i;
    while (j + 1 < n && Math.abs(d[j + 1]) === Math.abs(d[i])) j++;
    for (let k = i; k <= j; k++) postos[k] = i + j + 2;
    i = j + 1;
  }
  const total = postos.reduce((a, b) => a + b, 0);
  const mais = postos.reduce((s, r, i) => s + (d[i] > 0 ? r : 0), 0);
  let contagem = new Array<number>(total + 1).fill(0);
  contagem[0] = 1;
  for (const r of postos) {
    const nova = contagem.slice();
    for (let s = 0; s + r <= total; s++) nova[s + r] += contagem[s];
    contagem = nova;
  }
  const menor = Math.min(mais, total - mais);
  let cauda = 0;
  for (let s = 0; s <= menor; s++) cauda += contagem[s];
  return { n, wMais: mais / 2, wMenos: (total - mais) / 2, p: Math.min(1, (2 * cauda) / 2 ** n), medianaDiferenca };
}
