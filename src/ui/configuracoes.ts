/**
 * Janela de configurações (engrenagem): simulação, robô, aparência,
 * histórico, manual e créditos.
 */
import { LIMITES, PADRAO_CONTROLE, PADRAO_ROBO, ganhoLinearDeKp, type ParametrosRobo } from '../nucleo/parametros';
import { condicaoRouth } from '../nucleo/linear';
import { VERSAO } from '../nucleo/versao';
import { PRESETS, ROTULOS_CORES, type CoresRobo } from './aparencia';
import type { Aplicacao } from './aplicacao';
import { avisar, botao, confirmar, criarControle, criarInterruptor, criarSecao, el, formula, num, type Controle } from './componentes';
import { Historico, criarPaginaHistorico } from './abas/historico';
import { icone, type NomeIcone } from './icones';
import { definirModoAvancado } from './modo';

const REPOSITORIO = 'https://github.com/GEAR-EST/simulador-seguidor';

interface Pagina {
  id: string;
  titulo: string;
  icone: NomeIcone;
  conteudo: HTMLElement;
}

export function criarConfiguracoes(app: Aplicacao, historico: Historico): (pagina?: string) => void {
  const dialogo = el('dialog', { class: 'janela-config', 'aria-label': 'Configurações' });
  const fechar = botao('', () => dialogo.close(), 'botao-icone', 'Fechar (Esc)', 'fechar');
  dialogo.appendChild(el('div', { class: 'janela-topo' }, el('h2', {}, icone('engrenagem', 18), 'Configurações e ajuda'), fechar));
  const abas = el('nav', { class: 'janela-abas' });
  const conteudo = el('div', { class: 'janela-conteudo' });
  dialogo.appendChild(el('div', { class: 'janela-corpo' }, abas, conteudo));
  document.body.appendChild(dialogo);
  dialogo.addEventListener('click', (ev) => {
    if (ev.target === dialogo) dialogo.close();
  });

  const paginas: Pagina[] = [
    { id: 'aparencia', titulo: 'Aparência', icone: 'paleta', conteudo: paginaAparencia(app) },
    { id: 'simulacao', titulo: 'Simulação', icone: 'ajustes', conteudo: paginaSimulacao(app) },
    { id: 'robo', titulo: 'Robô', icone: 'robo', conteudo: paginaRobo(app) },
    { id: 'historico', titulo: 'Histórico', icone: 'historico', conteudo: criarPaginaHistorico(app, historico) },
    { id: 'manual', titulo: 'Manual', icone: 'manual', conteudo: paginaManual() },
    { id: 'sobre', titulo: 'Sobre', icone: 'info', conteudo: paginaSobre() },
  ];
  for (const p of paginas) {
    const b = el('button', { type: 'button', 'data-pagina': p.id }, icone(p.icone, 16), p.titulo);
    b.addEventListener('click', () => mostrar(p.id));
    abas.appendChild(b);
    p.conteudo.classList.add('oculto');
    conteudo.appendChild(p.conteudo);
  }

  function mostrar(id: string) {
    for (const p of paginas) p.conteudo.classList.toggle('oculto', p.id !== id);
    for (const b of abas.querySelectorAll<HTMLButtonElement>('button')) b.setAttribute('aria-selected', String(b.dataset.pagina === id));
    conteudo.scrollTop = 0;
  }
  mostrar('aparencia');

  return (pagina?: string) => {
    if (pagina) mostrar(pagina);
    dialogo.showModal();
  };
}

/** Aviso mostrado no modo básico nas páginas que só fazem sentido no avançado. */
function avisoModoBasico(pai: HTMLElement, texto: string): void {
  const caixa = el('div', { class: 'caixa-info so-basico' }, icone('info', 18), el('div', {}, texto, ' ',
    botao('Ativar modo avançado', () => definirModoAvancado(true), 'botao pequeno')));
  pai.appendChild(caixa);
}

