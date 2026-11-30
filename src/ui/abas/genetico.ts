/**
 * Aba Algoritmo genético: busca no Worker, cartão de treino com o estado da
 * busca, melhor PID em destaque, navegação entre gerações na pista e gráfico
 * de Pareto com todos os indivíduos. Nada roda sem o usuário pedir.
 */
import { objetosParaCSV } from '../../nucleo/csv';
import {
  APTIDAO_INCOMPLETA, CONFIG_AG_PADRAO, FAIXAS_PADRAO, GENES, criarSimulacaoAvaliacao, faixasDeZN, fronteiraPareto, linhasGeracoes,
  linhasIndividuos, pesosDeSuavidade, testarRobustez, type Avaliacao, type ConfigAG, type Faixas, type Genes, type ResultadoGeracao, type Robustez,
} from '../../nucleo/genetico';
import { MODOS } from '../../nucleo/modos';
import { tabelaZN } from '../../nucleo/zieglerNichols';
import type { MensagemDoAG, MensagemParaAG } from '../../trabalhadores/ag.worker';
import type { Aba, Aplicacao, Atividade, Corredor } from '../aplicacao';
import {
  avisar, baixarArquivo, botao, criarControle, criarInterruptor, criarObservar, criarSecao, el, formula, lerNumero, num, sigla,
  type Controle,
} from '../componentes';
import { Grafico, GraficoPareto, criarLegenda, type PontoPareto } from '../grafico';
import { icone } from '../icones';
import { aoMudarModo, modoAvancado } from '../modo';
import { ModeloRobo } from '../modeloRobo';

type TipoSemeadura = 'aleatoria' | 'manual' | 'zn' | 'ambos';
type EstadoBusca = 'nenhuma' | 'ao vivo' | 'concluida' | 'interrompida';
const COR_COMPLETA = 0x2563eb;
const COR_INCOMPLETA = 0xdc2626;

