/**
 * Aba Algoritmo genético: execução no Worker, robôs semitransparentes na pista,
 * convergência e dispersão. No modo básico, a faixa de busca é automática.
 */
import { objetosParaCSV } from '../../nucleo/csv';
import {
  APTIDAO_INCOMPLETA, CONFIG_AG_PADRAO, FAIXAS_PADRAO, GENES, criarSimulacaoAvaliacao, faixasDeReferencia, linhasGeracoes,
  linhasIndividuos, pesosDeSuavidade, type ConfigAG, type Faixas, type Genes, type ResultadoGeracao,
} from '../../nucleo/genetico';
import { tabelaZN } from '../../nucleo/zieglerNichols';
import type { MensagemDoAG, MensagemParaAG } from '../../trabalhadores/ag.worker';
import type { Aba, Aplicacao, Atividade, Corredor } from '../aplicacao';
import {
  avisar, baixarArquivo, botao, criarControle, criarInterruptor, criarMetricas, criarObservar, criarSecao, el, formula, lerNumero, num,
  sigla, type Controle,
} from '../componentes';
import { Grafico, GraficoDispersao, criarLegenda } from '../grafico';
import { aoMudarModo, modoAvancado } from '../modo';
import { ModeloRobo } from '../modeloRobo';

type TipoSemeadura = 'aleatoria' | 'manual' | 'zn' | 'ambos';
const COR_COMPLETA = 0x2563eb;
const COR_INCOMPLETA = 0xdc2626;

