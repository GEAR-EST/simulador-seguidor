/**
 * Aba Algoritmo genético: configuração, execução no Worker, robôs
 * semitransparentes na pista, gráficos de convergência e dispersão.
 */
import { objetosParaCSV } from '../../nucleo/csv';
import {
  APTIDAO_MAXIMA, CONFIG_AG_PADRAO, FAIXAS_PADRAO, GENES, criarSimulacaoAvaliacao, faixasDeReferencia, linhasGeracoes,
  linhasIndividuos, pesosDeSuavidade, type ConfigAG, type Genes, type ResultadoGeracao,
} from '../../nucleo/genetico';
import { tabelaZN } from '../../nucleo/zieglerNichols';
import type { MensagemDoAG, MensagemParaAG } from '../../trabalhadores/ag.worker';
import type { Aba, Aplicacao, Atividade, Corredor } from '../aplicacao';
import {
  avisar, baixarArquivo, botao, criarControle, criarInterruptor, criarMetricas, criarObservar, criarSecao, el, lerNumero, num,
  type Controle,
} from '../componentes';
import { Grafico, GraficoDispersao, criarLegenda } from '../grafico';
import { ModeloRobo } from '../modeloRobo';

type TipoSemeadura = 'aleatoria' | 'manual' | 'zn' | 'ambos';

