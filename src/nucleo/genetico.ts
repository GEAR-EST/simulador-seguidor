/**
 * Algoritmo genético para sintonia do PID.
 *
 * Indivíduo: (Kp, Ki, Kd). Aptidão (menor é melhor):
 *   volta completa:   F = w_t (t_volta / t_ref) + w_e erro_RMS
 *   volta incompleta: F = 2 + (1 - fração da volta percorrida no sentido certo)
 * Como w_t + w_e = 1, t_volta / t_ref fica perto de 1 e o erro RMS fica em [0, 1],
 * toda volta completa tem F abaixo de 2: qualquer robô que termina a volta vence
 * qualquer um que não termina, e entre os que não terminam vence quem foi mais longe.
 * Sair da pista, andar na contramão ou esgotar o tempo encerram a avaliação.
 *
 * Operadores: seleção por torneio de 3, cruzamento por mistura aritmética
 * (alfa aleatório em [0, 1] por gene), mutação gaussiana com desvio
 * proporcional à faixa do gene e elitismo.
 */
import { Aleatorio, derivarSemente } from './aleatorio';
import type { ParametrosControle, ParametrosRobo } from './parametros';
import type { Pista } from './pista';
import { Simulacao, tempoReferencia, type MotivoFim, type OpcoesSimulacao, type ResultadoVolta } from './simulacao';

export interface Genes {
  kp: number;
  ki: number;
  kd: number;
  /** Velocidade base (m/s), quando a velocidade também evolui. */
  v?: number;
}

export type Gene = 'kp' | 'ki' | 'kd' | 'v';

/** Genes do PID, sempre presentes. */
export const GENES: ('kp' | 'ki' | 'kd')[] = ['kp', 'ki', 'kd'];

export type Faixas = Record<'kp' | 'ki' | 'kd', [number, number]> & { v?: [number, number] };

/** Base da aptidão de voltas incompletas. */
export const APTIDAO_INCOMPLETA = 2;
/** Maior valor de t/t_ref considerado na aptidão de uma volta completa. */
export const LIMITE_TEMPO_RELATIVO = 1.99;
/** Pior aptidão possível: volta incompleta sem nenhum avanço. */
export const APTIDAO_MAXIMA = APTIDAO_INCOMPLETA + 1;

/** Faixa padrão, usada quando não há resultado de Ziegler-Nichols. */
export const FAIXAS_PADRAO: Faixas = { kp: [0, 6], ki: [0, 20], kd: [0, 0.3] };

export interface ConfigAG {
  populacao: number;
  geracoes: number;
  /** Probabilidade de mutação de cada gene. */
  taxaMutacao: number;
  /** Desvio da mutação como fração da largura da faixa do gene. */
  desvioMutacao: number;
  elites: number;
  /** Para após este número de gerações sem melhora do melhor indivíduo. */
  paciencia: number;
  semente: number;
  faixas: Faixas;
  /** Ganhos usados para semear a população inicial (vazio: população aleatória). */
  sementesIniciais: Genes[];
  /** Peso do tempo de volta, w_t. */
  pesoTempo: number;
  /** Peso do erro RMS, w_e. */
  pesoErro: number;
  /** Tempo limite da volta como múltiplo do tempo de referência. */
  fatorTempoLimite: number;
  /** A velocidade base também evolui (quarto gene), dentro de faixas.v. */
  evoluirVelocidade: boolean;
  /**
   * Sorteios de ruído por indivíduo. Cada robô corre uma volta com cada um e a
   * aptidão é a do pior: só vence quem funciona com qualquer ruído, não por sorte.
   */
  sementesAvaliacao: number;
}

export const CONFIG_AG_PADRAO: ConfigAG = {
  populacao: 20,
  geracoes: 30,
  taxaMutacao: 0.2,
  desvioMutacao: 0.1,
  elites: 2,
  paciencia: 8,
  semente: 1,
  faixas: FAIXAS_PADRAO,
  sementesIniciais: [],
  pesoTempo: 0.5,
  pesoErro: 0.5,
  fatorTempoLimite: 3,
  evoluirVelocidade: false,
  sementesAvaliacao: 3,
};

