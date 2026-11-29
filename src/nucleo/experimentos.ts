/**
 * Modo experimento: E1 a E4, sem interface e com sementes fixas.
 * Usado pelo painel Experimentos (em Web Worker) e pelo script `npm run experimentos`.
 * Nenhum número de resultado está embutido: tudo é calculado na execução.
 */
import { derivarSemente } from './aleatorio';
import { AlgoritmoGenetico, CONFIG_AG_PADRAO, faixasDeReferencia, type ConfigAG, type Genes, type ResultadoGeracao } from './genetico';
import { condicaoRouth, ganhoCriticoLinear } from './linear';
import { PADRAO_CONTROLE, PADRAO_ROBO, ganhoLinearDeKp, type ParametrosControle, type ParametrosRobo } from './parametros';
import { Pista, type DefinicaoPista } from './pista';
import { SINTONIA_MANUAL } from './referencia';
import { simularVolta } from './simulacao';
import { VERSAO } from './versao';
import { buscarGanhoCritico, executarEnsaio, tabelaZN } from './zieglerNichols';

export type IdExperimento = 'E1' | 'E2' | 'E3' | 'E4';

export interface ConfigExperimentos {
  /** Sementes do ruído dos sensores usadas para repetir cada avaliação. */
  sementesRuido: number[];
  /** Sementes das execuções do AG em E2 e E3. */
  sementesAG: number[];
  /** Configuração do AG (a faixa de busca vem do Ziegler-Nichols). */
  ag: Partial<ConfigAG>;
  velocidadeBase: number;
  /** Semente dos ensaios de Ziegler-Nichols. */
  sementeZN: number;
  /** Valores de T (s) e d varridos em E4. */
  periodosE4: number[];
  atrasosE4: number[];
  /** Valores de L (m) e tau_m (s) varridos na verificação de Routh em E4. */
  distanciasE4: number[];
  tausE4: number[];
}

export const CONFIG_EXPERIMENTOS_PADRAO: ConfigExperimentos = {
  sementesRuido: [101, 102, 103, 104, 105],
  sementesAG: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  ag: { populacao: 20, geracoes: 30, paciencia: 8, taxaMutacao: 0.2, elites: 2 },
  velocidadeBase: 1.0,
  sementeZN: 7,
  periodosE4: [0.001, 0.002, 0.005, 0.01, 0.02],
  atrasosE4: [0, 1, 2, 3],
  distanciasE4: [0.03, 0.04, 0.05, 0.06, 0.08, 0.1, 0.15, 0.2],
  tausE4: [0.02, 0.05, 0.1, 0.15],
};

export interface Tabela {
  nome: string;
  descricao: string;
  linhas: Record<string, unknown>[];
}

export interface SaidaExperimento {
  id: IdExperimento;
  titulo: string;
  tabelas: Tabela[];
}

export interface PistasExperimento {
  facil: DefinicaoPista;
  media: DefinicaoPista;
  dificil: DefinicaoPista;
  sintonia: DefinicaoPista;
}

export interface ResultadoExperimentos {
  metadados: Record<string, unknown>;
  saidas: SaidaExperimento[];
}

function media(v: number[]): number {
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : NaN;
}

/** Desvio padrão amostral (n - 1). */
function desvio(v: number[]): number {
  if (v.length < 2) return v.length === 1 ? 0 : NaN;
  const m = media(v);
  return Math.sqrt(v.reduce((s, x) => s + (x - m) ** 2, 0) / (v.length - 1));
}

type Progresso = (msg: string) => void;

class Executor {
  readonly cfg: ConfigExperimentos;
  readonly pistas: Record<keyof PistasExperimento, Pista>;
  readonly robo: ParametrosRobo = { ...PADRAO_ROBO };
  readonly controle: ParametrosControle;
  readonly progresso: Progresso;
  private zn: { ku: number; pu: number; encontrado: boolean } | null = null;
  private ag: { execucoes: { semente: number; historico: ResultadoGeracao[]; melhor: Genes }[] } | null = null;

  constructor(defs: PistasExperimento, cfg: ConfigExperimentos, progresso: Progresso) {
    this.cfg = cfg;
    this.progresso = progresso;
    this.pistas = {
      facil: new Pista(defs.facil),
      media: new Pista(defs.media),
      dificil: new Pista(defs.dificil),
      sintonia: new Pista(defs.sintonia),
    };
    this.controle = { ...PADRAO_CONTROLE, velocidadeBase: cfg.velocidadeBase };
  }

