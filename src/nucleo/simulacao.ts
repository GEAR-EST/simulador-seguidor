/**
 * Simulação do robô seguidor de linha com passo de integração fixo.
 *
 * Cinemática diferencial:  v = (vD + vE) / 2,  omega = (vD - vE) / b
 * Motores de primeira ordem: dv/dt = (v_cmd - v) / tau_m (integração exata)
 * Controlador PID discreto a cada T, com retentor de ordem zero:
 *   vE_cmd = v_base - u,  vD_cmd = v_base + u
 *
 * Fim de volta: completa, saída de pista (a carcaça não cobre mais a linha),
 * contramão (o robô volta mais de 30 cm no sentido contrário) ou tempo esgotado.
 * Uma volta que não se completa termina ali: no modo "repetir" o robô recomeça
 * da largada; no modo "parar" a corrida acaba.
 */
import { Aleatorio } from './aleatorio';
import { NUM_SENSORES, type ParametrosControle, type ParametrosRobo } from './parametros';
import { ControladorPID } from './pid';
import type { Pista, Pose } from './pista';
import { calcularErro, carcacaSobreLinha, lerSensores, type EstadoLinha } from './sensores';

export type EstadoVolta = 'aguardando' | 'em_volta' | 'concluida' | 'encerrada';
export type MotivoFim = 'completa' | 'saida' | 'contramao' | 'tempo';

export interface OpcoesSimulacao {
  semente: number;
  /** Guarda a série temporal da volta atual (para CSV e análise). */
  registrarSerie: boolean;
  /** Depois de cada volta (completa ou não): recomeçar ou parar. */
  aoFimDaVolta: 'repetir' | 'parar';
  /** Tempo máximo para completar a volta (s). */
  tempoLimite: number;
}

export const OPCOES_PADRAO: OpcoesSimulacao = {
  semente: 1,
  registrarSerie: false,
  aoFimDaVolta: 'parar',
  tempoLimite: Infinity,
};

/** Recuo máximo tolerado no sentido contrário ao da pista (m). */
export const RECUO_CONTRAMAO = 0.3;

export interface ResultadoVolta {
  numero: number;
  /** Tempo de volta (s); NaN se a volta não foi completada. */
  tempo: number;
  erroRMS: number;
  erroMax: number;
  /** Saídas de pista nesta volta (0 ou 1, pois a volta termina na saída). */
  saidas: number;
  completa: boolean;
  /** Completa e sem saída. */
  valida: boolean;
  motivo: MotivoFim;
  /** Fração da volta percorrida no sentido certo, de 0 a 1. */
  progresso: number;
  /** Tempo decorrido na volta até ela terminar, completa ou não (s). */
  duracao: number;
}

/** Colunas da série temporal exportada em CSV. */
export const COLUNAS_SERIE = [
  't', 'x', 'y', 'theta', 'e', 'P', 'I', 'D', 'u', 'vE', 'vD',
  ...Array.from({ length: NUM_SENSORES }, (_, i) => `s${i}`),
];

export interface Telemetria {
  t: number;
  /** Erro medido nesta amostra. */
  e: number;
  /** Erro usado pelo controlador (após o atraso). */
  eUsado: number;
  p: number;
  i: number;
  d: number;
  u: number;
  vE: number;
  vD: number;
  perdida: boolean;
}

/** Ao chegar a esta distância do fim de uma pista aberta, o ensaio termina (m). */
const MARGEM_FIM_ABERTA = 0.25;
/** Distância entre o eixo e a linha de largada na posição inicial (m). */
const RECUO_LARGADA = 0.15;

export class Simulacao {
  readonly pista: Pista;
  readonly robo: ParametrosRobo;
  readonly controle: ParametrosControle;
  readonly opcoes: OpcoesSimulacao;
  readonly dt: number;
  readonly pid: ControladorPID;

  // Estado físico
  x = 0;
  y = 0;
  theta = 0;
  vE = 0;
  vD = 0;
  vEcmd = 0;
  vDcmd = 0;
  t = 0;

  readonly leituras = new Float64Array(NUM_SENSORES);
  readonly telemetria: Telemetria = { t: 0, e: 0, eUsado: 0, p: 0, i: 0, d: 0, u: 0, vE: 0, vD: 0, perdida: false };

