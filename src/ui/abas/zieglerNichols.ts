/**
 * Aba Ziegler-Nichols: busca automática do ganho crítico (demonstração),
 * modo guiado passo a passo e tabela do segundo método.
 */
import { condicaoRouth } from '../../nucleo/linear';
import type { Pista } from '../../nucleo/pista';
import type { Simulacao } from '../../nucleo/simulacao';
import {
  BuscaGanhoCritico,
  DURACAO_ENSAIO,
  concluirEnsaio,
  criarSimulacaoEnsaio,
  tabelaZN,
  type Ensaio,
} from '../../nucleo/zieglerNichols';
import type { Aba, Aplicacao, Atividade } from '../aplicacao';
import { avisar, botao, criarControle, criarObservar, criarSecao, el, lerNumero, num } from '../componentes';
import { Grafico, criarLegenda } from '../grafico';

const SEMENTE_ENSAIO = 7;

export function criarAbaZN(app: Aplicacao): Aba {
  const raiz = el('div', {});
  const loja = app.loja;
  const sintonia = app.pistas.get('sintonia') as Pista;

  criarObservar(raiz, [
    'Com Ki = Kd = 0, o erro inicial (o robô parte 15 mm ao lado da linha) gera uma oscilação.',
    'Abaixo do ganho crítico Ku a oscilação diminui; acima, cresce. Em Ku, ela se mantém: esse é o ponto procurado.',
    'O período Pu é medido pelos cruzamentos de zero do erro (linhas tracejadas no gráfico).',
    'O ganho crítico existe por causa da amostragem (T) e do atraso (d). Teste com T menor ou d maior.',
  ]);

  const alertaRouth = el('div', { class: 'caixa-alerta oculto' });
  raiz.appendChild(alertaRouth);

  // Seleção de modo
  const secModo = criarSecao(raiz, 'Modo');
  const seg = el('div', { class: 'segmentado', role: 'group' });
  const btAuto = el('button', { type: 'button', 'aria-pressed': 'true' }, 'Automático (demonstração)');
  const btGuiado = el('button', { type: 'button', 'aria-pressed': 'false' }, 'Guiado (passo a passo)');
  seg.append(btAuto, btGuiado);
  secModo.appendChild(seg);

  // Modo automático
  const painelAuto = el('div', {});
  raiz.appendChild(painelAuto);
  const secAuto = criarSecao(painelAuto, 'Busca automática do ganho crítico');
  secAuto.appendChild(
    el('p', { class: 'texto-apoio' },
      `Na pista de sintonia, Kp sobe em passos de 25% enquanto a oscilação diminui. Quando ela para de diminuir, o intervalo é refinado. Cada ensaio dura ${num(DURACAO_ENSAIO, 0)} s de simulação.`),
  );
  const estadoAuto = el('p', { class: 'texto-apoio' }, 'Pronto para iniciar.');
  const btIniciarAuto = botao('Iniciar busca', () => iniciarAuto(), 'botao primario');
  const btPararAuto = botao('Parar', () => pararAuto('Busca interrompida.'), 'botao');
  btPararAuto.disabled = true;
  secAuto.append(estadoAuto, el('div', { class: 'linha-botoes' }, btIniciarAuto, btPararAuto));
  const tabelaTentativas = el('table', { class: 'tabela' });
  const rolagem = el('div', { class: 'rolagem-tabela', style: 'max-height: 200px; margin-top: 10px' }, tabelaTentativas);
  secAuto.appendChild(rolagem);

  // Modo guiado
  const painelGuiado = el('div', { class: 'oculto' });
  raiz.appendChild(painelGuiado);
  const secGuiado = criarSecao(painelGuiado, 'Passo a passo');
  const passos = el('ol', { class: 'passos' });
  const textosPassos = [
    'Zere Ki e Kd: o método começa só com o termo proporcional.',
    'Escolha um Kp pequeno e execute o ensaio na pista de sintonia.',
    'Observe e(t). Se a oscilação diminui, aumente Kp; se cresce, diminua.',
    'Quando a amplitude não diminui nem cresce, marque a oscilação sustentada.',
    'Confira Pu (medido pelos cruzamentos de zero) e aplique uma linha da tabela.',
  ];
  const itensPassos = textosPassos.map((t) => el('li', {}, t));
  passos.append(...itensPassos);
  secGuiado.appendChild(passos);
  const btZerar = botao('Zerar Ki e Kd', () => {
    loja.aplicarGanhos({ kp: kpGuiado, ki: 0, kd: 0 }, 'manual');
    passoGuiado = Math.max(passoGuiado, 1);
    atualizarPassos();
  }, 'botao pequeno');
  secGuiado.appendChild(el('div', { class: 'linha-botoes' }, btZerar));
  let kpGuiado = 0.3;
  const ctrlKp = criarControle(secGuiado, {
    rotulo: 'Kp do ensaio', unidade: 'm/s', ajuda: 'Ganho proporcional usado no próximo ensaio (Ki = Kd = 0).',
    min: 0, max: 10, passo: 0.01, maxCampo: 100, casas: 3,
    obter: () => kpGuiado,
    definir: (v) => {
      kpGuiado = v;
      ctrlKp.atualizar();
    },
    padrao: () => 0.3,
  });
  const btEnsaio = botao('Executar ensaio', () => executarEnsaioGuiado(), 'botao primario');
  const btMarcar = botao('Marcar oscilação sustentada', () => marcarSustentada(), 'botao');
  btMarcar.disabled = true;
  secGuiado.appendChild(el('div', { class: 'linha-botoes' }, btEnsaio, btMarcar));
  const leituraGuiado = el('div', { class: 'cartao texto-apoio', style: 'margin-top: 10px' }, 'Nenhum ensaio executado.');
  secGuiado.appendChild(leituraGuiado);
  let passoGuiado = 0;

  // Gráfico do ensaio
  const secGraf = criarSecao(raiz, 'Erro no ensaio atual');
  const grafico = new Grafico(secGraf, { altura: 170, simetrico: true, faixaMinimaY: 0.6, linhaZero: true, rotuloX: 't (s)', rotuloY: 'e' });
  const serie = grafico.adicionarSerie('e(t)', '#1f2937');
  criarLegenda(secGraf, [
    { nome: 'erro e(t)', cor: '#1f2937' },
    { nome: 'picos usados', cor: '#c0262d' },
    { nome: 'cruzamentos de zero', cor: 'rgba(37,99,235,0.6)' },
  ]);

  // Resultado e tabela
  const secRes = criarSecao(raiz, 'Ganho crítico e tabela de Ziegler-Nichols');
  const grade = el('div', { class: 'grade-2' });
  const campoKu = el('input', { type: 'text', inputmode: 'decimal' });
  const campoPu = el('input', { type: 'text', inputmode: 'decimal' });
  grade.append(el('label', { class: 'campo' }, 'Ku (m/s)', campoKu), el('label', { class: 'campo' }, 'Pu (s)', campoPu));
  secRes.appendChild(grade);
  const origemZN = el('p', { class: 'controle-ajuda' });
  secRes.appendChild(origemZN);
  const tabela = el('table', { class: 'tabela', style: 'margin-top: 10px' });
  secRes.appendChild(tabela);
  secRes.appendChild(el('p', { class: 'controle-ajuda' }, 'Ki = Kp / Ti e Kd = Kp Td. Para PD, use a linha PID e zere Ki.'));

  const lerCampos = () => {
    const ku = lerNumero(campoKu.value);
    const pu = lerNumero(campoPu.value);
    if (Number.isFinite(ku) && ku > 0 && Number.isFinite(pu) && pu > 0) app.definirZN({ ku, pu, origem: 'editado' });
  };
  campoKu.addEventListener('change', lerCampos);
  campoPu.addEventListener('change', lerCampos);

  function desenharTabela() {
    const zn = app.zn;
    campoKu.value = zn ? num(zn.ku, 3) : '';
    campoPu.value = zn ? num(zn.pu, 4) : '';
    origemZN.textContent = zn ? `Origem: ${zn.origem}.` : 'Ainda sem Ku e Pu: faça a busca automática ou o modo guiado, ou digite os valores.';
    tabela.innerHTML = '';
    tabela.appendChild(el('tr', {}, ...['Controlador', 'Kp', 'Ti (s)', 'Td (s)', 'Ki', 'Kd', ''].map((c) => el('th', {}, c))));
    if (!zn) return;
    for (const l of tabelaZN(zn.ku, zn.pu)) {
      const b = botao('Aplicar', () => {
        loja.aplicarGanhos({ kp: l.kp, ki: l.ki, kd: l.kd }, 'Ziegler-Nichols');
        avisar(`Ganhos ${l.tipo} de Ziegler-Nichols aplicados na aba Pilotar`, 'ok');
        if (passoGuiado >= 4) {
          passoGuiado = 5;
          atualizarPassos();
        }
      }, 'botao pequeno');
      tabela.appendChild(
        el('tr', {},
          el('td', {}, l.tipo), el('td', {}, num(l.kp, 3)),
          el('td', {}, Number.isFinite(l.ti) ? num(l.ti, 4) : 'infinito'), el('td', {}, num(l.td, 4)),
          el('td', {}, num(l.ki, 3)), el('td', {}, num(l.kd, 4)), el('td', {}, b)),
      );
    }
  }
  app.aoMudarZN.add(desenharTabela);
  desenharTabela();

  // Atividade: ensaios animados na pista de sintonia
  let busca: BuscaGanhoCritico | null = null;
  let ensaioAtual: { sim: Simulacao; kp: number; t: number[]; e: number[]; guiado: boolean } | null = null;
  const atividade: Atividade = {
    nome: 'ziegler-nichols',
    permitePista: false,
    silenciosa: true,
    reiniciar: () => {
      if (ensaioAtual) iniciarEnsaio(ensaioAtual.kp, ensaioAtual.guiado);
    },
    quadro: () => {
      if (!ensaioAtual || ensaioAtual.sim.emAndamento) return;
      const ens = ensaioAtual;
      ensaioAtual = null;
      const resultado = concluirEnsaio(ens.kp, ens.sim.saidasTotais > 0, ens.t, ens.e);
      mostrarAnalise(resultado);
      if (ens.guiado) concluirGuiado(resultado);
      else proximoAuto(resultado);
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
    }
    const v = loja.valores;
    const sim = criarSimulacaoEnsaio(sintonia, v.robo, v.controle, kp, SEMENTE_ENSAIO);
    ensaioAtual = { sim, kp, t: [], e: [], guiado };
    grafico.limpar();
    const c = { sim, modelo: app.modeloSolido };
    app.definirCorredores([c], c);
    app.iniciar();
  }

  function mostrarAnalise(r: Ensaio) {
    grafico.marcasX = r.cruzamentos;
    grafico.destaques = r.picos.map((p) => ({ x: p.t, y: p.e, cor: '#c0262d' }));
    grafico.marcarSujo();
  }

  // Automático

  function iniciarAuto() {
    if (!avisarRouth()) return;
    busca = new BuscaGanhoCritico({ semente: SEMENTE_ENSAIO });
    btIniciarAuto.disabled = true;
    btPararAuto.disabled = false;
    btEnsaio.disabled = true;
    desenharTentativas();
    iniciarEnsaio(busca.proximoKp() as number, false);
    estadoAuto.textContent = 'Ensaio 1 em andamento.';
  }

  function proximoAuto(r: Ensaio) {
    if (!busca) return;
    busca.registrar(r);
    desenharTentativas();
    const kp = busca.proximoKp();
    if (kp === null) {
      const res = busca.resultado;
      if (res?.encontrado) {
        app.definirZN({ ku: res.ku, pu: res.pu, origem: 'busca automática' });
        pararAuto(`Concluído: Ku = ${num(res.ku, 3)} m/s e Pu = ${num(res.pu, 4)} s. ${res.motivo}`);
      } else {
        pararAuto(`Sem ganho crítico: ${res?.motivo ?? ''}`);
      }
      return;
    }
    estadoAuto.textContent = `Ensaio ${busca.tentativas.length + 1} em andamento (${busca.fase}): Kp = ${num(kp, 3)} m/s.`;
    iniciarEnsaio(kp, false);
  }

  function pararAuto(msg: string) {
    busca = null;
    ensaioAtual = null;
    estadoAuto.textContent = msg;
    btIniciarAuto.disabled = false;
    btPararAuto.disabled = true;
    btEnsaio.disabled = false;
    app.pausar();
  }

  function desenharTentativas() {
    tabelaTentativas.innerHTML = '';
    tabelaTentativas.appendChild(el('tr', {}, ...['Ensaio', 'Kp', 'Razão por ciclo', 'Período (s)', 'Resultado'].map((c) => el('th', {}, c))));
    const lista = busca?.tentativas ?? [];
    lista.forEach((t, i) => {
      const classe = t.classificacao === 'sustentada' ? 'ok' : t.classificacao === 'cresce' ? 'erro' : '';
      tabelaTentativas.appendChild(
        el('tr', {},
          el('td', {}, String(i + 1)), el('td', {}, num(t.kp, 3)),
          el('td', {}, Number.isFinite(t.razao) ? num(t.razao, 3) : 'diverge'),
          el('td', {}, Number.isFinite(t.periodo) ? num(t.periodo, 4) : '-'),
          el('td', {}, el('span', { class: `etiqueta ${classe}` }, t.classificacao))),
      );
    });
    rolagem.scrollTop = rolagem.scrollHeight;
  }

  // Guiado

  let ultimoGuiado: Ensaio | null = null;

  function executarEnsaioGuiado() {
    if (!avisarRouth()) return;
    passoGuiado = Math.max(passoGuiado, 2);
    atualizarPassos();
    btMarcar.disabled = true;
    leituraGuiado.textContent = `Ensaio com Kp = ${num(kpGuiado, 3)} m/s em andamento...`;
    iniciarEnsaio(kpGuiado, true);
  }

  function concluirGuiado(r: Ensaio) {
    ultimoGuiado = r;
    app.pausar();
    btMarcar.disabled = !Number.isFinite(r.periodo);
    const dica =
      r.classificacao === 'amortece' ? 'A oscilação diminui: aumente Kp.' :
      r.classificacao === 'cresce' ? 'A oscilação cresce: diminua Kp.' :
      r.classificacao === 'sem oscilação' ? 'Quase não há oscilação: aumente Kp.' :
      'A amplitude se mantém: é a oscilação sustentada.';
    leituraGuiado.textContent = `Kp = ${num(r.kp, 3)} m/s. Razão de amplitude por ciclo: ${Number.isFinite(r.razao) ? num(r.razao, 3) : 'diverge'} (1 = sustentada). Período medido: ${Number.isFinite(r.periodo) ? `${num(r.periodo, 4)} s` : '-'}. ${dica}`;
    passoGuiado = Math.max(passoGuiado, r.classificacao === 'sustentada' ? 3 : 2);
    atualizarPassos();
  }

  function marcarSustentada() {
    if (!ultimoGuiado) return;
    app.definirZN({ ku: ultimoGuiado.kp, pu: ultimoGuiado.periodo, origem: 'modo guiado' });
    passoGuiado = 4;
    atualizarPassos();
    avisar('Ku e Pu registrados. Escolha uma linha da tabela.', 'ok');
  }

  function atualizarPassos() {
    itensPassos.forEach((li, i) => {
      li.className = i < passoGuiado ? 'feito' : i === passoGuiado ? 'atual' : '';
    });
  }
  atualizarPassos();

  // Modo e aviso de Routh

  function definirModo(guiado: boolean) {
    btAuto.setAttribute('aria-pressed', String(!guiado));
    btGuiado.setAttribute('aria-pressed', String(guiado));
    painelAuto.classList.toggle('oculto', guiado);
    painelGuiado.classList.toggle('oculto', !guiado);
  }
  btAuto.addEventListener('click', () => definirModo(false));
  btGuiado.addEventListener('click', () => definirModo(true));

  function avisarRouth(): boolean {
    const v = loja.valores;
    const ok = condicaoRouth(v.robo.distanciaSensores, v.robo.tauMotor, v.controle.velocidadeBase);
    alertaRouth.classList.toggle('oculto', ok);
    alertaRouth.textContent = ok
      ? ''
      : `L = ${num(v.robo.distanciaSensores * 1000, 0)} mm é menor que tau_m v = ${num(v.robo.tauMotor * v.controle.velocidadeBase * 1000, 0)} mm. ` +
        'Linearizando, o controle P resulta em tau_m s³ + s² + K L s + K v = 0. Pela tabela de Routh, a primeira coluna tem o termo K (L - tau_m v), ' +
        'negativo para todo K > 0: o sistema é instável para qualquer ganho e não existe ganho crítico. Aumente L ou reduza tau_m ou a velocidade.';
    return true;
  }
  loja.aoMudar(avisarRouth);
  avisarRouth();

  return {
    id: 'zn',
    titulo: 'Ziegler-Nichols',
    raiz,
    ativar() {
      avisarRouth();
    },
    desativar() {
      if (busca) pararAuto('Busca interrompida ao trocar de aba.');
      ensaioAtual = null;
      app.liberar(atividade);
    },
    quadro() {
      grafico.desenhar();
    },
  };
}