function paginaSimulacao(app: Aplicacao): HTMLElement {
  const raiz = el('div', {});
  const loja = app.loja;
  const c = () => loja.valores.controle;
  const controles: Controle[] = [];
  raiz.appendChild(el('h3', { class: 'titulo-pagina' }, 'Simulação e controlador'));
  avisoModoBasico(raiz, 'Estas opções deixam o modelo mais próximo de um robô real (atraso, limites dos motores, ruído). No modo básico elas ficam nos valores padrão.');
  const corpo = el('div', { class: 'avancado' });
  raiz.appendChild(corpo);

  const secTempo = criarSecao(corpo, 'Amostragem');
  controles.push(
    criarControle(secTempo, {
      chave: 'periodo',
      rotulo: 'Período T', unidade: 'ms', ajuda: 'Intervalo entre duas leituras dos sensores e dois cálculos do PID. Períodos maiores deixam o robô mais lento para reagir.',
      min: LIMITES.periodo[0], max: LIMITES.periodo[1], passo: 0.001, escala: 1000, casas: 0, inteiro: false,
      obter: () => c().periodo, definir: (v) => loja.definirControle('periodo', Math.round(v * 1000) / 1000), padrao: () => PADRAO_CONTROLE.periodo,
    }),
    criarControle(secTempo, {
      chave: 'atraso',
      rotulo: 'Atraso d', unidade: 'amostras', ajuda: 'O PID usa a leitura de d períodos atrás, como um processador que demora para ler e calcular.',
      min: LIMITES.atraso[0], max: LIMITES.atraso[1], passo: 1, inteiro: true, casas: 0,
      obter: () => c().atraso, definir: (v) => loja.definirControle('atraso', v), padrao: () => PADRAO_CONTROLE.atraso,
    }),
  );
  const secMotor = criarSecao(corpo, 'Limites dos motores');
  controles.push(
    criarInterruptor(secMotor, 'Saturação', 'Uma roda não passa da velocidade máxima, mesmo que o PID peça mais.', () => c().saturacaoAtiva, (v) => loja.definirControle('saturacaoAtiva', v), false, 'saturacaoAtiva'),
    criarControle(secMotor, {
      chave: 'velocidadeMaxima',
      rotulo: 'Velocidade máxima de roda', unidade: 'm/s', ajuda: 'Limite usado quando a saturação está ligada.',
      min: 0.5, max: 6, passo: 0.05, casas: 2,
      obter: () => c().velocidadeMaxima, definir: (v) => loja.definirControle('velocidadeMaxima', v), padrao: () => PADRAO_CONTROLE.velocidadeMaxima,
    }),
    criarInterruptor(secMotor, 'Zona morta', 'Comandos muito pequenos não fazem a roda girar, como o PWM mínimo de motores reais.', () => c().zonaMortaAtiva, (v) => loja.definirControle('zonaMortaAtiva', v), false, 'zonaMortaAtiva'),
    criarControle(secMotor, {
      chave: 'velocidadeMinima',
      rotulo: 'Velocidade mínima de roda', unidade: 'm/s', ajuda: 'Abaixo deste valor, a roda recebe comando zero (com a zona morta ligada).',
      min: 0, max: 1, passo: 0.01, casas: 2,
      obter: () => c().velocidadeMinima, definir: (v) => loja.definirControle('velocidadeMinima', v), padrao: () => PADRAO_CONTROLE.velocidadeMinima,
    }),
  );
  const secSens = criarSecao(corpo, 'Sensores');
  const r = () => loja.valores.robo;
  controles.push(
    criarControle(secSens, {
      chave: 'ruidoSensor',
      rotulo: 'Ruído', unidade: '% da leitura', ajuda: 'Variação aleatória somada a cada leitura. Ruído alto atrapalha principalmente o termo D.',
      min: 0, max: 0.1, passo: 0.001, escala: 100, casas: 1,
      obter: () => r().ruidoSensor, definir: (v) => loja.definirRobo('ruidoSensor', v), padrao: () => PADRAO_ROBO.ruidoSensor,
    }),
    criarControle(secSens, {
      chave: 'limiarLinha',
      rotulo: 'Limiar de linha perdida', unidade: '0 a 1000', ajuda: 'Se todos os sensores leem menos que isto, o robô considera a linha perdida e continua virando para o último lado em que a viu.',
      min: 50, max: 800, passo: 10, casas: 0, inteiro: true,
      obter: () => r().limiarLinha, definir: (v) => loja.definirRobo('limiarLinha', v), padrao: () => PADRAO_ROBO.limiarLinha,
    }),
    criarControle(secSens, {
      chave: 'suavizacaoSensor',
      rotulo: 'Suavização da leitura', unidade: 'mm', ajuda: 'Espalhamento da luz do sensor: valores maiores tornam a transição entre linha e fundo mais gradual.',
      min: 0, max: 0.006, passo: 0.0005, escala: 1000, casas: 1,
      obter: () => r().suavizacaoSensor, definir: (v) => loja.definirRobo('suavizacaoSensor', v), padrao: () => PADRAO_ROBO.suavizacaoSensor,
    }),
  );
  corpo.appendChild(el('div', { class: 'linha-botoes' }, botao('Restaurar todos os padrões', () => loja.restaurarPadroes(), 'botao', '', 'reiniciar')));
  loja.aoMudar(() => controles.forEach((ct) => ct.atualizar()));
  return raiz;
}

