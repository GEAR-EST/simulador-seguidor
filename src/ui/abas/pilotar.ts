/**
 * Aba Pilotar: o robô com PID ajustado à mão. Gráficos primeiro, ganhos depois.
 */
import { paraCSV } from '../../nucleo/csv';
import { FAIXAS_PADRAO } from '../../nucleo/genetico';
import { LIMITES, NUM_SENSORES, PADRAO_CONTROLE } from '../../nucleo/parametros';
import { COLUNAS_SERIE, type Simulacao } from '../../nucleo/simulacao';
import type { Aba, Aplicacao } from '../aplicacao';
import {
  avisar, baixarArquivo, botao, criarControle, criarMetricas, criarObservar, criarSecao, el, formula, num, sigla, type Controle,
} from '../componentes';
import { icone } from '../icones';
import { Grafico, criarLegenda } from '../grafico';

export const CLASSE_ORIGEM: Record<string, string> = { manual: 'metodo-manual', 'Ziegler-Nichols': 'metodo-zn', AG: 'metodo-ag' };

export function criarAbaPilotar(app: Aplicacao): Aba {
  const raiz = el('div', {});
  const loja = app.loja;
  const c = () => loja.valores.controle;
  const controles: Controle[] = [];

  criarObservar(raiz, [
    'O erro e diz onde a linha está em relação ao centro da barra de sensores: 0 é centralizado, +1 é a linha toda à esquerda e -1 toda à direita.',
    'Só P (Ki = Kd = 0): Kp baixo deixa o robô largo nas curvas; Kp alto faz o erro oscilar de um lado para o outro.',
    'O termo D reage à variação do erro e amortece essa oscilação. Compare o gráfico com e sem Kd.',
    'O termo I soma o erro ao longo do tempo. Ajuda em curvas longas, mas em excesso faz o robô passar da linha.',
    'Clique nos nomes da legenda para esconder ou mostrar cada curva.',
  ]);

  // Gráficos
  const secErro = criarSecao(raiz, 'Erro e(t)');
  const gErro = new Grafico(secErro, { altura: 120, janelaX: 5, simetrico: true, faixaMinimaY: 0.4, linhaZero: true, rotuloY: 'e' });
  const sErro = gErro.adicionarSerie('e(t)', '#1f2937');
  criarLegenda(secErro, [{ nome: 'erro medido e(t)', cor: '#1f2937', series: [sErro], grafico: gErro }]);

  const secPID = criarSecao(raiz, 'Parcelas do PID');
  const gPID = new Grafico(secPID, { altura: 140, janelaX: 5, simetrico: true, faixaMinimaY: 0.2, linhaZero: true, rotuloX: 't (s)', rotuloY: 'm/s' });
  const sP = gPID.adicionarSerie('P', '#2563eb');
  const sI = gPID.adicionarSerie('I', '#c2410c');
  const sD = gPID.adicionarSerie('D', '#0f766e');
  const sU = gPID.adicionarSerie('u', '#6b7280', { tracejada: true });
  criarLegenda(secPID, [
    { nome: 'P (proporcional)', cor: '#2563eb', series: [sP], grafico: gPID },
    { nome: 'I (integral)', cor: '#c2410c', series: [sI], grafico: gPID },
    { nome: 'D (derivativo)', cor: '#0f766e', series: [sD], grafico: gPID },
    { nome: 'u = P + I + D', cor: '#6b7280', series: [sU], grafico: gPID },
  ]);

  // Sensores e métricas
  const secSens = criarSecao(raiz, 'Sensores e volta atual', [
    botao('CSV', () => exportarSerie(), 'botao pequeno', 'Série temporal da volta atual: t, x, y, theta, e, P, I, D, u, vE, vD e sensores', 'baixar'),
  ]);
  const grade = el('div', { class: 'sensores' });
  const barras: HTMLElement[] = [];
  for (let i = 0; i < NUM_SENSORES; i++) {
    const barra = el('div', { class: 'sensor-barra' });
    barras.push(barra);
    grade.appendChild(el('div', { class: 'sensor' }, el('div', { class: 'sensor-trilho' }, barra), el('span', { class: 'sensor-rotulo' }, `S${i}`)));
  }
  secSens.appendChild(grade);
  const infoErro = el('p', { class: 'controle-ajuda', style: 'margin: 4px 0 8px' });
  secSens.appendChild(infoErro);
  const [mTempo, mRMS, mPerc, mSat] = criarMetricas(secSens, ['Tempo (s)', 'Erro RMS', 'Percorrido', 'Motor saturado']);
  secSens.appendChild(el('p', { class: 'controle-ajuda', style: 'margin-top: 6px' },
    'Erro ', sigla('RMS', 'Raiz do valor quadrático médio: o tamanho médio do erro, sem sinal.'),
    ': quanto menor, mais o robô fica em cima da linha. Motor saturado: parte do tempo em que uma roda pediu mais velocidade do que o motor entrega. S0 é o sensor da esquerda.'));

  // Ganhos
  const desfazer = botao('Desfazer', () => loja.desfazer(), 'botao pequeno', 'Desfazer a última alteração (Ctrl+Z)', 'desfazer');
  const restaurar = botao('Padrões', () => loja.restaurarPadroes(), 'botao pequeno', 'Volta todos os parâmetros aos valores padrão', 'reiniciar');
  const secGanhos = criarSecao(raiz, 'Ganhos do PID', [desfazer, restaurar]);
  const origem = el('span', { class: 'etiqueta' });
  secGanhos.appendChild(el('p', { class: 'texto-apoio' }, 'Origem dos ganhos: ', origem));
  controles.push(
    criarControle(secGanhos, {
      rotulo: 'Kp', unidade: 'm/s', ajuda: 'Ganho proporcional: corrige na proporção do erro atual. Mais Kp, curva mais forte.',
      min: FAIXAS_PADRAO.kp[0], max: FAIXAS_PADRAO.kp[1], passo: 0.01, maxCampo: 50, casas: 3,
      obter: () => c().kp, definir: (v) => loja.definirControle('kp', v), padrao: () => PADRAO_CONTROLE.kp,
    }),
    criarControle(secGanhos, {
      rotulo: 'Ki', unidade: 'm/s²', ajuda: 'Ganho integral: soma o erro ao longo do tempo e corrige desvios que persistem.',
      min: FAIXAS_PADRAO.ki[0], max: FAIXAS_PADRAO.ki[1], passo: 0.01, maxCampo: 500, casas: 3,
      obter: () => c().ki, definir: (v) => loja.definirControle('ki', v), padrao: () => PADRAO_CONTROLE.ki,
    }),
    criarControle(secGanhos, {
      rotulo: 'Kd', unidade: 'm', ajuda: 'Ganho derivativo: reage à variação do erro e amortece a oscilação.',
      min: FAIXAS_PADRAO.kd[0], max: FAIXAS_PADRAO.kd[1], passo: 0.001, maxCampo: 2, casas: 4,
      obter: () => c().kd, definir: (v) => loja.definirControle('kd', v), padrao: () => PADRAO_CONTROLE.kd,
    }),
    criarControle(secGanhos, {
      chave: 'velocidadeBase', rotulo: 'Velocidade base', unidade: 'm/s', ajuda: 'Velocidade das duas rodas com erro zero. Mais rápido é mais difícil de controlar; o motor tem um limite (veja o aviso abaixo).',
      min: LIMITES.velocidadeBase[0], max: LIMITES.velocidadeBase[1], passo: 0.05, casas: 2,
      obter: () => c().velocidadeBase, definir: (v) => loja.definirControle('velocidadeBase', v), padrao: () => PADRAO_CONTROLE.velocidadeBase,
    }),
  );
  const avisoMotor = el('div', { class: 'caixa-alerta oculto' });
  secGanhos.appendChild(avisoMotor);
  function atualizarMotor() {
    const c0 = c();
    const vmax = c0.saturacaoAtiva ? c0.velocidadeMaxima : Infinity;
    avisoMotor.innerHTML = '';
    if (c0.velocidadeBase >= vmax) {
      avisoMotor.className = 'caixa-alerta';
      avisoMotor.append(icone('aviso', 18), el('div', {}, `A velocidade base (${num(c0.velocidadeBase, 2)} m/s) passa do que o motor aguenta (${num(vmax, 1)} m/s). As rodas ficam saturadas e o robô não consegue fazer curvas.`));
    } else if (c0.velocidadeBase > 0.8 * vmax) {
      avisoMotor.className = 'caixa-alerta';
      avisoMotor.append(icone('aviso', 18), el('div', {}, `Perto do limite do motor (${num(vmax, 1)} m/s): sobra pouca folga para acelerar uma roda nas curvas.`));
    } else {
      avisoMotor.className = 'caixa-alerta oculto';
    }
  }

  const como = criarSecao(raiz, 'Como o PID calcula', [], { recolhivel: false });
  como.append(
    el('p', { class: 'texto-apoio' }, 'A cada período T, o controlador lê o erro e e calcula a correção u (em m/s):'),
    formula(String.raw`u[k] = K_p\,e[k] + K_i\,T\sum e + K_d\,\frac{e[k]-e[k-1]}{T}`, true),
    el('p', { class: 'texto-apoio' }, 'A correção acelera uma roda e freia a outra, e o robô gira em direção à linha:'),
    formula(String.raw`v_E = v_{base} - u \qquad v_D = v_{base} + u`, true),
    el('p', { class: 'controle-ajuda' }, 'vE e vD são as velocidades das rodas esquerda e direita. Período, atraso, saturação e ruído ficam na engrenagem, no modo avançado.'),
  );

  const btLimparTempos = botao('Limpar', () => {
    tentativas = 0;
    gTempos.limpar();
    ultimaTexto.textContent = 'Nenhuma volta ainda.';
    avisar('Tempos de volta apagados.', 'sucesso');
  }, 'botao pequeno', '', 'lixeira');
  const secTempos = criarSecao(raiz, 'Tempos de volta', [btLimparTempos], { recolhivel: true });
  const ultimaTexto = el('p', { class: 'texto-apoio' }, 'Nenhuma volta ainda.');
  secTempos.appendChild(ultimaTexto);
  const gTempos = new Grafico(secTempos, { altura: 120, rotuloX: 'tentativa', rotuloY: 's' });
  const sTempos = gTempos.adicionarSerie('volta completa', '#2563eb');
  const sTemposPontos = gTempos.adicionarSerie('volta completa', '#2563eb', { pontos: true });
  const sInvalidas = gTempos.adicionarSerie('volta inválida', '#c0262d', { pontos: true });
  criarLegenda(secTempos, [
    { nome: 'volta completa (tempo)', cor: '#2563eb', series: [sTempos, sTemposPontos], grafico: gTempos },
    { nome: 'volta inválida (tempo até sair)', cor: '#c0262d', series: [sInvalidas], grafico: gTempos },
  ]);
  secTempos.appendChild(el('p', { class: 'controle-ajuda' }, 'Cada volta entra aqui, no modo Parar ou Repetir. A lista recomeça ao trocar de pista.'));
  let tentativas = 0;
  let pistaTempos = '';

  let decimar = 0;
  app.aoAmostrar.add((s: Simulacao) => {
    if (!app.emPilotar || ++decimar % 2 !== 0) return;
    const t = s.telemetria;
    gErro.adicionarPonto(sErro, t.t, t.e);
    gPID.adicionarPonto(sP, t.t, t.p);
    gPID.adicionarPonto(sI, t.t, t.i);
    gPID.adicionarPonto(sD, t.t, t.d);
    gPID.adicionarPonto(sU, t.t, t.u);
  });
  app.aoReiniciar.add((s) => {
    if (!app.emPilotar) return;
    gErro.limpar();
    gPID.limpar();
    const id = s?.pista.def.id ?? '';
    if (id !== pistaTempos) {
      pistaTempos = id;
      tentativas = 0;
      gTempos.limpar();
      ultimaTexto.textContent = 'Nenhuma volta ainda.';
    }
  });
  app.aoFimVolta.add((r, s) => {
    if (!app.emPilotar) return;
    tentativas++;
    if (r.completa) {
      gTempos.adicionarPonto(sTempos, tentativas, r.tempo);
      gTempos.adicionarPonto(sTemposPontos, tentativas, r.tempo);
    } else {
      gTempos.adicionarPonto(sInvalidas, tentativas, r.duracao);
    }
    ultimaTexto.textContent = r.completa
      ? `Última: ${num(r.tempo, 3)} s na pista ${s.pista.def.nome} (tentativa ${tentativas}).`
      : `Última: inválida, ${r.motivo === 'saida' ? 'saiu da pista' : r.motivo === 'contramao' ? 'contramão' : 'tempo esgotado'} após ${num(r.duracao, 2)} s (${num(r.progresso * 100, 0)}% da volta).`;
  });

  function exportarSerie() {
    const s = app.principal?.sim;
    if (!s || s.serie.length === 0) {
      avisar('Ainda não há dados: inicie a simulação.', 'aviso');
      return;
    }
    const v = loja.valores;
    const cab = `# pista=${s.pista.def.id}; kp=${v.controle.kp}; ki=${v.controle.ki}; kd=${v.controle.kd}; v_base=${v.controle.velocidadeBase}; T=${v.controle.periodo}; d=${v.controle.atraso}; volta=${s.numeroVolta}\n`;
    baixarArquivo(`serie_${s.pista.def.id}_volta${s.numeroVolta}.csv`, cab + paraCSV(COLUNAS_SERIE, s.serie));
  }

  function atualizarOrigem() {
    const o = loja.valores.origem;
    origem.textContent = o === 'AG' ? 'algoritmo genético' : o;
    origem.className = `etiqueta ${CLASSE_ORIGEM[o] ?? ''}`;
    desfazer.disabled = !loja.podeDesfazer;
  }
  loja.aoMudar(() => {
    for (const ct of controles) ct.atualizar();
    atualizarOrigem();
    atualizarMotor();
  });
  atualizarOrigem();
  atualizarMotor();

  return {
    id: 'pilotar',
    titulo: 'Pilotar',
    icone: 'ajustes',
    raiz,
    quadro() {
      const s = app.principal?.sim;
      if (s && app.emPilotar) {
        for (let i = 0; i < NUM_SENSORES; i++) barras[i].style.height = `${(s.leituras[i] / 10).toFixed(1)}%`;
        const t = s.telemetria;
        infoErro.textContent = `e = ${num(t.e, 3)}   u = ${num(t.u, 3)} m/s   vE = ${num(t.vE, 2)}   vD = ${num(t.vD, 2)} m/s${t.perdida ? '   linha perdida' : ''}`;
        mTempo.definir(num(s.tempoVolta, 2));
        mRMS.definir(num(s.erroRMSAtual, 3));
        mPerc.definir(`${num(s.fracaoVolta * 100, 0)}%`);
        const sat = s.fracaoSaturada;
        mSat.definir(`${num(sat * 100, 0)}%`, sat > 0.2 ? 'erro' : sat > 0.05 ? 'aviso' : 'ok');
      }
      gErro.desenhar();
      gPID.desenhar();
      gTempos.desenhar();
    },
  };
}
