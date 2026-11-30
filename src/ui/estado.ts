/**
 * Estado dos parâmetros editáveis, com desfazer e restauração dos padrões.
 */
import {
  PADRAO_CONTROLE,
  PADRAO_ROBO,
  type ParametrosControle,
  type ParametrosRobo,
} from '../nucleo/parametros';
import { MODOS, type ModoFisico } from '../nucleo/modos';

export type OrigemGanhos = 'manual' | 'Ziegler-Nichols' | 'AG';
export type OrigemMudanca = 'usuario' | 'desfazer' | 'sistema';

export interface Parametros {
  robo: ParametrosRobo;
  controle: ParametrosControle;
  origem: OrigemGanhos;
  /** Robô ideal ou "real" (motor mais lento, ruído, atraso, zona morta). */
  modoFisico: ModoFisico;
}

/** Parâmetros que exigem reiniciar a simulação (mudam a estrutura do modelo). */
export const CHAVES_ESTRUTURAIS = new Set<string>([
  'periodo', 'atraso', 'distanciaRodas', 'diametroRoda', 'distanciaSensores', 'espacamentoSensores', 'areaSensor',
  'suavizacaoSensor', 'tauMotor', 'modoFisico',
]);

/** Nomes legíveis usados nos avisos de alteração. */
export const ROTULOS_PARAMETROS: Record<string, string> = {
  kp: 'Kp', ki: 'Ki', kd: 'Kd', ganhos: 'Ganhos do PID', velocidadeBase: 'Velocidade base',
  periodo: 'Período T', atraso: 'Atraso d', saturacaoAtiva: 'Saturação', velocidadeMaxima: 'Velocidade máxima de roda',
  zonaMortaAtiva: 'Zona morta', velocidadeMinima: 'Velocidade mínima de roda', ruidoSensor: 'Ruído dos sensores',
  limiarLinha: 'Limiar de linha perdida', distanciaSensores: 'Distância dos sensores L', distanciaRodas: 'Distância entre rodas b',
  diametroRoda: 'Diâmetro da roda', espacamentoSensores: 'Espaçamento entre sensores', areaSensor: 'Área de leitura',
  suavizacaoSensor: 'Suavização da leitura', tauMotor: 'Constante de tempo do motor', modoFisico: 'Modo de simulação',
};

type Ouvinte = (chave: string | null, origem: OrigemMudanca) => void;

const CHAVE_ARMAZENAMENTO = 'seguidor.parametros.v2';

/** Ganhos: as únicas chaves livres durante uma temporada do campeonato. */
const CHAVES_LIVRES = new Set(['kp', 'ki', 'kd']);

export class LojaParametros {
  valores: Parametros;
  /** Temporada ativa: robô e controlador fixos, só os ganhos mudam. */
  private trava: { motivo: string; robo: ParametrosRobo; controle: ParametrosControle; modo: ModoFisico; livres: Set<string> } | null = null;
  /** Chamado quando alguém tenta mudar um valor travado. */
  aoBloquear: ((motivo: string) => void) | null = null;
  private pilha: Parametros[] = [];
  private ultimaChave: string | null = null;
  private ultimoInstante = 0;
  private readonly ouvintes: Ouvinte[] = [];

  constructor() {
    this.valores = this.carregar();
  }

  private carregar(): Parametros {
    const padrao: Parametros = { robo: { ...PADRAO_ROBO }, controle: { ...PADRAO_CONTROLE }, origem: 'manual', modoFisico: 'ideal' };
    try {
      const bruto = localStorage.getItem(CHAVE_ARMAZENAMENTO);
      if (!bruto) return padrao;
      const p = JSON.parse(bruto) as Partial<Parametros>;
      return {
        robo: { ...PADRAO_ROBO, ...p.robo },
        controle: { ...PADRAO_CONTROLE, ...p.controle },
        origem: p.origem ?? 'manual',
        modoFisico: p.modoFisico ?? 'ideal',
      };
    } catch {
      return padrao;
    }
  }

  private salvar(): void {
    try {
      localStorage.setItem(CHAVE_ARMAZENAMENTO, JSON.stringify(this.valores));
    } catch {
      // Armazenamento indisponível: segue sem salvar.
    }
  }

  aoMudar(f: Ouvinte): void {
    this.ouvintes.push(f);
  }

  private notificar(chave: string | null, origem: OrigemMudanca): void {
    this.salvar();
    for (const f of this.ouvintes) f(chave, origem);
  }

  private copia(): Parametros {
    return { robo: { ...this.valores.robo }, controle: { ...this.valores.controle }, origem: this.valores.origem, modoFisico: this.valores.modoFisico };
  }

  /** Guarda o estado atual na pilha de desfazer. Mudanças seguidas na mesma chave viram um passo só. */
  private empilhar(chave: string): void {
    const agora = performance.now();
    if (chave === this.ultimaChave && agora - this.ultimoInstante < 1200) {
      this.ultimoInstante = agora;
      return;
    }
    this.pilha.push(this.copia());
    if (this.pilha.length > 200) this.pilha.shift();
    this.ultimaChave = chave;
    this.ultimoInstante = agora;
  }

  get podeDesfazer(): boolean {
    return this.pilha.length > 0;
  }