function paginaRobo(app: Aplicacao): HTMLElement {
  const raiz = el('div', {});
  const loja = app.loja;
  const r = () => loja.valores.robo;
  const controles: Controle[] = [];
  raiz.appendChild(el('h3', { class: 'titulo-pagina' }, 'Geometria e motores do robô'));
  const routh = el('div', { class: 'caixa-info' });
  raiz.appendChild(routh);
  avisoModoBasico(raiz, 'No modo básico o robô usa a geometria padrão. No avançado é possível mudar a haste, as rodas e os motores e ver o efeito na estabilidade.');
  const corpo = el('div', { class: 'avancado' });
  raiz.appendChild(corpo);
  const def = (chave: keyof ParametrosRobo, rotulo: string, unidade: string, ajuda: string, min: number, max: number, passo: number, escala: number, casas: number) =>
    criarControle(corpo, {
      chave, rotulo, unidade, ajuda, min, max, passo, escala, casas,
      obter: () => r()[chave] as number, definir: (v) => loja.definirRobo(chave, v as never), padrao: () => PADRAO_ROBO[chave] as number,
    });
  controles.push(
    def('distanciaSensores', 'Distância dos sensores ao eixo, L', 'mm', 'Haste mais longa: o robô enxerga a curva antes e fica mais estável. A haste do modelo 3D acompanha.', LIMITES.distanciaSensores[0], LIMITES.distanciaSensores[1], 0.005, 1000, 0),
    def('tauMotor', 'Constante de tempo do motor, tau_m', 's', 'Tempo para a roda chegar a 63% da velocidade pedida. Motores lentos fazem o robô oscilar.', 0.005, 0.3, 0.005, 1, 3),
    def('distanciaRodas', 'Distância entre rodas, b', 'mm', 'Rodas mais afastadas giram o robô mais devagar para a mesma diferença de velocidade.', 0.08, 0.24, 0.005, 1000, 0),
    def('diametroRoda', 'Diâmetro da roda', 'mm', 'Só muda o desenho: o modelo trabalha com a velocidade da roda.', 0.02, 0.06, 0.001, 1000, 0),
    def('espacamentoSensores', 'Espaçamento entre sensores', 'mm', 'Distância entre sensores vizinhos; a barra fica mais larga ou mais estreita.', 0.006, 0.014, 0.0005, 1000, 1),
    def('areaSensor', 'Lado da área de leitura', 'mm', 'Cada sensor mede quanto deste quadrado a linha de 19 mm cobre.', 0.002, 0.008, 0.0005, 1000, 1),
  );
  const info = el('p', { class: 'controle-ajuda' });
  corpo.appendChild(info);
  function atualizar() {
    controles.forEach((ct) => ct.atualizar());
    const v = loja.valores;
    const L = v.robo.distanciaSensores;
    const tau = v.robo.tauMotor;
    const vb = v.controle.velocidadeBase;
    const ok = condicaoRouth(L, tau, vb);
    routh.className = ok ? 'caixa-ok' : 'caixa-alerta';
    routh.innerHTML = '';
    routh.append(icone(ok ? 'sucesso' : 'aviso', 18), el('div', {},
      ok ? 'Condição de Routh satisfeita: ' : 'Condição de Routh violada: ',
      formula(String.raw`L = ${num(L * 1000, 0)}\text{ mm} ${ok ? '>' : '<'} \tau_m\,v = ${num(tau * vb * 1000, 0)}\text{ mm}`),
      ok ? '. Com só o termo P, o modelo contínuo é estável para qualquer Kp; o limite vem da amostragem e do atraso.' : '. Com só o termo P, o robô é instável para qualquer Kp.'));
    info.textContent = `Largura útil da barra: ${num(7 * v.robo.espacamentoSensores * 1000, 1)} mm. No modelo linearizado, K = 2 Kp / (b W) = ${num(ganhoLinearDeKp(1, v.robo), 0)} Kp (rad/s por metro).`;
  }
  loja.aoMudar(atualizar);
  atualizar();
  return raiz;
}

