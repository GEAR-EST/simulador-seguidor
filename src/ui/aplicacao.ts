/**
 * Aplicação: liga a cena 3D, as simulações em andamento ("corredores"), o
 * cabeçalho e as abas. A física roda com passo fixo, independente da taxa
 * de quadros; a cada quadro, cada corredor avança até o relógio da simulação.
 */
import { Pista, type DefinicaoPista } from '../nucleo/pista';
import { Simulacao, type OpcoesSimulacao, type ResultadoVolta } from '../nucleo/simulacao';
import { Cena3D, type ModoCamera, type TemaPista } from './cena';
import { avisar, el, num } from './componentes';
import { CHAVES_ESTRUTURAIS, LojaParametros } from './estado';
import { ModeloRobo } from './modeloRobo';

import dificil from '../pistas/dificil.json';
import facil from '../pistas/facil.json';
import media from '../pistas/media.json';
import sintonia from '../pistas/sintonia.json';

export interface Corredor {
  sim: Simulacao;
  modelo: ModeloRobo;
}

/** Atividade que controla o que corre no palco (pilotar, ensaio de Ziegler-Nichols, AG). */
export interface Atividade {
  nome: string;
  /** Botão Reiniciar do cabeçalho. */
  reiniciar(): void;
  /** Chamado a cada quadro com o tempo real decorrido. */
  quadro?(dt: number): void;
  /** Indica se a seleção de pista do cabeçalho pode ser usada. */
  permitePista?: boolean;
  /** Não mostra avisos de fim de volta e de saída. */
  silenciosa?: boolean;
}

export interface ResultadoZNSalvo {
  ku: number;
  pu: number;
  origem: string;
}

export interface Aba {
  id: string;
  titulo: string;
  raiz: HTMLElement;
  ativar?(): void;
  desativar?(): void;
  quadro?(dt: number): void;
}

const DEFINICOES_PISTAS = [facil, media, dificil, sintonia] as DefinicaoPista[];
const CHAVE_ZN = 'seguidor.zn.v1';

export class Aplicacao {
  readonly loja = new LojaParametros();
  readonly cena: Cena3D;
  readonly pistas = new Map<string, Pista>();
  pistaSelecionada: Pista;
  pistaExibida: Pista;
  corredores: Corredor[] = [];
  principal: Corredor | null = null;
  rodando = false;
  velocidade = 1;
  modoFim: 'parar' | 'repetir' = 'parar';
  tema: TemaPista = 'claro';
  trilhaAtiva = true;
  relogio = 0;
  private atividade: Atividade;
  private readonly atividadePilotar: Atividade;
  private readonly modeloPrincipal: ModeloRobo;
  private readonly abas: Aba[] = [];
  private abaAtiva: Aba | null = null;
  private ultimoQuadro = performance.now();
  private readonly hud: Record<string, HTMLElement> = {};
  private sementeExecucao = 1;

  /** Ouvintes de eventos do corredor principal. */
  readonly aoAmostrar = new Set<(s: Simulacao) => void>();
  readonly aoFimVolta = new Set<(r: ResultadoVolta, s: Simulacao) => void>();
  readonly aoReiniciar = new Set<(s: Simulacao | null) => void>();
  readonly aoMudarEstado = new Set<() => void>();
  readonly aoMudarPista = new Set<() => void>();
  readonly aoMudarZN = new Set<() => void>();
  /** Último resultado de Ziegler-Nichols (usado também pelo AG). */
  zn: ResultadoZNSalvo | null = null;

  constructor() {
    this.registrarPistas(DEFINICOES_PISTAS);
    this.pistaSelecionada = this.pistas.get('facil') as Pista;
    this.pistaExibida = this.pistaSelecionada;
    this.cena = new Cena3D(document.getElementById('palco') as HTMLElement);
    this.cena.definirPista(this.pistaExibida);
    this.modeloPrincipal = new ModeloRobo(this.loja.valores.robo);
    this.cena.adicionar(this.modeloPrincipal.grupo);
    this.atividadePilotar = { nome: 'pilotar', reiniciar: () => this.reiniciarPilotar(), permitePista: true };
    this.atividade = this.atividadePilotar;
    this.montarHud();
    this.ligarCabecalho();
    this.loja.aoMudar((c) => this.aoMudarParametro(c));
    this.reiniciarPilotar();
    try {
      const z = JSON.parse(localStorage.getItem(CHAVE_ZN) ?? 'null') as ResultadoZNSalvo | null;
      if (z && Number.isFinite(z.ku) && Number.isFinite(z.pu)) this.zn = z;
    } catch {
      this.zn = null;
    }
    requestAnimationFrame((t) => this.quadro(t));
  }