  /** Indica se a chave está travada pela temporada. */
  travada(chave: string): boolean {
    return this.trava !== null && !this.trava.livres.has(chave);
  }

  get emTemporada(): boolean {
    return this.trava !== null;
  }

  /** Fixa robô, controlador (fora os ganhos) e modo, guardando os valores atuais para depois. */
  iniciarTrava(motivo: string, robo: ParametrosRobo, controle: ParametrosControle, modo: ModoFisico, extrasLivres: string[] = []): Parametros {
    const anterior = this.copia();
    this.trava = { motivo, robo: { ...robo }, controle: { ...controle }, modo, livres: new Set([...CHAVES_LIVRES, ...extrasLivres]) };
    this.reaplicarTrava();
    this.pilha = [];
    this.notificar('estrutura', 'sistema');
    return anterior;
  }

  encerrarTrava(restaurar: Parametros | null): void {
    this.trava = null;
    if (restaurar) {
      const { kp, ki, kd } = this.valores.controle;
      this.valores = { ...restaurar, robo: { ...restaurar.robo }, controle: { ...restaurar.controle, kp, ki, kd } };
    }
    this.pilha = [];
    this.notificar('estrutura', 'sistema');
  }

  private reaplicarTrava(): void {
    if (!this.trava) return;
    const atual = this.valores.controle as unknown as Record<string, unknown>;
    const livres = Object.fromEntries([...this.trava.livres].filter((k) => k in atual).map((k) => [k, atual[k]]));
    this.valores.robo = { ...this.trava.robo };
    this.valores.controle = { ...this.trava.controle, ...livres };
    this.valores.modoFisico = this.trava.modo;
  }

  private bloqueado(chave: string): boolean {
    if (!this.travada(chave)) return false;
    this.aoBloquear?.(this.trava?.motivo ?? '');
    return true;
  }

  definirRobo<K extends keyof ParametrosRobo>(chave: K, valor: ParametrosRobo[K]): void {
    if (this.valores.robo[chave] === valor) return;
    if (this.bloqueado(chave)) {
      this.notificar(null, 'sistema');
      return;
    }
    this.empilhar(chave);
    this.valores.robo[chave] = valor;
    this.notificar(chave, 'usuario');
  }

  definirControle<K extends keyof ParametrosControle>(chave: K, valor: ParametrosControle[K]): void {
    if (this.valores.controle[chave] === valor) return;
    if (this.bloqueado(chave)) {
      this.notificar(null, 'sistema');
      return;
    }
    this.empilhar(chave);
    this.valores.controle[chave] = valor;
    if (chave === 'kp' || chave === 'ki' || chave === 'kd') this.valores.origem = 'manual';
    this.notificar(chave, 'usuario');
  }

  /** Aplica ganhos vindos de um método de sintonia. */
  aplicarGanhos(g: { kp: number; ki: number; kd: number }, origem: OrigemGanhos, silencioso = false): void {
    this.pilha.push(this.copia());
    this.ultimaChave = null;
    Object.assign(this.valores.controle, { kp: g.kp, ki: g.ki, kd: g.kd });
    this.valores.origem = origem;
    this.notificar('ganhos', silencioso ? 'sistema' : 'usuario');
  }

  /** Aplica os valores do modo ideal ou real (motor, ruído, atraso, zona morta e saturação). */
  aplicarModo(modo: ModoFisico): void {
    if (modo === this.valores.modoFisico) return;
    if (this.bloqueado('modoFisico')) return;
    this.pilha.push(this.copia());
    this.ultimaChave = null;
    const m = MODOS[modo];
    Object.assign(this.valores.robo, m.robo);
    Object.assign(this.valores.controle, m.controle);
    this.valores.modoFisico = modo;
    this.notificar('modoFisico', 'sistema');
  }

  /** Volta robô, controlador (menos os ganhos) e modo aos valores dados, como um passo de desfazer. */
  restaurarParametros(robo: ParametrosRobo, controle: ParametrosControle, modo: ModoFisico): void {
    if (this.bloqueado('estrutura')) return;
    this.pilha.push(this.copia());
    this.ultimaChave = null;
    const { kp, ki, kd } = this.valores.controle;
    this.valores = { ...this.copia(), robo: { ...robo }, controle: { ...controle, kp, ki, kd }, modoFisico: modo };
    this.notificar('estrutura', 'sistema');
  }

  desfazer(): void {
    const anterior = this.pilha.pop();
    if (!anterior) return;
    const estrutural =
      Object.keys(anterior.robo).some((k) => anterior.robo[k as keyof ParametrosRobo] !== this.valores.robo[k as keyof ParametrosRobo]) ||
      anterior.controle.periodo !== this.valores.controle.periodo ||
      anterior.controle.atraso !== this.valores.controle.atraso ||
      anterior.modoFisico !== this.valores.modoFisico;
    this.valores = anterior;
    this.reaplicarTrava();
    this.ultimaChave = null;
    this.notificar(estrutural ? 'estrutura' : null, 'desfazer');
  }

  restaurarPadroes(): void {
    this.pilha.push(this.copia());
    this.ultimaChave = null;
    this.valores = { robo: { ...PADRAO_ROBO }, controle: { ...PADRAO_CONTROLE }, origem: 'manual', modoFisico: 'ideal' };
    this.reaplicarTrava();
    this.notificar('estrutura', 'usuario');
  }
}