export function criarAbaGenetico(app: Aplicacao): Aba {
  const raiz = el('div', {});
  const loja = app.loja;

  criarObservar(raiz, [
    'Cada robô semitransparente é um indivíduo (Kp, Ki, Kd) da geração exibida; o de cor sólida, com anel azul, é o melhor.',
    'No gráfico de dispersão, os pontos se concentram numa região à medida que a população converge.',
    'Mover o controle para "suave" dá mais peso ao erro RMS; para "rápido", ao tempo de volta.',
    'Ganhos ótimos para uma pista podem não servir para outra: aplique o melhor na aba Pilotar e teste em outras pistas.',
  ]);

  const cfg: ConfigAG = structuredClone(CONFIG_AG_PADRAO);
  let suavidade = 0.5;
  let semeadura: TipoSemeadura = 'aleatoria';
  let robosExibidos = 10;
  let modoRapido = false;
  const controles: Controle[] = [];

  // Faixa de busca
  const secFaixa = criarSecao(raiz, 'Faixa de busca', [
    botao('Sugerir', () => sugerirFaixas(), 'botao pequeno', 'De 0 a 3 vezes os ganhos PID de Ziegler-Nichols, ou a faixa padrão'),
  ]);
  const origemFaixa = el('p', { class: 'controle-ajuda' });
  const gradeFaixa = el('table', { class: 'tabela' });
  secFaixa.append(origemFaixa, gradeFaixa);
  const camposFaixa = {} as Record<keyof Genes, [HTMLInputElement, HTMLInputElement]>;
  gradeFaixa.appendChild(el('tr', {}, el('th', {}, 'Ganho'), el('th', {}, 'Mínimo'), el('th', {}, 'Máximo')));
  for (const g of GENES) {
    const a = el('input', { type: 'text', inputmode: 'decimal', style: 'width: 100%' });
    const b = el('input', { type: 'text', inputmode: 'decimal', style: 'width: 100%' });
    for (const [i, c] of [a, b].entries()) {
      c.addEventListener('change', () => {
        const v = lerNumero(c.value);
        if (Number.isFinite(v) && v >= 0) cfg.faixas[g][i] = v;
        desenharFaixas('editada pelo usuário');
      });
    }
    camposFaixa[g] = [a, b];
    gradeFaixa.appendChild(el('tr', {}, el('td', {}, g === 'kp' ? 'Kp' : g === 'ki' ? 'Ki' : 'Kd'), el('td', {}, a), el('td', {}, b)));
  }
  function desenharFaixas(origem: string) {
    for (const g of GENES) {
      camposFaixa[g][0].value = num(cfg.faixas[g][0], 4);
      camposFaixa[g][1].value = num(cfg.faixas[g][1], 4);
    }
    origemFaixa.textContent = `Origem da faixa: ${origem}.`;
  }
  function sugerirFaixas() {
    if (app.zn) {
      const pid = tabelaZN(app.zn.ku, app.zn.pu)[2];
      cfg.faixas = faixasDeReferencia(pid);
      desenharFaixas('de 0 a 3 vezes os ganhos PID de Ziegler-Nichols');
    } else {
      cfg.faixas = structuredClone(FAIXAS_PADRAO);
      desenharFaixas('faixa padrão (ainda não há resultado de Ziegler-Nichols)');
    }
  }
  sugerirFaixas();
  app.aoMudarZN.add(() => {
    if (!rodando) sugerirFaixas();
  });

  // População inicial e aptidão
  const secPop = criarSecao(raiz, 'População inicial e aptidão');
  const selSemeadura = el('select', {},
    el('option', { value: 'aleatoria' }, 'Aleatória'),
    el('option', { value: 'manual' }, 'Semeada com os ganhos manuais'),
    el('option', { value: 'zn' }, 'Semeada com Ziegler-Nichols'),
    el('option', { value: 'ambos' }, 'Semeada com manuais e Ziegler-Nichols'),
  );
  selSemeadura.addEventListener('change', () => (semeadura = selSemeadura.value as TipoSemeadura));
  secPop.appendChild(el('label', { class: 'campo' }, 'População inicial', selSemeadura));
  secPop.appendChild(el('p', { class: 'controle-ajuda' }, 'Semeada: os ganhos escolhidos e variações deles formam metade da população; o resto é aleatório.'));
  const formula = el('p', { class: 'cartao mono', style: 'font-size: 12px; margin: 8px 0' });
  secPop.appendChild(formula);
  controles.push(
    criarControle(secPop, {
      rotulo: 'Rápido ou suave', unidade: '0 rápido, 1 suave', ajuda: 'Define os pesos: w_t = 1 - valor (tempo) e w_e = valor (erro RMS).',
      min: 0, max: 1, passo: 0.05, casas: 2,
      obter: () => suavidade, definir: (v) => { suavidade = v; atualizarFormula(); }, padrao: () => 0.5,
    }),
    criarControle(secPop, {
      rotulo: 'Penalidade por saída', ajuda: 'Somada à aptidão para cada saída de pista.',
      min: 0, max: 5, passo: 0.1, casas: 1,
      obter: () => cfg.penalidade, definir: (v) => { cfg.penalidade = v; atualizarFormula(); }, padrao: () => CONFIG_AG_PADRAO.penalidade,
    }),
  );
  function atualizarFormula() {
    const p = pesosDeSuavidade(suavidade);
    formula.textContent = `F = ${num(p.pesoTempo, 2)} (t / t_ref) + ${num(p.pesoErro, 2)} erro_RMS + ${num(cfg.penalidade, 1)} saídas. Volta incompleta em ${num(cfg.fatorTempoLimite, 0)} t_ref: F = ${APTIDAO_MAXIMA}.`;
    for (const c of controles) c.atualizar();
  }

  // Parâmetros do AG
  const secParam = criarSecao(raiz, 'Parâmetros do algoritmo');
  const inteiro = (rotulo: string, ajuda: string, min: number, max: number, obter: () => number, definir: (v: number) => void, padrao: number) =>
    criarControle(secParam, { rotulo, ajuda, min, max, passo: 1, inteiro: true, casas: 0, obter, definir: (v) => { definir(v); atualizarFormula(); }, padrao: () => padrao });
  controles.push(
    inteiro('Tamanho da população', 'Indivíduos avaliados em cada geração.', 4, 100, () => cfg.populacao, (v) => (cfg.populacao = v), CONFIG_AG_PADRAO.populacao),
    inteiro('Máximo de gerações', 'A busca para ao atingir este número.', 1, 200, () => cfg.geracoes, (v) => (cfg.geracoes = v), CONFIG_AG_PADRAO.geracoes),
    criarControle(secParam, {
      rotulo: 'Taxa de mutação', ajuda: 'Chance de cada gene receber uma perturbação gaussiana.',
      min: 0, max: 1, passo: 0.01, casas: 2,
      obter: () => cfg.taxaMutacao, definir: (v) => { cfg.taxaMutacao = v; atualizarFormula(); }, padrao: () => CONFIG_AG_PADRAO.taxaMutacao,
    }),
    inteiro('Elites', 'Melhores indivíduos copiados sem mudança para a próxima geração.', 0, 10, () => cfg.elites, (v) => (cfg.elites = v), CONFIG_AG_PADRAO.elites),
    inteiro('Paciência', 'Para após este número de gerações sem melhora.', 1, 100, () => cfg.paciencia, (v) => (cfg.paciencia = v), CONFIG_AG_PADRAO.paciencia),
    inteiro('Semente', 'A mesma semente repete exatamente a mesma busca.', 0, 99999, () => cfg.semente, (v) => (cfg.semente = v), CONFIG_AG_PADRAO.semente),
    inteiro('Robôs exibidos', 'Melhores indivíduos da geração que correm na pista.', 1, 20, () => robosExibidos, (v) => (robosExibidos = v), 10),
    criarInterruptor(secParam, 'Modo rápido', 'Sem animação: mostra só o caminho do melhor de cada geração.', () => modoRapido, (v) => {
      modoRapido = v;
      if (v) pararAnimacao();
    }),
  );
  atualizarFormula();

  // Execução
  const secExec = criarSecao(raiz, 'Execução');
  const pistaInfo = el('p', { class: 'texto-apoio' });
  const btIniciar = botao('Iniciar busca', () => iniciar(), 'botao primario');
  const btParar = botao('Parar', () => parar('Busca interrompida.'), 'botao');
  const btAplicar = botao('Aplicar o melhor na aba Pilotar', () => aplicarMelhor(), 'botao');
  btParar.disabled = true;
  btAplicar.disabled = true;
  secExec.append(pistaInfo, el('div', { class: 'linha-botoes' }, btIniciar, btParar, btAplicar));
  const estado = el('p', { class: 'texto-apoio', style: 'margin-top: 8px' }, 'Pronto.');
  secExec.appendChild(estado);
  const [mGeracao, mAvaliados, mMelhorF, mExibida] = criarMetricas(secExec, ['Geração', 'Avaliados', 'Melhor F', 'Exibida na pista']);
  const melhorTexto = el('p', { class: 'cartao mono', style: 'font-size: 12px; margin-top: 8px' }, '-');
  secExec.appendChild(melhorTexto);

  // Gráficos
  const secConv = criarSecao(raiz, 'Convergência', [
    botao('CSV por geração', () => exportar('geracoes'), 'botao pequeno'),
    botao('CSV de indivíduos', () => exportar('individuos'), 'botao pequeno'),
  ]);
  const gConv = new Grafico(secConv, { altura: 170, rotuloX: 'geração', rotuloY: 'aptidão F' });
  const sMelhor = gConv.adicionarSerie('melhor', '#2563eb');
  const sMedia = gConv.adicionarSerie('média', '#6b7280', { tracejada: true });
  criarLegenda(secConv, [{ nome: 'melhor', cor: '#2563eb' }, { nome: 'média das voltas completas', cor: '#6b7280' }]);
  const secDisp = criarSecao(raiz, 'População: Kp x Kd');
  const gDisp = new GraficoDispersao(secDisp, 'Kp (m/s)', 'Kd (m)');
  secDisp.appendChild(el('p', { class: 'controle-ajuda' }, 'Cor mais escura: menor aptidão (melhor). Círculo vermelho: melhor indivíduo. Cinza claro: volta incompleta.'));

  // Worker e estado da busca
  let worker: Worker | null = null;
  let rodando = false;
  const historico: ResultadoGeracao[] = [];
  let configExecucao: ConfigAG | null = null;
  let controleExecucao = loja.valores.controle;
  let roboExecucao = loja.valores.robo;
  let pistaExecucao = app.pistaSelecionada;
  let exibida: ResultadoGeracao | null = null;
  let animando = false;

  const atividade: Atividade = {
    nome: 'algoritmo-genetico',
    permitePista: false,
    silenciosa: true,
    reiniciar: () => {
      if (exibida) animar(exibida);
    },
    quadro: () => {
      if (!animando) return;
      if (app.corredores.every((c) => !c.sim.emAndamento)) {
        animando = false;
        const ultima = historico[historico.length - 1];
        if (ultima && ultima !== exibida && !modoRapido) animar(ultima);
      }
    },
  };

  function semente(): Genes[] {
    const manual = { kp: loja.valores.controle.kp, ki: loja.valores.controle.ki, kd: loja.valores.controle.kd };
    const zn = app.zn ? tabelaZN(app.zn.ku, app.zn.pu)[2] : null;
    const g = (z: typeof zn) => (z ? { kp: z.kp, ki: z.ki, kd: z.kd } : null);
    if (semeadura === 'manual') return [manual];
    if (semeadura === 'zn') return g(zn) ? [g(zn) as Genes] : [];
    if (semeadura === 'ambos') return [manual, ...(g(zn) ? [g(zn) as Genes] : [])];
    return [];
  }

  function iniciar() {
    if ((semeadura === 'zn' || semeadura === 'ambos') && !app.zn) avisar('Sem resultado de Ziegler-Nichols: a semente de ZN foi ignorada.', 'erro');
    for (const g of GENES) {
      if (!(cfg.faixas[g][1] >= cfg.faixas[g][0])) {
        avisar('Faixa de busca inválida: o máximo deve ser maior ou igual ao mínimo.', 'erro');
        return;
      }
    }
    worker?.terminate();
    worker = new Worker(new URL('../../trabalhadores/ag.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (ev: MessageEvent<MensagemDoAG>) => receber(ev.data);
    pistaExecucao = app.pistaSelecionada;
    controleExecucao = { ...loja.valores.controle };
    roboExecucao = { ...loja.valores.robo };
    configExecucao = { ...structuredClone(cfg), ...pesosDeSuavidade(suavidade), sementesIniciais: semente() };
    historico.length = 0;
    exibida = null;
    gConv.limpar();
    app.cena.limparTrilha();
    rodando = true;
    btIniciar.disabled = true;
    btParar.disabled = false;
    btAplicar.disabled = true;
    estado.textContent = 'Avaliando a população inicial no Worker...';
    app.assumir(atividade);
    if (app.pistaExibida !== pistaExecucao) app.exibirPista(pistaExecucao);
    app.definirCorredores([], null);
    const msg: MensagemParaAG = { tipo: 'iniciar', config: configExecucao, pista: pistaExecucao.def, robo: roboExecucao, controle: controleExecucao };
    worker.postMessage(msg);
  }

  function receber(m: MensagemDoAG) {
    if (m.tipo === 'progresso') {
      mAvaliados.definir(String(m.avaliados));
      return;
    }
    if (m.tipo === 'fim') {
      parar(`Busca concluída. ${m.motivo}`, false);
      return;
    }
    const r = m.resultado;
    historico.push(r);
    mGeracao.definir(`${r.geracao} de ${configExecucao?.geracoes ?? '-'}`);
    mAvaliados.definir(String(r.avaliados));
    mMelhorF.definir(num(r.melhor.aptidao, 4));
    const b = r.melhor;
    melhorTexto.textContent = `Melhor: Kp = ${num(b.genes.kp, 3)}  Ki = ${num(b.genes.ki, 3)}  Kd = ${num(b.genes.kd, 4)}  |  tempo ${b.completa ? `${num(b.tempo, 3)} s` : 'incompleta'}, RMS ${num(b.erroRMS, 3)}, saídas ${b.saidas}`;
    estado.textContent = `Geração ${r.geracao} avaliada: ${r.completas} de ${r.populacao.length} completaram a volta. Sem melhora há ${r.geracoesSemMelhora} geração(ões).`;
    gConv.adicionarPonto(sMelhor, r.geracao, r.melhor.aptidao);
    gConv.adicionarPonto(sMedia, r.geracao, r.mediaCompletas);
    const f = configExecucao?.faixas ?? cfg.faixas;
    gDisp.definir(
      r.populacao.map((p) => ({ x: p.genes.kp, y: p.genes.kd, v: p.completa ? p.aptidao : NaN })),
      { xmin: f.kp[0], xmax: f.kp[1], ymin: f.kd[0], ymax: f.kd[1] },
      { x: b.genes.kp, y: b.genes.kd },
    );
    btAplicar.disabled = false;
    if (app.atividadeAtual !== atividade) return;
    if (modoRapido) desenharMelhor(r);
    else if (!animando) animar(r);
  }

  /** Corre os N melhores da geração na pista: o melhor sólido, os demais semitransparentes. */
  function animar(r: ResultadoGeracao) {
    if (!configExecucao) return;
    exibida = r;
    mExibida.definir(String(r.geracao));
    const n = Math.min(robosExibidos, r.populacao.length);
    const corredores: Corredor[] = [];
    for (let i = n - 1; i >= 0; i--) {
      const sim = criarSimulacaoAvaliacao(configExecucao, pistaExecucao, roboExecucao, controleExecucao, r.populacao[i].genes);
      const modelo = i === 0 ? app.modeloSolido : new ModeloRobo(roboExecucao, { fantasma: true, opacidade: 0.3 });
      corredores.push({ sim, modelo });
    }
    const melhor = corredores[corredores.length - 1];
    app.modeloSolido.atualizarRobo(roboExecucao);
    app.modeloSolido.definirDestaque(true);
    app.definirCorredores(corredores, melhor);
    animando = true;
    app.iniciar();
  }

  function desenharMelhor(r: ResultadoGeracao) {
    if (!configExecucao) return;
    exibida = r;
    mExibida.definir(`${r.geracao} (caminho)`);
    const sim = criarSimulacaoAvaliacao(configExecucao, pistaExecucao, roboExecucao, controleExecucao, r.melhor.genes);
    const xs: number[] = [];
    const ys: number[] = [];
    sim.aoAmostrar = (s) => {
      xs.push(s.x);
      ys.push(s.y);
    };
    sim.executarAteFim(configExecucao.fatorTempoLimite * pistaExecucao.comprimento / controleExecucao.velocidadeBase + 5);
    const c = { sim, modelo: app.modeloSolido };
    app.definirCorredores([c], c);
    app.cena.desenharTrilhaFixa(xs, ys);
  }

  function pararAnimacao() {
    animando = false;
    if (app.atividadeAtual === atividade) app.definirCorredores([], null);
  }

  function parar(msg: string, interromper = true) {
    if (interromper) worker?.postMessage({ tipo: 'parar' } satisfies MensagemParaAG);
    rodando = false;
    btIniciar.disabled = false;
    btParar.disabled = true;
    estado.textContent = msg;
  }

  function aplicarMelhor() {
    const r = historico[historico.length - 1];
    if (!r) return;
    loja.aplicarGanhos(r.melhor.genes, 'AG');
    avisar('Melhor indivíduo aplicado na aba Pilotar', 'ok');
  }

  function exportar(tipo: 'geracoes' | 'individuos') {
    if (historico.length === 0) {
      avisar('Ainda não há resultados do AG.', 'erro');
      return;
    }
    const meta = `# pista=${pistaExecucao.def.id}; semente=${configExecucao?.semente}; populacao=${configExecucao?.populacao}; w_t=${configExecucao?.pesoTempo}; w_e=${configExecucao?.pesoErro}; penalidade=${configExecucao?.penalidade}\n`;
    const linhas = tipo === 'geracoes' ? linhasGeracoes(historico) : linhasIndividuos(historico);
    baixarArquivo(`ag_${tipo}_${pistaExecucao.def.id}_semente${configExecucao?.semente}.csv`, meta + objetosParaCSV(linhas));
  }

  function atualizarPista() {
    pistaInfo.textContent = `Pista: ${app.pistaSelecionada.def.nome} (escolha no cabeçalho antes de iniciar). Robô e controlador (v_base, T, d, saturação) vêm das abas Pilotar e Robô.`;
  }
  app.aoMudarEstado.add(atualizarPista);
  atualizarPista();

  return {
    id: 'ag',
    titulo: 'Algoritmo genético',
    raiz,
    ativar() {
      atualizarPista();
      if (historico.length > 0) {
        app.assumir(atividade);
        if (app.pistaExibida !== pistaExecucao) app.exibirPista(pistaExecucao);
        const ultima = historico[historico.length - 1];
        if (modoRapido) desenharMelhor(ultima);
        else animar(ultima);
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