  definirZN(z: ResultadoZNSalvo | null): void {
    this.zn = z;
    try {
      localStorage.setItem(CHAVE_ZN, JSON.stringify(z));
    } catch {
      // Sem armazenamento: o valor vale só nesta sessão.
    }
    for (const f of this.aoMudarZN) f();
  }

  registrarPistas(defs: DefinicaoPista[]): void {
    for (const d of defs) this.pistas.set(d.id, new Pista(d));
    const sel = document.getElementById('sel-pista') as HTMLSelectElement | null;
    if (sel) {
      const atual = sel.value;
      sel.innerHTML = '';
      for (const p of this.pistas.values()) {
        sel.appendChild(el('option', { value: p.def.id }, `${p.def.nome} (${num(p.comprimento, 1)} m)`));
      }
      sel.value = atual || 'facil';
    }
  }

  get modeloSolido(): ModeloRobo {
    return this.modeloPrincipal;
  }

  // Abas

  registrarAba(aba: Aba): void {
    this.abas.push(aba);
    const nav = document.getElementById('abas') as HTMLElement;
    const b = el('button', { type: 'button', role: 'tab', 'aria-selected': 'false', 'data-aba': aba.id }, aba.titulo);
    b.addEventListener('click', () => this.mostrarAba(aba.id));
    nav.appendChild(b);
    aba.raiz.classList.add('oculto');
    (document.getElementById('conteudo-aba') as HTMLElement).appendChild(aba.raiz);
    if (!this.abaAtiva) this.mostrarAba(aba.id);
  }

  mostrarAba(id: string): void {
    const nova = this.abas.find((a) => a.id === id);
    if (!nova || nova === this.abaAtiva) return;
    this.abaAtiva?.desativar?.();
    this.abaAtiva?.raiz.classList.add('oculto');
    this.abaAtiva = nova;
    nova.raiz.classList.remove('oculto');
    for (const b of document.querySelectorAll<HTMLButtonElement>('#abas button')) {
      b.setAttribute('aria-selected', String(b.dataset.aba === id));
    }
    nova.ativar?.();
  }

  // Atividades e corredores

  /** Assume o palco com outra atividade. */
  assumir(atividade: Atividade): void {
    this.atividade = atividade;
    this.atualizarCabecalho();
  }

  /** Devolve o palco ao modo Pilotar. */
  liberar(atividade: Atividade): void {
    if (this.atividade !== atividade) return;
    this.atividade = this.atividadePilotar;
    if (this.pistaExibida !== this.pistaSelecionada) this.exibirPista(this.pistaSelecionada);
    this.reiniciarPilotar();
  }

  get atividadeAtual(): Atividade {
    return this.atividade;
  }

  get emPilotar(): boolean {
    return this.atividade === this.atividadePilotar;
  }

  exibirPista(p: Pista): void {
    this.pistaExibida = p;
    this.cena.definirPista(p);
    this.cena.definirTema(this.tema);
    for (const f of this.aoMudarPista) f();
  }

  /** Substitui os corredores no palco. O principal alimenta HUD e gráficos. */
  definirCorredores(lista: Corredor[], principal: Corredor | null): void {
    for (const c of this.corredores) {
      if (c.modelo !== this.modeloPrincipal && !lista.includes(c)) {
        this.cena.remover(c.modelo.grupo);
        c.modelo.descartar();
      }
    }
    this.corredores = lista;
    this.principal = principal;
    this.modeloPrincipal.grupo.visible = lista.some((c) => c.modelo === this.modeloPrincipal);
    for (const c of lista) {
      if (c.modelo !== this.modeloPrincipal) this.cena.adicionar(c.modelo.grupo);
      c.modelo.definirPose(c.sim.x, c.sim.y, c.sim.theta);
    }
    this.relogio = 0;
    this.cena.limparTrilha();
    if (principal) this.ligarPrincipal(principal.sim);
    for (const f of this.aoReiniciar) f(principal?.sim ?? null);
    this.atualizarHud();
  }

  private ligarPrincipal(sim: Simulacao): void {
    sim.aoAmostrar = (s) => {
      if (this.trilhaAtiva) this.cena.adicionarPontoTrilha(s.x, s.y);
      for (const f of this.aoAmostrar) f(s);
    };
    sim.aoFimDeVolta = (r) => {
      for (const f of this.aoFimVolta) f(r, sim);
      if (this.atividade.silenciosa) return;
      if (r.completa) avisar(`Volta ${r.numero} completa: ${num(r.tempo, 3)} s${r.valida ? '' : ' (inválida)'}`, r.valida ? 'ok' : 'erro');
      else avisar(`Volta ${r.numero} encerrada sem completar`, 'erro');
      if (this.atividade === this.atividadePilotar && !sim.emAndamento) this.pausar();
    };
    sim.aoSair = () => {
      if (!this.atividade.silenciosa) avisar('Saída de pista: volta invalidada, robô recolocado sobre a linha', 'erro');
    };
  }

