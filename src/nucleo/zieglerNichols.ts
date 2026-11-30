/**
 * Segundo método de Ziegler-Nichols (ganho crítico).
 * Na pista de sintonia, com Ki = Kd = 0, o ganho proporcional é elevado até a
 * oscilação sustentada. Ku é esse ganho e Pu o período da oscilação, medido
 * pelos cruzamentos de zero do erro.
 */
import type { ParametrosControle, ParametrosRobo } from './parametros';
import type { Pista } from './pista';
import { Simulacao } from './simulacao';

export type Classificacao = 'sem oscilação' | 'amortece' | 'sustentada' | 'cresce';

export interface AnaliseOscilacao {
  /** Razão de amplitude por ciclo completo (1 = oscilação sustentada). */
  razao: number;
  /** Período médio medido pelos cruzamentos de zero (s); NaN se não houver. */
  periodo: number;
  /** Amplitude máxima do erro na janela analisada. */
  amplitude: number;
  classificacao: Classificacao;
  /** Instantes dos cruzamentos de zero usados na medição. */
  cruzamentos: number[];
  /** Picos (instante e valor) entre cruzamentos. */
  picos: { t: number; e: number }[];
}

export interface OpcoesAnalise {
  /** Descarta o início do ensaio (s). */
  inicio: number;
  /** Tolerância na razão por ciclo para considerar a oscilação sustentada. */
  tolerancia: number;
  /** Picos menores que isto são tratados como ruído. */
  amplitudeMinima: number;
}

export const ANALISE_PADRAO: OpcoesAnalise = { inicio: 0.3, tolerancia: 0.05, amplitudeMinima: 0.06 };

/** Analisa a série e(t): picos entre cruzamentos de zero, razão de amplitude e período. */
export function analisarOscilacao(
  t: ArrayLike<number>,
  e: ArrayLike<number>,
  opcoes: Partial<OpcoesAnalise> = {},
  saiu = false,
): AnaliseOscilacao {
  const o = { ...ANALISE_PADRAO, ...opcoes };
  const banda = o.amplitudeMinima / 3;
  const cruzamentos: number[] = [];
  const picos: { t: number; e: number }[] = [];
  let sinal = 0;
  let pico = { t: 0, e: 0 };
  let amplitude = 0;
  for (let k = 0; k < t.length; k++) {
    if (t[k] < o.inicio) continue;
    const v = e[k];
    amplitude = Math.max(amplitude, Math.abs(v));
    // Histerese para que o ruído não gere cruzamentos falsos.
    const novoSinal = v > banda ? 1 : v < -banda ? -1 : sinal;
    if (sinal !== 0 && novoSinal !== sinal) {
      // Interpolação linear do instante do cruzamento.
      const k0 = Math.max(0, k - 1);
      const v0 = e[k0];
      const tc = v0 !== v ? t[k0] + ((t[k] - t[k0]) * v0) / (v0 - v) : t[k];
      cruzamentos.push(tc);
      picos.push(pico);
      pico = { t: t[k], e: v };
    }
    if (Math.abs(v) > Math.abs(pico.e)) pico = { t: t[k], e: v };
    sinal = novoSinal;
  }

  // Picos completos ficam entre dois cruzamentos. Usa a sequência inicial de
  // picos acima do limiar: abaixo dele, o ruído sustenta uma oscilação pequena
  // que não diz nada sobre a estabilidade.
  const uteis: { t: number; e: number }[] = [];
  for (const p of picos.slice(1)) {
    if (Math.abs(p.e) < o.amplitudeMinima) break;
    uteis.push(p);
  }
  let periodo = NaN;
  const usados = cruzamentos.filter((c) => uteis.length > 0 && c <= uteis[uteis.length - 1].t + 1e-9);
  const base = usados.length >= 3 ? usados : cruzamentos;
  if (base.length >= 3) {
    const n = base.length - 1;
    periodo = (2 * (base[n] - base[0])) / n;
  }

  const explosiva = saiu || amplitude > 0.95;
  let razao = 0;
  let classificacao: Classificacao;
  if (uteis.length < 4) {
    classificacao = explosiva ? 'cresce' : uteis.length >= 2 ? 'amortece' : 'sem oscilação';
    razao = explosiva ? Infinity : uteis.length >= 2 ? (Math.abs(uteis[uteis.length - 1].e) / Math.abs(uteis[0].e)) ** (2 / (uteis.length - 1)) : 0;
  } else {
    // Regressão linear de ln|A| pelo índice do meio ciclo.
    const n = uteis.length;
    let sx = 0;
    let sy = 0;
    let sxx = 0;
    let sxy = 0;
    for (let k = 0; k < n; k++) {
      const y = Math.log(Math.abs(uteis[k].e));
      sx += k;
      sy += y;
      sxx += k * k;
      sxy += k * y;
    }
    const inclinacao = (n * sxy - sx * sy) / (n * sxx - sx * sx);
    razao = Math.exp(2 * inclinacao);
    if (explosiva || razao > 1 + o.tolerancia) classificacao = 'cresce';
    else if (razao < 1 - o.tolerancia) classificacao = 'amortece';
    else classificacao = 'sustentada';
  }
  return { razao, periodo, amplitude, classificacao, cruzamentos, picos: uteis };
}

