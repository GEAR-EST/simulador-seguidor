/**
 * Aplicação: liga a cena 3D, as simulações em andamento ("corredores"), o
 * cabeçalho, o painel lateral e as abas. A física roda com passo fixo,
 * independente da taxa de quadros; a cada quadro, cada corredor avança até
 * o relógio da simulação.
 */
import { Pista, type DefinicaoPista } from '../nucleo/pista';
import { Simulacao, type OpcoesSimulacao, type ResultadoVolta } from '../nucleo/simulacao';
import { LojaAparencia } from './aparencia';
import { Cena3D, type ModoCamera, type TemaPista } from './cena';
import { atualizarTravas, avisar, definirVerificadorTrava, el, num } from './componentes';
import type { Genes } from '../nucleo/genetico';
import { CHAVES_ESTRUTURAIS, LojaParametros, ROTULOS_PARAMETROS, type OrigemMudanca } from './estado';
import { icone, type NomeIcone } from './icones';
import { aoMudarModo, definirModoAvancado, modoAvancado } from './modo';
import { ModeloRobo } from './modeloRobo';
import { MODOS, type ModoFisico } from '../nucleo/modos';

import dificil from '../pistas/dificil.json';
import dificilB from '../pistas/dificil_b.json';
import extrema from '../pistas/extrema.json';
import extremaB from '../pistas/extrema_b.json';
import facil from '../pistas/facil.json';
import facilB from '../pistas/facil_b.json';
import media from '../pistas/media.json';
import mediaB from '../pistas/media_b.json';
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
  /** Quando definido, a pista do cabeçalho fica travada e este texto explica o motivo. */
  travaPista?: string;
  /** Não mostra avisos de fim de volta e de saída. */
  silenciosa?: boolean;
}

export interface ResultadoZNSalvo {
  ku: number;
  pu: number;
  origem: string;
  /** Condições em que Ku e Pu foram medidos. */
  modo?: ModoFisico;
  velocidadeBase?: number;
}

/** Melhor resultado do AG, com as condições do treino (usado pelo campeonato). */
export interface MelhorAG {
  genes: Genes;
  modo: ModoFisico;
  velocidadeBase: number;
  velocidadeEvoluiu: boolean;
  pista: string;
}

export interface Aba {
  id: string;
  titulo: string;
  icone: NomeIcone;
  raiz: HTMLElement;
  ativar?(): void;
  desativar?(): void;
  quadro?(dt: number): void;
}

const DEFINICOES_PISTAS = [facil, facilB, media, mediaB, dificil, dificilB, extrema, extremaB, sintonia] as DefinicaoPista[];
const GRUPOS_PISTAS: [string, string[]][] = [
  ['Fácil', ['facil', 'facil_b']],
  ['Média', ['media', 'media_b']],
  ['Difícil', ['dificil', 'dificil_b']],
  ['Extrema', ['extrema', 'extrema_b']],
  ['Ajuste', ['sintonia']],
];
const CHAVE_ZN = 'seguidor.zn.v2';
const CHAVE_PAINEL = 'seguidor.painel.v1';

export class Aplicacao {
  readonly loja = new LojaParametros();
  readonly aparencia = new LojaAparencia();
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
  zn: ResultadoZNSalvo | null = null;
  /** Melhor robô do último treino do AG. */
  melhorAG: MelhorAG | null = null;
  /** Pistas permitidas para pilotar e treinar (null: todas). */
  pistasPermitidas: Set<string> | null = null;
  /** Abre a janela de configurações (definido em main.ts). */
  abrirConfiguracoes: (pagina?: string) => void = () => {};
  expandirPainel: () => void = () => {};

  private atividade: Atividade;
  private readonly atividadePilotar: Atividade;
  private readonly modeloPrincipal: ModeloRobo;
  private readonly abas: Aba[] = [];
  private abaAtiva: Aba | null = null;
  private ultimoQuadro = performance.now();
  private readonly hud: Record<string, HTMLElement> = {};
  private sementeExecucao = 1;
  private avisoParametro: number | null = null;