  /** Cria uma simulação com os parâmetros atuais. */
  novaSimulacao(pista: Pista, extra: Partial<OpcoesSimulacao> = {}): Simulacao {
    const v = this.loja.valores;
    return new Simulacao(pista, v.robo, v.controle, {
      semente: this.sementeExecucao,
      registrarSerie: true,
      aoFimDaVolta: this.modoFim,
      reposicionarAoSair: true,
      maxSaidas: 1000,
      ...extra,
    });
  }

  reiniciarPilotar(): void {
    if (this.atividade !== this.atividadePilotar) return;
    if (this.pistaExibida !== this.pistaSelecionada) this.exibirPista(this.pistaSelecionada);
    this.modeloPrincipal.atualizarRobo(this.loja.valores.robo);
    const sim = this.novaSimulacao(this.pistaSelecionada);
    const c = { sim, modelo: this.modeloPrincipal };
    this.definirCorredores([c], c);
  }

  private aoMudarParametro(chave: string | null): void {
    this.modeloPrincipal.atualizarRobo(this.loja.valores.robo);
    if (this.atividade !== this.atividadePilotar || !this.principal) return;
    if (chave === 'estrutura' || (chave !== null && CHAVES_ESTRUTURAIS.has(chave))) {
      this.reiniciarPilotar();
      return;
    }
    // Ganhos e limites valem na hora, sem reiniciar.
    const s = this.principal.sim;
    const c = this.loja.valores.controle;
    s.pid.kp = c.kp;
    s.pid.ki = c.ki;
    s.pid.kd = c.kd;
    Object.assign(s.controle, {
      velocidadeBase: c.velocidadeBase,
      saturacaoAtiva: c.saturacaoAtiva,
      velocidadeMaxima: c.velocidadeMaxima,
      zonaMortaAtiva: c.zonaMortaAtiva,
      velocidadeMinima: c.velocidadeMinima,
    });
    s.robo.ruidoSensor = this.loja.valores.robo.ruidoSensor;
    s.robo.limiarLinha = this.loja.valores.robo.limiarLinha;
  }

  iniciar(): void {
    if (this.principal && !this.principal.sim.emAndamento && this.atividade === this.atividadePilotar) this.reiniciarPilotar();
    this.rodando = true;
    this.ultimoQuadro = performance.now();
    this.atualizarCabecalho();
  }

  pausar(): void {
    this.rodando = false;
    this.atualizarCabecalho();
  }

  reiniciar(): void {
    this.sementeExecucao++;
    this.atividade.reiniciar();
  }

  // Laço principal

  private quadro(agora: number): void {
    const dtReal = Math.min(0.05, (agora - this.ultimoQuadro) / 1000);
    this.ultimoQuadro = agora;
    if (this.rodando) {
      this.relogio += dtReal * this.velocidade;
      for (const c of this.corredores) {
        const s = c.sim;
        while (s.emAndamento && s.t < this.relogio) s.passo();
      }
    }
    for (const c of this.corredores) {
      c.modelo.definirPose(c.sim.x, c.sim.y, c.sim.theta);
      if (this.rodando && c.sim.emAndamento) c.modelo.girarHelice(dtReal);
    }
    if (this.principal) {
      this.modeloPrincipal.definirLeituras(this.principal.sim.leituras);
      this.cena.alvoSeguir = { x: this.principal.sim.x, y: this.principal.sim.y, theta: this.principal.sim.theta };
    }
    this.atividade.quadro?.(dtReal);
    this.abaAtiva?.quadro?.(dtReal);
    this.atualizarHud();
    this.cena.renderizar(dtReal);
    requestAnimationFrame((t) => this.quadro(t));
  }

  // HUD e cabeçalho

  private montarHud(): void {
    const hud = document.getElementById('hud') as HTMLElement;
    for (const [id, rotulo] of [
      ['volta', 'Volta'],
      ['tempo', 'Tempo (s)'],
      ['erro', 'Erro e'],
      ['estado', 'Situação'],
    ]) {
      const v = el('div', { class: 'hud-valor' }, '-');
      hud.appendChild(el('div', { class: 'hud-cartao' }, el('div', { class: 'hud-rotulo' }, rotulo), v));
      this.hud[id] = v;
    }
  }