export function genesAtivos(config: Pick<ConfigAG, 'evoluirVelocidade' | 'faixas'>): Gene[] {
  return config.evoluirVelocidade && config.faixas.v ? [...GENES, 'v'] : [...GENES];
}

/** Pesos a partir do controle "rápido <-> suave" (0 = só tempo, 1 = só erro). */
export function pesosDeSuavidade(lambda: number): { pesoTempo: number; pesoErro: number } {
  const l = Math.min(1, Math.max(0, lambda));
  return { pesoTempo: 1 - l, pesoErro: l };
}

/**
 * Faixa de busca sugerida a partir do Ziegler-Nichols: Kp de 0 a 5 Ku, Ki de 0 a 3 vezes
 * o Ki da linha PID e Kd de 0 a 15 vezes o Kd da linha PID. Os ganhos de ZN são medidos
 * numa reta e costumam ser fracos nas curvas, por isso a faixa vai bem além deles.
 */
export function faixasDeZN(ku: number, pid: Genes): Faixas {
  const f = (v: number, fator: number, padrao: [number, number]): [number, number] =>
    v > 0 && Number.isFinite(v) ? [0, fator * v] : padrao;
  return { kp: f(ku, 5, FAIXAS_PADRAO.kp), ki: f(pid.ki, 3, FAIXAS_PADRAO.ki), kd: f(pid.kd, 15, FAIXAS_PADRAO.kd) };
}

export interface Avaliacao {
  genes: Genes;
  aptidao: number;
  tempo: number;
  erroRMS: number;
  saidas: number;
  completa: boolean;
  /** Fração da volta percorrida no sentido certo. */
  progresso: number;
  motivo: MotivoFim;
  /** Voltas completas entre os sorteios de ruído da avaliação. */
  completasAvaliacao: number;
  /** Sorteios de ruído usados na avaliação. */
  sementesAvaliacao: number;
  /** Índice do sorteio com o pior resultado (é ele que define a aptidão). */
  sementePior: number;
}

export interface Robustez {
  completas: number;
  total: number;
}

export interface ResultadoGeracao {
  geracao: number;
  avaliados: number;
  melhor: Avaliacao;
  /** Média da aptidão entre as voltas completas (NaN se nenhuma completou). */
  mediaCompletas: number;
  /** Média da aptidão de toda a população, incluindo a aptidão máxima. */
  mediaGeral: number;
  completas: number;
  /** População ordenada da melhor para a pior aptidão. */
  populacao: Avaliacao[];
  geracoesSemMelhora: number;
}

/** Controlador com os genes do indivíduo aplicados. */
export function controleDoIndividuo(controle: ParametrosControle, g: Genes): ParametrosControle {
  return { ...controle, kp: g.kp, ki: g.ki, kd: g.kd, velocidadeBase: g.v ?? controle.velocidadeBase };
}

/** Opções de simulação usadas na avaliação (as mesmas na tela e no Worker). */
export function opcoesAvaliacao(config: ConfigAG, pista: Pista, controle: ParametrosControle, g?: Genes, sorteio = 0): Partial<OpcoesSimulacao> {
  return {
    semente: derivarSemente(config.semente, 7919, sorteio),
    // O tempo limite usa a velocidade do próprio indivíduo, para não punir quem anda devagar.
    tempoLimite: config.fatorTempoLimite * tempoReferencia(pista, g ? controleDoIndividuo(controle, g) : controle),
    aoFimDaVolta: 'parar',
    registrarSerie: false,
  };
}

export function criarSimulacaoAvaliacao(
  config: ConfigAG, pista: Pista, robo: ParametrosRobo, controle: ParametrosControle, g: Genes, sorteio = 0,
): Simulacao {
  return new Simulacao(pista, robo, controleDoIndividuo(controle, g), opcoesAvaliacao(config, pista, controle, g, sorteio));
}

