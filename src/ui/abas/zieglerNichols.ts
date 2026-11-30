/**
 * Aba Ziegler-Nichols: busca automática do ganho crítico (demonstração),
 * modo guiado passo a passo e tabela do segundo método.
 */
import { condicaoRouth } from '../../nucleo/linear';
import type { Pista } from '../../nucleo/pista';
import type { Simulacao } from '../../nucleo/simulacao';
import {
  BuscaGanhoCritico, DURACAO_ENSAIO, concluirEnsaio, criarSimulacaoEnsaio, tabelaZN, type Ensaio,
} from '../../nucleo/zieglerNichols';
import type { Aba, Aplicacao, Atividade } from '../aplicacao';
import type { ModoCamera } from '../cena';
import { avisar, botao, criarControle, criarObservar, criarSecao, el, formula, lerNumero, num, sigla } from '../componentes';
import { Grafico, criarLegenda } from '../grafico';
import { icone } from '../icones';

const SEMENTE_ENSAIO = 7;

export function criarAbaZN(app: Aplicacao): Aba {
  const raiz = el('div', {});
  const loja = app.loja;
  const sintonia = app.pistas.get('sintonia') as Pista;

  criarObservar(raiz, [
    el('span', {}, 'O método de ', sigla('ZN', 'Ziegler-Nichols'), ' usa só o termo P (Ki = Kd = 0). O robô parte 15 mm ao lado da linha numa reta, e o erro inicial gera uma oscilação.'),
    'Com Kp baixo a oscilação diminui; com Kp alto ela cresce. O ganho em que ela se mantém do mesmo tamanho é o ganho crítico Ku.',
    'O período Pu é o tempo de uma oscilação completa, medido pelos cruzamentos do erro com o zero (linhas tracejadas).',
    'Com Ku e Pu, a tabela dá os ganhos P, PI e PID. Eles são um ponto de partida, não o melhor ajuste.',
  ]);

  const alertaRouth = el('div', { class: 'caixa-alerta oculto' });
  raiz.appendChild(alertaRouth);
  const notaReal = el('div', { class: 'caixa-info oculto' }, icone('info', 18), el('div', {},
    'Robô real: o atraso maior, o motor mais lento e o ruído reduzem a margem de estabilidade numa reta, então Ku sai pequeno. ',
    'Uma curva fechada pede uma correção grande (Kp alto), e um Kp alto só fica estável na reta com um Kd forte. ',
    'A tabela de Ziegler-Nichols dá um Kd pequeno (0,6 Ku vezes 0,125 Pu), por isso os ganhos de ZN costumam falhar no robô real. ',
    'O algoritmo genético encontra Kp alto com Kd alto: compare os dois.'));
  raiz.appendChild(notaReal);
  const atualizarNotaReal = () => notaReal.classList.toggle('oculto', loja.valores.modoFisico !== 'real');
  loja.aoMudar(atualizarNotaReal);
  atualizarNotaReal();

  // Gráfico do ensaio
  const secGraf = criarSecao(raiz, 'Erro no ensaio');
  const estadoEnsaio = el('p', { class: 'texto-apoio' }, 'Nenhum ensaio em andamento.');
  secGraf.appendChild(estadoEnsaio);
  const grafico = new Grafico(secGraf, { altura: 170, simetrico: true, faixaMinimaY: 0.6, linhaZero: true, rotuloX: 't (s)', rotuloY: 'e' });
  const serie = grafico.adicionarSerie('e(t)', '#1f2937');
  criarLegenda(secGraf, [
    { nome: 'erro e(t)', cor: '#1f2937', series: [serie], grafico },
    { nome: 'picos usados na medida', cor: '#c0262d' },
    { nome: 'cruzamentos de zero', cor: 'rgba(37,99,235,0.6)' },
  ]);

  // Modo
  const secModo = criarSecao(raiz, 'Como encontrar Ku e Pu');
  const seg = el('div', { class: 'segmentado', role: 'group' });
  const btAuto = el('button', { type: 'button', 'aria-pressed': 'true' }, 'Automático');
  const btGuiado = el('button', { type: 'button', 'aria-pressed': 'false' }, 'Passo a passo');
  seg.append(btAuto, btGuiado);
  secModo.appendChild(seg);

  // Automático
  const painelAuto = el('div', { style: 'margin-top: 10px' });
  secModo.appendChild(painelAuto);
  painelAuto.appendChild(el('p', { class: 'texto-apoio' },
    `O simulador aumenta Kp 25% por ensaio enquanto a oscilação diminui. Quando ela para de diminuir, refina o valor entre os dois últimos ensaios. Cada ensaio dura pelo menos ${num(DURACAO_ENSAIO, 0)} s de simulação, e mais quando a oscilação é lenta.`));
  const estadoAuto = el('p', { class: 'texto-apoio' }, 'Pronto para iniciar.');
  const btIniciarAuto = botao('Iniciar busca', () => iniciarAuto(), 'botao primario', '', 'iniciar');
  const btPararAuto = botao('Parar', () => pararAuto('Busca interrompida.', 'info'), 'botao', '', 'parar');
  btPararAuto.disabled = true;
  painelAuto.append(estadoAuto, el('div', { class: 'linha-botoes' }, btIniciarAuto, btPararAuto));
  const tabelaTentativas = el('table', { class: 'tabela' });
  const rolagem = el('div', { class: 'rolagem-tabela', style: 'max-height: 200px; margin-top: 10px' }, tabelaTentativas);
  painelAuto.appendChild(rolagem);

  // Guiado
  const painelGuiado = el('div', { class: 'oculto', style: 'margin-top: 10px' });
  secModo.appendChild(painelGuiado);
  const passos = el('ol', { class: 'passos' });
  const itensPassos = [
    'Comece só com o termo P: Ki e Kd ficam em zero no ensaio.',
    'Escolha um Kp pequeno e execute o ensaio.',
    'Olhe o gráfico: se a oscilação diminui, aumente Kp; se cresce, diminua.',
    'Quando a amplitude não diminui nem cresce, marque a oscilação sustentada.',
    'Confira Ku e Pu e aplique uma linha da tabela.',
  ].map((t) => el('li', {}, t));
  passos.append(...itensPassos);
  painelGuiado.appendChild(passos);
  let kpGuiado = 0.3;
  const ctrlKp = criarControle(painelGuiado, {
    rotulo: 'Kp do ensaio', unidade: 'm/s', ajuda: 'Ganho proporcional usado no próximo ensaio.',
    min: 0, max: 5, passo: 0.01, maxCampo: 100, casas: 3,
    obter: () => kpGuiado,
    definir: (v) => {
      kpGuiado = v;
      ctrlKp.atualizar();
      passoGuiado = Math.max(passoGuiado, 1);
      atualizarPassos();
    },
    padrao: () => 0.3,
  });
  const btEnsaio = botao('Executar ensaio', () => executarEnsaioGuiado(), 'botao primario', '', 'iniciar');
  const btMarcar = botao('Marcar oscilação sustentada', () => marcarSustentada(), 'botao', '', 'alvo');
  btMarcar.disabled = true;
  painelGuiado.appendChild(el('div', { class: 'linha-botoes' }, btEnsaio, btMarcar));
  const leituraGuiado = el('div', { class: 'cartao texto-apoio', style: 'margin-top: 10px' }, 'Nenhum ensaio executado.');
  painelGuiado.appendChild(leituraGuiado);
  let passoGuiado = 0;

  // Resultado e tabela
  const secRes = criarSecao(raiz, '1. Ganho crítico encontrado');
  secRes.appendChild(el('p', { class: 'texto-apoio' },
    'Ku é o Kp em que a oscilação se manteve do mesmo tamanho; Pu é o tempo de uma oscilação completa. Você também pode digitar os valores.'));
  const grade = el('div', { class: 'grade-2' });
  const campoKu = el('input', { type: 'text', inputmode: 'decimal' });
  const campoPu = el('input', { type: 'text', inputmode: 'decimal' });
  grade.append(el('label', { class: 'campo' }, 'Ku, ganho crítico (m/s)', campoKu), el('label', { class: 'campo' }, 'Pu, período crítico (s)', campoPu));
  secRes.appendChild(grade);
  const origemZN = el('p', { class: 'controle-ajuda' });
  secRes.appendChild(origemZN);

  const secTab = criarSecao(raiz, '2. Ganhos sugeridos pela tabela');
  secTab.appendChild(el('p', { class: 'texto-apoio' },
    'A partir de Ku e Pu, o método sugere três controladores: só P, PI (sem o termo D) e PID completo. Clique em Aplicar para usar um deles na aba Pilotar.'));
  const tabela = el('table', { class: 'tabela' });
  secTab.appendChild(tabela);
  secTab.appendChild(el('div', { class: 'caixa-info', style: 'margin-top: 10px' }, icone('info', 18), el('div', {},
    'Os ganhos de Ziegler-Nichols são medidos numa reta. Em curvas fechadas e em alta velocidade eles costumam ser fracos: são um ponto de partida para ajustar à mão ou para a faixa de busca do algoritmo genético.')));
  const deOnde = criarSecao(raiz, 'De onde vêm esses números', [], { recolhivel: false });
  deOnde.append(
    el('p', { class: 'texto-apoio' }, 'Regras do segundo método de Ziegler-Nichols (Ti é o tempo integral e Td o tempo derivativo):'),
    formula(String.raw`\begin{array}{lccc} & K_p & T_i & T_d \\ \hline \text{P} & 0{,}5\,K_u & - & - \\ \text{PI} & 0{,}45\,K_u & P_u/1{,}2 & - \\ \text{PID} & 0{,}6\,K_u & 0{,}5\,P_u & 0{,}125\,P_u \end{array}`, true),
    el('p', { class: 'texto-apoio' }, 'Conversão para os ganhos usados no simulador:'),
    formula(String.raw`K_i = \frac{K_p}{T_i} \qquad K_d = K_p\,T_d`, true),
  );

  const lerCampos = () => {
    const ku = lerNumero(campoKu.value);
    const pu = lerNumero(campoPu.value);
    if (Number.isFinite(ku) && ku > 0 && Number.isFinite(pu) && pu > 0) {
      app.definirZN({ modo: loja.valores.modoFisico, velocidadeBase: loja.valores.controle.velocidadeBase, ku, pu, origem: 'digitado' });
      avisar('Ku e Pu atualizados.', 'sucesso');
    } else {
      avisar('Ku e Pu devem ser números maiores que zero.', 'aviso');
    }
  };
  campoKu.addEventListener('change', lerCampos);
  campoPu.addEventListener('change', lerCampos);

  const NOMES_LINHA: Record<string, string> = { P: 'P (só proporcional)', PI: 'PI', PID: 'PID completo' };
  let botoesTabela: { b: HTMLButtonElement; g: { kp: number; ki: number; kd: number } }[] = [];

  function marcarAplicado() {
    const c = loja.valores.controle;
    for (const { b, g } of botoesTabela) {
      const aplicado = Math.abs(c.kp - g.kp) < 1e-9 && Math.abs(c.ki - g.ki) < 1e-9 && Math.abs(c.kd - g.kd) < 1e-9;
      b.innerHTML = '';
      b.append(icone(aplicado ? 'sucesso' : 'iniciar', 14), aplicado ? 'Aplicado' : 'Aplicar');
      b.className = `botao pequeno${aplicado ? ' aplicado' : ''}`;
    }
  }

  function desenharTabela() {
    const zn = app.zn;
    campoKu.value = zn ? num(zn.ku, 3) : '';
    campoPu.value = zn ? num(zn.pu, 4) : '';
    origemZN.textContent = zn ? `Origem: ${zn.origem}.` : 'Ainda sem Ku e Pu: faça a busca automática ou o passo a passo, ou digite os valores.';
    tabela.innerHTML = '';
    botoesTabela = [];
    tabela.appendChild(el('tr', {}, ...['Controlador', 'Kp (m/s)', 'Ki (m/s²)', 'Kd (m)', ''].map((c) => el('th', {}, c))));
    if (!zn) {
      tabela.appendChild(el('tr', {}, el('td', { colspan: '5' }, 'Sem Ku e Pu ainda.')));
      return;
    }
    for (const l of tabelaZN(zn.ku, zn.pu)) {
      const g = { kp: l.kp, ki: l.ki, kd: l.kd };
      const b = botao('Aplicar', () => {
        loja.aplicarGanhos(g, 'Ziegler-Nichols', true);
        avisar(`Ganhos ${l.tipo} de Ziegler-Nichols aplicados na aba Pilotar.`, 'sucesso', { acao: { rotulo: 'Desfazer', executar: () => loja.desfazer() } });
        if (passoGuiado >= 4) {
          passoGuiado = 5;
          atualizarPassos();
        }
      }, 'botao pequeno');
      botoesTabela.push({ b, g });
      tabela.appendChild(el('tr', {}, el('td', {}, NOMES_LINHA[l.tipo]), el('td', {}, num(l.kp, 3)), el('td', {}, num(l.ki, 3)), el('td', {}, num(l.kd, 4)), el('td', {}, b)));
    }
    marcarAplicado();
  }
  app.aoMudarZN.add(desenharTabela);
  loja.aoMudar(marcarAplicado);
  desenharTabela();

  // Ensaios animados na pista de sintonia
  let busca: BuscaGanhoCritico | null = null;
  let ensaioAtual: { sim: Simulacao; kp: number; t: number[]; e: number[]; guiado: boolean } | null = null;
  let cameraAnterior: ModoCamera | null = null;
  const atividade: Atividade = {
    nome: 'ziegler-nichols',
    travaPista: 'Sintonia (usada pelo Ziegler-Nichols)',
    silenciosa: true,
    reiniciar: () => {
      if (ensaioAtual) iniciarEnsaio(ensaioAtual.kp, ensaioAtual.guiado);
    },
    quadro: () => {
      if (!ensaioAtual || ensaioAtual.sim.emAndamento) return;
      const ens = ensaioAtual;
      ensaioAtual = null;
      const r = concluirEnsaio(ens.kp, ens.sim.saidasTotais > 0, ens.t, ens.e);
      mostrarAnalise(r);
      if (ens.guiado) concluirGuiado(r);
      else proximoAuto(r);
    },
  };

  app.aoAmostrar.add((s) => {
    if (!ensaioAtual || s !== ensaioAtual.sim) return;
    ensaioAtual.t.push(s.telemetria.t);
    ensaioAtual.e.push(s.telemetria.e);
    grafico.adicionarPonto(serie, s.telemetria.t, s.telemetria.e);
  });

  function iniciarEnsaio(kp: number, guiado: boolean) {
    if (app.atividadeAtual !== atividade) {
      app.assumir(atividade);
      app.exibirPista(sintonia);
      cameraAnterior = app.cena.modoCamera;
      app.definirCamera('seguir');
    }
    const v = loja.valores;
    const duracao = guiado ? 2 * DURACAO_ENSAIO : busca?.duracaoProximo ?? DURACAO_ENSAIO;
    const sim = criarSimulacaoEnsaio(sintonia, v.robo, v.controle, kp, SEMENTE_ENSAIO, duracao);
    ensaioAtual = { sim, kp, t: [], e: [], guiado };
    grafico.limpar();
    estadoEnsaio.textContent = `Ensaio com Kp = ${num(kp, 3)} m/s em andamento.`;
    const c = { sim, modelo: app.modeloSolido };
    app.definirCorredores([c], c);
    app.iniciar();
  }

  function encerrarAtividade() {
    if (cameraAnterior) app.definirCamera(cameraAnterior);
    cameraAnterior = null;
  }

  function mostrarAnalise(r: Ensaio) {
    grafico.marcasX = r.cruzamentos;
    grafico.destaques = r.picos.map((p) => ({ x: p.t, y: p.e, cor: '#c0262d' }));
    grafico.marcarSujo();
    estadoEnsaio.textContent = `Ensaio com Kp = ${num(r.kp, 3)} m/s: ${descrever(r)}.`;
  }

  function descrever(r: Ensaio): string {
    if (r.classificacao === 'cresce') return 'a oscilação cresce';
    if (r.classificacao === 'sustentada') return 'oscilação sustentada';
    if (r.classificacao === 'amortece') return 'a oscilação diminui';
    return 'quase não oscila';
  }

  // Automático

  function iniciarAuto() {
    avisarRouth();
    busca = new BuscaGanhoCritico({ semente: SEMENTE_ENSAIO });
    btIniciarAuto.disabled = true;
    btPararAuto.disabled = false;
    btEnsaio.disabled = true;
    desenharTentativas();
    iniciarEnsaio(busca.proximoKp() as number, false);
    estadoAuto.textContent = 'Ensaio 1 em andamento.';
    avisar('Busca do ganho crítico iniciada na pista de sintonia.', 'info');
  }

  function proximoAuto(r: Ensaio) {
    if (!busca) return;
    busca.registrar(r);
    desenharTentativas();
    const kp = busca.proximoKp();
    if (kp === null) {
      const res = busca.resultado;
      if (res?.encontrado) {
        app.definirZN({ modo: loja.valores.modoFisico, velocidadeBase: loja.valores.controle.velocidadeBase, ku: res.ku, pu: res.pu, origem: 'busca automática' });
        pararAuto(`Concluído: Ku = ${num(res.ku, 3)} m/s e Pu = ${num(res.pu, 4)} s.`, 'sucesso');
      } else {
        pararAuto(`Sem ganho crítico. ${res?.motivo ?? ''}`, 'aviso');
      }
      return;
    }
    estadoAuto.textContent = `Ensaio ${busca.tentativas.length + 1} em andamento (${busca.fase}).`;
    iniciarEnsaio(kp, false);
  }

  function pararAuto(msg: string, tipo: 'sucesso' | 'aviso' | 'info') {
    busca = null;
    ensaioAtual = null;
    estadoAuto.textContent = msg;
    btIniciarAuto.disabled = false;
    btPararAuto.disabled = true;
    btEnsaio.disabled = false;
    app.pausar();
    avisar(msg, tipo);
  }

  function desenharTentativas() {
    tabelaTentativas.innerHTML = '';
    tabelaTentativas.appendChild(el('tr', {}, ...['Ensaio', 'Kp', 'Razão por ciclo', 'Período (s)', 'Resultado'].map((c) => el('th', {}, c))));
    (busca?.tentativas ?? []).forEach((t, i) => {
      const classe = t.classificacao === 'sustentada' ? 'ok' : t.classificacao === 'cresce' ? 'erro' : '';
      tabelaTentativas.appendChild(
        el('tr', {},
          el('td', {}, String(i + 1)), el('td', {}, num(t.kp, 3)),
          el('td', {}, Number.isFinite(t.razao) ? num(t.razao, 3) : 'diverge'),
          el('td', {}, Number.isFinite(t.periodo) ? num(t.periodo, 4) : '-'),
          el('td', {}, el('span', { class: `etiqueta ${classe}` }, descrever(t)))),
      );
    });
    rolagem.scrollTop = rolagem.scrollHeight;
  }

  // Guiado

  let ultimoGuiado: Ensaio | null = null;

  function executarEnsaioGuiado() {
    avisarRouth();
    passoGuiado = Math.max(passoGuiado, 2);
    atualizarPassos();
    btMarcar.disabled = true;
    leituraGuiado.textContent = `Ensaio com Kp = ${num(kpGuiado, 3)} m/s em andamento.`;
    iniciarEnsaio(kpGuiado, true);
  }

  function concluirGuiado(r: Ensaio) {
    ultimoGuiado = r;
    app.pausar();
    btMarcar.disabled = !Number.isFinite(r.periodo);
    const dica =
      r.classificacao === 'amortece' || r.classificacao === 'sem oscilação' ? 'Aumente Kp.' :
      r.classificacao === 'cresce' ? 'Diminua Kp.' : 'Este é o ponto procurado: marque a oscilação sustentada.';
    leituraGuiado.textContent = `Kp = ${num(r.kp, 3)} m/s: ${descrever(r)}. A amplitude muda ${Number.isFinite(r.razao) ? `para ${num(r.razao * 100, 0)}%` : 'sem limite'} a cada ciclo (100% é sustentada). Período: ${Number.isFinite(r.periodo) ? `${num(r.periodo, 4)} s` : '-'}. ${dica}`;
    passoGuiado = Math.max(passoGuiado, r.classificacao === 'sustentada' ? 3 : 2);
    atualizarPassos();
  }

  function marcarSustentada() {
    if (!ultimoGuiado) return;
    app.definirZN({ modo: loja.valores.modoFisico, velocidadeBase: loja.valores.controle.velocidadeBase, ku: ultimoGuiado.kp, pu: ultimoGuiado.periodo, origem: 'passo a passo' });
    passoGuiado = 4;
    atualizarPassos();
    avisar('Ku e Pu registrados. Escolha uma linha da tabela.', 'sucesso');
  }

  function atualizarPassos() {
    itensPassos.forEach((li, i) => {
      li.className = i < passoGuiado ? 'feito' : i === passoGuiado ? 'atual' : '';
    });
  }
  atualizarPassos();

  function definirModo(guiado: boolean) {
    btAuto.setAttribute('aria-pressed', String(!guiado));
    btGuiado.setAttribute('aria-pressed', String(guiado));
    painelAuto.classList.toggle('oculto', guiado);
    painelGuiado.classList.toggle('oculto', !guiado);
  }
  btAuto.addEventListener('click', () => definirModo(false));
  btGuiado.addEventListener('click', () => definirModo(true));

  function avisarRouth() {
    const v = loja.valores;
    const ok = condicaoRouth(v.robo.distanciaSensores, v.robo.tauMotor, v.controle.velocidadeBase);
    alertaRouth.classList.toggle('oculto', ok);
    alertaRouth.innerHTML = '';
    if (!ok) {
      alertaRouth.append(icone('aviso', 18), el('div', {},
        `Com L = ${num(v.robo.distanciaSensores * 1000, 0)} mm menor que tau_m v = ${num(v.robo.tauMotor * v.controle.velocidadeBase * 1000, 0)} mm, não existe ganho crítico. Linearizando, o controle P resulta em `,
        formula(String.raw`\tau_m s^3 + s^2 + K L\,s + K v = 0`),
        '. Pelo critério de Routh, a primeira coluna tem o termo K (L - tau_m v), negativo para todo K: o robô é instável com qualquer Kp. Aumente L ou diminua tau_m ou a velocidade.'));
    }
  }
  loja.aoMudar(avisarRouth);
  avisarRouth();

  return {
    id: 'zn',
    titulo: 'Ziegler-Nichols',
    icone: 'alvo',
    raiz,
    ativar() {
      avisarRouth();
    },
    desativar() {
      if (busca) pararAuto('Busca interrompida ao trocar de aba.', 'info');
      ensaioAtual = null;
      encerrarAtividade();
      app.liberar(atividade);
    },
    quadro() {
      grafico.desenhar();
    },
  };
}