function paginaAparencia(app: Aplicacao): HTMLElement {
  const raiz = el('div', {});
  const loja = app.aparencia;
  raiz.appendChild(el('h3', { class: 'titulo-pagina' }, 'Aparência do robô'));
  raiz.appendChild(el('p', { class: 'texto-apoio' }, 'Só muda o desenho. A física continua a mesma: duas rodas motrizes, sensores a L do eixo.'));
  const secPresets = criarSecao(raiz, 'Modelos prontos');
  const grade = el('div', { class: 'presets' });
  secPresets.appendChild(grade);
  const botoes = PRESETS.map((p) => {
    const cores = el('div', { class: 'preset-cores' }, ...(['placa', 'impresso', 'barra', 'pneu', 'led'] as (keyof CoresRobo)[]).map((k) => {
      const s = el('span', {});
      s.style.background = p.aparencia.cores[k];
      return s;
    }));
    const b = el('button', { type: 'button', class: 'preset', 'data-id': p.id }, cores, el('strong', {}, p.nome), el('small', {}, p.descricao));
    b.addEventListener('click', () => {
      loja.aplicarPreset(p.id);
      avisar(`Modelo "${p.nome}" aplicado.`, 'sucesso');
    });
    grade.appendChild(b);
    return b;
  });

  const secPecas = criarSecao(raiz, 'Peças');
  const g2 = el('div', { class: 'grade-2' });
  secPecas.appendChild(g2);
  const selecao = <T extends string>(rotulo: string, opcoes: [T, string][], obter: () => T, definir: (v: T) => void) => {
    const s = el('select', {}, ...opcoes.map(([v, t]) => el('option', { value: v }, t)));
    s.addEventListener('change', () => {
      definir(s.value as T);
      avisar(`${rotulo}: ${s.selectedOptions[0].textContent}.`, 'sucesso');
    });
    g2.appendChild(el('label', { class: 'campo' }, rotulo, s));
    return () => (s.value = obter());
  };
  const atualizadores = [
    selecao('Rodas', [['2', 'Duas rodas'], ['4', 'Quatro rodas (duplas)']], () => String(loja.valor.rodas), (v) => loja.definir({ rodas: Number(v) as 2 | 4 })),
    selecao('Barra de sensores', [['curva', 'Curva'], ['reta', 'Reta']], () => loja.valor.barra, (v) => loja.definir({ barra: v as 'curva' | 'reta' })),
    selecao('Haste', [['dupla', 'Duas hastes finas'], ['simples', 'Haste vazada impressa']], () => loja.valor.haste, (v) => loja.definir({ haste: v as 'simples' | 'dupla' })),
    selecao('Ventoinha', [['sim', 'Com ventoinha'], ['nao', 'Sem ventoinha']], () => (loja.valor.ventoinha ? 'sim' : 'nao'), (v) => loja.definir({ ventoinha: v === 'sim' })),
    selecao('Asas laterais', [['nao', 'Sem asas'], ['sim', 'Com asas e LEDs']], () => (loja.valor.asas ? 'sim' : 'nao'), (v) => loja.definir({ asas: v === 'sim' })),
  ];

  const secCores = criarSecao(raiz, 'Cores');
  const gc = el('div', { class: 'grade-cores' });
  secCores.appendChild(gc);
  const camposCor = (Object.keys(ROTULOS_CORES) as (keyof CoresRobo)[]).map((k) => {
    const inp = el('input', { type: 'color' });
    inp.addEventListener('change', () => {
      loja.definirCor(k, inp.value);
      avisar(`Cor de ${ROTULOS_CORES[k].toLowerCase()} alterada.`, 'sucesso');
    });
    gc.appendChild(el('label', { class: 'campo' }, ROTULOS_CORES[k], inp));
    return () => (inp.value = loja.valor.cores[k]);
  });

  const atualizar = () => {
    for (const b of botoes) b.setAttribute('aria-pressed', String(b.dataset.id === loja.valor.preset));
    atualizadores.forEach((f) => f());
    camposCor.forEach((f) => f());
  };
  loja.aoMudar(atualizar);
  atualizar();
  return raiz;
}