export function aptidaoDe(r: ResultadoVolta, tRef: number, config: Pick<ConfigAG, 'pesoTempo' | 'pesoErro'>): number {
  if (!r.completa) return APTIDAO_INCOMPLETA + (1 - Math.min(1, Math.max(0, r.progresso)));
  // O termo de tempo é limitado para que uma volta completa nunca tenha F acima de 2
  // (o erro RMS fica em [0, 1] e w_t + w_e = 1).
  return config.pesoTempo * Math.min(r.tempo / tRef, LIMITE_TEMPO_RELATIVO) + config.pesoErro * Math.min(1, r.erroRMS);
}

function umaVolta(sim: Simulacao): ResultadoVolta {
  sim.executarAteFim(Number(sim.opcoes.tempoLimite) + 5);
  if (sim.emAndamento) sim.encerrar();
  return sim.resultados[sim.resultados.length - 1];
}

/**
 * Avalia um indivíduo: uma volta com cada sorteio de ruído; a aptidão e as
 * métricas são as do pior sorteio.
 */
export function avaliar(
  config: ConfigAG, pista: Pista, robo: ParametrosRobo, controle: ParametrosControle, g: Genes,
): Avaliacao {
  // t_ref usa sempre a velocidade base escolhida pelo usuário: com a velocidade
  // evoluindo, um robô mais rápido tem t/t_ref menor que 1.
  const tRef = tempoReferencia(pista, controle);
  const n = Math.max(1, Math.round(config.sementesAvaliacao ?? 1));
  let pior: { r: ResultadoVolta; f: number; k: number } | null = null;
  let completas = 0;
  for (let k = 0; k < n; k++) {
    const r = umaVolta(criarSimulacaoAvaliacao(config, pista, robo, controle, g, k));
    if (r.completa) completas++;
    const f = aptidaoDe(r, tRef, config);
    if (!pior || f > pior.f) pior = { r, f, k };
  }
  const { r, f, k } = pior as { r: ResultadoVolta; f: number; k: number };
  return {
    genes: { ...g },
    aptidao: f,
    tempo: r.tempo,
    erroRMS: r.erroRMS,
    saidas: r.saidas,
    completa: r.completa,
    progresso: r.progresso,
    motivo: r.motivo,
    completasAvaliacao: completas,
    sementesAvaliacao: n,
    sementePior: k,
  };
}

/**
 * Teste de robustez: quantas voltas o robô completa com sorteios de ruído novos,
 * independentes dos usados no treino.
 */
export function testarRobustez(
  config: Pick<ConfigAG, 'semente' | 'fatorTempoLimite'>, pista: Pista, robo: ParametrosRobo, controle: ParametrosControle, g: Genes, total = 20,
): Robustez {
  const c = controleDoIndividuo(controle, g);
  let completas = 0;
  for (let i = 0; i < total; i++) {
    const sim = new Simulacao(pista, robo, c, {
      semente: derivarSemente(config.semente, 104729, i),
      tempoLimite: config.fatorTempoLimite * tempoReferencia(pista, c),
      aoFimDaVolta: 'parar',
    });
    if (umaVolta(sim).completa) completas++;
  }
  return { completas, total };
}

export class AlgoritmoGenetico {
  readonly config: ConfigAG;
  private readonly pista: Pista;
  private readonly robo: ParametrosRobo;
  private readonly controle: ParametrosControle;
  private readonly rng: Aleatorio;
  private populacao: Avaliacao[] = [];
  geracao = -1;
  avaliados = 0;
  private melhorAptidao = Infinity;
  private semMelhora = 0;
  readonly historico: ResultadoGeracao[] = [];
  /** Chamado após cada avaliação, com o total de indivíduos avaliados. */
  aoAvaliar: ((n: number) => void) | null = null;

  constructor(config: Partial<ConfigAG>, pista: Pista, robo: ParametrosRobo, controle: ParametrosControle) {
    this.config = { ...CONFIG_AG_PADRAO, ...config };
    this.config.elites = Math.min(this.config.elites, this.config.populacao - 1);
    this.pista = pista;
    this.robo = robo;
    this.controle = controle;
    this.rng = new Aleatorio(this.config.semente);
  }