  readonly aoAmostrar = new Set<(s: Simulacao) => void>();
  readonly aoFimVolta = new Set<(r: ResultadoVolta, s: Simulacao) => void>();
  readonly aoReiniciar = new Set<(s: Simulacao | null) => void>();
  readonly aoMudarEstado = new Set<() => void>();
  readonly aoMudarPista = new Set<() => void>();
  readonly aoMudarZN = new Set<() => void>();

  constructor() {
    for (const d of DEFINICOES_PISTAS) this.pistas.set(d.id, new Pista(d));
    this.pistaSelecionada = this.pistas.get('facil') as Pista;
    this.pistaExibida = this.pistaSelecionada;
    this.cena = new Cena3D(document.getElementById('palco') as HTMLElement);
    this.cena.definirPista(this.pistaExibida);
    this.modeloPrincipal = new ModeloRobo(this.loja.valores.robo, { aparencia: this.aparencia.valor });
    this.aparencia.aoMudar((a) => this.modeloPrincipal.definirAparencia(a));
    this.cena.adicionar(this.modeloPrincipal.grupo);
    this.atividadePilotar = { nome: 'pilotar', reiniciar: () => this.reiniciarPilotar() };
    this.atividade = this.atividadePilotar;
    try {
      const z = JSON.parse(localStorage.getItem(CHAVE_ZN) ?? 'null') as ResultadoZNSalvo | null;
      if (z && Number.isFinite(z.ku) && Number.isFinite(z.pu)) this.zn = z;
    } catch {
      this.zn = null;
    }
    this.montarSeletorPistas();
    this.montarHud();
    this.ligarCabecalho();
    this.ligarPainel();
    this.loja.aoMudar((c, origem) => this.aoMudarParametro(c, origem));
    definirVerificadorTrava((k) => this.loja.travada(k));
    this.loja.aoMudar(() => atualizarTravas());
    this.loja.aoBloquear = () => avisar('Fixo durante a temporada do campeonato: só os ganhos podem mudar.', 'aviso', { chave: 'trava' });
    this.reiniciarPilotar();
    requestAnimationFrame((t) => this.quadro(t));
  }

  /** Restringe as pistas do seletor (temporada do campeonato) ou libera todas. */
  definirPistasPermitidas(ids: string[] | null): void {
    this.pistasPermitidas = ids ? new Set(ids) : null;
    if (this.pistasPermitidas && !this.pistasPermitidas.has(this.pistaSelecionada.def.id)) {
      this.pistaSelecionada = this.pistas.get(ids?.[0] ?? 'facil') as Pista;
      if (this.atividade === this.atividadePilotar) this.reiniciarPilotar();
    }
    this.atualizarCabecalho();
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

  get modeloSolido(): ModeloRobo {
    return this.modeloPrincipal;
  }

  get atividadeAtual(): Atividade {
    return this.atividade;
  }

  get emPilotar(): boolean {
    return this.atividade === this.atividadePilotar;
  }

  // Abas

  registrarAba(aba: Aba): void {
    this.abas.push(aba);
    const nav = document.getElementById('abas') as HTMLElement;
    const b = el('button', { type: 'button', role: 'tab', 'aria-selected': 'false', 'data-aba': aba.id, title: aba.titulo }, icone(aba.icone, 16), el('span', { class: 'texto-aba' }, aba.titulo));
    b.addEventListener('click', () => {
      this.expandirPainel();
      this.mostrarAba(aba.id);
    });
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

  assumir(atividade: Atividade): void {
    this.atividade = atividade;
    this.atualizarCabecalho();
  }

  liberar(atividade: Atividade): void {
    if (this.atividade !== atividade) return;
    this.atividade = this.atividadePilotar;
    this.reiniciarPilotar();
    this.atualizarCabecalho();
  }

  exibirPista(p: Pista): void {
    this.pistaExibida = p;
    this.cena.definirPista(p);
    this.cena.definirTema(this.tema);
    this.atualizarCabecalho();
    for (const f of this.aoMudarPista) f();
  }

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
      if (r.motivo !== 'completa' && sim.emAndamento) this.cena.limparTrilha();
      if (this.atividade.silenciosa) return;
      const continua = sim.emAndamento;
      if (r.motivo === 'completa') {
        avisar(`Volta ${r.numero} completa em ${num(r.tempo, 3)} s.`, 'sucesso');
      } else {
        const causa = r.motivo === 'saida' ? 'O robô saiu da pista' : r.motivo === 'contramao' ? 'O robô deu meia-volta e andou na contramão' : 'O tempo limite acabou';
        avisar(`${causa}: volta ${r.numero} inválida (${num(r.progresso * 100, 0)}% percorridos). ${continua ? 'Recomeçando da largada.' : 'Corrida encerrada.'}`, 'erro');
      }
      if (this.atividade === this.atividadePilotar && !continua) this.pausar();
    };
  }