  // Progresso ao longo da pista
  indice = 0;
  progresso = 0;
  private progressoMax = 0;
  private alvoLargada = 0;
  private inicioProgressoVolta = 0;

  // Volta
  estado: EstadoVolta = 'aguardando';
  numeroVolta = 1;
  inicioVolta = 0;
  private somaE2 = 0;
  private amostras = 0;
  erroMax = 0;
  /** Total de saídas (e contramãos) desde o início da simulação. */
  saidasTotais = 0;
  /** Amostras do controlador e quantas tiveram alguma roda cortada pela saturação. */
  amostrasControle = 0;
  amostrasSaturadas = 0;
  readonly resultados: ResultadoVolta[] = [];
  serie: number[][] = [];

  /** Chamado a cada amostra do controlador. */
  aoAmostrar: ((s: Simulacao) => void) | null = null;
  /** Chamado ao fim de cada volta (completa ou não). */
  aoFimDeVolta: ((r: ResultadoVolta) => void) | null = null;

  private readonly rng: Aleatorio;
  private readonly estadoLinha: EstadoLinha = { ultimoLado: 1 };
  private readonly passosPorPeriodo: number;
  private contadorPassos = 0;
  private readonly alfaMotor: number;

  constructor(pista: Pista, robo: ParametrosRobo, controle: ParametrosControle, opcoes: Partial<OpcoesSimulacao> = {}) {
    this.pista = pista;
    this.robo = { ...robo };
    this.controle = { ...controle };
    this.opcoes = { ...OPCOES_PADRAO, ...opcoes };
    this.passosPorPeriodo = Math.max(1, Math.ceil(controle.periodo / 0.001 - 1e-9));
    this.dt = controle.periodo / this.passosPorPeriodo;
    this.alfaMotor = 1 - Math.exp(-this.dt / Math.max(robo.tauMotor, 1e-6));
    this.pid = new ControladorPID(controle.kp, controle.ki, controle.kd, controle.periodo, controle.atraso);
    this.rng = new Aleatorio(this.opcoes.semente);
    this.posicionarInicio();
  }

  /** Posição inicial: eixo um pouco antes da largada, ou deslocado na pista aberta. */
  private posicionarInicio(): void {
    const def = this.pista.def;
    const s0 = Math.max(0, def.largada - RECUO_LARGADA);
    const p = this.pista.poseEm(s0);
    const desloc = def.deslocamentoInicial ?? 0;
    this.x = p.x - desloc * Math.sin(p.theta);
    this.y = p.y + desloc * Math.cos(p.theta);
    this.theta = p.theta;
    this.vE = this.vD = this.vEcmd = this.vDcmd = 0;
    this.indice = this.pista.indiceDe(s0);
    this.progresso = s0;
    this.progressoMax = s0;
    this.alvoLargada = def.largada;
    this.inicioProgressoVolta = def.largada;
    this.pid.reiniciar();
    this.estadoLinha.ultimoLado = 1;
  }

  get pose(): Pose {
    return { x: this.x, y: this.y, theta: this.theta };
  }

  get emAndamento(): boolean {
    return this.estado === 'aguardando' || this.estado === 'em_volta';
  }

  /** Tempo decorrido na volta atual (s). */
  get tempoVolta(): number {
    return this.estado === 'em_volta' ? this.t - this.inicioVolta : 0;
  }

  get erroRMSAtual(): number {
    return this.amostras > 0 ? Math.sqrt(this.somaE2 / this.amostras) : 0;
  }

  /** Distância a percorrer numa volta (m). */
  private get distanciaVolta(): number {
    const p = this.pista;
    return p.def.fechada ? p.comprimento : Math.max(1e-6, p.comprimento - MARGEM_FIM_ABERTA - p.def.largada);
  }

  /** Fração da volta atual já percorrida no sentido certo (0 a 1). */
  get fracaoVolta(): number {
    if (this.estado === 'aguardando') return 0;
    const f = (this.progressoMax - this.inicioProgressoVolta) / this.distanciaVolta;
    return Math.min(1, Math.max(0, f));
  }