  get terminou(): boolean {
    return (
      this.geracao >= this.config.geracoes ||
      (this.geracao >= 0 && this.semMelhora >= this.config.paciencia)
    );
  }

  private get ativos(): Gene[] {
    return genesAtivos(this.config);
  }

  private faixa(k: Gene): [number, number] {
    return (this.config.faixas as Record<Gene, [number, number]>)[k];
  }

  private limitar(g: Genes): Genes {
    const r = {} as Genes;
    for (const k of this.ativos) {
      const [a, b] = this.faixa(k);
      r[k] = Math.min(b, Math.max(a, g[k] ?? (a + b) / 2));
    }
    return r;
  }

  private aleatorio(): Genes {
    const r = {} as Genes;
    for (const k of this.ativos) {
      const [a, b] = this.faixa(k);
      r[k] = this.rng.entre(a, b);
    }
    return r;
  }

  private variar(g: Genes, fracao: number): Genes {
    const r = {} as Genes;
    for (const k of this.ativos) {
      const [a, b] = this.faixa(k);
      r[k] = (g[k] ?? (a + b) / 2) + this.rng.gaussiana() * fracao * (b - a);
    }
    return this.limitar(r);
  }

  private avaliarGenes(g: Genes): Avaliacao {
    const a = avaliar(this.config, this.pista, this.robo, this.controle, g);
    this.avaliados++;
    this.aoAvaliar?.(this.avaliados);
    return a;
  }

  /** População inicial: aleatória ou semeada com ganhos de referência e variações deles. */
  private inicial(): Genes[] {
    const n = this.config.populacao;
    const lista: Genes[] = [];
    const sementes = this.config.sementesIniciais.map((g) => this.limitar(g));
    if (sementes.length > 0) {
      for (const s of sementes) if (lista.length < n) lista.push(s);
      // Metade da população vem das sementes com variações; o resto é aleatório.
      let k = 0;
      while (lista.length < Math.ceil(n / 2)) lista.push(this.variar(sementes[k++ % sementes.length], 0.1));
    }
    while (lista.length < n) lista.push(this.aleatorio());
    return lista;
  }

  private torneio(): Avaliacao {
    let melhor: Avaliacao | null = null;
    for (let k = 0; k < 3; k++) {
      const c = this.populacao[this.rng.inteiro(this.populacao.length)];
      if (!melhor || c.aptidao < melhor.aptidao) melhor = c;
    }
    return melhor as Avaliacao;
  }

  private cruzar(a: Genes, b: Genes): Genes {
    const r = {} as Genes;
    for (const k of this.ativos) {
      const alfa = this.rng.uniforme();
      r[k] = alfa * (a[k] as number) + (1 - alfa) * (b[k] as number);
    }
    return r;
  }

  private mutar(g: Genes): Genes {
    const r = { ...g };
    for (const k of this.ativos) {
      if (this.rng.uniforme() < this.config.taxaMutacao) {
        const [a, b] = this.faixa(k);
        r[k] = (r[k] as number) + this.rng.gaussiana() * this.config.desvioMutacao * (b - a);
      }
    }
    return this.limitar(r);
  }