  /** Ziegler-Nichols automático na pista de sintonia (feito uma vez e reaproveitado). */
  obterZN() {
    if (!this.zn) {
      this.progresso('Ziegler-Nichols: busca do ganho crítico na pista de sintonia');
      const r = buscarGanhoCritico(this.pistas.sintonia, this.robo, this.controle, { semente: this.cfg.sementeZN });
      this.zn = { ku: r.ku, pu: r.pu, encontrado: r.encontrado };
    }
    return this.zn;
  }

  ganhosZN() {
    const z = this.obterZN();
    if (!z.encontrado) throw new Error('Ziegler-Nichols não encontrou ganho crítico com os parâmetros atuais.');
    const [p, , pid] = tabelaZN(z.ku, z.pu);
    return {
      P: { kp: p.kp, ki: 0, kd: 0 },
      PD: { kp: pid.kp, ki: 0, kd: pid.kd },
      PID: { kp: pid.kp, ki: pid.ki, kd: pid.kd },
    };
  }

  configAG(semente: number): Partial<ConfigAG> {
    return { ...CONFIG_AG_PADRAO, ...this.cfg.ag, semente, faixas: faixasDeReferencia(this.ganhosZN().PID), sementesIniciais: [] };
  }

  /** Executa o AG na pista média para cada semente (feito uma vez e reaproveitado em E2 e E3). */
  obterAG() {
    if (!this.ag) {
      const execucoes = this.cfg.sementesAG.map((s, i) => {
        this.progresso(`AG: execução ${i + 1} de ${this.cfg.sementesAG.length} (semente ${s})`);
        const ag = new AlgoritmoGenetico(this.configAG(s), this.pistas.media, this.robo, this.controle);
        const historico = ag.executar();
        return { semente: s, historico, melhor: historico[historico.length - 1].melhor.genes };
      });
      this.ag = { execucoes };
    }
    return this.ag;
  }

  /** Avalia ganhos numa pista para cada semente de ruído. */
  avaliar(pista: Pista, g: Genes) {
    return this.cfg.sementesRuido.map((semente) => {
      const { resultado } = simularVolta(pista, this.robo, { ...this.controle, ...g }, {
        semente,
        tempoLimite: 3 * (pista.comprimento / this.controle.velocidadeBase),
        reposicionarAoSair: true,
        maxSaidas: 5,
      });
      return resultado;
    });
  }

  /** Resumo (média e desvio) de várias avaliações. */
  resumo(rs: ReturnType<Executor['avaliar']>) {
    const completas = rs.filter((r) => r.completa);
    return {
      avaliacoes: rs.length,
      voltas_completas: completas.length,
      tempo_medio_s: media(completas.map((r) => r.tempo)),
      tempo_desvio_s: desvio(completas.map((r) => r.tempo)),
      erro_rms_medio: media(rs.map((r) => r.erroRMS)),
      erro_rms_desvio: desvio(rs.map((r) => r.erroRMS)),
      saidas_media: media(rs.map((r) => r.saidas)),
      saidas_desvio: desvio(rs.map((r) => r.saidas)),
    };
  }

  e1(): SaidaExperimento {
    const zn = this.ganhosZN();
    const linhas: Record<string, unknown>[] = [];
    for (const [origem, conjunto] of [['Ziegler-Nichols', zn], ['manual de referência', SINTONIA_MANUAL]] as const) {
      for (const tipo of ['P', 'PD', 'PID'] as const) {
        this.progresso(`E1: ${tipo} ${origem}`);
        const g = conjunto[tipo];
        linhas.push({ controlador: tipo, origem, kp: g.kp, ki: g.ki, kd: g.kd, ...this.resumo(this.avaliar(this.pistas.media, g)) });
      }
    }
    return {
      id: 'E1',
      titulo: 'E1: P, PD e PID na pista média',
      tabelas: [{ nome: 'E1_controladores', descricao: 'Média e desvio padrão sobre as sementes de ruído. PD de Ziegler-Nichols: linha PID da tabela com Ki = 0.', linhas }],
    };
  }