  novaSimulacao(pista: Pista, extra: Partial<OpcoesSimulacao> = {}): Simulacao {
    const v = this.loja.valores;
    return new Simulacao(pista, v.robo, v.controle, {
      semente: this.sementeExecucao,
      registrarSerie: true,
      aoFimDaVolta: this.modoFim,
      ...extra,
    });
  }

  reiniciarPilotar(): void {
    if (this.atividade !== this.atividadePilotar) return;
    if (this.pistaExibida !== this.pistaSelecionada) this.exibirPista(this.pistaSelecionada);
    this.modeloPrincipal.atualizarRobo(this.loja.valores.robo);
    this.modeloPrincipal.definirDestaque(false);
    const sim = this.novaSimulacao(this.pistaSelecionada);
    const c = { sim, modelo: this.modeloPrincipal };
    this.definirCorredores([c], c);
  }

  private aoMudarParametro(chave: string | null, origem: OrigemMudanca): void {
    this.modeloPrincipal.atualizarRobo(this.loja.valores.robo);
    this.avisarAlteracao(chave, origem);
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

  /** Aviso de confirmação das alterações, agrupado enquanto o usuário arrasta o controle. */
  private avisarAlteracao(chave: string | null, origem: OrigemMudanca): void {
    if (origem === 'sistema') return;
    if (origem === 'desfazer') {
      avisar('Alteração desfeita.', 'info', { chave: 'parametro' });
      return;
    }
    if (this.avisoParametro !== null) clearTimeout(this.avisoParametro);
    this.avisoParametro = window.setTimeout(() => {
      this.avisoParametro = null;
      const reinicia = chave !== null && CHAVES_ESTRUTURAIS.has(chave);
      const texto = chave === 'estrutura' ? 'Parâmetros padrão restaurados.' : `${ROTULOS_PARAMETROS[chave ?? ''] ?? 'Parâmetro'} ${this.descreverValor(chave)}${reinicia ? '; a simulação recomeçou' : ''}.`;
      avisar(texto, 'sucesso', { chave: 'parametro', acao: { rotulo: 'Desfazer', executar: () => this.loja.desfazer() } });
    }, 700);
  }

  private descreverValor(chave: string | null): string {
    if (!chave) return 'alterado';
    const v = this.loja.valores;
    const bruto = (v.controle as unknown as Record<string, unknown>)[chave] ?? (v.robo as unknown as Record<string, unknown>)[chave];
    if (typeof bruto === 'boolean') return bruto ? 'ligado' : 'desligado';
    if (typeof bruto !== 'number') return 'alterado';
    const escala = ['periodo', 'distanciaSensores', 'distanciaRodas', 'diametroRoda', 'espacamentoSensores', 'areaSensor', 'suavizacaoSensor'].includes(chave) ? 1000 : chave === 'ruidoSensor' ? 100 : 1;
    const unidade = escala === 1000 ? (chave === 'periodo' ? ' ms' : ' mm') : escala === 100 ? '%' : '';
    return `alterado para ${num(bruto * escala, Number.isInteger(bruto * escala) ? 0 : 3)}${unidade}`;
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
    avisar('Simulação reiniciada.', 'info', { chave: 'reiniciar', duracao: 1800 });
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

  // HUD

  private montarHud(): void {
    const hud = document.getElementById('hud') as HTMLElement;
    for (const [id, rotulo] of [
      ['volta', 'Volta'],
      ['tempo', 'Tempo (s)'],
      ['progresso', 'Percorrido'],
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
    const ultimo = s.resultados.at(-1);
    this.hud.volta.textContent = String(s.numeroVolta);
    this.hud.tempo.textContent = num(s.estado === 'em_volta' ? s.tempoVolta : ultimo?.tempo ?? 0, 2);
    this.hud.progresso.textContent = `${num((s.emAndamento ? s.fracaoVolta : ultimo?.progresso ?? 0) * 100, 0)}%`;
    this.hud.erro.textContent = num(s.telemetria.e, 2);
    let estado = 'Na linha';
    let cls = 'ok';
    if (s.estado === 'concluida') [estado, cls] = ['Concluída', 'ok'];
    else if (s.estado === 'encerrada') [estado, cls] = [ultimo?.motivo === 'saida' ? 'Saiu da pista' : ultimo?.motivo === 'contramao' ? 'Contramão' : 'Encerrada', 'erro'];
    else if (!this.rodando) [estado, cls] = ['Pausado', ''];
    else if (s.telemetria.perdida) [estado, cls] = ['Linha perdida', 'aviso'];
    this.hud.estado.textContent = estado;
    this.hud.estado.dataset.estado = cls;
  }

  // Cabeçalho

  private montarSeletorPistas(): void {
    const sel = document.getElementById('sel-pista') as HTMLSelectElement;
    sel.innerHTML = '';
    for (const [grupo, ids] of GRUPOS_PISTAS) {
      const og = el('optgroup', { label: grupo });
      for (const id of ids) {
        const p = this.pistas.get(id);
        if (p) og.appendChild(el('option', { value: id }, `${p.def.nome} (${num(p.comprimento, 1)} m)`));
      }
      sel.appendChild(og);
    }
  }

  atualizarCabecalho(): void {
    const exec = document.getElementById('bt-executar') as HTMLButtonElement;
    exec.innerHTML = '';
    exec.append(icone(this.rodando ? 'pausar' : 'iniciar', 16), this.rodando ? 'Pausar' : 'Iniciar');
    const sel = document.getElementById('sel-pista') as HTMLSelectElement;
    for (const o of sel.querySelectorAll('option')) {
      const bloqueada = !!this.pistasPermitidas && !this.pistasPermitidas.has(o.value) && o.value !== 'sintonia';
      o.disabled = bloqueada;
      o.textContent = (o.textContent ?? '').replace(' (só na corrida)', '') + (bloqueada ? ' (só na corrida)' : '');
    }
    for (const b of document.querySelectorAll<HTMLButtonElement>('#grupo-fisico button')) {
      b.disabled = this.loja.emTemporada;
      b.title = this.loja.emTemporada ? 'Fixo durante a temporada do campeonato' : b.title;
    }
    const trava = this.atividade.travaPista;
    sel.disabled = !!trava;
    sel.value = trava ? this.pistaExibida.def.id : this.pistaSelecionada.def.id;
    const aviso = document.getElementById('aviso-pista') as HTMLElement;
    aviso.classList.toggle('oculto', !trava);
    aviso.innerHTML = '';
    aviso.title = trava ? `Pista travada: ${trava}. Volte à aba Pilotar para escolher outra.` : '';
    if (trava) aviso.append(icone('cadeado', 15));
    for (const f of this.aoMudarEstado) f();
  }

  private ligarCabecalho(): void {
    const selPista = document.getElementById('sel-pista') as HTMLSelectElement;
    selPista.addEventListener('change', () => {
      const p = this.pistas.get(selPista.value);
      if (!p) return;
      this.pistaSelecionada = p;
      if (this.atividade === this.atividadePilotar) this.reiniciarPilotar();
      this.atualizarCabecalho();
      avisar(`Pista ${p.def.nome} selecionada.`, 'info', { chave: 'pista' });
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
    const icones: Record<ModoCamera, [NomeIcone, string]> = { topo: ['mapa', 'Cima'], livre: ['camera', 'Livre'], seguir: ['video', 'Seguir'] };
    for (const b of grupoCamera.querySelectorAll<HTMLButtonElement>('button')) {
      const [ic] = icones[b.dataset.camera as ModoCamera];
      b.append(icone(ic, 16));
    }
    grupoCamera.addEventListener('click', (ev) => {
      const m = (ev.target as HTMLElement).closest('button')?.dataset.camera as ModoCamera | undefined;
      if (m) this.definirCamera(m);
    });
    this.marcarCamera();

    (document.getElementById('bt-executar') as HTMLElement).addEventListener('click', () => (this.rodando ? this.pausar() : this.iniciar()));
    const btReiniciar = document.getElementById('bt-reiniciar') as HTMLElement;
    btReiniciar.appendChild(icone('reiniciar', 16));
    btReiniciar.addEventListener('click', () => this.reiniciar());
    (document.getElementById('ic-velocidade') as HTMLElement).appendChild(icone('medidor', 16));
    (document.getElementById('ic-fim') as HTMLElement).appendChild(icone('bandeira', 16));
    const selVel = document.getElementById('sel-velocidade') as HTMLSelectElement;
    selVel.addEventListener('change', () => {
      this.velocidade = Number(selVel.value);
      avisar(`Velocidade da simulação: ${selVel.selectedOptions[0].textContent}.`, 'info', { chave: 'velocidade', duracao: 1800 });
    });
    const selFim = document.getElementById('sel-fim') as HTMLSelectElement;
    selFim.addEventListener('change', () => {
      this.modoFim = selFim.value as 'parar' | 'repetir';
      if (this.principal) this.principal.sim.opcoes.aoFimDaVolta = this.modoFim;
      avisar(this.modoFim === 'repetir' ? 'Ao fim de cada volta, o robô recomeça.' : 'Ao fim da volta, a corrida para.', 'info', { chave: 'fim' });
    });
    const btTrilha = document.getElementById('bt-trilha') as HTMLButtonElement;
    btTrilha.appendChild(icone('trilha', 16));
    btTrilha.addEventListener('click', () => {
      this.trilhaAtiva = !this.trilhaAtiva;
      this.cena.trilhaVisivel = this.trilhaAtiva;
      btTrilha.setAttribute('aria-pressed', String(this.trilhaAtiva));
    });

    const grupoModo = document.getElementById('grupo-modo') as HTMLElement;
    const marcarModo = () => {
      for (const b of grupoModo.querySelectorAll<HTMLButtonElement>('button')) b.setAttribute('aria-pressed', String((b.dataset.modo === 'avancado') === modoAvancado()));
    };
    grupoModo.addEventListener('click', (ev) => {
      const m = (ev.target as HTMLElement).closest('button')?.dataset.modo;
      if (!m || (m === 'avancado') === modoAvancado()) return;
      definirModoAvancado(m === 'avancado');
      avisar(m === 'avancado' ? 'Modo avançado: todas as opções estão visíveis.' : 'Modo básico: só o essencial do PID e do AG.', 'info', { chave: 'modo' });
    });
    aoMudarModo(marcarModo);
    marcarModo();

    const grupoFisico = document.getElementById('grupo-fisico') as HTMLElement;
    const marcarFisico = () => {
      for (const b of grupoFisico.querySelectorAll<HTMLButtonElement>('button')) b.setAttribute('aria-pressed', String(b.dataset.fisico === this.loja.valores.modoFisico));
    };
    grupoFisico.addEventListener('click', (ev) => {
      const m = (ev.target as HTMLElement).closest('button')?.dataset.fisico as ModoFisico | undefined;
      if (!m || m === this.loja.valores.modoFisico) return;
      this.loja.aplicarModo(m);
      avisar(`Robô ${MODOS[m].nome.toLowerCase()}: ${MODOS[m].descricao}`, m === 'real' ? 'aviso' : 'info', {
        chave: 'fisico', acao: { rotulo: 'Desfazer', executar: () => this.loja.desfazer() },
      });
    });
    this.loja.aoMudar(marcarFisico);
    marcarFisico();

    const palco = document.getElementById('palco') as HTMLElement;
    const ctrlCamera = el('div', { class: 'controles-camera oculto' });
    const rotuloZoom = el('span', { class: 'etiqueta destaque' });
    const btCentro = el('button', { type: 'button', class: 'botao pequeno', title: 'Voltar a ver a pista inteira' }, icone('mapa', 14), 'Recentralizar');
    btCentro.addEventListener('click', () => this.cena.recentralizar());
    ctrlCamera.append(rotuloZoom, btCentro);
    palco.appendChild(ctrlCamera);
    this.cena.aoMudarZoom = (z) => {
      ctrlCamera.classList.toggle('oculto', z <= 1.01);
      rotuloZoom.textContent = `Zoom ${num(z, 1)}x, seguindo o robô`;
    };

    const btConfig = document.getElementById('bt-config') as HTMLElement;
    btConfig.appendChild(icone('engrenagem', 17));
    btConfig.addEventListener('click', () => this.abrirConfiguracoes());

    window.addEventListener('keydown', (ev) => {
      const alvo = ev.target as HTMLElement;
      if (alvo.tagName === 'INPUT' || alvo.tagName === 'SELECT' || alvo.tagName === 'TEXTAREA' || document.querySelector('dialog[open]')) return;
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

  definirCamera(m: ModoCamera): void {
    this.cena.definirCamera(m);
    this.marcarCamera();
  }

  private marcarCamera(): void {
    for (const b of document.querySelectorAll<HTMLButtonElement>('#grupo-camera button')) b.setAttribute('aria-pressed', String(b.dataset.camera === this.cena.modoCamera));
  }

  // Painel lateral: redimensionar e recolher

  private ligarPainel(): void {
    const principal = document.getElementById('principal') as HTMLElement;
    const divisor = document.getElementById('divisor') as HTMLElement;
    const btRecolher = document.getElementById('bt-recolher') as HTMLButtonElement;
    let largura = 540;
    let recolhido = false;
    try {
      const salvo = JSON.parse(localStorage.getItem(CHAVE_PAINEL) ?? '{}') as { largura?: number; recolhido?: boolean };
      largura = salvo.largura ?? largura;
      recolhido = !!salvo.recolhido;
    } catch {
      // Padrão.
    }
    const aplicar = () => {
      largura = Math.max(380, Math.min(820, largura, window.innerWidth - 420));
      principal.style.setProperty('--largura-painel', `${largura}px`);
      principal.classList.toggle('recolhido', recolhido);
      btRecolher.innerHTML = '';
      btRecolher.appendChild(icone(recolhido ? 'expandir' : 'recolher', 17));
      btRecolher.title = recolhido ? 'Expandir o painel' : 'Recolher o painel';
      try {
        localStorage.setItem(CHAVE_PAINEL, JSON.stringify({ largura, recolhido }));
      } catch {
        // Sem armazenamento.
      }
    };
    this.expandirPainel = () => {
      if (!recolhido) return;
      recolhido = false;
      aplicar();
    };
    btRecolher.addEventListener('click', () => {
      recolhido = !recolhido;
      aplicar();
    });
    divisor.addEventListener('pointerdown', (ev) => {
      divisor.setPointerCapture(ev.pointerId);
      divisor.classList.add('arrastando');
      const mover = (e: PointerEvent) => {
        largura = window.innerWidth - e.clientX;
        aplicar();
      };
      const soltar = () => {
        divisor.classList.remove('arrastando');
        divisor.removeEventListener('pointermove', mover);
        divisor.removeEventListener('pointerup', soltar);
      };
      divisor.addEventListener('pointermove', mover);
      divisor.addEventListener('pointerup', soltar);
    });
    divisor.addEventListener('keydown', (ev) => {
      if (ev.key === 'ArrowLeft') largura += 20;
      else if (ev.key === 'ArrowRight') largura -= 20;
      else return;
      ev.preventDefault();
      aplicar();
    });
    window.addEventListener('resize', aplicar);
    aplicar();
  }
}