  /** Avança a simulação pelo tempo indicado, ou até a volta terminar. */
  avancar(tempo: number): void {
    const passos = Math.round(tempo / this.dt);
    for (let k = 0; k < passos && this.emAndamento; k++) this.passo();
  }

  /** Executa até a simulação terminar ou atingir o tempo máximo de simulação. */
  executarAteFim(tempoMaximo: number): void {
    while (this.emAndamento && this.t < tempoMaximo) this.passo();
  }

  passo(): void {
    if (!this.emAndamento) return;
    if (this.contadorPassos % this.passosPorPeriodo === 0) this.amostrar();
    if (!this.emAndamento) return;
    this.contadorPassos++;
    this.integrar();
  }

  private integrar(): void {
    const dt = this.dt;
    this.vE += (this.vEcmd - this.vE) * this.alfaMotor;
    this.vD += (this.vDcmd - this.vD) * this.alfaMotor;
    const v = (this.vD + this.vE) / 2;
    const w = (this.vD - this.vE) / this.robo.distanciaRodas;
    const thetaMedio = this.theta + (w * dt) / 2;
    this.x += v * Math.cos(thetaMedio) * dt;
    this.y += v * Math.sin(thetaMedio) * dt;
    this.theta += w * dt;
    this.t += dt;
  }

  /** Fração das amostras em que o motor não conseguiu entregar o comando (saturação). */
  get fracaoSaturada(): number {
    return this.amostrasControle > 0 ? this.amostrasSaturadas / this.amostrasControle : 0;
  }

  private saturouAgora = false;

  private limitarComando(v: number): number {
    const c = this.controle;
    if (c.saturacaoAtiva && Math.abs(v) > c.velocidadeMaxima) {
      v = Math.sign(v) * c.velocidadeMaxima;
      this.saturouAgora = true;
    }
    if (c.zonaMortaAtiva && Math.abs(v) < c.velocidadeMinima) v = 0;
    return v;
  }

  private amostrar(): void {
    lerSensores(this.pista, this.pose, this.robo, this.rng, this.leituras);
    const { erro, perdida } = calcularErro(this.leituras, this.robo.limiarLinha, this.estadoLinha);
    const saida = this.pid.passo(erro);
    const vb = this.controle.velocidadeBase;
    this.saturouAgora = false;
    this.vEcmd = this.limitarComando(vb - saida.u);
    this.vDcmd = this.limitarComando(vb + saida.u);
    this.amostrasControle++;
    if (this.saturouAgora) this.amostrasSaturadas++;

    const tel = this.telemetria;
    tel.t = this.t;
    tel.e = erro;
    tel.eUsado = saida.erro;
    tel.p = saida.p;
    tel.i = saida.i;
    tel.d = saida.d;
    tel.u = saida.u;
    tel.vE = this.vEcmd;
    tel.vD = this.vDcmd;
    tel.perdida = perdida;

    this.atualizarProgresso();
    this.atualizarVolta(erro);
    if (!this.emAndamento) return;

    if (this.opcoes.registrarSerie) {
      this.serie.push([
        this.t, this.x, this.y, this.theta, erro, saida.p, saida.i, saida.d, saida.u, this.vEcmd, this.vDcmd,
        ...this.leituras,
      ]);
    }

    // Saída de pista: só é verificada quando nenhum sensor vê a linha.
    if (perdida && !carcacaSobreLinha(this.pista, this.pose, this.robo)) {
      this.interromper('saida');
      return;
    }
    if (this.progresso < this.progressoMax - RECUO_CONTRAMAO) {
      this.interromper('contramao');
      return;
    }
    if (this.aoAmostrar) this.aoAmostrar(this);
  }

  private atualizarProgresso(): void {
    const anterior = this.indice;
    const novo = this.pista.indiceProximoLocal(this.x, this.y, anterior, 20, 60);
    let delta = novo - anterior;
    if (this.pista.def.fechada) {
      const n = this.pista.nCiclo;
      if (delta > n / 2) delta -= n;
      if (delta < -n / 2) delta += n;
    }
    this.indice = novo;
    this.progresso += (delta * this.pista.comprimento) / (this.pista.n - 1);
    if (this.progresso > this.progressoMax) this.progressoMax = this.progresso;
  }