export interface Ensaio extends AnaliseOscilacao {
  kp: number;
  saiu: boolean;
  t: number[];
  e: number[];
}

/** Duração padrão de cada ensaio na pista de sintonia (s). */
export const DURACAO_ENSAIO = 3;

/**
 * Cria a simulação de um ensaio só P (Ki = Kd = 0) na pista de sintonia.
 * A interface usa a mesma função para animar o ensaio, o que garante que o
 * resultado na tela seja igual ao da execução sem interface.
 */
export function criarSimulacaoEnsaio(
  pistaSintonia: Pista,
  robo: ParametrosRobo,
  controle: ParametrosControle,
  kp: number,
  semente: number,
  duracao = DURACAO_ENSAIO,
): Simulacao {
  return new Simulacao(
    pistaSintonia,
    robo,
    { ...controle, kp, ki: 0, kd: 0 },
    { semente, aoFimDaVolta: 'parar', tempoLimite: duracao, registrarSerie: false },
  );
}

/** Monta o ensaio a partir da série registrada. */
export function concluirEnsaio(kp: number, saiu: boolean, t: number[], e: number[], analise: Partial<OpcoesAnalise> = {}): Ensaio {
  return { kp, saiu, t, e, ...analisarOscilacao(t, e, analise, saiu) };
}

/** Executa um ensaio só P na pista de sintonia e analisa a oscilação. */
export function executarEnsaio(
  pistaSintonia: Pista,
  robo: ParametrosRobo,
  controle: ParametrosControle,
  kp: number,
  semente: number,
  analise: Partial<OpcoesAnalise> = {},
  duracao = DURACAO_ENSAIO,
): Ensaio {
  const sim = criarSimulacaoEnsaio(pistaSintonia, robo, controle, kp, semente, duracao);
  const t: number[] = [];
  const e: number[] = [];
  sim.aoAmostrar = (s) => {
    t.push(s.telemetria.t);
    e.push(s.telemetria.e);
  };
  sim.executarAteFim(60);
  return concluirEnsaio(kp, sim.saidasTotais > 0, t, e, analise);
}

export interface ConfigBusca {
  kpInicial: number;
  /** Multiplicador de Kp entre ensaios na fase de subida. */
  fator: number;
  kpMaximo: number;
  /** Precisão relativa do intervalo final [amortece, não amortece]. */
  precisao: number;
  /** Número máximo de ensaios de refinamento por bissecção. */
  refinamentos: number;
  /** Menor Kp ensaiado ao descer, quando o primeiro ensaio já não amortece. */
  kpMinimo: number;
  /** Limite total de ensaios, para a busca nunca ficar sem fim. */
  maxEnsaios: number;
  /** Duração máxima de um ensaio quando ela cresce para caber mais ciclos (s). */
  duracaoMaxima: number;
  semente: number;
  /** Duração de cada ensaio (s). */
  duracao: number;
  analise: Partial<OpcoesAnalise>;
}

