/**
 * Aba Pilotar: PID manual com gráficos em tempo real e métricas da volta.
 */
import { paraCSV } from '../../nucleo/csv';
import { LIMITES, NUM_SENSORES, PADRAO_CONTROLE, PADRAO_ROBO } from '../../nucleo/parametros';
import { COLUNAS_SERIE, type Simulacao } from '../../nucleo/simulacao';
import type { Aba, Aplicacao } from '../aplicacao';
import {
  avisar, baixarArquivo, botao, criarControle, criarInterruptor, criarMetricas, criarObservar, criarSecao, el, num,
  type Controle,
} from '../componentes';
import { Grafico, criarLegenda } from '../grafico';

export function criarAbaPilotar(app: Aplicacao): Aba {
  const raiz = el('div', {});
  const loja = app.loja;
  const c = () => loja.valores.controle;
  const controles: Controle[] = [];

  criarObservar(raiz, [
    'Só P (Ki = Kd = 0): ganhos baixos deixam o robô largo nas curvas; ganhos altos fazem o erro oscilar em torno de zero.',
    'O termo D reage à variação do erro e amortece a oscilação. Compare o gráfico de e(t) com e sem Kd.',
    'O termo I acumula o erro. Com saturação ativa, a soma pode crescer demais (acúmulo do integrador) e o robô passa da linha.',
    'Aumentar T ou o atraso d reduz o ganho que o robô tolera antes de oscilar.',
  ]);

  // Ganhos
  const desfazer = botao('Desfazer', () => loja.desfazer(), 'botao pequeno', 'Desfazer a última alteração (Ctrl+Z)');
  const restaurar = botao('Restaurar padrões', () => loja.restaurarPadroes(), 'botao pequeno', 'Volta todos os parâmetros aos valores padrão');
  const secGanhos = criarSecao(raiz, 'Ganhos do PID', [desfazer, restaurar]);
  const origem = el('span', { class: 'etiqueta' }, 'manual');
  secGanhos.appendChild(el('p', { class: 'texto-apoio' }, 'Origem dos ganhos: ', origem));
  controles.push(
    criarControle(secGanhos, {
      rotulo: 'Kp', unidade: 'm/s', ajuda: 'Kp: reage ao erro atual; quanto maior, mais forte a correção.',
      min: 0, max: 5, passo: 0.01, maxCampo: 50, casas: 3,
      obter: () => c().kp, definir: (v) => loja.definirControle('kp', v), padrao: () => PADRAO_CONTROLE.kp,
    }),
    criarControle(secGanhos, {
      rotulo: 'Ki', unidade: 'm/s²', ajuda: 'Ki: soma o erro ao longo do tempo e corrige desvios persistentes.',
      min: 0, max: 20, passo: 0.05, maxCampo: 500, casas: 3,
      obter: () => c().ki, definir: (v) => loja.definirControle('ki', v), padrao: () => PADRAO_CONTROLE.ki,
    }),
    criarControle(secGanhos, {
      rotulo: 'Kd', unidade: 'm', ajuda: 'Kd: reage à variação do erro e amortece a oscilação.',
      min: 0, max: 0.2, passo: 0.001, maxCampo: 5, casas: 4,
      obter: () => c().kd, definir: (v) => loja.definirControle('kd', v), padrao: () => PADRAO_CONTROLE.kd,
    }),
  );

  // Controlador
  const secCtrl = criarSecao(raiz, 'Controlador');
  controles.push(
    criarControle(secCtrl, {
      rotulo: 'Velocidade base', unidade: 'm/s', ajuda: 'Velocidade das duas rodas quando o erro é zero.',
      min: LIMITES.velocidadeBase[0], max: LIMITES.velocidadeBase[1], passo: 0.05, casas: 2,
      obter: () => c().velocidadeBase, definir: (v) => loja.definirControle('velocidadeBase', v), padrao: () => PADRAO_CONTROLE.velocidadeBase,
    }),
    criarControle(secCtrl, {
      rotulo: 'Período T', unidade: 'ms', ajuda: 'Intervalo entre duas leituras e cálculos do controlador.',
      min: LIMITES.periodo[0], max: LIMITES.periodo[1], passo: 0.001, escala: 1000, casas: 0, inteiro: false,
      obter: () => c().periodo, definir: (v) => loja.definirControle('periodo', Math.round(v * 1000) / 1000), padrao: () => PADRAO_CONTROLE.periodo,
    }),
    criarControle(secCtrl, {
      rotulo: 'Atraso d', unidade: 'amostras', ajuda: 'O controlador usa a leitura de d períodos atrás.',
      min: LIMITES.atraso[0], max: LIMITES.atraso[1], passo: 1, inteiro: true, casas: 0,
      obter: () => c().atraso, definir: (v) => loja.definirControle('atraso', v), padrao: () => PADRAO_CONTROLE.atraso,
    }),
    criarControle(secCtrl, {
      rotulo: 'Ruído dos sensores', unidade: '%', ajuda: 'Desvio padrão do ruído somado a cada leitura.',
      min: 0, max: 0.1, passo: 0.001, escala: 100, casas: 1,
      obter: () => loja.valores.robo.ruidoSensor, definir: (v) => loja.definirRobo('ruidoSensor', v), padrao: () => PADRAO_ROBO.ruidoSensor,
    }),
    criarInterruptor(secCtrl, 'Saturação', 'Limita a velocidade de cada roda ao máximo abaixo.',
      () => c().saturacaoAtiva, (v) => loja.definirControle('saturacaoAtiva', v)),
    criarControle(secCtrl, {
      rotulo: 'Velocidade máxima de roda', unidade: 'm/s', ajuda: 'Comandos acima deste valor são cortados.',
      min: 0.5, max: 4, passo: 0.05, casas: 2,
      obter: () => c().velocidadeMaxima, definir: (v) => loja.definirControle('velocidadeMaxima', v), padrao: () => PADRAO_CONTROLE.velocidadeMaxima,
    }),
    criarInterruptor(secCtrl, 'Zona morta', 'Comandos abaixo da velocidade mínima não giram o motor, como o PWM mínimo real.',
      () => c().zonaMortaAtiva, (v) => loja.definirControle('zonaMortaAtiva', v)),
    criarControle(secCtrl, {
      rotulo: 'Velocidade mínima de roda', unidade: 'm/s', ajuda: 'Abaixo deste módulo, a roda recebe comando zero.',
      min: 0, max: 0.6, passo: 0.01, casas: 2,
      obter: () => c().velocidadeMinima, definir: (v) => loja.definirControle('velocidadeMinima', v), padrao: () => PADRAO_CONTROLE.velocidadeMinima,
    }),
  );

  // Sensores
  const secSens = criarSecao(raiz, 'Leituras dos sensores');
  const grade = el('div', { class: 'sensores' });
  const barras: HTMLElement[] = [];
  for (let i = 0; i < NUM_SENSORES; i++) {
    const barra = el('div', { class: 'sensor-barra' });
    barras.push(barra);
    grade.appendChild(el('div', { class: 'sensor' }, el('div', { class: 'sensor-trilho' }, barra), el('span', { class: 'sensor-rotulo' }, `S${i}`)));
  }
  secSens.appendChild(grade);
  const infoErro = el('p', { class: 'texto-apoio' });
  secSens.appendChild(infoErro);
  secSens.appendChild(el('p', { class: 'controle-ajuda' }, 'S0 fica à esquerda do robô. O erro e vai de -1 a 1 e é positivo quando a linha está à esquerda do centro da barra.'));

  // Gráficos
  const secGraf = criarSecao(raiz, 'Erro e parcelas do PID');
  const gErro = new Grafico(secGraf, { altura: 130, janelaX: 5, simetrico: true, faixaMinimaY: 0.4, linhaZero: true, rotuloY: 'e' });
  const sErro = gErro.adicionarSerie('e(t)', '#1f2937');
  criarLegenda(secGraf, [{ nome: 'erro medido e(t)', cor: '#1f2937' }]);
  const gPID = new Grafico(secGraf, { altura: 150, janelaX: 5, simetrico: true, faixaMinimaY: 0.2, linhaZero: true, rotuloX: 't (s)', rotuloY: 'm/s' });
  const sP = gPID.adicionarSerie('P', '#2563eb');
  const sI = gPID.adicionarSerie('I', '#c2410c');
  const sD = gPID.adicionarSerie('D', '#0f766e');
  const sU = gPID.adicionarSerie('u', '#6b7280', { tracejada: true });
  criarLegenda(secGraf, [
    { nome: 'P', cor: '#2563eb' }, { nome: 'I', cor: '#c2410c' }, { nome: 'D', cor: '#0f766e' }, { nome: 'u = P + I + D', cor: '#6b7280' },
  ]);

  // Métricas
  const secMet = criarSecao(raiz, 'Volta atual', [
    botao('Exportar série CSV', () => exportarSerie(), 'botao pequeno', 'Série temporal da volta atual: t, x, y, theta, e, P, I, D, u, vE, vD e sensores'),
  ]);
  const [mTempo, mRMS, mMax, mSaidas, mValida, mUltima] = criarMetricas(secMet, [
    'Tempo (s)', 'Erro RMS', 'Erro máximo', 'Saídas', 'Volta', 'Última volta (s)',
  ]);
  const secTempos = criarSecao(raiz, 'Tempos de volta');
  const gTempos = new Grafico(secTempos, { altura: 120, rotuloX: 'volta', rotuloY: 's' });
  const sTempos = gTempos.adicionarSerie('tempo', '#2563eb');
  const sTemposPontos = gTempos.adicionarSerie('tempo', '#2563eb', { pontos: true });

  let decimar = 0;
  app.aoAmostrar.add((s: Simulacao) => {
    if (++decimar % 2 !== 0) return;
    const t = s.telemetria;
    gErro.adicionarPonto(sErro, t.t, t.e);
    gPID.adicionarPonto(sP, t.t, t.p);
    gPID.adicionarPonto(sI, t.t, t.i);
    gPID.adicionarPonto(sD, t.t, t.d);
    gPID.adicionarPonto(sU, t.t, t.u);
  });
  app.aoReiniciar.add(() => {
    gErro.limpar();
    gPID.limpar();
    gTempos.limpar();
  });
  app.aoFimVolta.add((r) => {
    if (r.completa) {
      gTempos.adicionarPonto(sTempos, r.numero, r.tempo);
      gTempos.adicionarPonto(sTemposPontos, r.numero, r.tempo);
    }
    mUltima.definir(r.completa ? num(r.tempo, 3) : 'incompleta', r.valida ? 'ok' : 'erro');
  });

  function exportarSerie() {
    const s = app.principal?.sim;
    if (!s || s.serie.length === 0) {
      avisar('Ainda não há dados: inicie a simulação.', 'erro');
      return;
    }
    const v = loja.valores;
    const cab = `# pista=${s.pista.def.id}; kp=${v.controle.kp}; ki=${v.controle.ki}; kd=${v.controle.kd}; v_base=${v.controle.velocidadeBase}; T=${v.controle.periodo}; d=${v.controle.atraso}; volta=${s.numeroVolta}\n`;
    baixarArquivo(`serie_${s.pista.def.id}_volta${s.numeroVolta}.csv`, cab + paraCSV(COLUNAS_SERIE, s.serie));
  }

  loja.aoMudar(() => {
    for (const ct of controles) ct.atualizar();
    atualizarOrigem();
  });

  function atualizarOrigem() {
    const o = loja.valores.origem;
    origem.textContent = o;
    origem.className = `etiqueta ${o === 'manual' ? '' : 'destaque'}`;
    desfazer.disabled = !loja.podeDesfazer;
  }
  atualizarOrigem();

  return {
    id: 'pilotar',
    titulo: 'Pilotar',
    raiz,
    quadro() {
      const s = app.principal?.sim;
      if (s) {
        for (let i = 0; i < NUM_SENSORES; i++) barras[i].style.height = `${(s.leituras[i] / 10).toFixed(1)}%`;
        infoErro.textContent = `e = ${num(s.telemetria.e, 3)}   u = ${num(s.telemetria.u, 3)} m/s   vE = ${num(s.telemetria.vE, 2)} m/s   vD = ${num(s.telemetria.vD, 2)} m/s${s.telemetria.perdida ? '   (linha perdida)' : ''}`;
        mTempo.definir(num(s.tempoVolta, 2));
        mRMS.definir(num(s.erroRMSAtual, 3));
        mMax.definir(num(s.erroMax, 3));
        mSaidas.definir(String(s.saidas), s.saidas > 0 ? 'erro' : '');
        mValida.definir(s.estado === 'aguardando' ? 'na largada' : s.saidas > 0 ? 'inválida' : 'válida', s.saidas > 0 ? 'erro' : 'ok');
      }
      gErro.desenhar();
      gPID.desenhar();
      gTempos.desenhar();
    },
  };
}