  private atualizarHud(): void {
    const s = this.principal?.sim;
    if (!s) {
      for (const v of Object.values(this.hud)) v.textContent = '-';
      return;
    }
    this.hud.volta.textContent = String(s.numeroVolta);
    this.hud.tempo.textContent = num(s.estado === 'em_volta' ? s.tempoVolta : s.resultados.at(-1)?.tempo ?? 0, 2);
    this.hud.erro.textContent = num(s.telemetria.e, 2);
    const estado =
      s.estado === 'concluida' ? 'Concluída' :
      s.estado === 'encerrada' ? 'Encerrada' :
      !this.rodando ? 'Pausado' :
      s.telemetria.perdida ? 'Linha perdida' : 'Na linha';
    this.hud.estado.textContent = estado;
    this.hud.estado.style.color = estado === 'Linha perdida' ? 'var(--alerta)' : '';
  }

  atualizarCabecalho(): void {
    const iniciar = document.getElementById('bt-iniciar') as HTMLButtonElement;
    const pausar = document.getElementById('bt-pausar') as HTMLButtonElement;
    iniciar.disabled = this.rodando;
    pausar.disabled = !this.rodando;
    const sel = document.getElementById('sel-pista') as HTMLSelectElement;
    sel.disabled = this.atividade.permitePista === false;
    sel.value = this.pistaSelecionada.def.id;
    for (const f of this.aoMudarEstado) f();
  }

  private ligarCabecalho(): void {
    const selPista = document.getElementById('sel-pista') as HTMLSelectElement;
    selPista.addEventListener('change', () => {
      const p = this.pistas.get(selPista.value);
      if (!p) return;
      this.pistaSelecionada = p;
      if (this.atividade === this.atividadePilotar) this.reiniciarPilotar();
    });
    const grupoTema = document.getElementById('grupo-tema') as HTMLElement;
    const marcarTema = () => {
      for (const b of grupoTema.querySelectorAll<HTMLButtonElement>('button')) b.setAttribute('aria-pressed', String(b.dataset.tema === this.tema));
    };
    grupoTema.addEventListener('click', (ev) => {
      const t = (ev.target as HTMLElement).closest('button')?.dataset.tema as TemaPista | undefined;
      if (!t) return;
      this.tema = t;
      this.cena.definirTema(t);
      marcarTema();
    });
    marcarTema();
    const grupoCamera = document.getElementById('grupo-camera') as HTMLElement;
    const marcarCamera = () => {
      for (const b of grupoCamera.querySelectorAll<HTMLButtonElement>('button')) b.setAttribute('aria-pressed', String(b.dataset.camera === this.cena.modoCamera));
    };
    grupoCamera.addEventListener('click', (ev) => {
      const m = (ev.target as HTMLElement).closest('button')?.dataset.camera as ModoCamera | undefined;
      if (!m) return;
      this.cena.definirCamera(m);
      marcarCamera();
    });
    marcarCamera();
    (document.getElementById('bt-iniciar') as HTMLElement).addEventListener('click', () => this.iniciar());
    (document.getElementById('bt-pausar') as HTMLElement).addEventListener('click', () => this.pausar());
    (document.getElementById('bt-reiniciar') as HTMLElement).addEventListener('click', () => this.reiniciar());
    const selVel = document.getElementById('sel-velocidade') as HTMLSelectElement;
    selVel.addEventListener('change', () => (this.velocidade = Number(selVel.value)));
    const selFim = document.getElementById('sel-fim') as HTMLSelectElement;
    selFim.addEventListener('change', () => {
      this.modoFim = selFim.value as 'parar' | 'repetir';
      if (this.principal) this.principal.sim.opcoes.aoFimDaVolta = this.modoFim;
    });
    const chkTrilha = document.getElementById('chk-trilha') as HTMLInputElement;
    chkTrilha.addEventListener('change', () => {
      this.trilhaAtiva = chkTrilha.checked;
      this.cena.trilhaVisivel = chkTrilha.checked;
    });

    window.addEventListener('keydown', (ev) => {
      const alvo = ev.target as HTMLElement;
      if (alvo.tagName === 'INPUT' || alvo.tagName === 'SELECT' || alvo.tagName === 'TEXTAREA') return;
      if (ev.code === 'Space') {
        ev.preventDefault();
        if (this.rodando) this.pausar();
        else this.iniciar();
      } else if (ev.key === 'r' || ev.key === 'R') {
        this.reiniciar();
      } else if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'z') {
        ev.preventDefault();
        this.loja.desfazer();
      }
    });
    this.atualizarCabecalho();
  }
}