  e2(): SaidaExperimento {
    const zn = this.ganhosZN();
    const ag = this.obterAG();
    const media_ = this.pistas.media;
    this.progresso('E2: avaliando os métodos na pista média');
    const linhasMetodo: Record<string, unknown>[] = [
      { metodo: 'manual de referência (PID)', execucoes: 1, ...SINTONIA_MANUAL.PID, ...this.resumo(this.avaliar(media_, SINTONIA_MANUAL.PID)) },
      { metodo: 'Ziegler-Nichols (PID)', execucoes: 1, ...zn.PID, ...this.resumo(this.avaliar(media_, zn.PID)) },
    ];
    // AG: cada execução contribui com o melhor indivíduo, avaliado nas sementes de ruído.
    const porExecucao = ag.execucoes.map((e) => {
      const rs = this.avaliar(media_, e.melhor);
      const ultimo = e.historico[e.historico.length - 1];
      return {
        semente_ag: e.semente, kp: e.melhor.kp, ki: e.melhor.ki, kd: e.melhor.kd,
        aptidao_final: ultimo.melhor.aptidao, geracoes: ultimo.geracao, avaliados: ultimo.avaliados,
        ...this.resumo(rs),
      };
    });
    const num = (k: string) => porExecucao.map((p) => (p as Record<string, number>)[k]);
    linhasMetodo.push({
      metodo: 'algoritmo genético (melhor de cada execução)',
      execucoes: porExecucao.length,
      kp: media(num('kp')), ki: media(num('ki')), kd: media(num('kd')),
      avaliacoes: porExecucao.length * this.cfg.sementesRuido.length,
      voltas_completas: porExecucao.reduce((s, p) => s + p.voltas_completas, 0),
      tempo_medio_s: media(num('tempo_medio_s')),
      tempo_desvio_s: desvio(num('tempo_medio_s')),
      erro_rms_medio: media(num('erro_rms_medio')),
      erro_rms_desvio: desvio(num('erro_rms_medio')),
      saidas_media: media(num('saidas_media')),
      saidas_desvio: desvio(num('saidas_media')),
    });

    // Curva de convergência: cada execução e a média entre execuções.
    const conv: Record<string, unknown>[] = [];
    const maxG = Math.max(...ag.execucoes.map((e) => e.historico.length));
    for (const e of ag.execucoes) {
      for (const r of e.historico) conv.push({ semente_ag: e.semente, geracao: r.geracao, melhor_aptidao: r.melhor.aptidao, media_aptidao_completas: r.mediaCompletas, voltas_completas: r.completas });
    }
    const convMedia: Record<string, unknown>[] = [];
    for (let g = 0; g < maxG; g++) {
      // Execuções que pararam antes (paciência) mantêm o último valor.
      const melhores = ag.execucoes.map((e) => e.historico[Math.min(g, e.historico.length - 1)].melhor.aptidao);
      convMedia.push({ geracao: g, melhor_aptidao_media: media(melhores), melhor_aptidao_desvio: desvio(melhores), execucoes: melhores.length });
    }
    return {
      id: 'E2',
      titulo: 'E2: manual, Ziegler-Nichols e algoritmo genético na pista média',
      tabelas: [
        { nome: 'E2_metodos', descricao: 'Para o AG, média e desvio padrão entre execuções do desempenho médio do melhor indivíduo.', linhas: linhasMetodo },
        { nome: 'E2_ag_execucoes', descricao: 'Melhor indivíduo de cada execução do AG.', linhas: porExecucao },
        { nome: 'E2_convergencia', descricao: 'Aptidão por geração em cada execução.', linhas: conv },
        { nome: 'E2_convergencia_media', descricao: 'Média e desvio da melhor aptidão entre execuções.', linhas: convMedia },
      ],
    };
  }

  e3(): SaidaExperimento {
    const zn = this.ganhosZN();
    const ag = this.obterAG();
    const linhas: Record<string, unknown>[] = [];
    const metodos: [string, Genes[]][] = [
      ['manual de referência (PID)', [SINTONIA_MANUAL.PID]],
      ['Ziegler-Nichols (PID)', [zn.PID]],
      ['algoritmo genético', ag.execucoes.map((e) => e.melhor)],
    ];
    for (const id of ['media', 'facil', 'dificil'] as const) {
      for (const [metodo, lista] of metodos) {
        this.progresso(`E3: ${metodo} na pista ${id}`);
        const rs = lista.flatMap((g) => this.avaliar(this.pistas[id], g));
        linhas.push({ pista: id, metodo, conjuntos_de_ganhos: lista.length, ...this.resumo(rs) });
      }
    }
    return {
      id: 'E3',
      titulo: 'E3: generalização dos ganhos obtidos na pista média',
      tabelas: [{ nome: 'E3_generalizacao', descricao: 'Ganhos sintonizados na pista média aplicados sem alteração. Média e desvio sobre todas as avaliações.', linhas }],
    };
  }