export const BUSCA_PADRAO: ConfigBusca = {
  kpInicial: 0.1,
  fator: 1.25,
  kpMaximo: 200,
  precisao: 0.02,
  refinamentos: 12,
  kpMinimo: 0.03,
  maxEnsaios: 45,
  duracaoMaxima: 12,
  semente: 7,
  duracao: DURACAO_ENSAIO,
  analise: {},
};

export interface ResultadoZN {
  encontrado: boolean;
  ku: number;
  pu: number;
  tentativas: Ensaio[];
  motivo: string;
}

/**
 * Lógica da busca automática. Kp sobe em passos multiplicativos enquanto a
 * oscilação amortece; quando um ensaio deixa de amortecer (sustentada ou
 * crescente), o intervalo é refinado por bissecção. Ku é o menor ganho
 * ensaiado que não amortece. A interface usa esta classe para animar cada
 * ensaio, e os testes e experimentos a usam sem tela.
 */
export class BuscaGanhoCritico {
  readonly config: ConfigBusca;
  readonly tentativas: Ensaio[] = [];
  private baixo = 0;
  private alto: Ensaio | null = null;
  private refinos = 0;
  resultado: ResultadoZN | null = null;
  /** Ensaio escolhido como ganho crítico. */
  melhorEnsaio: Ensaio | null = null;
  /**
   * Duração do próximo ensaio (s). Cresce quando a oscilação é lenta, para que
   * cada ensaio mostre pelo menos 6 ciclos e a classificação seja confiável.
   */
  duracaoProximo: number;
  private repetirKp: number | null = null;

  constructor(config: Partial<ConfigBusca> = {}) {
    this.config = { ...BUSCA_PADRAO, ...config };
    this.duracaoProximo = this.config.duracao;
  }

  /** Fase atual, para exibição. */
  get fase(): 'subida' | 'refinamento' | 'concluída' {
    if (this.resultado) return 'concluída';
    return this.alto ? 'refinamento' : 'subida';
  }

  proximoKp(): number | null {
    if (this.resultado) return null;
    if (this.repetirKp !== null) return this.repetirKp;
    if (this.tentativas.length === 0) return this.config.kpInicial;
    if (!this.alto) return this.baixo * this.config.fator;
    // Ainda sem ensaio que amorteça: desce Kp a partir do menor que não amorteceu.
    if (this.baixo === 0) return this.alto.kp / this.config.fator;
    return Math.sqrt(this.baixo * this.alto.kp);
  }

