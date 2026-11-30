/**
 * Campeonato: condições fixas (nível), etapas em sequência e equipes, uma por
 * método de sintonia. Uma equipe corre as etapas com os mesmos ganhos; o troféu
 * só vale para a corrida limpa, do início ao fim sem falhar.
 */
import type { Genes } from './genetico';
import { MODOS, type ModoFisico } from './modos';
import { PADRAO_CONTROLE, PADRAO_ROBO, type ParametrosControle, type ParametrosRobo } from './parametros';
import type { Pista } from './pista';
import { Simulacao, tempoReferencia, type MotivoFim } from './simulacao';

export type IdNivel = 'iniciante' | 'competidor' | 'profissional' | 'elite' | 'lenda' | 'livre_ideal' | 'livre_real';

export interface Nivel {
  id: IdNivel;
  nome: string;
  descricao: string;
  modo: ModoFisico;
  /** Velocidade base fixa; na velocidade livre, é só o valor inicial (e o da equipe Base). */
  velocidadeBase: number;
  /** Velocidade livre: a velocidade faz parte da sintonia e o ranking é pelo menor tempo total. */
  livre: boolean;
  /** Tempo limite de cada etapa como múltiplo do tempo de referência. */
  fatorTempoLimite: number;
}

export const NIVEIS: Nivel[] = [
  { id: 'iniciante', nome: 'Iniciante', descricao: 'Robô ideal a 1,0 m/s.', modo: 'ideal', velocidadeBase: 1.0, livre: false, fatorTempoLimite: 3 },
  { id: 'competidor', nome: 'Competidor', descricao: 'Robô ideal a 2,5 m/s.', modo: 'ideal', velocidadeBase: 2.5, livre: false, fatorTempoLimite: 3 },
  { id: 'profissional', nome: 'Profissional', descricao: 'Robô real a 2,5 m/s: acima do limite de Routh, só um PD forte vence.', modo: 'real', velocidadeBase: 2.5, livre: false, fatorTempoLimite: 3 },
  { id: 'elite', nome: 'Elite', descricao: 'Robô ideal a 5,0 m/s, tempo limite apertado.', modo: 'ideal', velocidadeBase: 5.0, livre: false, fatorTempoLimite: 2 },
  { id: 'lenda', nome: 'Lenda', descricao: 'Robô real a 3,5 m/s, tempo limite apertado.', modo: 'real', velocidadeBase: 3.5, livre: false, fatorTempoLimite: 2 },
  { id: 'livre_ideal', nome: 'Velocidade livre: ideal', descricao: 'Você escolhe a velocidade. Vence o menor tempo total numa corrida limpa.', modo: 'ideal', velocidadeBase: 1.0, livre: true, fatorTempoLimite: 3 },
  { id: 'livre_real', nome: 'Velocidade livre: real', descricao: 'Robô real; você escolhe a velocidade. Vence o menor tempo total numa corrida limpa.', modo: 'real', velocidadeBase: 1.0, livre: true, fatorTempoLimite: 3 },
];

/** Velocidade usada por uma equipe: a dela na velocidade livre, a do nível nos demais. */
export function velocidadeDaEquipe(nivel: Nivel, ganhos: Genes): number {
  return nivel.livre && ganhos.v !== undefined ? ganhos.v : nivel.velocidadeBase;
}

/** Etapas, na ordem em que são corridas. */
export const ETAPAS = ['facil', 'facil_b', 'media', 'media_b', 'dificil', 'dificil_b', 'extrema', 'extrema_b'] as const;
/** Pistas em que a sintonia é permitida durante a temporada. */
export const PISTAS_TREINO = ['facil', 'facil_b', 'media', 'media_b'] as const;

export type IdEquipe = 'base' | 'manual' | 'zn' | 'ag';

export const EQUIPES: { id: IdEquipe; nome: string; descricao: string }[] = [
  { id: 'base', nome: 'Base', descricao: 'Ganhos padrão: só P, fraco. É a referência a superar.' },
  { id: 'manual', nome: 'Manual', descricao: 'Os ganhos que você ajustou à mão na aba Pilotar.' },
  { id: 'zn', nome: 'Ziegler-Nichols', descricao: 'Uma linha da tabela de Ziegler-Nichols.' },
  { id: 'ag', nome: 'Algoritmo genético', descricao: 'O melhor robô do treino do algoritmo genético.' },
];

/** Ganhos da equipe Base. */
export const GANHOS_BASE: Genes = { kp: PADRAO_CONTROLE.kp, ki: PADRAO_CONTROLE.ki, kd: PADRAO_CONTROLE.kd };