function paginaManual(): HTMLElement {
  const raiz = el('div', { class: 'manual' });
  const h = (t: string) => el('h4', {}, t);
  const p = (...c: (string | Node)[]) => el('p', {}, ...c);
  const f = (tex: string) => formula(tex, true);
  raiz.append(
    el('h3', { class: 'titulo-pagina' }, 'Manual'),
    h('Começando'),
    el('ol', {},
      el('li', {}, 'Escolha uma pista no cabeçalho e clique em Iniciar (ou aperte a barra de espaço).'),
      el('li', {}, 'Na aba Pilotar, mexa em Kp, Ki e Kd e observe os gráficos de erro e das parcelas do PID.'),
      el('li', {}, 'Na aba Ziegler-Nichols, encontre o ganho crítico e aplique uma linha da tabela.'),
      el('li', {}, 'Na aba Algoritmo genético, deixe a evolução procurar ganhos e compare com os outros métodos.'),
      el('li', {}, 'Use o modo Avançado para mudar atraso, saturação, ruído e a geometria do robô.')),
    h('Glossário'),
    glossario([
      ['PID', 'Proporcional, Integral e Derivativo: controlador que soma três correções calculadas a partir do erro.'],
      ['e', 'Erro: posição da linha em relação ao centro da barra de sensores, de -1 a +1. Positivo quando a linha está à esquerda.'],
      ['u', 'Saída do PID (m/s): quanto uma roda acelera e a outra freia.'],
      ['Kp', 'Ganho proporcional: correção proporcional ao erro atual.'],
      ['Ki', 'Ganho integral: correção proporcional à soma do erro ao longo do tempo.'],
      ['Kd', 'Ganho derivativo: correção proporcional à variação do erro; amortece a oscilação.'],
      ['T', 'Período de amostragem: intervalo entre dois cálculos do PID (padrão 5 ms).'],
      ['d', 'Atraso de leitura, em amostras: o PID usa a leitura de d períodos atrás.'],
      ['v_base, vE, vD', 'Velocidade base das rodas e velocidades das rodas esquerda e direita.'],
      ['b', 'Distância entre as rodas.'],
      ['L', 'Distância da barra de sensores ao eixo das rodas.'],
      ['tau_m', 'Constante de tempo do motor: quanto tempo a roda leva para responder ao comando.'],
      ['RMS', 'Raiz do valor quadrático médio: tamanho médio do erro, sem sinal. Quanto menor, mais o robô fica sobre a linha.'],
      ['ZN', 'Ziegler-Nichols: método clássico de sintonia a partir do ganho crítico.'],
      ['Ku, Pu', 'Ganho crítico (o Kp em que a oscilação se mantém) e período dessa oscilação.'],
      ['Ti, Td', 'Tempo integral e tempo derivativo da tabela de ZN; Ki = Kp/Ti e Kd = Kp Td.'],
      ['AG', 'Algoritmo genético: busca inspirada na evolução, com seleção, cruzamento e mutação.'],
      ['F', 'Aptidão do AG: nota de cada robô; menor é melhor.'],
      ['t_ref', 'Tempo de referência: comprimento da pista dividido pela velocidade base.'],
      ['w_t, w_e', 'Pesos do tempo de volta e do erro RMS na aptidão.'],
    ]),
    h('Modelo do robô'),
    p('O robô tem tração diferencial. As velocidades das rodas definem a velocidade linear v e a de giro omega:'),
    f(String.raw`v = \frac{v_D + v_E}{2} \qquad \omega = \frac{v_D - v_E}{b}`),
    p('Cada roda não muda de velocidade na hora: segue o comando como um sistema de primeira ordem.'),
    f(String.raw`\frac{dv}{dt} = \frac{v_{cmd} - v}{\tau_m}`),
    p('A barra tem 8 sensores. Cada um mede quanto da sua área a linha cobre (0 a 1000). A média ponderada das leituras dá a posição da linha, convertida no erro e entre -1 e 1. Se nenhum sensor vê a linha, e vale +1 ou -1 conforme o último lado visto.'),
    h('Controlador PID'),
    f(String.raw`u[k] = K_p\,e[k] + K_i\,T\sum_{j\le k} e[j] + K_d\,\frac{e[k]-e[k-1]}{T}`),
    f(String.raw`v_E = v_{base} - u \qquad v_D = v_{base} + u`),
    p('P reage ao erro atual, I ao erro acumulado e D à rapidez com que o erro muda.'),
    h('Estabilidade e critério de Routh'),
    p('Para desvios pequenos e controle só P, o modelo contínuo tem a equação característica:'),
    f(String.raw`\tau_m s^3 + s^2 + K L\,s + K v = 0, \qquad K = \frac{2K_p}{b\,W}`),
    p('Pelo critério de Routh, ela é estável para todo K > 0 se e somente se L > tau_m v. O ganho crítico usado pelo Ziegler-Nichols aparece por causa da amostragem (T) e do atraso (d).'),
    h('Ziegler-Nichols (segundo método)'),
    p('Com Ki = Kd = 0, aumenta-se Kp até a oscilação se manter: esse é Ku, e o período dela é Pu. A tabela dá:'),
    f(String.raw`\begin{array}{lccc} & K_p & T_i & T_d \\ \hline \text{P} & 0{,}5K_u & - & - \\ \text{PI} & 0{,}45K_u & P_u/1{,}2 & - \\ \text{PID} & 0{,}6K_u & 0{,}5P_u & 0{,}125P_u \end{array}`),
    h('Algoritmo genético'),
    p('Cada robô é um indivíduo com três genes (Kp, Ki, Kd). A cada geração: os melhores são copiados (elitismo); os pais são escolhidos por torneio de 3; cada filho mistura os pais gene a gene e pode sofrer mutação gaussiana.'),
    f(String.raw`F = \begin{cases} w_t\,t_{volta}/t_{ref} + w_e\,e_{RMS} & \text{volta completa} \\ 2 + (1 - \text{fração percorrida}) & \text{volta incompleta} \end{cases}`),
    h('Fim de volta'),
    p('A volta termina ao completar o circuito, ao sair da pista (a carcaça não cobre mais nenhuma parte da linha), ao andar mais de 30 cm na contramão ou ao esgotar o tempo. Em "Repetir em loop" o robô recomeça da largada; em "Parar no fim" a corrida acaba.'),
    h('Atalhos'),
    el('ul', {},
      el('li', {}, el('kbd', {}, 'Espaço'), ' iniciar ou pausar'),
      el('li', {}, el('kbd', {}, 'R'), ' reiniciar'),
      el('li', {}, el('kbd', {}, 'Ctrl'), ' + ', el('kbd', {}, 'Z'), ' desfazer a última alteração')),
  );
  return raiz;
}