  /** Avança uma geração (a primeira chamada avalia a população inicial). */
  passo(): ResultadoGeracao | null {
    if (this.terminou) return null;
    let genes: Genes[];
    let herdados: Avaliacao[] = [];
    if (this.geracao < 0) {
      genes = this.inicial();
    } else {
      // Elitismo: os melhores passam sem reavaliação (a aptidão é determinística).
      herdados = this.populacao.slice(0, this.config.elites);
      genes = [];
      while (herdados.length + genes.length < this.config.populacao) {
        genes.push(this.mutar(this.cruzar(this.torneio().genes, this.torneio().genes)));
      }
    }
    const novos = genes.map((g) => this.avaliarGenes(g));
    this.populacao = [...herdados, ...novos].sort((a, b) => a.aptidao - b.aptidao);
    this.geracao++;

    const melhor = this.populacao[0];
    if (melhor.aptidao < this.melhorAptidao - 1e-12) {
      this.melhorAptidao = melhor.aptidao;
      this.semMelhora = 0;
    } else {
      this.semMelhora++;
    }
    const completas = this.populacao.filter((p) => p.completa);
    const r: ResultadoGeracao = {
      geracao: this.geracao,
      avaliados: this.avaliados,
      melhor,
      mediaCompletas: completas.length ? completas.reduce((s, p) => s + p.aptidao, 0) / completas.length : NaN,
      mediaGeral: this.populacao.reduce((s, p) => s + p.aptidao, 0) / this.populacao.length,
      completas: completas.length,
      populacao: this.populacao.map((p) => ({ ...p, genes: { ...p.genes } })),
      geracoesSemMelhora: this.semMelhora,
    };
    this.historico.push(r);
    return r;
  }

  /** Executa até o fim e retorna o histórico de gerações. */
  executar(aoGeracao?: (r: ResultadoGeracao) => void): ResultadoGeracao[] {
    let r = this.passo();
    while (r) {
      aoGeracao?.(r);
      r = this.passo();
    }
    return this.historico;
  }
}

/** Linhas de CSV com o resumo de cada geração. */
export function linhasGeracoes(hist: ResultadoGeracao[]): Record<string, unknown>[] {
  return hist.map((r) => ({
    geracao: r.geracao,
    avaliados: r.avaliados,
    melhor_aptidao: r.melhor.aptidao,
    media_aptidao_completas: r.mediaCompletas,
    media_aptidao_geral: r.mediaGeral,
    voltas_completas: r.completas,
    melhor_kp: r.melhor.genes.kp,
    melhor_ki: r.melhor.genes.ki,
    melhor_kd: r.melhor.genes.kd,
    melhor_v: r.melhor.genes.v ?? '',
    melhor_tempo_s: r.melhor.tempo,
    melhor_erro_rms: r.melhor.erroRMS,
    melhor_progresso: r.melhor.progresso,
    melhor_completas_avaliacao: r.melhor.completasAvaliacao,
    melhor_motivo: r.melhor.motivo,
  }));
}

/** Linhas de CSV com todos os indivíduos de todas as gerações. */
export function linhasIndividuos(hist: ResultadoGeracao[]): Record<string, unknown>[] {
  const linhas: Record<string, unknown>[] = [];
  for (const r of hist) {
    r.populacao.forEach((p, i) =>
      linhas.push({
        geracao: r.geracao, posicao: i + 1, kp: p.genes.kp, ki: p.genes.ki, kd: p.genes.kd, v: p.genes.v ?? '',
        aptidao: p.aptidao, tempo_s: p.tempo, erro_rms: p.erroRMS, progresso: p.progresso, motivo: p.motivo, completa: p.completa,
        completas_avaliacao: p.completasAvaliacao, sorteios: p.sementesAvaliacao,
      }),
    );
  }
  return linhas;
}

/**
 * Fronteira de Pareto entre tempo de volta e erro RMS (ambos a minimizar), só com
 * voltas completas: os indivíduos que nenhum outro supera nos dois critérios ao mesmo
 * tempo. Retorna em ordem crescente de tempo.
 */
export function fronteiraPareto<T extends { tempo: number; erroRMS: number; completa: boolean }>(pontos: T[]): T[] {
  const ordenados = pontos
    .filter((p) => p.completa && Number.isFinite(p.tempo))
    .sort((a, b) => a.tempo - b.tempo || a.erroRMS - b.erroRMS);
  const fronteira: T[] = [];
  let melhorErro = Infinity;
  for (const p of ordenados) {
    if (p.erroRMS < melhorErro - 1e-12) {
      fronteira.push(p);
      melhorErro = p.erroRMS;
    }
  }
  return fronteira;
}
