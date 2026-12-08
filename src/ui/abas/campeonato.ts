/**
 * Aba Campeonato: temporada com condições fixas, equipes por método de sintonia
 * e as oito etapas em sequência. O troféu só vale para a corrida limpa.
 */
import {
  EQUIPES, ETAPAS, GANHOS_BASE, NIVEIS, PISTAS_TREINO, condicoesDoNivel, correrEtapa, criarSimulacaoEtapa, etapasVencidas, falhou,
  medalha, novaCampanha, proximaEtapa, registrarEtapa, resultadoDaSimulacao, tempoTotal, terminou, velocidadeDaEquipe,
  type Campanha, type IdEquipe, type Medalha, type Nivel,
} from '../../nucleo/campeonato';
import type { Genes } from '../../nucleo/genetico';
import type { Parametros } from '../estado';
import type { Simulacao } from '../../nucleo/simulacao';
import { tabelaZN } from '../../nucleo/zieglerNichols';
import type { Aba, Aplicacao, Atividade } from '../aplicacao';
import { avisar, botao, confirmar, criarInterruptor, criarObservar, criarSecao, el, num } from '../componentes';
import { icone } from '../icones';

const CHAVE_RECORDES = 'seguidor.campeonato.recordes.v2';
const NOMES_MEDALHA: Record<Exclude<Medalha, null>, string> = { ouro: 'Ouro', prata: 'Prata', bronze: 'Bronze' };

interface Recorde {
  equipe: IdEquipe;
  medalha: Medalha;
  vencidas: number;
  tempo: number;
  ganhos: Genes;
  data: string;
  /** Tempo de cada etapa vencida, para comparar com o recorde. */
  tempos?: number[];
}