export function criarAbaGenetico(app: Aplicacao): Aba {
  const raiz = el('div', {});
  const loja = app.loja;

  criarObservar(raiz, [
    el('span', {}, 'O ', sigla('AG', 'Algoritmo Genético'), ' testa vários robôs, cada um com seus ganhos (Kp, Ki, Kd). Os melhores têm mais chance de passar seus ganhos para a próxima geração, misturados e com pequenas mutações.'),
    'Na pista: o robô sólido com anel laranja é o melhor da geração; os azuis transparentes completaram a volta e os vermelhos saíram da pista.',
    'A aptidão F mede o desempenho: menor é melhor. Quem completa a volta sempre vence quem não completa.',
    'No gráfico Kp x Kd, os pontos se juntam numa região à medida que a população converge.',
    'Ganhos ótimos numa pista podem falhar em outra: aplique o melhor e teste em outras pistas.',
  ]);

  // Execução e estado
  const secExec = criarSecao(raiz, 'Execução');
  const pistaInfo = el('p', { class: 'texto-apoio' });
  const btIniciar = botao('Iniciar', () => iniciar(), 'botao primario', '', 'iniciar');
  const btParar = botao('Parar', () => parar('Busca interrompida.', 'info'), 'botao', '', 'parar');
  const btAplicar = botao('Aplicar o melhor', () => aplicarMelhor(), 'botao', 'Usa os ganhos do melhor indivíduo na aba Pilotar', 'sucesso');
  btParar.disabled = true;
  btAplicar.disabled = true;
  secExec.append(pistaInfo, el('div', { class: 'linha-botoes', style: 'margin: 0 0 10px' }, btIniciar, btParar, btAplicar));
  const [mGeracao, mAvaliados, mMelhorF, mExibida] = criarMetricas(secExec, ['Geração', 'Avaliados', 'Melhor F', 'Na pista']);
  const estado = el('p', { class: 'texto-apoio', style: 'margin-top: 8px' }, 'Pronto.');
  const melhorTexto = el('p', { class: 'cartao mono', style: 'font-size: 12px; margin: 0' }, 'Melhor indivíduo: -');
  const btPular = botao('Pular para a última geração', () => pularParaUltima(), 'botao pequeno', '', 'pular');
  btPular.disabled = true;
  secExec.append(estado, melhorTexto, el('div', { class: 'linha-botoes' }, btPular));

  // Gráficos
  const secConv = criarSecao(raiz, 'Convergência', [
    botao('CSV gerações', () => exportar('geracoes'), 'botao pequeno', '', 'baixar'),
    botao('CSV indivíduos', () => exportar('individuos'), 'botao pequeno', '', 'baixar'),
  ]);
  const gConv = new Grafico(secConv, { altura: 160, rotuloX: 'geração', rotuloY: 'aptidão F' });
  const sMelhor = gConv.adicionarSerie('melhor', '#0f766e');
  const sMedia = gConv.adicionarSerie('média', '#6b7280', { tracejada: true });
  criarLegenda(secConv, [
    { nome: 'melhor da geração', cor: '#0f766e', series: [sMelhor], grafico: gConv },
    { nome: 'média das voltas completas', cor: '#6b7280', series: [sMedia], grafico: gConv },
  ]);
  const secDisp = criarSecao(raiz, 'População: Kp x Kd');
  const gDisp = new GraficoDispersao(secDisp, 'Kp (m/s)', 'Kd (m)', 200);
  secDisp.appendChild(el('p', { class: 'controle-ajuda' }, 'Mais escuro é melhor. Círculo vermelho: melhor indivíduo. Cinza claro: não completou a volta.'));

  // Configuração
  const cfg: ConfigAG = structuredClone(CONFIG_AG_PADRAO);
  let suavidade = 0.5;
  let semeadura: TipoSemeadura = 'aleatoria';
  let robosExibidos = 10;
  let modoRapido = false;
  let faixaEditada = false;
  const controles: Controle[] = [];

  const secCfg = criarSecao(raiz, 'Configuração');
  secCfg.append(
    el('p', { class: 'texto-apoio' }, 'Aptidão de cada robô (menor é melhor):'),
    formula(String.raw`F = \begin{cases} w_t\,\dfrac{t_{volta}}{t_{ref}} + w_e\,e_{RMS} & \text{volta completa} \\[4pt] 2 + (1 - \text{fração percorrida}) & \text{saiu, contramão ou tempo esgotado} \end{cases}`, true),
    el('p', { class: 'controle-ajuda' }, 't_ref é o comprimento da pista dividido pela velocidade base. w_t e w_e são os pesos do tempo e do erro.'),
  );
  const pesos = el('p', { class: 'cartao mono', style: 'font-size: 12px; margin: 8px 0' });
  secCfg.appendChild(pesos);
  controles.push(
    criarControle(secCfg, {
      rotulo: 'Rápido ou suave', unidade: '0 rápido, 1 suave', ajuda: 'Perto de 0 o AG prefere voltas rápidas; perto de 1, robôs que ficam em cima da linha.',
      min: 0, max: 1, passo: 0.05, casas: 2,
      obter: () => suavidade, definir: (v) => { suavidade = v; atualizar(); }, padrao: () => 0.5,
    }),
  );
  const selSemeadura = el('select', {},
    el('option', { value: 'aleatoria' }, 'Aleatória'),
    el('option', { value: 'manual' }, 'A partir dos ganhos da aba Pilotar'),
    el('option', { value: 'zn' }, 'A partir do Ziegler-Nichols'),
    el('option', { value: 'ambos' }, 'A partir dos dois'),
  );
  selSemeadura.addEventListener('change', () => (semeadura = selSemeadura.value as TipoSemeadura));
  secCfg.append(
    el('label', { class: 'campo', style: 'margin: 6px 0' }, 'População inicial', selSemeadura),
    el('p', { class: 'controle-ajuda' }, 'Semeada: metade dos robôs começa com os ganhos escolhidos e pequenas variações; a outra metade é aleatória.'),
  );
  const campo = (rotulo: string, ajuda: string, min: number, max: number, obter: () => number, definir: (v: number) => void, padrao: number, avancado = false) =>
    criarControle(secCfg, { rotulo, ajuda, min, max, passo: 1, inteiro: true, casas: 0, somenteCampo: true, avancado, obter, definir: (v) => { definir(v); atualizar(); }, padrao: () => padrao });
  controles.push(
    campo('Tamanho da população', 'Robôs testados em cada geração (4 a 100).', 4, 100, () => cfg.populacao, (v) => {
      cfg.populacao = v;
      cfg.elites = Math.min(cfg.elites, v - 1);
    }, CONFIG_AG_PADRAO.populacao),
    campo('Máximo de gerações', 'A busca para ao chegar aqui (1 a 200).', 1, 200, () => cfg.geracoes, (v) => (cfg.geracoes = v), CONFIG_AG_PADRAO.geracoes),
    campo('Robôs na pista', 'Quantos dos melhores de cada geração aparecem correndo (1 a 20).', 1, 20, () => robosExibidos, (v) => (robosExibidos = v), 10),
    criarInterruptor(secCfg, 'Modo rápido', 'Sem animação: mostra só o caminho do melhor robô de cada geração.', () => modoRapido, (v) => {
      modoRapido = v;
      if (v) animando = false;
      if (historico.length) mostrar(historico[historico.length - 1]);
    }),
    criarControle(secCfg, {
      rotulo: 'Taxa de mutação', ajuda: 'Chance de cada ganho de um filho receber uma pequena perturbação aleatória.',
      min: 0, max: 1, passo: 0.01, casas: 2, avancado: true,
      obter: () => cfg.taxaMutacao, definir: (v) => { cfg.taxaMutacao = v; atualizar(); }, padrao: () => CONFIG_AG_PADRAO.taxaMutacao,
    }),
    campo('Elites', 'Melhores robôs copiados sem mudança para a próxima geração (menor que a população).', 0, 99, () => cfg.elites, (v) => (cfg.elites = Math.min(v, cfg.populacao - 1)), CONFIG_AG_PADRAO.elites, true),
    campo('Paciência', 'Para depois de tantas gerações sem melhora.', 1, 200, () => cfg.paciencia, (v) => (cfg.paciencia = v), CONFIG_AG_PADRAO.paciencia, true),
    campo('Semente', 'A mesma semente repete exatamente a mesma busca.', 0, 999999, () => cfg.semente, (v) => (cfg.semente = v), CONFIG_AG_PADRAO.semente, true),
  );

  // Faixa de busca
  const secFaixa = criarSecao(raiz, 'Faixa de busca', [
    botao('Sugerir', () => {
      faixaEditada = false;
      sugerirFaixas();
      avisar('Faixa de busca sugerida novamente.', 'sucesso');
    }, 'botao pequeno avancado', 'De 0 a 3 vezes os ganhos PID de Ziegler-Nichols, ou a faixa padrão'),
  ]);
  const origemFaixa = el('p', { class: 'controle-ajuda' });
  const tabelaFaixa = el('table', { class: 'tabela' });
  secFaixa.append(origemFaixa, tabelaFaixa);
  const camposFaixa = {} as Record<keyof Genes, [HTMLInputElement, HTMLInputElement]>;
  tabelaFaixa.appendChild(el('tr', {}, el('th', {}, 'Ganho'), el('th', {}, 'Mínimo'), el('th', {}, 'Máximo')));
  for (const g of GENES) {
    const a = el('input', { type: 'text', inputmode: 'decimal', style: 'width: 100%' });
    const b = el('input', { type: 'text', inputmode: 'decimal', style: 'width: 100%' });
    for (const [i, cx] of [a, b].entries()) {
      cx.addEventListener('change', () => {
        const v = lerNumero(cx.value);
        const nova: [number, number] = [...cfg.faixas[g]];
        nova[i] = v;
        if (!Number.isFinite(v) || v < 0 || nova[1] < nova[0]) {
          avisar('Use números maiores ou iguais a zero, com o máximo maior que o mínimo.', 'aviso');
          desenharFaixas();
          return;
        }
        cfg.faixas[g] = nova;
        faixaEditada = true;
        desenharFaixas();
        avisar('Faixa de busca alterada.', 'sucesso');
      });
    }
    camposFaixa[g] = [a, b];
    tabelaFaixa.appendChild(el('tr', {}, el('td', {}, g === 'kp' ? 'Kp' : g === 'ki' ? 'Ki' : 'Kd'), el('td', {}, a), el('td', {}, b)));
  }

  function faixaAutomatica(): { faixas: Faixas; origem: string } {
    if (app.zn) {
      const pid = tabelaZN(app.zn.ku, app.zn.pu)[2];
      return { faixas: faixasDeReferencia(pid), origem: 'de 0 a 3 vezes os ganhos PID do Ziegler-Nichols' };
    }
    return { faixas: structuredClone(FAIXAS_PADRAO), origem: 'faixa padrão (faça o Ziegler-Nichols para uma sugestão melhor)' };
  }

  function sugerirFaixas() {
    if (faixaEditada && modoAvancado()) return;
    cfg.faixas = faixaAutomatica().faixas;
    desenharFaixas();
  }

  function desenharFaixas() {
    const automatica = !modoAvancado() || !faixaEditada;
    for (const g of GENES) {
      camposFaixa[g][0].value = num(cfg.faixas[g][0], 4);
      camposFaixa[g][1].value = num(cfg.faixas[g][1], 4);
      camposFaixa[g][0].disabled = !modoAvancado();
      camposFaixa[g][1].disabled = !modoAvancado();
    }
    origemFaixa.textContent = automatica
      ? `Automática: ${faixaAutomatica().origem}.${modoAvancado() ? '' : ' No modo avançado é possível editar.'}`
      : 'Editada por você.';
  }
  sugerirFaixas();
  app.aoMudarZN.add(() => {
    if (!rodando) sugerirFaixas();
  });
  aoMudarModo(() => {
    sugerirFaixas();
    desenharFaixas();
  });

  function atualizar() {
    const p = pesosDeSuavidade(suavidade);
    pesos.textContent = `w_t = ${num(p.pesoTempo, 2)}   w_e = ${num(p.pesoErro, 2)}   tempo limite: ${num(cfg.fatorTempoLimite, 0)} t_ref`;
    for (const c of controles) c.atualizar();
  }
  atualizar();

  // Worker, histórico e reprodução das gerações
  let worker: Worker | null = null;
  let rodando = false;
  const historico: ResultadoGeracao[] = [];
  let configExecucao: ConfigAG | null = null;
  let controleExecucao = loja.valores.controle;
  let roboExecucao = loja.valores.robo;
  let pistaExecucao = app.pistaSelecionada;
  let exibida = -1;
  let animando = false;

  const atividade: Atividade = {
    nome: 'algoritmo-genetico',
    travaPista: 'Pista da busca do algoritmo genético',
    silenciosa: true,
    reiniciar: () => {
      if (exibida >= 0) mostrar(historico[exibida]);
    },
    quadro: () => {
      if (!animando) return;
      if (app.corredores.every((c) => !c.sim.emAndamento)) {
        animando = false;
        // Reprodução em sequência: passa para a próxima geração já avaliada.
        if (exibida + 1 < historico.length) mostrar(historico[exibida + 1]);
      }
    },
  };

  function sementesIniciais(): Genes[] {
    const manual = { kp: loja.valores.controle.kp, ki: loja.valores.controle.ki, kd: loja.valores.controle.kd };
    const pid = app.zn ? tabelaZN(app.zn.ku, app.zn.pu)[2] : null;
    const zn = pid ? [{ kp: pid.kp, ki: pid.ki, kd: pid.kd }] : [];
    if (semeadura === 'manual') return [manual];
    if (semeadura === 'zn') return zn;
    if (semeadura === 'ambos') return [manual, ...zn];
    return [];
  }

  function iniciar() {
    if ((semeadura === 'zn' || semeadura === 'ambos') && !app.zn) avisar('Ainda não há resultado de Ziegler-Nichols: a semente de ZN foi ignorada.', 'aviso');
    sugerirFaixas();
    worker?.terminate();
    worker = new Worker(new URL('../../trabalhadores/ag.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (ev: MessageEvent<MensagemDoAG>) => receber(ev.data);
    pistaExecucao = app.pistaSelecionada;
    controleExecucao = { ...loja.valores.controle };
    roboExecucao = { ...loja.valores.robo };
    configExecucao = { ...structuredClone(cfg), ...pesosDeSuavidade(suavidade), sementesIniciais: sementesIniciais() };
    historico.length = 0;
    exibida = -1;
    animando = false;
    gConv.limpar();
    rodando = true;
    btIniciar.disabled = true;
    btParar.disabled = false;
    btAplicar.disabled = true;
    btPular.disabled = true;
    estado.textContent = 'Avaliando a primeira geração em segundo plano...';
    app.assumir(atividade);
    if (app.pistaExibida !== pistaExecucao) app.exibirPista(pistaExecucao);
    app.definirCorredores([], null);
    const msg: MensagemParaAG = { tipo: 'iniciar', config: configExecucao, pista: pistaExecucao.def, robo: roboExecucao, controle: controleExecucao };
    worker.postMessage(msg);
    avisar(`Algoritmo genético iniciado na pista ${pistaExecucao.def.nome}.`, 'info');
  }

  function receber(m: MensagemDoAG) {
    if (m.tipo === 'progresso') {
      mAvaliados.definir(String(m.avaliados));
      return;
    }
    if (m.tipo === 'fim') {
      parar(`Busca concluída. ${m.motivo}`, 'sucesso', false);
      return;
    }
    const r = m.resultado;
    historico.push(r);
    mGeracao.definir(`${r.geracao} de ${configExecucao?.geracoes ?? '-'}`);
    mAvaliados.definir(String(r.avaliados));
    mMelhorF.definir(num(r.melhor.aptidao, 4), r.melhor.completa ? 'ok' : 'erro');
    const b = r.melhor;
    melhorTexto.textContent = `Melhor indivíduo: Kp = ${num(b.genes.kp, 3)}   Ki = ${num(b.genes.ki, 3)}   Kd = ${num(b.genes.kd, 4)}   |   ${b.completa ? `volta em ${num(b.tempo, 2)} s, RMS ${num(b.erroRMS, 3)}` : `incompleta (${num(b.progresso * 100, 0)}%)`}`;
    estado.textContent = `Geração ${r.geracao}: ${r.completas} de ${r.populacao.length} completaram a volta. Sem melhora há ${r.geracoesSemMelhora} geração(ões).`;
    gConv.adicionarPonto(sMelhor, r.geracao, r.melhor.aptidao);
    gConv.adicionarPonto(sMedia, r.geracao, r.mediaCompletas);
    const f = configExecucao?.faixas ?? cfg.faixas;
    gDisp.definir(
      r.populacao.map((p) => ({ x: p.genes.kp, y: p.genes.kd, v: p.completa ? p.aptidao : NaN })),
      { xmin: f.kp[0], xmax: f.kp[1] || 1, ymin: f.kd[0], ymax: f.kd[1] || 1 },
      { x: b.genes.kp, y: b.genes.kd },
    );
    btAplicar.disabled = false;
    btPular.disabled = historico.length < 2;
    if (app.atividadeAtual !== atividade) return;
    if (modoRapido) mostrar(r);
    else if (!animando) mostrar(historico[exibida + 1]);
  }

  /** Mostra uma geração: corrida animada dos melhores ou, no modo rápido, só o caminho do melhor. */
  function mostrar(r: ResultadoGeracao) {
    if (!configExecucao) return;
    exibida = historico.indexOf(r);
    mExibida.definir(`geração ${r.geracao}`);
    if (modoRapido) {
      const sim = criarSimulacaoAvaliacao(configExecucao, pistaExecucao, roboExecucao, controleExecucao, r.melhor.genes);
      const xs: number[] = [];
      const ys: number[] = [];
      sim.aoAmostrar = (s) => {
        xs.push(s.x);
        ys.push(s.y);
      };
      sim.executarAteFim((configExecucao.fatorTempoLimite * pistaExecucao.comprimento) / controleExecucao.velocidadeBase + 5);
      const c = { sim, modelo: app.modeloSolido };
      app.modeloSolido.definirDestaque(true);
      app.definirCorredores([c], c);
      app.cena.desenharTrilhaFixa(xs, ys, 0x0f766e);
      animando = false;
      return;
    }
    const n = Math.min(robosExibidos, r.populacao.length);
    const corredores: Corredor[] = [];
    for (let i = n - 1; i >= 0; i--) {
      const ind = r.populacao[i];
      const sim = criarSimulacaoAvaliacao(configExecucao, pistaExecucao, roboExecucao, controleExecucao, ind.genes);
      const modelo = i === 0
        ? app.modeloSolido
        : new ModeloRobo(roboExecucao, { fantasma: true, opacidade: 0.28, cor: ind.aptidao < APTIDAO_INCOMPLETA ? COR_COMPLETA : COR_INCOMPLETA, aparencia: app.aparencia.valor });
      corredores.push({ sim, modelo });
    }
    app.modeloSolido.atualizarRobo(roboExecucao);
    app.modeloSolido.definirDestaque(true);
    app.definirCorredores(corredores, corredores[corredores.length - 1]);
    animando = true;
    app.iniciar();
  }

  function pularParaUltima() {
    if (historico.length === 0) return;
    animando = false;
    mostrar(historico[historico.length - 1]);
    avisar(`Mostrando a geração ${historico[historico.length - 1].geracao}.`, 'info', { duracao: 1800 });
  }

  function parar(msg: string, tipo: 'sucesso' | 'info', interromper = true) {
    if (interromper) worker?.postMessage({ tipo: 'parar' } satisfies MensagemParaAG);
    rodando = false;
    btIniciar.disabled = false;
    btParar.disabled = true;
    estado.textContent = msg;
    avisar(msg, tipo);
  }

  function aplicarMelhor() {
    const r = historico[historico.length - 1];
    if (!r) return;
    loja.aplicarGanhos(r.melhor.genes, 'AG', true);
    avisar('Ganhos do melhor indivíduo aplicados na aba Pilotar.', 'sucesso', { acao: { rotulo: 'Desfazer', executar: () => loja.desfazer() } });
  }

  function exportar(tipo: 'geracoes' | 'individuos') {
    if (historico.length === 0) {
      avisar('Ainda não há resultados do AG.', 'aviso');
      return;
    }
    const meta = `# pista=${pistaExecucao.def.id}; semente=${configExecucao?.semente}; populacao=${configExecucao?.populacao}; w_t=${configExecucao?.pesoTempo}; w_e=${configExecucao?.pesoErro}\n`;
    const linhas = tipo === 'geracoes' ? linhasGeracoes(historico) : linhasIndividuos(historico);
    baixarArquivo(`ag_${tipo}_${pistaExecucao.def.id}_semente${configExecucao?.semente}.csv`, meta + objetosParaCSV(linhas));
  }

  function atualizarPista() {
    pistaInfo.textContent = rodando
      ? `Buscando na pista ${pistaExecucao.def.nome}.`
      : `Pista: ${app.pistaSelecionada.def.nome}. Troque no cabeçalho antes de iniciar. A velocidade base vem da aba Pilotar.`;
  }
  app.aoMudarEstado.add(atualizarPista);
  atualizarPista();

  return {
    id: 'ag',
    titulo: 'Algoritmo genético',
    icone: 'dna',
    raiz,
    ativar() {
      atualizarPista();
      if (historico.length > 0) {
        app.assumir(atividade);
        if (app.pistaExibida !== pistaExecucao) app.exibirPista(pistaExecucao);
        mostrar(historico[Math.max(0, exibida)]);
      }
    },
    desativar() {
      animando = false;
      app.modeloSolido.definirDestaque(false);
      app.liberar(atividade);
    },
    quadro() {
      gConv.desenhar();
    },
  };
}