export function criarAbaGenetico(app: Aplicacao): Aba {
  const raiz = el('div', {});
  const loja = app.loja;

  criarObservar(raiz, [
    el('span', {}, 'O ', sigla('AG', 'Algoritmo Genético'), ' testa vários robôs, cada um com seus ganhos. Os melhores passam seus ganhos para a próxima geração, misturados e com pequenas mutações.'),
    'A nota de cada robô é a aptidão F: quanto MENOR, melhor. Quem completa a volta sempre vence quem não completa.',
    'Na pista: o robô sólido com anel laranja é o melhor da geração; os azuis transparentes completaram a volta e os vermelhos não.',
    'No gráfico de Pareto, cada ponto é um robô. A linha laranja liga os robôs que nenhum outro supera em tempo e em erro ao mesmo tempo.',
  ]);

  // Cartão de treino
  const cfg: ConfigAG = structuredClone(CONFIG_AG_PADRAO);
  let estadoBusca: EstadoBusca = 'nenhuma';
  let horaBusca = '';
  const selo = el('span', { class: 'etiqueta' });
  const infoTreino = el('div', { class: 'grade-treino' });
  const btIniciar = botao('Iniciar busca', () => iniciar(), 'botao primario', '', 'iniciar');
  const btParar = botao('Parar', () => parar('Busca interrompida.', 'info'), 'botao', '', 'parar');
  btParar.disabled = true;
  const progresso = el('p', { class: 'controle-ajuda', style: 'margin: 8px 0 0' });
  raiz.appendChild(el('div', { class: 'cartao cartao-treino' },
    el('div', { class: 'linha-titulo' }, el('strong', {}, icone('dna', 16), 'Treino do algoritmo genético'), selo),
    infoTreino,
    el('div', { class: 'linha-botoes' }, btIniciar, btParar),
    progresso));

  // Melhor PID encontrado
  const cartaoMelhor = el('div', { class: 'cartao cartao-melhor' });
  raiz.appendChild(cartaoMelhor);

  // Navegação entre gerações
  const secPista = criarSecao(raiz, 'Ver as gerações na pista');
  const btAnterior = botao('', () => irPara(exibida - 1), 'botao pequeno', 'Geração anterior', 'voltar');
  const btProxima = botao('', () => irPara(exibida + 1), 'botao pequeno', 'Próxima geração', 'avancar');
  const btUltima = botao('Última', () => irPara(historico.length - 1), 'botao pequeno', 'Ir para a geração mais recente', 'pular');
  const btAssistir = botao('Assistir', () => alternarAssistir(), 'botao pequeno primario', 'Corre a geração mostrada e segue para as próximas', 'iniciar');
  const deslizante = el('input', { type: 'range', min: '0', max: '0', step: '1', value: '0', 'aria-label': 'Geração mostrada', style: 'flex: 1' });
  deslizante.addEventListener('input', () => irPara(Number(deslizante.value)));
  const rotuloGeracao = el('span', { class: 'mono', style: 'min-width: 92px; text-align: right' }, '-');
  secPista.append(
    el('div', { class: 'linha-geracoes' }, btAnterior, deslizante, btProxima, rotuloGeracao),
    el('div', { class: 'linha-botoes' }, btAssistir, btUltima),
    el('p', { class: 'controle-ajuda' }, 'Mostra os melhores robôs da geração escolhida. "Assistir" faz a corrida e segue para a próxima geração.'),
  );

  // Pareto
  const secPareto = criarSecao(raiz, 'Todos os robôs avaliados', [
    botao('CSV', () => exportar('individuos'), 'botao pequeno', 'Todos os indivíduos de todas as gerações', 'baixar'),
  ]);
  const gPareto = new GraficoPareto(secPareto, 270);
  criarLegenda(secPareto, [
    { nome: 'robô (mais escuro = geração mais recente)', cor: '#0f766e' },
    { nome: 'fronteira de Pareto', cor: '#d97706' },
    { nome: 'melhor pela aptidão F', cor: '#c0262d' },
    { nome: 'não completou a volta', cor: '#b8bec6' },
  ]);
  const selecionadoTexto = el('div', { class: 'controle-ajuda' }, 'Clique num ponto para ver os ganhos daquele robô.');
  secPareto.appendChild(selecionadoTexto);
  let selecionado: Avaliacao | null = null;

  // Convergência
  const secConv = criarSecao(raiz, 'Convergência', [botao('CSV', () => exportar('geracoes'), 'botao pequeno', 'Resumo por geração', 'baixar')], { recolhivel: true });
  const gConv = new Grafico(secConv, { altura: 150, rotuloX: 'geração', rotuloY: 'F (menor é melhor)' });
  const sMelhor = gConv.adicionarSerie('melhor', '#0f766e');
  const sMedia = gConv.adicionarSerie('média', '#6b7280', { tracejada: true });
  criarLegenda(secConv, [
    { nome: 'melhor F da geração', cor: '#0f766e', series: [sMelhor], grafico: gConv },
    { nome: 'F médio das voltas completas', cor: '#6b7280', series: [sMedia], grafico: gConv },
  ]);

  // Configuração
  let suavidade = 0.5;
  let semeadura: TipoSemeadura = 'aleatoria';
  let robosExibidos = 10;
  let faixaEditada = false;
  const controles: Controle[] = [];
  const secCfg = criarSecao(raiz, 'Configuração', [], { recolhivel: true });
  secCfg.append(
    el('p', { class: 'texto-apoio' }, 'Aptidão F de cada robô (menor é melhor):'),
    formula(String.raw`F = \begin{cases} w_t\,\dfrac{t_{volta}}{t_{ref}} + w_e\,e_{RMS} & \text{volta completa} \\[4pt] 2 + (1 - \text{fração percorrida}) & \text{saiu, contramão ou tempo esgotado} \end{cases}`, true),
    el('p', { class: 'controle-ajuda' }, 't_ref é o comprimento da pista dividido pela velocidade base. w_t e w_e são os pesos do tempo e do erro.'),
  );
  const pesos = el('p', { class: 'cartao mono', style: 'font-size: 12px; margin: 8px 0' });
  secCfg.appendChild(pesos);
  controles.push(criarControle(secCfg, {
    rotulo: 'Rápido ou suave', unidade: '0 rápido, 1 suave', ajuda: 'Perto de 0 o AG prefere voltas rápidas; perto de 1, robôs que ficam em cima da linha. Escolhe qual ponto da fronteira de Pareto é o melhor.',
    min: 0, max: 1, passo: 0.05, casas: 2,
    obter: () => suavidade, definir: (v) => { suavidade = v; atualizar(); }, padrao: () => 0.5,
  }));
  const selSemeadura = el('select', {},
    el('option', { value: 'aleatoria' }, 'Aleatória'),
    el('option', { value: 'manual' }, 'A partir dos ganhos da aba Pilotar'),
    el('option', { value: 'zn' }, 'A partir do Ziegler-Nichols'),
    el('option', { value: 'ambos' }, 'A partir dos dois'),
  );
  selSemeadura.addEventListener('change', () => {
    semeadura = selSemeadura.value as TipoSemeadura;
    avisar(`População inicial: ${selSemeadura.selectedOptions[0].textContent?.toLowerCase()}.`, 'info', { chave: 'semeadura' });
  });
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
    criarInterruptor(secCfg, 'A velocidade também evolui', 'Acrescenta a velocidade base como quarto gene: correr mais rápido diminui o tempo, mas arrisca sair da pista.', () => cfg.evoluirVelocidade, (v) => {
      cfg.evoluirVelocidade = v;
      atualizar();
      avisar(v ? 'A velocidade agora também evolui.' : 'A velocidade volta a ser fixa.', 'info');
    }),
  );
  const faixaV = el('div', { class: 'grade-2 avancado', style: 'margin: 4px 0 8px' });
  const vMin = el('input', { type: 'text', inputmode: 'decimal' });
  const vMax = el('input', { type: 'text', inputmode: 'decimal' });
  faixaV.append(el('label', { class: 'campo' }, 'Velocidade mínima (m/s)', vMin), el('label', { class: 'campo' }, 'Velocidade máxima (m/s)', vMax));
  secCfg.appendChild(faixaV);
  let faixaVelocidade: [number, number] | null = null;
  const lerFaixaV = () => {
    const a = lerNumero(vMin.value);
    const b = lerNumero(vMax.value);
    if (!(a > 0 && b > a)) {
      avisar('A faixa de velocidade precisa de mínimo maior que zero e máximo maior que o mínimo.', 'aviso');
      atualizar();
      return;
    }
    faixaVelocidade = [a, b];
    atualizar();
    avisar('Faixa de velocidade alterada.', 'sucesso');
  };
  vMin.addEventListener('change', lerFaixaV);
  vMax.addEventListener('change', lerFaixaV);
  controles.push(
    criarControle(secCfg, {
      rotulo: 'Taxa de mutação', ajuda: 'Chance de cada ganho de um filho receber uma pequena perturbação aleatória.',
      min: 0, max: 1, passo: 0.01, casas: 2, avancado: true,
      obter: () => cfg.taxaMutacao, definir: (v) => { cfg.taxaMutacao = v; atualizar(); }, padrao: () => CONFIG_AG_PADRAO.taxaMutacao,
    }),
    campo('Elites', 'Melhores robôs copiados sem mudança para a próxima geração (menor que a população).', 0, 99, () => cfg.elites, (v) => (cfg.elites = Math.min(v, cfg.populacao - 1)), CONFIG_AG_PADRAO.elites, true),
    campo('Paciência', 'Para depois de tantas gerações sem melhora.', 1, 200, () => cfg.paciencia, (v) => (cfg.paciencia = v), CONFIG_AG_PADRAO.paciencia, true),
    campo('Semente', 'A mesma semente repete exatamente a mesma busca.', 0, 999999, () => cfg.semente, (v) => (cfg.semente = v), CONFIG_AG_PADRAO.semente, true),
    campo('Sorteios de ruído por robô', 'Cada robô corre uma volta com cada sorteio e vale o pior resultado. Mais sorteios: ganhos mais confiáveis, busca mais lenta (1 a 5).', 1, 5, () => cfg.sementesAvaliacao, (v) => (cfg.sementesAvaliacao = v), CONFIG_AG_PADRAO.sementesAvaliacao, true),
  );

  // Faixa de busca
  const secFaixa = criarSecao(raiz, 'Faixa de busca dos ganhos', [
    botao('Sugerir', () => {
      faixaEditada = false;
      sugerirFaixas();
      avisar('Faixa de busca sugerida novamente.', 'sucesso');
    }, 'botao pequeno avancado', 'Calcula a faixa a partir do Ziegler-Nichols'),
  ], { recolhivel: false });
  const origemFaixa = el('p', { class: 'controle-ajuda' });
  const tabelaFaixa = el('table', { class: 'tabela' });
  secFaixa.append(origemFaixa, tabelaFaixa);
  const camposFaixa = {} as Record<'kp' | 'ki' | 'kd', [HTMLInputElement, HTMLInputElement]>;
  tabelaFaixa.appendChild(el('tr', {}, el('th', {}, 'Ganho'), el('th', {}, 'Mínimo'), el('th', {}, 'Máximo')));
  for (const g of GENES) {
    const a = el('input', { type: 'text', inputmode: 'decimal', style: 'width: 100%' });
    const b = el('input', { type: 'text', inputmode: 'decimal', style: 'width: 100%' });
    for (const [i, cx] of [a, b].entries()) {
      cx.addEventListener('change', () => {
        const v = lerNumero(cx.value);
        const nova: [number, number] = [...cfg.faixas[g]];
        nova[i] = v;
        if (!Number.isFinite(v) || v < 0 || nova[1] <= nova[0]) {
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
      return { faixas: faixasDeZN(app.zn.ku, pid), origem: 'a partir do Ziegler-Nichols (Kp até 5 Ku, Ki até 3 vezes e Kd até 15 vezes os ganhos PID)' };
    }
    return { faixas: structuredClone(FAIXAS_PADRAO), origem: 'faixa padrão; com o Ziegler-Nichols feito, a faixa se ajusta ao robô' };
  }

  function sugerirFaixas() {
    if (faixaEditada && modoAvancado()) return;
    const v = cfg.faixas.v;
    cfg.faixas = faixaAutomatica().faixas;
    if (v) cfg.faixas.v = v;
    desenharFaixas();
  }

  function desenharFaixas() {
    for (const g of GENES) {
      camposFaixa[g][0].value = num(cfg.faixas[g][0], 4);
      camposFaixa[g][1].value = num(cfg.faixas[g][1], 4);
      camposFaixa[g][0].disabled = !modoAvancado();
      camposFaixa[g][1].disabled = !modoAvancado();
    }
    origemFaixa.textContent = !modoAvancado() || !faixaEditada
      ? `Automática: ${faixaAutomatica().origem}.${modoAvancado() ? '' : ' Para editar, use o modo avançado.'}`
      : 'Editada por você.';
  }
  sugerirFaixas();
  app.aoMudarZN.add(() => {
    if (estadoBusca !== 'ao vivo') sugerirFaixas();
  });
  aoMudarModo(() => {
    sugerirFaixas();
    desenharFaixas();
  });

  function faixaVelocidadeAtual(): [number, number] {
    const vmax = loja.valores.controle.saturacaoAtiva ? loja.valores.controle.velocidadeMaxima : 8;
    return faixaVelocidade ?? [0.5, Math.max(0.6, vmax * 0.95)];
  }

  function atualizar() {
    const p = pesosDeSuavidade(suavidade);
    pesos.textContent = `w_t = ${num(p.pesoTempo, 2)}   w_e = ${num(p.pesoErro, 2)}   tempo limite: ${num(cfg.fatorTempoLimite, 0)} vezes o tempo de referência`;
    const fv = faixaVelocidadeAtual();
    vMin.value = num(fv[0], 2);
    vMax.value = num(fv[1], 2);
    faixaV.style.opacity = cfg.evoluirVelocidade ? '1' : '0.5';
    for (const c of controles) c.atualizar();
    desenharTreino();
  }

  // Estado da busca
  let worker: Worker | null = null;
  const historico: ResultadoGeracao[] = [];
  let configExecucao: ConfigAG | null = null;
  let controleExecucao = loja.valores.controle;
  let roboExecucao = loja.valores.robo;
  let pistaExecucao = app.pistaSelecionada;
  let modoExecucao = loja.valores.modoFisico;
  let exibida = -1;
  const robustezes: Robustez[] = [];
  let assistindo = false;
  let correndo = false;

  const atividade: Atividade = {
    nome: 'algoritmo-genetico',
    travaPista: 'Pista do treino do algoritmo genético',
    silenciosa: true,
    reiniciar: () => {
      if (exibida >= 0) carregarGeracao(exibida, true);
    },
    quadro: () => {
      if (!correndo) return;
      if (app.corredores.every((c) => !c.sim.emAndamento)) {
        correndo = false;
        if (assistindo && exibida + 1 < historico.length) carregarGeracao(exibida + 1, true);
        else if (assistindo && estadoBusca !== 'ao vivo') definirAssistindo(false);
      }
    },
  };

  function desenharTreino() {
    const emBusca = estadoBusca !== 'nenhuma';
    const pista = emBusca ? pistaExecucao : app.pistaSelecionada;
    const ctrl = emBusca ? controleExecucao : loja.valores.controle;
    const modo = emBusca ? modoExecucao : loja.valores.modoFisico;
    const evolui = emBusca ? configExecucao?.evoluirVelocidade : cfg.evoluirVelocidade;
    const fv = emBusca && configExecucao?.faixas.v ? configExecucao.faixas.v : faixaVelocidadeAtual();
    const pop = emBusca && configExecucao ? configExecucao.populacao : cfg.populacao;
    const ger = emBusca && configExecucao ? configExecucao.geracoes : cfg.geracoes;
    infoTreino.innerHTML = '';
    const item = (rotulo: string, valor: string) => infoTreino.append(el('span', { class: 'rotulo-treino' }, rotulo), el('span', { class: 'valor-treino' }, valor));
    item('Pista', `${pista.def.nome} (${num(pista.comprimento, 1)} m)`);
    item('Velocidade', evolui ? `evolui de ${num(fv[0], 1)} a ${num(fv[1], 1)} m/s` : `${num(ctrl.velocidadeBase, 2)} m/s (fixa)`);
    item('Robô', MODOS[modo].nome);
    item('Tamanho', `${pop} robôs por geração, até ${ger} gerações`);
    const textos: Record<EstadoBusca, [string, string]> = {
      nenhuma: ['Nenhuma busca ainda', ''],
      'ao vivo': [`Ao vivo: geração ${historico.length ? historico[historico.length - 1].geracao : 0} de ${configExecucao?.geracoes ?? '-'}`, 'ok'],
      concluida: [`Busca concluída às ${horaBusca}`, 'destaque'],
      interrompida: [`Busca interrompida às ${horaBusca}`, 'alerta'],
    };
    selo.textContent = textos[estadoBusca][0];
    selo.className = `etiqueta ${textos[estadoBusca][1]}${estadoBusca === 'ao vivo' ? ' pulsando' : ''}`;
    if (estadoBusca === 'nenhuma') progresso.textContent = `Escolha a pista no cabeçalho e a velocidade na aba Pilotar antes de iniciar.`;
  }

  function desenharMelhor() {
    cartaoMelhor.innerHTML = '';
    const r = historico[historico.length - 1];
    if (!r) {
      cartaoMelhor.append(el('div', { class: 'linha-titulo' }, el('strong', {}, icone('trofeu', 16), 'Melhor PID encontrado')),
        el('p', { class: 'texto-apoio', style: 'margin: 6px 0 0' }, 'Aparece aqui assim que a primeira geração for avaliada.'));
      return;
    }
    const b = r.melhor;
    const valor = (rotulo: string, v: string, un = '') => el('div', { class: 'valor-grande' }, el('span', {}, rotulo), el('strong', {}, v), el('small', {}, un));
    const aplicado = Math.abs(loja.valores.controle.kp - b.genes.kp) < 1e-9 && Math.abs(loja.valores.controle.kd - b.genes.kd) < 1e-9 && Math.abs(loja.valores.controle.ki - b.genes.ki) < 1e-9;
    const btAplicar = botao(aplicado ? 'Aplicado' : 'Aplicar na aba Pilotar', () => aplicar(b), `botao ${aplicado ? 'aplicado' : 'primario'}`, '', aplicado ? 'sucesso' : 'iniciar');
    const diferencas = diferencasDoTreino();
    const avisoTreino = diferencas.length === 0 ? null : el('div', { class: 'caixa-alerta', style: 'margin: 10px 0 0' }, icone('aviso', 18), el('div', {},
      `O robô mudou desde o treino (${diferencas.join(', ')}). Estes ganhos foram otimizados para o robô do treino e podem falhar no atual. `,
      botao('Voltar ao robô do treino', () => {
        loja.restaurarParametros(roboExecucao, controleExecucao, modoExecucao);
        avisar('Robô e controlador voltaram aos valores do treino.', 'sucesso', { acao: { rotulo: 'Desfazer', executar: () => loja.desfazer() } });
      }, 'botao pequeno')));
    cartaoMelhor.append(
      el('div', { class: 'linha-titulo' }, el('strong', {}, icone('trofeu', 16), 'Melhor PID encontrado'), el('span', { class: 'etiqueta metodo-ag' }, `geração ${r.geracao}`)),
      el('div', { class: 'valores-grandes' },
        valor('Kp', num(b.genes.kp, 3), 'm/s'), valor('Ki', num(b.genes.ki, 3), 'm/s²'), valor('Kd', num(b.genes.kd, 4), 'm'),
        ...(b.genes.v !== undefined ? [valor('v base', num(b.genes.v, 2), 'm/s')] : [])),
      el('p', { class: 'texto-apoio', style: 'margin: 8px 0' },
        `F = ${num(b.aptidao, 4)} (menor é melhor), o pior de ${b.sementesAvaliacao} sorteio(s) de ruído. `,
        b.completa ? `Pior volta: ${num(b.tempo, 2)} s com erro RMS de ${num(b.erroRMS, 3)}.` : `Não completou em todos os sorteios: chegou a ${num(b.progresso * 100, 0)}% da volta no pior.`),
      seloRobustez(robustezes[robustezes.length - 1]),
      btAplicar,
      ...(avisoTreino ? [avisoTreino] : []),
      el('p', { class: 'controle-ajuda', style: 'margin: 8px 0 0' }, `Treinado na pista ${pistaExecucao.def.nome}, robô ${MODOS[modoExecucao].nome.toLowerCase()}.`),
    );
  }

  /** Parâmetros do robô e do controlador (fora os ganhos) que mudaram desde o treino. */
  function diferencasDoTreino(): string[] {
    const v = loja.valores;
    const lista: string[] = [];
    if (v.modoFisico !== modoExecucao) lista.push(`robô ${MODOS[v.modoFisico].nome.toLowerCase()} em vez de ${MODOS[modoExecucao].nome.toLowerCase()}`);
    const nomesRobo: Record<string, string> = { tauMotor: 'motor', ruidoSensor: 'ruído', distanciaSensores: 'L', distanciaRodas: 'b', espacamentoSensores: 'sensores', areaSensor: 'sensores', suavizacaoSensor: 'sensores', limiarLinha: 'limiar' };
    for (const [k, nome] of Object.entries(nomesRobo)) {
      if ((v.robo as unknown as Record<string, number>)[k] !== (roboExecucao as unknown as Record<string, number>)[k] && !lista.includes(nome)) lista.push(nome);
    }
    const nomesCtrl: Record<string, string> = { periodo: 'período T', atraso: 'atraso d', saturacaoAtiva: 'saturação', velocidadeMaxima: 'saturação', zonaMortaAtiva: 'zona morta', velocidadeMinima: 'zona morta' };
    for (const [k, nome] of Object.entries(nomesCtrl)) {
      if ((v.controle as unknown as Record<string, unknown>)[k] !== (controleExecucao as unknown as Record<string, unknown>)[k] && !lista.includes(nome)) lista.push(nome);
    }
    if (!configExecucao?.evoluirVelocidade && v.controle.velocidadeBase !== controleExecucao.velocidadeBase) lista.push('velocidade base');
    return lista;
  }

  /** Selo do teste de robustez: voltas completas com 20 sorteios de ruído novos. */
  function seloRobustez(rb: Robustez | undefined): HTMLElement {
    if (!rb) return el('span', {});
    const taxa = rb.completas / rb.total;
    const classe = taxa >= 0.9 ? 'caixa-ok' : 'caixa-alerta';
    const texto = taxa >= 0.9
      ? `Robusto: completou ${rb.completas} de ${rb.total} voltas com sorteios de ruído novos.`
      : `Frágil: completou só ${rb.completas} de ${rb.total} voltas com sorteios de ruído novos. Na aba Pilotar ele pode falhar; tente mais sorteios por robô (modo avançado), uma velocidade menor ou o modo "suave".`;
    return el('div', { class: classe, style: 'margin: 0 0 10px' }, icone(taxa >= 0.9 ? 'sucesso' : 'aviso', 18), el('div', {}, texto));
  }

  function aplicar(a: Avaliacao) {
    const g = { kp: a.genes.kp, ki: a.genes.ki, kd: a.genes.kd };
    loja.aplicarGanhos(g, 'AG', true);
    if (a.genes.v !== undefined) loja.definirControle('velocidadeBase', Math.round(a.genes.v * 100) / 100);
    avisar(`Ganhos aplicados na aba Pilotar${a.genes.v !== undefined ? ' (com a velocidade encontrada)' : ''}.`, 'sucesso', { acao: { rotulo: 'Desfazer', executar: () => loja.desfazer() } });
    desenharMelhor();
  }
  loja.aoMudar(() => {
    desenharMelhor();
    if (estadoBusca === 'nenhuma') desenharTreino();
  });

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
    if (loja.emTemporada && loja.travada('velocidadeBase') && cfg.evoluirVelocidade) {
      cfg.evoluirVelocidade = false;
      atualizar();
      avisar('Na temporada do campeonato a velocidade é fixa: a velocidade não vai evoluir.', 'aviso');
    }
    sugerirFaixas();
    worker?.terminate();
    worker = new Worker(new URL('../../trabalhadores/ag.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (ev: MessageEvent<MensagemDoAG>) => receber(ev.data);
    pistaExecucao = app.pistaSelecionada;
    controleExecucao = { ...loja.valores.controle };
    roboExecucao = { ...loja.valores.robo };
    modoExecucao = loja.valores.modoFisico;
    const faixas = structuredClone(cfg.faixas);
    if (cfg.evoluirVelocidade) faixas.v = faixaVelocidadeAtual();
    else delete faixas.v;
    configExecucao = { ...structuredClone(cfg), faixas, ...pesosDeSuavidade(suavidade), sementesIniciais: sementesIniciais() };
    historico.length = 0;
    robustezes.length = 0;
    exibida = -1;
    selecionado = null;
    selecionadoTexto.textContent = 'Clique num ponto para ver os ganhos daquele robô.';
    gConv.limpar();
    gPareto.limpar();
    estadoBusca = 'ao vivo';
    btIniciar.disabled = true;
    btParar.disabled = false;
    progresso.textContent = 'Avaliando a primeira geração em segundo plano...';
    app.assumir(atividade);
    if (app.pistaExibida !== pistaExecucao) app.exibirPista(pistaExecucao);
    app.definirCorredores([], null);
    definirAssistindo(true);
    desenharTreino();
    desenharMelhor();
    worker.postMessage({ tipo: 'iniciar', config: configExecucao, pista: pistaExecucao.def, robo: roboExecucao, controle: controleExecucao } satisfies MensagemParaAG);
    avisar(`Treino iniciado na pista ${pistaExecucao.def.nome}.`, 'info');
  }

  function receber(m: MensagemDoAG) {
    if (m.tipo === 'progresso') {
      progresso.textContent = `${m.avaliados} robôs avaliados até agora.`;
      return;
    }
    if (m.tipo === 'fim') {
      parar(`Busca concluída. ${m.motivo}`, 'sucesso', false);
      return;
    }
    const r = m.resultado;
    historico.push(r);
    robustezes.push(m.robustez);
    app.melhorAG = {
      genes: { ...r.melhor.genes },
      modo: modoExecucao,
      velocidadeBase: r.melhor.genes.v ?? controleExecucao.velocidadeBase,
      velocidadeEvoluiu: !!configExecucao?.evoluirVelocidade,
      pista: pistaExecucao.def.id,
    };
    gConv.adicionarPonto(sMelhor, r.geracao, r.melhor.aptidao);
    gConv.adicionarPonto(sMedia, r.geracao, r.mediaCompletas);
    progresso.textContent = `Geração ${r.geracao}: ${r.completas} de ${r.populacao.length} completaram a volta. ${r.avaliados} robôs avaliados. Sem melhora há ${r.geracoesSemMelhora} geração(ões).`;
    desenharTreino();
    desenharMelhor();
    desenharPareto();
    atualizarNavegacao();
    if (app.atividadeAtual === atividade && assistindo && !correndo) carregarGeracao(exibida + 1, true);
  }

  function parar(msg: string, tipo: 'sucesso' | 'info', interromper = true) {
    if (interromper) worker?.postMessage({ tipo: 'parar' } satisfies MensagemParaAG);
    estadoBusca = interromper ? 'interrompida' : 'concluida';
    horaBusca = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    btIniciar.disabled = false;
    btParar.disabled = true;
    progresso.textContent = msg;
    desenharTreino();
    avisar(msg, tipo);
  }

  // Pareto

  function todosIndividuos(): { a: Avaliacao; geracao: number }[] {
    const vistos = new Map<string, { a: Avaliacao; geracao: number }>();
    for (const r of historico) {
      for (const a of r.populacao) {
        const k = `${a.genes.kp}|${a.genes.ki}|${a.genes.kd}|${a.genes.v ?? ''}`;
        if (!vistos.has(k)) vistos.set(k, { a, geracao: r.geracao });
      }
    }
    return [...vistos.values()];
  }

  function desenharPareto() {
    const todos = todosIndividuos();
    const pontos: PontoPareto[] = todos.map(({ a, geracao }, id) => ({ id, tempo: a.tempo, erroRMS: a.erroRMS, geracao, completa: a.completa, progresso: a.progresso }));
    const fronteira = fronteiraPareto(pontos);
    const melhorA = historico[historico.length - 1]?.melhor;
    const iMelhor = melhorA ? todos.findIndex((t) => t.a.genes.kp === melhorA.genes.kp && t.a.genes.kd === melhorA.genes.kd && t.a.genes.ki === melhorA.genes.ki) : -1;
    gPareto.definir(pontos, fronteira, iMelhor >= 0 ? pontos[iMelhor] : null, exibida >= 0 ? historico[exibida]?.geracao ?? -1 : -1);
    gPareto.aoSelecionar = (p) => {
      const a = todos[p.id].a;
      selecionado = a;
      selecionadoTexto.innerHTML = '';
      const rb = configExecucao ? testarRobustez(configExecucao, pistaExecucao, roboExecucao, controleExecucao, a.genes, 20) : null;
      selecionadoTexto.append(
        `Geração ${todos[p.id].geracao}: Kp ${num(a.genes.kp, 3)}, Ki ${num(a.genes.ki, 3)}, Kd ${num(a.genes.kd, 4)}${a.genes.v !== undefined ? `, v ${num(a.genes.v, 2)} m/s` : ''}. `,
        a.completa ? `Pior volta ${num(a.tempo, 2)} s, RMS ${num(a.erroRMS, 3)}, F = ${num(a.aptidao, 4)}. ` : `Não completou (${num(a.progresso * 100, 0)}%). `,
        rb ? `Robustez: ${rb.completas} de ${rb.total} voltas com ruído novo. ` : '',
        botao('Aplicar estes ganhos', () => selecionado && aplicar(selecionado), 'botao pequeno'),
      );
    };
  }

  // Navegação e corrida das gerações

  function atualizarNavegacao() {
    const n = historico.length;
    deslizante.max = String(Math.max(0, n - 1));
    deslizante.value = String(Math.max(0, exibida));
    deslizante.disabled = n === 0;
    btAnterior.disabled = exibida <= 0;
    btProxima.disabled = exibida < 0 || exibida >= n - 1;
    btUltima.disabled = n === 0 || exibida === n - 1;
    btAssistir.disabled = n === 0;
    rotuloGeracao.textContent = exibida >= 0 ? `${historico[exibida].geracao} de ${historico[n - 1].geracao}` : n ? `- de ${historico[n - 1].geracao}` : '-';
  }

  function definirAssistindo(v: boolean) {
    assistindo = v;
    btAssistir.innerHTML = '';
    btAssistir.append(icone(v ? 'pausar' : 'iniciar', 14), v ? 'Pausar' : 'Assistir');
    if (!v) {
      correndo = false;
      app.pausar();
    }
  }

  function alternarAssistir() {
    if (assistindo) {
      definirAssistindo(false);
      return;
    }
    if (historico.length === 0) return;
    definirAssistindo(true);
    carregarGeracao(exibida < 0 ? 0 : exibida, true);
  }

  function irPara(i: number) {
    if (i < 0 || i >= historico.length) return;
    carregarGeracao(i, assistindo);
  }

  /** Coloca na pista os melhores robôs da geração i; corre se `correr` for verdadeiro. */
  function carregarGeracao(i: number, correr: boolean) {
    if (!configExecucao || i < 0 || i >= historico.length) return;
    if (app.atividadeAtual !== atividade) {
      app.assumir(atividade);
      if (app.pistaExibida !== pistaExecucao) app.exibirPista(pistaExecucao);
    }
    exibida = i;
    const r = historico[i];
    const n = Math.min(robosExibidos, r.populacao.length);
    const corredores: Corredor[] = [];
    for (let k = n - 1; k >= 0; k--) {
      const ind = r.populacao[k];
      const sim = criarSimulacaoAvaliacao(configExecucao, pistaExecucao, roboExecucao, controleExecucao, ind.genes, ind.sementePior ?? 0);
      const modelo = k === 0
        ? app.modeloSolido
        : new ModeloRobo(roboExecucao, { fantasma: true, opacidade: 0.28, cor: ind.aptidao < APTIDAO_INCOMPLETA ? COR_COMPLETA : COR_INCOMPLETA, aparencia: app.aparencia.valor });
      corredores.push({ sim, modelo });
    }
    app.modeloSolido.atualizarRobo(roboExecucao);
    app.modeloSolido.definirDestaque(true);
    app.definirCorredores(corredores, corredores[corredores.length - 1]);
    correndo = correr;
    if (correr) app.iniciar();
    else app.pausar();
    atualizarNavegacao();
    desenharPareto();
  }

  function exportar(tipo: 'geracoes' | 'individuos') {
    if (historico.length === 0) {
      avisar('Ainda não há resultados do AG.', 'aviso');
      return;
    }
    const meta = `# pista=${pistaExecucao.def.id}; modo=${modoExecucao}; semente=${configExecucao?.semente}; populacao=${configExecucao?.populacao}; w_t=${configExecucao?.pesoTempo}; w_e=${configExecucao?.pesoErro}; velocidade_evolui=${configExecucao?.evoluirVelocidade}\n`;
    const linhas = tipo === 'geracoes' ? linhasGeracoes(historico) : linhasIndividuos(historico);
    baixarArquivo(`ag_${tipo}_${pistaExecucao.def.id}_semente${configExecucao?.semente}.csv`, meta + objetosParaCSV(linhas));
  }

  app.aoMudarEstado.add(() => {
    if (estadoBusca === 'nenhuma') desenharTreino();
  });
  atualizar();
  desenharMelhor();
  atualizarNavegacao();
  gPareto.limpar();

  return {
    id: 'ag',
    titulo: 'Algoritmo genético',
    icone: 'dna',
    raiz,
    ativar() {
      desenharTreino();
      // Ao voltar para a aba, mostra a geração que estava na tela, parada. Nada roda sozinho.
      if (historico.length > 0) carregarGeracao(Math.max(0, exibida), false);
      if (assistindo && estadoBusca !== 'ao vivo') definirAssistindo(false);
    },
    desativar() {
      correndo = false;
      app.modeloSolido.definirDestaque(false);
      app.liberar(atividade);
    },
    quadro() {
      gConv.desenhar();
    },
  };
}