  private atualizarVolta(erro: number): void {
    const pista = this.pista;
    if (this.estado === 'aguardando') {
      if (this.progresso >= this.alvoLargada) this.iniciarVolta();
      else if (this.t > this.opcoes.tempoLimite) this.interromper('tempo');
      return;
    }
    if (this.estado !== 'em_volta') return;
    this.somaE2 += erro * erro;
    this.amostras++;
    if (Math.abs(erro) > this.erroMax) this.erroMax = Math.abs(erro);

    const chegou = pista.def.fechada
      ? this.progresso >= this.alvoLargada + pista.comprimento
      : this.progresso >= pista.comprimento - MARGEM_FIM_ABERTA;
    if (chegou) {
      const r = this.fecharVolta('completa');
      if (this.opcoes.aoFimDaVolta === 'repetir' && pista.def.fechada) {
        this.alvoLargada += pista.comprimento;
        this.numeroVolta++;
        this.iniciarVolta();
      } else {
        this.estado = 'concluida';
      }
      if (this.aoFimDeVolta) this.aoFimDeVolta(r);
    } else if (this.t - this.inicioVolta > this.opcoes.tempoLimite) {
      this.interromper('tempo');
    }
  }

  private iniciarVolta(): void {
    this.estado = 'em_volta';
    this.inicioVolta = this.t;
    this.inicioProgressoVolta = this.alvoLargada;
    this.somaE2 = 0;
    this.amostras = 0;
    this.erroMax = 0;
    if (this.numeroVolta > 1) this.serie = [];
  }

  private fecharVolta(motivo: MotivoFim): ResultadoVolta {
    const completa = motivo === 'completa';
    const saidas = motivo === 'saida' || motivo === 'contramao' ? 1 : 0;
    const r: ResultadoVolta = {
      numero: this.numeroVolta,
      tempo: completa ? this.t - this.inicioVolta : NaN,
      erroRMS: this.erroRMSAtual,
      erroMax: this.erroMax,
      saidas,
      completa,
      valida: completa,
      motivo,
      progresso: completa ? 1 : this.fracaoVolta,
      duracao: this.estado === 'em_volta' ? this.t - this.inicioVolta : 0,
    };
    this.resultados.push(r);
    return r;
  }

  /**
   * Termina a volta atual sem completá-la. No modo "repetir" em circuito
   * fechado, o robô volta à largada e começa uma nova volta; senão, a corrida acaba.
   */
  interromper(motivo: Exclude<MotivoFim, 'completa'>): void {
    if (!this.emAndamento) return;
    if (motivo !== 'tempo') this.saidasTotais++;
    const r = this.fecharVolta(motivo);
    if (this.opcoes.aoFimDaVolta === 'repetir' && this.pista.def.fechada && motivo !== 'tempo') {
      this.numeroVolta++;
      this.posicionarInicio();
      this.estado = 'aguardando';
      this.serie = [];
    } else {
      this.estado = 'encerrada';
    }
    if (this.aoFimDeVolta) this.aoFimDeVolta(r);
  }

  /** Encerra a corrida como incompleta (tempo esgotado). */
  encerrar(): void {
    this.interromper('tempo');
  }
}

/** Simula uma volta sem interface e retorna o resultado. */
export function simularVolta(
  pista: Pista,
  robo: ParametrosRobo,
  controle: ParametrosControle,
  opcoes: Partial<OpcoesSimulacao> = {},
): { resultado: ResultadoVolta; sim: Simulacao } {
  const sim = new Simulacao(pista, robo, controle, { ...opcoes, aoFimDaVolta: 'parar' });
  const tLimite = Number.isFinite(sim.opcoes.tempoLimite) ? sim.opcoes.tempoLimite + 5 : 600;
  sim.executarAteFim(tLimite);
  if (sim.emAndamento) sim.encerrar();
  return { resultado: sim.resultados[sim.resultados.length - 1], sim };
}

/** Tempo de referência de uma volta: comprimento dividido pela velocidade base. */
export function tempoReferencia(pista: Pista, controle: ParametrosControle): number {
  return pista.comprimento / controle.velocidadeBase;
}
