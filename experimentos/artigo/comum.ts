/**
 * Funções comuns das atividades do artigo: pistas, condições, sementes, voltas
 * de teste e gravação de arquivos. Usa o núcleo do simulador sem alterá-lo.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { derivarSemente } from '../../src/nucleo/aleatorio';
import { objetosParaCSV } from '../../src/nucleo/csv';
import { MODOS, type ModoFisico } from '../../src/nucleo/modos';
import { PADRAO_CONTROLE, PADRAO_ROBO, type ParametrosControle, type ParametrosRobo } from '../../src/nucleo/parametros';
import { Pista, type DefinicaoPista } from '../../src/nucleo/pista';
import { Simulacao, tempoReferencia, type MotivoFim, type ResultadoVolta } from '../../src/nucleo/simulacao';

export const PASTA_ARTIGO = dirname(fileURLToPath(import.meta.url));
export const PASTA_ATIVIDADES = join(PASTA_ARTIGO, 'atividades');
export const PASTA_COMUM = join(PASTA_ATIVIDADES, 'comum');
const PASTA_PISTAS = join(PASTA_ARTIGO, '..', '..', 'src', 'pistas');

/** Sementes fixas usadas em todas as atividades. */
export const SEMENTES = {
  /** Base das sementes das voltas de teste; nunca usada em sintonia. */
  teste: 31337,
  /** Semente dos ensaios de Ziegler-Nichols, a mesma da interface. */
  ensaioZN: 7,
  /** Sementes das cinco buscas do algoritmo genético. */
  ag: [1, 2, 3, 4, 5],
};
export const VOLTAS_TESTE = 20;
/** Tempo limite de uma volta de teste, como múltiplo do tempo de referência. */
export const FATOR_TEMPO_LIMITE = 3;

export const IDS_PISTAS = ['facil', 'facil_b', 'media', 'media_b', 'dificil', 'dificil_b', 'extrema', 'extrema_b', 'sintonia'] as const;
export type IdPista = (typeof IDS_PISTAS)[number];

const cache = new Map<string, Pista>();
export function pista(id: string): Pista {
  let p = cache.get(id);
  if (!p) {
    p = new Pista(JSON.parse(readFileSync(join(PASTA_PISTAS, `${id}.json`), 'utf8')) as DefinicaoPista);
    cache.set(id, p);
  }
  return p;
}

export interface Condicao {
  modo: ModoFisico;
  robo: ParametrosRobo;
  controle: ParametrosControle;
}

/** Padrões do modo (ideal ou real) na velocidade base indicada. */
export function condicao(modo: ModoFisico, velocidadeBase: number): Condicao {
  const m = MODOS[modo];
  return {
    modo,
    robo: { ...PADRAO_ROBO, ...m.robo },
    controle: { ...PADRAO_CONTROLE, ...m.controle, velocidadeBase },
  };
}

export interface Ganhos {
  kp: number;
  ki: number;
  kd: number;
}

/**
 * Sementes das voltas de teste. São as mesmas para todas as configurações numa
 * pista, o que permite comparações pareadas.
 */
export function sementesTeste(idPista: string): number[] {
  const indice = IDS_PISTAS.indexOf(idPista as IdPista);
  return Array.from({ length: VOLTAS_TESTE }, (_, i) => derivarSemente(SEMENTES.teste, indice, i));
}

export interface Amostra {
  t: number;
  s: number;
  x: number;
  y: number;
  e: number;
  P: number;
  I: number;
  D: number;
  u: number;
}

export interface Volta {
  semente: number;
  r: ResultadoVolta;
  /** Média de |u[k] - u[k-1]| entre amostras consecutivas (m/s). */
  variacaoU: number;
  fracaoSaturada: number;
  amostras: Amostra[];
}

export function correrVolta(p: Pista, robo: ParametrosRobo, controle: ParametrosControle, semente: number, guardar = false): Volta {
  const sim = new Simulacao(p, robo, controle, {
    semente,
    aoFimDaVolta: 'parar',
    tempoLimite: FATOR_TEMPO_LIMITE * tempoReferencia(p, controle),
  });
  const amostras: Amostra[] = [];
  let anterior: number | null = null;
  let soma = 0;
  let n = 0;
  sim.aoAmostrar = (s) => {
    const tel = s.telemetria;
    if (anterior !== null) {
      soma += Math.abs(tel.u - anterior);
      n++;
    }
    anterior = tel.u;
    if (guardar) amostras.push({ t: tel.t, s: s.progresso, x: s.x, y: s.y, e: tel.e, P: tel.p, I: tel.i, D: tel.d, u: tel.u });
  };
  sim.executarAteFim(Number(sim.opcoes.tempoLimite) + 5);
  if (sim.emAndamento) sim.encerrar();
  return {
    semente,
    r: sim.resultados[sim.resultados.length - 1],
    variacaoU: n ? soma / n : NaN,
    fracaoSaturada: sim.fracaoSaturada,
    amostras,
  };
}