  e4(): SaidaExperimento {
    const L = this.robo.distanciaSensores;
    const tau = this.robo.tauMotor;
    const v = this.controle.velocidadeBase;
    const linhasKu: Record<string, unknown>[] = [];
    for (const T of this.cfg.periodosE4) {
      for (const d of this.cfg.atrasosE4) {
        this.progresso(`E4: Ku com T = ${T * 1000} ms e d = ${d}`);
        const kLinear = ganhoCriticoLinear({ L, tau, v, T, d });
        const r = buscarGanhoCritico(this.pistas.sintonia, this.robo, { ...this.controle, periodo: T, atraso: d }, { semente: this.cfg.sementeZN });
        linhasKu.push({
          T_ms: T * 1000, d,
          K_critico_linear: kLinear === null ? NaN : kLinear,
          Ku_simulado_kp: r.encontrado ? r.ku : NaN,
          K_critico_simulado: r.encontrado ? ganhoLinearDeKp(r.ku, this.robo) : NaN,
          Pu_simulado_s: r.encontrado ? r.pu : NaN,
          ensaios: r.tentativas.length,
        });
      }
    }
    const linhasRouth: Record<string, unknown>[] = [];
    const robo0 = { ...this.robo, ruidoSensor: 0 };
    for (const Lx of this.cfg.distanciasE4) {
      for (const t of this.cfg.tausE4) {
        this.progresso(`E4: Routh com L = ${Lx * 1000} mm e tau_m = ${t} s`);
        const pLin = { L: Lx, tau: t, v, T: 0.0001, d: 0 };
        const kLin = ganhoCriticoLinear(pLin);
        const robo = { ...robo0, distanciaSensores: Lx, tauMotor: t };
        const ctrl = { ...this.controle, periodo: 0.0001, atraso: 0, saturacaoAtiva: false };
        const classes = [0.5, 5].map((kp) => executarEnsaio(this.pistas.sintonia, robo, ctrl, kp, this.cfg.sementeZN, {}, 4).classificacao);
        linhasRouth.push({
          L_mm: Lx * 1000, tau_m_s: t, tau_m_v_mm: t * v * 1000,
          routh_estavel_para_todo_K: condicaoRouth(Lx, t, v),
          // Com T = 0,1 ms o ganho crítico, quando existe, vem só da amostragem e é muito alto.
          K_critico_linear_T01ms: kLin === null ? 'instável para todo K' : kLin === Infinity ? 'acima de 1e6' : kLin,
          simulador_kp_0_5: classes[0],
          simulador_kp_5: classes[1],
        });
      }
    }
    return {
      id: 'E4',
      titulo: 'E4: verificação do modelo',
      tabelas: [
        { nome: 'E4_ganho_critico', descricao: `Ganho crítico em função de T e d (L = ${L} m, tau_m = ${tau} s, v = ${v} m/s). K em rad/s por metro; Kp em m/s.`, linhas: linhasKu },
        { nome: 'E4_routh', descricao: 'Condição de Routh L > tau_m v comparada ao modelo linear com T = 0,1 ms e a ensaios no simulador (T = 0,1 ms, d = 0, sem ruído e sem saturação).', linhas: linhasRouth },
      ],
    };
  }

  metadados(ids: IdExperimento[], inicio: Date, fim: Date): Record<string, unknown> {
    return {
      simulador: 'Simulador - Seguidor de Linha',
      versao: VERSAO,
      data_inicio: inicio.toISOString(),
      data_fim: fim.toISOString(),
      duracao_s: (fim.getTime() - inicio.getTime()) / 1000,
      experimentos: ids,
      robo: this.robo,
      controle: this.controle,
      sintonia_manual_referencia: SINTONIA_MANUAL,
      ziegler_nichols: this.zn,
      configuracao: this.cfg,
      config_ag_efetiva: this.zn?.encontrado ? this.configAG(this.cfg.sementesAG[0] ?? 1) : null,
      pistas: Object.fromEntries(Object.entries(this.pistas).map(([k, p]) => [k, { nome: p.def.nome, comprimento_m: p.comprimento }])),
      sementes: {
        ruido: this.cfg.sementesRuido,
        ag: this.cfg.sementesAG,
        ziegler_nichols: this.cfg.sementeZN,
        ruido_na_aptidao_do_ag: Object.fromEntries(this.cfg.sementesAG.map((s) => [s, derivarSemente(s, 7919)])),
      },
    };
  }
}

export function executarExperimentos(
  ids: IdExperimento[],
  pistas: PistasExperimento,
  cfg: Partial<ConfigExperimentos> = {},
  progresso: Progresso = () => {},
): ResultadoExperimentos {
  const config = { ...CONFIG_EXPERIMENTOS_PADRAO, ...cfg };
  const ex = new Executor(pistas, config, progresso);
  const inicio = new Date();
  const saidas: SaidaExperimento[] = [];
  for (const id of ids) {
    if (id === 'E1') saidas.push(ex.e1());
    if (id === 'E2') saidas.push(ex.e2());
    if (id === 'E3') saidas.push(ex.e3());
    if (id === 'E4') saidas.push(ex.e4());
  }
  return { metadados: ex.metadados(ids, inicio, new Date()), saidas };
}
