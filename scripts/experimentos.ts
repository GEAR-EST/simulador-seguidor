/**
 * Executa os experimentos E1 a E4 sem interface e grava CSV e JSON com metadados.
 *
 * Uso:
 *   npm run experimentos                      # todos, configuração padrão
 *   npm run experimentos -- --so E1,E4        # apenas alguns
 *   npm run experimentos -- --saida pasta     # pasta de saída (padrão: resultados/<data>)
 *   npm run experimentos -- --rapido          # configuração reduzida, para conferência
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { objetosParaCSV } from '../src/nucleo/csv';
import { CONFIG_EXPERIMENTOS_PADRAO, executarExperimentos, type ConfigExperimentos, type IdExperimento } from '../src/nucleo/experimentos';
import type { DefinicaoPista } from '../src/nucleo/pista';
import dificil from '../src/pistas/dificil.json';
import facil from '../src/pistas/facil.json';
import media from '../src/pistas/media.json';
import sintonia from '../src/pistas/sintonia.json';

const args = process.argv.slice(2);
const valor = (nome: string) => {
  const i = args.indexOf(nome);
  return i >= 0 ? args[i + 1] : undefined;
};
const ids = (valor('--so') ?? 'E1,E2,E3,E4').split(',').map((s) => s.trim().toUpperCase()) as IdExperimento[];
const rapido = args.includes('--rapido');
const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const carimbo = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const saida = resolve(valor('--saida') ?? join(raiz, 'resultados', carimbo));

const cfg: Partial<ConfigExperimentos> = rapido
  ? {
      sementesRuido: [101, 102],
      sementesAG: [1, 2],
      ag: { ...CONFIG_EXPERIMENTOS_PADRAO.ag, populacao: 10, geracoes: 5 },
      periodosE4: [0.002, 0.005],
      atrasosE4: [0, 1],
      distanciasE4: [0.04, 0.1],
      tausE4: [0.05, 0.15],
    }
  : {};

console.log(`Experimentos ${ids.join(', ')}${rapido ? ' (configuração rápida)' : ''}`);
const t0 = Date.now();
const r = executarExperimentos(ids, { facil, media, dificil, sintonia } as Record<string, DefinicaoPista> as never, cfg, (msg) => {
  console.log(`[${((Date.now() - t0) / 1000).toFixed(1)} s] ${msg}`);
});

mkdirSync(saida, { recursive: true });
const arquivos: string[] = [];
for (const s of r.saidas) {
  for (const t of s.tabelas) {
    const nome = `${t.nome}.csv`;
    writeFileSync(join(saida, nome), objetosParaCSV(t.linhas));
    arquivos.push(nome);
  }
}
writeFileSync(join(saida, 'metadados.json'), JSON.stringify({ ...r.metadados, configuracao_rapida: rapido, arquivos, tabelas: r.saidas.flatMap((s) => s.tabelas.map((t) => ({ experimento: s.id, arquivo: `${t.nome}.csv`, descricao: t.descricao }))) }, null, 2));
writeFileSync(join(saida, 'resultados.json'), JSON.stringify(r.saidas, null, 2));
console.log(`Concluído em ${((Date.now() - t0) / 1000).toFixed(1)} s. Arquivos em ${saida}`);