function glossario(itens: [string, string][]): HTMLElement {
  const dl = el('dl', { class: 'glossario' });
  for (const [t, d] of itens) dl.append(el('dt', {}, t), el('dd', {}, d));
  return dl;
}

function paginaSobre(): HTMLElement {
  const raiz = el('div', { class: 'creditos' });
  const link = el('a', { href: REPOSITORIO, target: '_blank', rel: 'noopener' }, 'github.com/GEAR-EST/simulador-seguidor', icone('externo', 14));
  raiz.append(
    el('h3', { class: 'titulo-pagina' }, 'Sobre'),
    el('p', {}, el('strong', {}, 'Simulador - Seguidor de Linha'), ` versão ${VERSAO}.`),
    el('p', { class: 'texto-apoio' }, 'Simulador educacional de controle PID para um robô seguidor de linha, com sintonia manual, por Ziegler-Nichols e por algoritmo genético. Roda inteiramente no navegador, sem contas e sem rastreamento.'),
    el('p', {}, 'Código-fonte, documentação e créditos: ', link),
    el('p', { class: 'texto-apoio' }, 'Licença MIT. As regras de pista são baseadas em regras usuais de competições de seguidor de linha. Ícones: Lucide (ISC). Equações: KaTeX (MIT). Gráficos 3D: three.js (MIT).'),
  );
  const secDados = criarSecao(raiz, 'Dados salvos neste navegador');
  secDados.append(
    el('p', { class: 'texto-apoio' }, 'O simulador guarda no navegador os parâmetros, o modo, a aparência do robô, o resultado de Ziegler-Nichols, o histórico de voltas e o tamanho do painel. Nada é enviado para fora.'),
    botao('Apagar todos os dados salvos', async () => {
      const ok = await confirmar(
        'Apagar todos os dados salvos',
        'Parâmetros, aparência, resultado de Ziegler-Nichols, histórico de voltas e preferências voltam ao padrão. A página será recarregada. Não é possível desfazer.',
        'Apagar tudo',
        true,
      );
      if (!ok) return;
      for (const k of Object.keys(localStorage)) if (k.startsWith('seguidor.')) localStorage.removeItem(k);
      avisar('Dados apagados. Recarregando...', 'sucesso');
      setTimeout(() => location.reload(), 600);
    }, 'botao perigo', '', 'lixeira'),
  );
  return raiz;
}