/** Robô e controlador do nível: padrões do modo e a velocidade do nível. */
export function condicoesDoNivel(nivel: Nivel): { robo: ParametrosRobo; controle: ParametrosControle } {
  const m = MODOS[nivel.modo];
  return {
    robo: { ...PADRAO_ROBO, ...m.robo },
    controle: { ...PADRAO_CONTROLE, ...m.controle, velocidadeBase: nivel.velocidadeBase },
  };
}

export interface ResultadoEtapa {
  pista: string;
  completa: boolean;
  tempo: number;
  erroRMS: number;
  progresso: number;
  motivo: MotivoFim;
  ganhos: Genes;
  /** Corrida (1 na primeira; mais quando a equipe continuou depois de falhar). */
  tentativa: number;
}

export type Medalha = 'ouro' | 'prata' | 'bronze' | null;

/** Semente fixa por etapa: todas as equipes enfrentam o mesmo ruído. */
export function sementeEtapa(indice: number): number {
  return 2026 + 17 * indice;
}

/** Cria a simulação de uma etapa com os ganhos da equipe. */
export function criarSimulacaoEtapa(pista: Pista, nivel: Nivel, ganhos: Genes, indice: number): Simulacao {
  const { robo, controle } = condicoesDoNivel(nivel);
  const c = { ...controle, kp: ganhos.kp, ki: ganhos.ki, kd: ganhos.kd, velocidadeBase: velocidadeDaEquipe(nivel, ganhos) };
  return new Simulacao(pista, robo, c, {
    semente: sementeEtapa(indice),
    aoFimDaVolta: 'parar',
    tempoLimite: nivel.fatorTempoLimite * tempoReferencia(pista, c),
  });
}

/** Simula uma etapa sem animação. */
export function correrEtapa(pista: Pista, nivel: Nivel, ganhos: Genes, indice: number, tentativa: number): ResultadoEtapa {
  const sim = criarSimulacaoEtapa(pista, nivel, ganhos, indice);
  sim.executarAteFim(Number(sim.opcoes.tempoLimite) + 5);
  if (sim.emAndamento) sim.encerrar();
  return resultadoDaSimulacao(sim, ganhos, tentativa);
}

export function resultadoDaSimulacao(sim: Simulacao, ganhos: Genes, tentativa: number): ResultadoEtapa {
  const r = sim.resultados[sim.resultados.length - 1];
  return {
    pista: sim.pista.def.id,
    completa: r.completa,
    tempo: r.tempo,
    erroRMS: r.erroRMS,
    progresso: r.progresso,
    motivo: r.motivo,
    ganhos: { ...ganhos },
    tentativa,
  };
}

/** Campanha de uma equipe na temporada. */
export interface Campanha {
  equipe: IdEquipe;
  /** Resultados por etapa, na ordem de ETAPAS (o último pode ser uma falha). */
  etapas: ResultadoEtapa[];
  /** Quantas vezes a equipe continuou depois de falhar. */
  retentativas: number;
}

export function novaCampanha(equipe: IdEquipe): Campanha {
  return { equipe, etapas: [], retentativas: 0 };
}

/** Índice da próxima etapa a correr (a que falhou, se a última falhou). */
export function proximaEtapa(c: Campanha): number {
  const n = c.etapas.length;
  if (n === 0) return 0;
  return c.etapas[n - 1].completa ? n : n - 1;
}

export function registrarEtapa(c: Campanha, r: ResultadoEtapa): void {
  const i = proximaEtapa(c);
  // Uma nova corrida na etapa que falhou substitui a falha e conta como retentativa.
  if (i < c.etapas.length) {
    c.etapas[i] = r;
    c.retentativas++;
  } else {
    c.etapas.push(r);
  }
}

export function terminou(c: Campanha): boolean {
  return c.etapas.length === ETAPAS.length && c.etapas[ETAPAS.length - 1].completa;
}

export function falhou(c: Campanha): boolean {
  const u = c.etapas[c.etapas.length - 1];
  return !!u && !u.completa;
}

/** Etapas vencidas (completas). */
export function etapasVencidas(c: Campanha): number {
  return c.etapas.filter((e) => e.completa).length;
}

/** Limpa: sem retentativas e sem nenhuma falha até aqui. */
export function limpa(c: Campanha): boolean {
  return c.retentativas === 0 && !falhou(c);
}

/** Medalha da corrida limpa, pela profundidade alcançada. */
export function medalha(c: Campanha): Medalha {
  if (c.retentativas > 0) return null;
  const vencidas = c.etapas.findIndex((e) => !e.completa);
  const n = vencidas === -1 ? c.etapas.length : vencidas;
  if (n >= 8) return 'ouro';
  if (n >= 6) return 'prata';
  if (n >= 4) return 'bronze';
  return null;
}

export function tempoTotal(c: Campanha): number {
  return c.etapas.filter((e) => e.completa).reduce((s, e) => s + e.tempo, 0);
}