export function criarAbaCampeonato(app: Aplicacao): Aba {
  const raiz = el('div', {});
  const loja = app.loja;

  criarObservar(raiz, [
    'Escolha um nível: o robô fica fixo durante a temporada e só os ganhos do PID podem mudar. Na velocidade livre, a velocidade base também é sua escolha, e vence o menor tempo total.',
    'Primeiro corra a equipe Base, com os ganhos padrão. Depois sintonize nas pistas fáceis e médias (à mão, com Ziegler-Nichols ou com o algoritmo genético) e inscreva cada sintonia na sua equipe.',
    'Cada equipe corre as oito etapas com os mesmos ganhos: é um teste de generalização, porque as difíceis e as extremas nunca são usadas para sintonizar.',
    'Se a equipe falhar, você pode ressintonizar e continuar daquela etapa, mas o troféu só vale para a corrida limpa: os mesmos ganhos do início ao fim, sem falhar.',
  ], true);

  // Temporada
  let nivel: Nivel | null = null;
  let anteriores: Parametros | null = null;
  let nivelEscolhido = NIVEIS[0];
  const cartaoTemporada = el('div', { class: 'cartao cartao-temporada' });
  raiz.appendChild(cartaoTemporada);

  // Equipes e placar
  const campanhas = new Map<IdEquipe, Campanha>();
  const inscritos = new Map<IdEquipe, Genes>([['base', { ...GANHOS_BASE }]]);
  let correndo: { equipe: IdEquipe; indice: number; sim: Simulacao } | null = null;
  let rapido = false;
  const secPassos = criarSecao(raiz, 'Roteiro');
  const passos = el('ol', { class: 'passos' });
  secPassos.appendChild(passos);
  const secEquipes = criarSecao(raiz, 'Equipes', [], {});
  secEquipes.appendChild(criarInterruptor(secEquipes, 'Resultado rápido', 'Calcula as etapas sem animação, em poucos segundos.', () => rapido, (v) => (rapido = v)).raiz);
  const listaEquipes = el('div', { class: 'equipes' });
  secEquipes.appendChild(listaEquipes);
  const secPlacar = criarSecao(raiz, 'Placar');
  const placar = el('table', { class: 'tabela placar' });
  secPlacar.append(el('div', { class: 'rolagem-tabela', style: 'max-height: none' }, placar));
  const resumo = el('p', { class: 'texto-apoio', style: 'margin-top: 8px' });
  secPlacar.appendChild(resumo);
  const secRecordes = criarSecao(raiz, 'Recordes deste navegador', [], { recolhivel: false });
  const tabelaRecordes = el('table', { class: 'tabela' });
  secRecordes.appendChild(tabelaRecordes);

  const nomePista = (id: string) => app.pistas.get(id)?.def.nome ?? id;

  const atividade: Atividade = {
    nome: 'campeonato',
    travaPista: 'Etapa do campeonato',
    silenciosa: true,
    reiniciar: () => {
      if (correndo) iniciarEtapaAnimada(correndo.equipe, correndo.indice);
    },
    quadro: () => {
      if (!correndo || correndo.sim.emAndamento) return;
      const { equipe, indice, sim } = correndo;
      correndo = null;
      const c = campanhas.get(equipe) as Campanha;
      const r = resultadoDaSimulacao(sim, inscritos.get(equipe) as Genes, c.retentativas + 1);
      registrarEtapa(c, r);
      depoisDaEtapa(equipe, indice);
    },
  };

  // Temporada

  function desenharTemporada() {
    cartaoTemporada.innerHTML = '';
    if (!nivel) {
      const cartaoNivel = (n: Nivel) => {
        const b = el('button', { type: 'button', class: `nivel${n.livre ? ' livre' : ''}`, 'aria-pressed': String(n === nivelEscolhido) },
          el('strong', {}, n.nome), el('small', {}, n.descricao));
        b.addEventListener('click', () => {
          nivelEscolhido = n;
          desenharTemporada();
        });
        return b;
      };
      const opcoes = el('div', {},
        el('p', { class: 'rotulo-grupo-nivel' }, 'Velocidade fixa: complete as oito etapas'),
        el('div', { class: 'niveis' }, ...NIVEIS.filter((n) => !n.livre).map(cartaoNivel)),
        el('p', { class: 'rotulo-grupo-nivel' }, 'Velocidade livre: encontre a corrida mais rápida'),
        el('div', { class: 'niveis' }, ...NIVEIS.filter((n) => n.livre).map(cartaoNivel)));
      cartaoTemporada.append(
        el('div', { class: 'linha-titulo' }, el('strong', {}, icone('trofeu', 16), 'Nova temporada'), el('span', { class: 'etiqueta' }, 'nenhuma temporada')),
        el('p', { class: 'texto-apoio', style: 'margin: 8px 0' }, 'Escolha o nível. Durante a temporada o robô fica fixo e a sintonia só é permitida nas pistas fáceis e médias. Na velocidade livre, a velocidade base também faz parte da sua sintonia.'),
        opcoes,
        el('div', { class: 'linha-botoes' }, botao('Começar temporada', () => comecar(), 'botao primario', '', 'iniciar')),
      );
      return;
    }
    const n = nivel;
    cartaoTemporada.append(
      el('div', { class: 'linha-titulo' }, el('strong', {}, icone('trofeu', 16), `Temporada ${n.nome}`), el('span', { class: 'etiqueta ok' }, 'em andamento')),
      el('div', { class: 'grade-treino' },
        el('span', { class: 'rotulo-treino' }, 'Robô'), el('span', { class: 'valor-treino' }, n.modo === 'real' ? 'Real' : 'Ideal'),
        el('span', { class: 'rotulo-treino' }, 'Velocidade'), el('span', { class: 'valor-treino' }, n.livre ? 'livre: escolha na aba Pilotar ou deixe o AG evoluir' : `${num(n.velocidadeBase, 1)} m/s (fixa)`),
        el('span', { class: 'rotulo-treino' }, 'Tempo limite'), el('span', { class: 'valor-treino' }, `${num(n.fatorTempoLimite, 0)} vezes o tempo de referência por etapa`),
        el('span', { class: 'rotulo-treino' }, 'Treino'), el('span', { class: 'valor-treino' }, PISTAS_TREINO.map(nomePista).join(', ')),
        el('span', { class: 'rotulo-treino' }, 'Etapas'), el('span', { class: 'valor-treino' }, `${ETAPAS.length}, da ${nomePista(ETAPAS[0])} à ${nomePista(ETAPAS[ETAPAS.length - 1])}`)),
      el('div', { class: 'linha-botoes' }, botao('Encerrar temporada', () => encerrar(), 'botao', 'Libera os parâmetros e as pistas', 'parar')),
    );
  }

  function comecar() {
    nivel = nivelEscolhido;
    const { robo, controle } = condicoesDoNivel(nivel);
    const atual = loja.valores.controle;
    const ctrl = { ...controle, kp: atual.kp, ki: atual.ki, kd: atual.kd, velocidadeBase: nivel.livre ? atual.velocidadeBase : controle.velocidadeBase };
    anteriores = loja.iniciarTrava(`Temporada ${nivel.nome}`, robo, ctrl, nivel.modo, nivel.livre ? ['velocidadeBase'] : []);
    app.definirPistasPermitidas([...PISTAS_TREINO]);
    campanhas.clear();
    inscritos.clear();
    inscritos.set('base', { ...GANHOS_BASE });
    avisar(nivel.livre
      ? `Temporada ${nivel.nome} começou: robô fixo, velocidade livre, sintonia nas pistas fáceis e médias.`
      : `Temporada ${nivel.nome} começou: robô e velocidade fixos, sintonia nas pistas fáceis e médias.`, 'sucesso');
    desenharTudo();
  }

  async function encerrar() {
    if (!(await confirmar('Encerrar temporada', 'O placar desta temporada será descartado (os recordes ficam salvos). Os parâmetros voltam a ser editáveis e as pistas são liberadas.', 'Encerrar'))) return;
    pararCorrida();
    nivel = null;
    loja.encerrarTrava(anteriores);
    anteriores = null;
    app.definirPistasPermitidas(null);
    campanhas.clear();
    avisar('Temporada encerrada. Parâmetros e pistas liberados.', 'info');
    desenharTudo();
  }

  // Equipes

  function inscrever(equipe: IdEquipe, g: Genes, descricao: string) {
    inscritos.set(equipe, { kp: g.kp, ki: g.ki, kd: g.kd, ...(nivel?.livre && g.v !== undefined ? { v: g.v } : {}) });
    avisar(`${descricao} inscritos na equipe ${EQUIPES.find((e) => e.id === equipe)?.nome}.`, 'sucesso');
    desenharTudo();
  }

  function estadoEquipe(id: IdEquipe): { texto: string; classe: string } {
    const c = campanhas.get(id);
    if (correndo?.equipe === id) return { texto: `correndo: ${nomePista(ETAPAS[correndo.indice])}`, classe: 'destaque pulsando' };
    if (!inscritos.has(id)) return { texto: 'sem ganhos inscritos', classe: '' };
    if (!c || c.etapas.length === 0) return { texto: 'pronta para correr', classe: '' };
    if (terminou(c)) {
      const m = medalha(c);
      return m ? { texto: `campeã: ${NOMES_MEDALHA[m]}`, classe: `medalha-${m}` } : { texto: `completou com ${c.retentativas} retentativa(s)`, classe: 'ok' };
    }
    if (falhou(c)) {
      const u = c.etapas[c.etapas.length - 1];
      return { texto: `parou na ${nomePista(u.pista)} (${num(u.progresso * 100, 0)}%)`, classe: 'erro' };
    }
    return { texto: `${etapasVencidas(c)} de ${ETAPAS.length} etapas`, classe: 'destaque' };
  }

  function desenharEquipes() {
    listaEquipes.innerHTML = '';
    for (const e of EQUIPES) {
      const g = inscritos.get(e.id);
      const c = campanhas.get(e.id);
      const est = estadoEquipe(e.id);
      const acoes: HTMLElement[] = [];
      if (e.id === 'manual') {
        acoes.push(botao('Inscrever ganhos da aba Pilotar', () => {
          const v = loja.valores.controle;
          inscrever('manual', { kp: v.kp, ki: v.ki, kd: v.kd, v: v.velocidadeBase }, nivel?.livre ? 'Ganhos e velocidade da aba Pilotar' : 'Ganhos da aba Pilotar');
        }, 'botao pequeno', '', 'ajustes'));
      }
      if (e.id === 'zn') {
        const sel = el('select', { class: 'pequeno' }, el('option', { value: '2' }, 'PID'), el('option', { value: '1' }, 'PI'), el('option', { value: '0' }, 'P'));
        acoes.push(sel, botao('Inscrever da tabela', () => {
          if (!app.zn) {
            avisar('Faça primeiro o Ziegler-Nichols (aba ZN) com a temporada ativa.', 'aviso');
            return;
          }
          if (nivel && (app.zn.modo !== nivel.modo || (!nivel.livre && app.zn.velocidadeBase !== nivel.velocidadeBase))) {
            avisar('O Ku e o Pu salvos foram medidos em outras condições. Refaça o Ziegler-Nichols com a temporada ativa.', 'aviso');
            return;
          }
          const l = tabelaZN(app.zn.ku, app.zn.pu)[Number(sel.value)];
          inscrever('zn', { kp: l.kp, ki: l.ki, kd: l.kd, v: app.zn.velocidadeBase }, `Ganhos ${l.tipo} de Ziegler-Nichols`);
        }, 'botao pequeno', '', 'alvo'));
      }
      if (e.id === 'ag') {
        acoes.push(botao('Inscrever o melhor do AG', () => {
          const m = app.melhorAG;
          if (!m) {
            avisar('Treine primeiro o algoritmo genético (aba AG) com a temporada ativa.', 'aviso');
            return;
          }
          if (nivel && (m.modo !== nivel.modo || (!nivel.livre && (m.velocidadeEvoluiu || Math.abs(m.velocidadeBase - nivel.velocidadeBase) > 1e-9)))) {
            avisar('O melhor do AG foi treinado em outras condições. Treine de novo com a temporada ativa (velocidade fixa).', 'aviso');
            return;
          }
          inscrever('ag', { ...m.genes, v: m.genes.v ?? m.velocidadeBase }, `Ganhos do AG (treinados na ${nomePista(m.pista)})`);
        }, 'botao pequeno', '', 'dna'));
      }
      const podeCorrer = !!nivel && !!g && !correndo && !(c && terminou(c));
      if (c && falhou(c)) {
        acoes.push(
          botao('Continuar desta etapa', () => correr(e.id, false), 'botao pequeno primario', 'Corre de novo a etapa em que falhou, com os ganhos inscritos agora (conta como retentativa)', 'iniciar'),
          botao('Recomeçar do início', () => correr(e.id, true), 'botao pequeno', 'Zera a campanha e corre do início com os ganhos inscritos agora', 'reiniciar'),
        );
      } else {
        const b = botao(c && c.etapas.length > 0 && !terminou(c) ? 'Continuar' : c && terminou(c) ? 'Correr de novo' : 'Correr', () => correr(e.id, !!(c && terminou(c))), 'botao pequeno primario', '', 'iniciar');
        b.disabled = !podeCorrer && !(c && terminou(c) && !correndo && !!nivel);
        acoes.push(b);
      }
      if (correndo?.equipe === e.id) acoes.push(botao('Parar', () => pararCorrida(), 'botao pequeno', '', 'parar'));
      listaEquipes.appendChild(el('div', { class: `cartao equipe equipe-${e.id}` },
        el('div', { class: 'linha-titulo' }, el('strong', {}, e.nome), el('span', { class: `etiqueta ${est.classe}` }, est.texto)),
        el('p', { class: 'controle-ajuda', style: 'margin: 4px 0' }, e.descricao),
        el('p', { class: 'mono', style: 'margin: 4px 0; font-size: 12px' }, g ? `Kp ${num(g.kp, 3)}   Ki ${num(g.ki, 3)}   Kd ${num(g.kd, 4)}${nivel ? `   v ${num(velocidadeDaEquipe(nivel, g), 2)} m/s` : ''}` : 'Ganhos ainda não inscritos.'),
        el('div', { class: 'linha-botoes', style: 'margin-top: 4px' }, ...acoes)));
    }
  }

  // Corrida

  function correr(equipe: IdEquipe, doInicio: boolean) {
    if (!nivel) {
      avisar('Comece uma temporada primeiro.', 'aviso');
      return;
    }
    const g = inscritos.get(equipe);
    if (!g) return;
    let c = campanhas.get(equipe);
    if (!c || doInicio) {
      c = novaCampanha(equipe);
      campanhas.set(equipe, c);
    }
    const i = proximaEtapa(c);
    if (rapido) correrRapido(equipe, i);
    else iniciarEtapaAnimada(equipe, i);
  }

  function correrRapido(equipe: IdEquipe, inicio: number) {
    const c = campanhas.get(equipe) as Campanha;
    const g = inscritos.get(equipe) as Genes;
    let i = inicio;
    const passo = () => {
      if (!nivel || i >= ETAPAS.length) return terminarCorrida(equipe);
      const r = correrEtapa(app.pistas.get(ETAPAS[i])!, nivel, g, i, c.retentativas + 1);
      registrarEtapa(c, r);
      desenharTudo();
      if (!r.completa) return terminarCorrida(equipe);
      i++;
      setTimeout(passo, 0);
    };
    passo();
  }

  function iniciarEtapaAnimada(equipe: IdEquipe, indice: number) {
    if (!nivel) return;
    const pista = app.pistas.get(ETAPAS[indice]);
    if (!pista) return;
    if (app.atividadeAtual !== atividade) app.assumir(atividade);
    atividade.travaPista = `Etapa ${indice + 1} de ${ETAPAS.length}: ${pista.def.nome}`;
    app.exibirPista(pista);
    const sim = criarSimulacaoEtapa(pista, nivel, inscritos.get(equipe) as Genes, indice);
    correndo = { equipe, indice, sim };
    const corredor = { sim, modelo: app.modeloSolido };
    app.definirCorredores([corredor], corredor);
    app.iniciar();
    desenharTudo();
  }

  function depoisDaEtapa(equipe: IdEquipe, indice: number) {
    const c = campanhas.get(equipe) as Campanha;
    const r = c.etapas[indice];
    desenharTudo();
    if (r.completa && indice + 1 < ETAPAS.length) {
      avisar(`${nomePista(r.pista)}: completa em ${num(r.tempo, 2)} s.`, 'sucesso', { duracao: 1800 });
      setTimeout(() => {
        if (!correndo && app.atividadeAtual === atividade) iniciarEtapaAnimada(equipe, indice + 1);
      }, 900);
      return;
    }
    terminarCorrida(equipe);
  }

  function terminarCorrida(equipe: IdEquipe) {
    const c = campanhas.get(equipe) as Campanha;
    app.pausar();
    const nome = EQUIPES.find((e) => e.id === equipe)?.nome;
    if (terminou(c)) {
      const m = medalha(c);
      avisar(m ? `Equipe ${nome} completou todas as etapas sem falhar: troféu de ${NOMES_MEDALHA[m]}!` : `Equipe ${nome} chegou ao fim, mas com retentativas: sem troféu.`, m ? 'sucesso' : 'info', { duracao: 6000 });
      salvarRecorde(equipe, c);
    } else if (falhou(c)) {
      const u = c.etapas[c.etapas.length - 1];
      const m = medalha(c);
      avisar(`Equipe ${nome} falhou na ${nomePista(u.pista)}. ${m ? `Corrida limpa até aqui: ${NOMES_MEDALHA[m]}. ` : ''}Ressintonize e continue, ou recomece do início.`, 'erro', { duracao: 6000 });
      salvarRecorde(equipe, c);
    }
    desenharTudo();
  }

  function pararCorrida() {
    correndo = null;
    app.pausar();
    if (app.atividadeAtual === atividade) app.liberar(atividade);
    desenharTudo();
  }

  // Placar e recordes

  function desenharPlacar() {
    placar.innerHTML = '';
    const recorde = nivel?.livre ? recordeDoNivel() : null;
    placar.appendChild(el('tr', {}, el('th', {}, 'Etapa'), ...EQUIPES.map((e) => el('th', {}, e.nome)), ...(nivel?.livre ? [el('th', {}, 'Recorde')] : [])));
    ETAPAS.forEach((id, i) => {
      const linha = el('tr', {}, el('td', {}, `${i + 1}. ${nomePista(id)}`));
      for (const e of EQUIPES) {
        const r = campanhas.get(e.id)?.etapas[i];
        const emCurso = correndo?.equipe === e.id && correndo.indice === i;
        const td = el('td', { class: r ? (r.completa ? 'celula-ok' : 'celula-erro') : '' },
          emCurso ? 'correndo...' : r ? (r.completa ? `${num(r.tempo, 2)} s` : `parou ${num(r.progresso * 100, 0)}%`) : '-');
        if (r) td.title = r.completa ? `Erro RMS ${num(r.erroRMS, 3)}${r.tentativa > 1 ? `, tentativa ${r.tentativa}` : ''}` : `${r.motivo === 'saida' ? 'Saiu da pista' : r.motivo === 'contramao' ? 'Contramão' : 'Tempo esgotado'}`;
        const ref = recorde?.tempos?.[i];
        if (r?.completa && ref !== undefined) {
          const dif = r.tempo - ref;
          td.appendChild(el('small', { class: dif <= 0 ? 'dif-melhor' : 'dif-pior' }, ` ${dif <= 0 ? '' : '+'}${num(dif, 2)}`));
        }
        linha.appendChild(td);
      }
      if (nivel?.livre) linha.appendChild(el('td', { class: 'celula-recorde' }, recorde?.tempos?.[i] !== undefined ? `${num(recorde.tempos[i], 2)} s` : '-'));
      placar.appendChild(linha);
    });
    const total = el('tr', { class: 'linha-total' }, el('td', {}, 'Etapas vencidas'));
    const tempo = el('tr', { class: 'linha-total' }, el('td', {}, 'Tempo total'));
    const premio = el('tr', { class: 'linha-total' }, el('td', {}, 'Troféu'));
    for (const e of EQUIPES) {
      const c = campanhas.get(e.id);
      total.appendChild(el('td', {}, c ? `${etapasVencidas(c)} de ${ETAPAS.length}` : '-'));
      tempo.appendChild(el('td', {}, c && etapasVencidas(c) > 0 ? `${num(tempoTotal(c), 2)} s` : '-'));
      const m = c ? medalha(c) : null;
      premio.appendChild(el('td', {}, m ? el('span', { class: `etiqueta medalha-${m}` }, NOMES_MEDALHA[m]) : c && c.retentativas > 0 ? 'com retentativas' : '-'));
    }
    if (nivel?.livre) {
      total.appendChild(el('td', {}, recorde ? `${recorde.vencidas} de ${ETAPAS.length}` : '-'));
      tempo.appendChild(el('td', {}, recorde ? `${num(recorde.tempo, 2)} s` : '-'));
      premio.appendChild(el('td', {}, recorde ? EQUIPES.find((e) => e.id === recorde.equipe)?.nome ?? '' : '-'));
    }
    placar.append(total, tempo, premio);

    const corridas = EQUIPES.map((e) => ({ e, c: campanhas.get(e.id) })).filter((x) => x.c && x.c.etapas.length > 0);
    const aBater = recorde && recorde.vencidas === ETAPAS.length
      ? ` Recorde a bater: ${num(recorde.tempo, 2)} s (${EQUIPES.find((e) => e.id === recorde.equipe)?.nome}, v = ${num(recorde.ganhos.v ?? 0, 2)} m/s).`
      : nivel?.livre ? ' Ainda não há recorde de corrida limpa neste nível.' : '';
    if (corridas.length === 0) {
      resumo.textContent = (nivel ? 'Nenhuma equipe correu ainda. Comece pela Base.' : 'Comece uma temporada para correr.') + aBater;
      return;
    }
    const melhor = corridas.reduce((a, b) => (etapasVencidas(b.c as Campanha) > etapasVencidas(a.c as Campanha) ? b : a));
    resumo.textContent = `Mais longe até agora: ${melhor.e.nome}, com ${etapasVencidas(melhor.c as Campanha)} de ${ETAPAS.length} etapas.` + aBater;
  }

  function carregarRecordes(): Record<string, Recorde[]> {
    try {
      return JSON.parse(localStorage.getItem(CHAVE_RECORDES) ?? '{}') as Record<string, Recorde[]>;
    } catch {
      return {};
    }
  }

  function salvarRecorde(equipe: IdEquipe, c: Campanha) {
    if (!nivel || c.retentativas > 0) return;
    const todos = carregarRecordes();
    const lista = todos[nivel.id] ?? [];
    const novo: Recorde = {
      equipe, medalha: medalha(c), vencidas: etapasVencidas(c), tempo: tempoTotal(c), data: new Date().toISOString(),
      ganhos: { ...(inscritos.get(equipe) as Genes), v: velocidadeDaEquipe(nivel, inscritos.get(equipe) as Genes) },
      tempos: c.etapas.filter((e) => e.completa).map((e) => e.tempo),
    };
    const anteriorDoNivel = recordeDoNivel();
    const atual = lista.find((r) => r.equipe === equipe);
    const melhor = !atual || novo.vencidas > atual.vencidas || (novo.vencidas === atual.vencidas && novo.tempo < atual.tempo);
    if (!melhor) return;
    todos[nivel.id] = [...lista.filter((r) => r.equipe !== equipe), novo];
    try {
      localStorage.setItem(CHAVE_RECORDES, JSON.stringify(todos));
    } catch {
      // Sem armazenamento.
    }
    if (nivel.livre && novo.vencidas === ETAPAS.length && (!anteriorDoNivel || anteriorDoNivel.vencidas < ETAPAS.length || novo.tempo < anteriorDoNivel.tempo)) {
      avisar(`Novo recorde absoluto em ${nivel.nome}: ${num(novo.tempo, 2)} s!`, 'sucesso', { duracao: 6000 });
    } else if (atual) {
      avisar(`Novo recorde da equipe ${EQUIPES.find((e) => e.id === equipe)?.nome} no nível ${nivel.nome}.`, 'sucesso');
    }
  }

  /** Melhor corrida já registrada no nível atual (mais etapas, depois menor tempo). */
  function recordeDoNivel(): Recorde | null {
    if (!nivel) return null;
    const lista = carregarRecordes()[nivel.id] ?? [];
    return lista.reduce<Recorde | null>((m, r) => (!m || r.vencidas > m.vencidas || (r.vencidas === m.vencidas && r.tempo < m.tempo) ? r : m), null);
  }

  function desenharRecordes() {
    const todos = carregarRecordes();
    tabelaRecordes.innerHTML = '';
    tabelaRecordes.appendChild(el('tr', {}, ...['Nível', 'Equipe', 'Etapas limpas', 'Tempo', 'v (m/s)', 'Troféu'].map((t) => el('th', {}, t))));
    let algum = false;
    for (const n of NIVEIS) {
      for (const r of (todos[n.id] ?? []).sort((a, b) => b.vencidas - a.vencidas || a.tempo - b.tempo)) {
        algum = true;
        tabelaRecordes.appendChild(el('tr', {}, el('td', {}, n.nome), el('td', {}, EQUIPES.find((e) => e.id === r.equipe)?.nome ?? r.equipe),
          el('td', {}, `${r.vencidas} de ${ETAPAS.length}`), el('td', {}, `${num(r.tempo, 2)} s`), el('td', {}, r.ganhos.v !== undefined ? num(r.ganhos.v, 2) : '-'),
          el('td', {}, r.medalha ? el('span', { class: `etiqueta medalha-${r.medalha}` }, NOMES_MEDALHA[r.medalha]) : '-')));
      }
    }
    if (!algum) tabelaRecordes.appendChild(el('tr', {}, el('td', { colspan: '6' }, 'Nenhum recorde ainda. Só corridas limpas entram aqui.')));
  }

  function desenharPassos() {
    const feito = (id: IdEquipe) => (campanhas.get(id)?.etapas.length ?? 0) > 0;
    const itens: [string, boolean][] = [
      ['Comece uma temporada escolhendo o nível.', !!nivel],
      ['Corra a equipe Base, com os ganhos padrão: até onde ela chega?', feito('base')],
      ['Sintonize nas pistas fáceis e médias, à mão (aba Pilotar) ou com Ziegler-Nichols, inscreva e corra.', feito('manual') || feito('zn')],
      [nivel?.livre ? 'Treine o algoritmo genético (pode ligar "A velocidade também evolui"), inscreva o melhor e corra.' : 'Treine o algoritmo genético numa pista de treino, inscreva o melhor e corra.', feito('ag')],
      ['Compare no placar: qual método foi mais longe e mais rápido?', EQUIPES.every((e) => feito(e.id))],
    ];
    passos.innerHTML = '';
    const atual = itens.findIndex(([, f]) => !f);
    itens.forEach(([t, f], i) => passos.appendChild(el('li', { class: f ? 'feito' : i === atual ? 'atual' : '' }, t)));
  }

  function desenharTudo() {
    desenharTemporada();
    desenharPassos();
    desenharEquipes();
    desenharPlacar();
    desenharRecordes();
  }
  desenharTudo();

  return {
    id: 'campeonato',
    titulo: 'Campeonato',
    icone: 'trofeu',
    raiz,
    ativar() {
      desenharTudo();
    },
    desativar() {
      if (correndo) pararCorrida();
      app.liberar(atividade);
    },
  };
}