export const media = (v: number[]): number => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : NaN);
/** Desvio padrão amostral. */
export function desvio(v: number[]): number {
  if (v.length < 2) return NaN;
  const m = media(v);
  return Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / (v.length - 1));
}

export type Contagem = Record<MotivoFim, number>;

export interface Resumo {
  voltas: number;
  completas: number;
  pct_completas: number;
  /** Erro RMS de todas as voltas (nas incompletas, até o ponto em que terminaram). */
  erro_rms: number;
  erro_rms_dp: number;
  erro_rms_completas: number;
  /** Tempo médio só das voltas completas (s). */
  tempo: number;
  tempo_dp: number;
  variacao_u: number;
  /** Fração média da volta percorrida (1 = completa). */
  progresso: number;
  desfecho: MotivoFim;
  desfechos: Contagem;
}

export function resumir(voltas: Volta[]): Resumo {
  const completas = voltas.filter((v) => v.r.completa);
  const desfechos: Contagem = { completa: 0, saida: 0, contramao: 0, tempo: 0 };
  for (const v of voltas) desfechos[v.r.motivo]++;
  const desfecho = (Object.keys(desfechos) as MotivoFim[]).reduce((a, b) => (desfechos[b] > desfechos[a] ? b : a));
  return {
    voltas: voltas.length,
    completas: completas.length,
    pct_completas: (100 * completas.length) / voltas.length,
    erro_rms: media(voltas.map((v) => v.r.erroRMS)),
    erro_rms_dp: desvio(voltas.map((v) => v.r.erroRMS)),
    erro_rms_completas: media(completas.map((v) => v.r.erroRMS)),
    tempo: media(completas.map((v) => v.r.tempo)),
    tempo_dp: desvio(completas.map((v) => v.r.tempo)),
    variacao_u: media(voltas.map((v) => v.variacaoU)),
    progresso: media(voltas.map((v) => v.r.progresso)),
    desfecho,
    desfechos,
  };
}

export function testar(idPista: string, c: Condicao, g: Ganhos): { resumo: Resumo; voltas: Volta[] } {
  const controle = { ...c.controle, kp: g.kp, ki: g.ki, kd: g.kd };
  const voltas = sementesTeste(idPista).map((s) => correrVolta(pista(idPista), c.robo, controle, s));
  return { resumo: resumir(voltas), voltas };
}

/** Linha de CSV a partir de um resumo, com a contagem de desfechos em colunas. */
export function linhaResumo(r: Resumo): Record<string, unknown> {
  const { desfechos, ...resto } = r;
  return {
    ...resto,
    n_completa: desfechos.completa,
    n_saida: desfechos.saida,
    n_contramao: desfechos.contramao,
    n_tempo: desfechos.tempo,
  };
}

export function pasta(atividade: string): string {
  const p = join(PASTA_ATIVIDADES, atividade);
  mkdirSync(p, { recursive: true });
  return p;
}

export function gravar(atividade: string, nome: string, conteudo: string): void {
  writeFileSync(join(pasta(atividade), nome), conteudo, 'utf8');
}

export function gravarCSV(atividade: string, nome: string, linhas: Record<string, unknown>[], colunas?: string[]): void {
  gravar(atividade, nome, objetosParaCSV(linhas, colunas));
}

export function gravarJSON(atividade: string, nome: string, dados: unknown): void {
  gravar(atividade, nome, JSON.stringify(dados, (_, v) => (typeof v === 'number' && !Number.isFinite(v) ? null : v), 2) + '\n');
}

export function lerJSON<T>(atividade: string, nome: string): T | null {
  try {
    return JSON.parse(readFileSync(join(PASTA_ATIVIDADES, atividade, nome), 'utf8')) as T;
  } catch {
    return null;
  }
}

/** Número no padrão brasileiro; '-' quando não há valor. */
export function num(v: number | null | undefined, casas = 3): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return '-';
  // Evita "-0,0" em valores nulos a menos do arredondamento.
  return v.toFixed(casas).replace(/^-(?=0(\.0*)?$)/, '').replace('.', ',');
}

/** Tabela LaTeX com o pacote booktabs. */
export function tabelaTex(colunas: string, cabecalho: string[], linhas: string[][], comentario: string): string {
  return [
    `% ${comentario}`,
    '% Gerado automaticamente; requer o pacote booktabs.',
    `\\begin{tabular}{${colunas}}`,
    '\\toprule',
    `${cabecalho.join(' & ')} \\\\`,
    '\\midrule',
    ...linhas.map((l) => `${l.join(' & ')} \\\\`),
    '\\bottomrule',
    '\\end{tabular}',
    '',
  ].join('\n');
}

/** Tabela em Markdown para o relatório. */
export function tabelaMd(cabecalho: string[], linhas: string[][]): string {
  return [
    `| ${cabecalho.join(' | ')} |`,
    `|${cabecalho.map(() => '---').join('|')}|`,
    ...linhas.map((l) => `| ${l.join(' | ')} |`),
  ].join('\n');
}

export interface SaidaAtividade {
  sementes: unknown;
  parametros: unknown;
  /** Seção do relatório, em Markdown. */
  relatorio: string;
}