  registrar(ensaio: Ensaio): void {
    // Oscilação lenta demais para a duração do ensaio: repete o mesmo Kp com mais tempo.
    const duracaoEnsaio = ensaio.t.length ? ensaio.t[ensaio.t.length - 1] : 0;
    const poucosCiclos = Number.isFinite(ensaio.periodo) && ensaio.periodo * 6 > duracaoEnsaio;
    if (this.repetirKp === null && poucosCiclos && this.duracaoProximo < this.config.duracaoMaxima - 1e-9) {
      this.duracaoProximo = Math.min(this.config.duracaoMaxima, Math.ceil(ensaio.periodo * 7));
      this.repetirKp = ensaio.kp;
      return;
    }
    this.repetirKp = null;
    this.tentativas.push(ensaio);
    if (this.alto) this.refinos++;
    const naoAmortece = ensaio.classificacao === 'sustentada' || ensaio.classificacao === 'cresce';
    if (this.tentativas.length >= this.config.maxEnsaios) {
      this.finalizar(false, NaN, NaN, `A busca parou depois de ${this.config.maxEnsaios} ensaios sem chegar a um resultado.`);
      return;
    }
    if (naoAmortece) {
      if (this.baixo === 0 && ensaio.kp / this.config.fator < this.config.kpMinimo) {
        this.finalizar(false, NaN, NaN, 'Mesmo com Kp muito pequeno a oscilação não diminui: não há ganho crítico (o robô é instável com só o termo P).');
        return;
      }
      if (!this.alto || ensaio.kp < this.alto.kp) this.alto = ensaio;
    } else {
      this.baixo = Math.max(this.baixo, ensaio.kp);
    }

    if (this.alto && this.baixo > 0) {
      const estreito = this.alto.kp / Math.max(this.baixo, 1e-12) <= 1 + this.config.precisao;
      if (estreito || this.refinos >= this.config.refinamentos) {
        // Melhor ensaio: o de razão por ciclo mais perto de 1 (oscilação mais próxima de
        // sustentada), entre os ensaios até o menor ganho que deixou de amortecer.
        // Ganhos acima dele podem cair num ciclo-limite e não representam o ganho crítico.
        const limite = this.alto.kp;
        const candidatos = this.tentativas.filter(
          (t) => t.kp <= limite + 1e-12 && Number.isFinite(t.razao) && t.razao > 0 && Number.isFinite(t.periodo) && t.picos.length >= 3,
        );
        const melhor = candidatos.reduce<Ensaio | null>(
          (m, t) => (!m || Math.abs(Math.log(t.razao)) < Math.abs(Math.log(m.razao)) ? t : m),
          null,
        ) ?? this.alto;
        this.melhorEnsaio = melhor;
        this.finalizar(
          true,
          melhor.kp,
          melhor.periodo,
          `Ku vem do ensaio cuja oscilação ficou mais perto de sustentada (amplitude ${Math.round(melhor.razao * 100)}% a cada ciclo).`,
        );
      }
    } else if (this.baixo * this.config.fator > this.config.kpMaximo) {
      this.finalizar(false, NaN, NaN, 'A oscilação continuou amortecendo até o ganho máximo da busca.');
    }
  }

  private finalizar(encontrado: boolean, ku: number, pu: number, motivo: string): void {
    this.resultado = { encontrado, ku, pu, tentativas: this.tentativas, motivo };
  }
}

/** Busca automática completa, sem interface. */
export function buscarGanhoCritico(
  pistaSintonia: Pista,
  robo: ParametrosRobo,
  controle: ParametrosControle,
  config: Partial<ConfigBusca> = {},
): ResultadoZN {
  const busca = new BuscaGanhoCritico(config);
  let kp = busca.proximoKp();
  while (kp !== null) {
    busca.registrar(executarEnsaio(pistaSintonia, robo, controle, kp, busca.config.semente, busca.config.analise, busca.duracaoProximo));
    kp = busca.proximoKp();
  }
  return busca.resultado as ResultadoZN;
}

export interface LinhaTabelaZN {
  tipo: 'P' | 'PI' | 'PID';
  kp: number;
  ti: number;
  td: number;
  ki: number;
  kd: number;
}

/** Tabela do segundo método de Ziegler-Nichols, com Ki = Kp / Ti e Kd = Kp Td. */
export function tabelaZN(ku: number, pu: number): LinhaTabelaZN[] {
  const linha = (tipo: LinhaTabelaZN['tipo'], kp: number, ti: number, td: number): LinhaTabelaZN => ({
    tipo, kp, ti, td, ki: Number.isFinite(ti) ? kp / ti : 0, kd: kp * td,
  });
  return [
    linha('P', 0.5 * ku, Infinity, 0),
    linha('PI', 0.45 * ku, pu / 1.2, 0),
    linha('PID', 0.6 * ku, 0.5 * pu, 0.125 * pu),
  ];
}
