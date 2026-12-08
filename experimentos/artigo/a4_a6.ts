/** A4 (Ziegler-Nichols), A5 (Routh) e A6 (amostragem e atraso). */
import { condicaoRouth, ganhoCriticoLinear } from '../../src/nucleo/linear';
import { calcularErro, lerSensores } from '../../src/nucleo/sensores';
import type { ModoFisico } from '../../src/nucleo/modos';
import { NUM_SENSORES, kpDeGanhoLinear, meiaLarguraBarra, type ParametrosControle, type ParametrosRobo } from '../../src/nucleo/parametros';
import {
  ANALISE_PADRAO, BUSCA_PADRAO, BuscaGanhoCritico, DURACAO_ENSAIO, executarEnsaio, tabelaZN, type Ensaio, type ResultadoZN,
} from '../../src/nucleo/zieglerNichols';
import {
  SEMENTES, VOLTAS_TESTE, condicao, gravar, gravarCSV, gravarJSON, linhaResumo, media, num, pista, sementesTeste, tabelaMd, tabelaTex,
  testar, type Condicao, type SaidaAtividade,
} from './comum';

export interface BuscaDetalhada {
  resultado: ResultadoZN;
  melhor: Ensaio | null;
  /** Ensaios executados, inclusive as repetições com mais tempo. */
  execucoes: number;
  /** Soma do tempo simulado de todos os ensaios (s). */
  tempoSimulado: number;
}

/** A mesma busca de buscarGanhoCritico, contando as execuções e o tempo simulado. */
export function buscarZN(robo: ParametrosRobo, controle: ParametrosControle): BuscaDetalhada {
  const busca = new BuscaGanhoCritico({ semente: SEMENTES.ensaioZN });
  let execucoes = 0;
  let tempoSimulado = 0;
  let kp = busca.proximoKp();
  while (kp !== null) {
    const ensaio = executarEnsaio(pista('sintonia'), robo, controle, kp, busca.config.semente, busca.config.analise, busca.duracaoProximo);
    execucoes++;
    tempoSimulado += ensaio.t.length ? ensaio.t[ensaio.t.length - 1] : 0;
    busca.registrar(ensaio);
    kp = busca.proximoKp();
  }
  return { resultado: busca.resultado as ResultadoZN, melhor: busca.melhorEnsaio, execucoes, tempoSimulado };
}

/** Ku (em Kp) do modelo linearizado amostrado; NaN quando nenhum ganho estabiliza. */
export function kuJury(robo: ParametrosRobo, controle: ParametrosControle): number {
  const K = ganhoCriticoLinear({
    L: robo.distanciaSensores, tau: robo.tauMotor, v: controle.velocidadeBase, T: controle.periodo, d: controle.atraso,
  });
  return K === null ? NaN : kpDeGanhoLinear(K, robo);
}

export const CONDICOES_A4: { id: string; nome: string; modo: ModoFisico; v: number }[] = [
  { id: 'ideal_1.5', nome: 'Ideal, 1,5 m/s', modo: 'ideal', v: 1.5 },
  { id: 'ideal_2.5', nome: 'Ideal, 2,5 m/s', modo: 'ideal', v: 2.5 },
  { id: 'real_1.5', nome: 'Real, 1,5 m/s', modo: 'real', v: 1.5 },
];

const PISTAS_A4 = ['facil', 'media', 'dificil'];
export const NOMES_PISTA: Record<string, string> = { facil: 'Fácil A', media: 'Média A', dificil: 'Difícil A' };

export function linhasEnsaios(b: BuscaDetalhada): Record<string, unknown>[] {
  return b.resultado.tentativas.map((t, i) => ({
    ensaio: i + 1,
    kp: t.kp,
    razao: Number.isFinite(t.razao) ? t.razao : 'inf',
    periodo_s: t.periodo,
    classificacao: t.classificacao,
    saiu: t.saiu,
    duracao_s: t.t[t.t.length - 1],
  }));
}

export function a4(): SaidaAtividade {
  const resumo: Record<string, unknown> = {};
  const tex: string[][] = [];
  const tabBusca: string[][] = [];
  const tabRegras: string[][] = [];
  const voltas: Record<string, unknown>[] = [];
  const falhas: string[] = [];
  for (const cd of CONDICOES_A4) {
    const c: Condicao = condicao(cd.modo, cd.v);
    const inicio = performance.now();
    const b = buscarZN(c.robo, c.controle);
    const relogio = (performance.now() - inicio) / 1000;
    const r = b.resultado;
    gravarCSV('A4', `ensaios_${cd.id}.csv`, linhasEnsaios(b));
    tabBusca.push([cd.nome, num(r.ku), num(kuJury(c.robo, c.controle)), num(b.melhor?.razao), num(r.pu, 4), String(r.tentativas.length), String(b.execucoes), num(b.tempoSimulado, 1), num(relogio, 2)]);
    if (!r.encontrado) {
      const jury = kuJury(c.robo, c.controle);
      falhas.push(`${cd.nome}: ${r.motivo.replace(/\.$/, '')}. O modelo linearizado amostrado ${Number.isFinite(jury) ? `prevê Ku = ${num(jury)}, que a busca não encontrou` : 'também não tem ganho estabilizante'}; não há ganhos de ZN nesta condição`);
      tex.push([cd.nome, '-', '-', String(r.tentativas.length), '-', '-', '-']);
      continue;
    }
    if (b.melhor) gravarCSV('A4', `serie_ku_${cd.id}.csv`, b.melhor.t.map((t, i) => ({ t, e: b.melhor!.e[i] })));
    const linha = [cd.nome, num(r.ku), num(r.pu, 3), String(r.tentativas.length)];
    for (const regra of tabelaZN(r.ku, r.pu)) {
      for (const p of PISTAS_A4) {
        const t = testar(p, c, regra).resumo;
        voltas.push({ condicao: cd.id, regra: regra.tipo, pista: p, kp: regra.kp, ki: regra.ki, kd: regra.kd, ...linhaResumo(t) });
        tabRegras.push([cd.nome, regra.tipo, NOMES_PISTA[p], num(t.pct_completas, 0), num(t.erro_rms), num(t.erro_rms_completas)]);
        if (regra.tipo === 'PID') linha.push(num(t.pct_completas, 0));
      }
    }
    tex.push(linha);
    resumo[cd.id] = {
      ku: r.ku, pu: r.pu, ensaios: r.tentativas.length, execucoes: b.execucoes, tempo_simulado_s: b.tempoSimulado,
      razao_ku: b.melhor?.razao, picos: b.melhor?.picos, cruzamentos: b.melhor?.cruzamentos, regras: tabelaZN(r.ku, r.pu).map((l) => ({ tipo: l.tipo, kp: l.kp, ki: l.ki, kd: l.kd })),
    };
  }
  gravarCSV('A4', 'regras_nas_pistas.csv', voltas);
  gravarJSON('A4', 'resumo.json', resumo);
  gravar('A4', 'tabA4.tex', tabelaTex(
    'lrrrrrr',
    ['Condição', '$K_u$ (m/s)', '$P_u$ (s)', 'Ensaios', 'Fácil A (\\%)', 'Média A (\\%)', 'Difícil A (\\%)'],
    tex,
    'A4: Ziegler-Nichols; porcentagem de voltas completas com a regra PID.',
  ));

  const relatorio = `## A4. Ziegler-Nichols passo a passo

**Parâmetros:** busca automática do simulador na reta de sintonia (semente ${SEMENTES.ensaioZN}, configuração padrão), nas três condições; regras P, PI e PID avaliadas com ${VOLTAS_TESTE} voltas nas pistas Fácil A, Média A e Difícil A.

${tabelaMd(['Condição', 'Ku (m/s)', 'Ku do modelo linear (Jury)', 'Razão por ciclo em Ku', 'Pu (s)', 'Ensaios', 'Execuções', 'Tempo simulado (s)', 'Tempo de cálculo (s)'], tabBusca)}

"Execuções" inclui as repetições do mesmo Kp com mais tempo, que a busca faz quando a oscilação é lenta. O tempo de cálculo depende da máquina.

${tabelaMd(['Condição', 'Regra', 'Pista', 'Completas (%)', 'Erro RMS (todas)', 'Erro RMS (completas)'], tabRegras)}

A busca toma como Ku o ensaio de razão mais próxima de 1 até o menor Kp que deixou de amortecer (tolerância de 5%).

**Expectativa:** a busca encontra Ku e Pu nas três condições: ${falhas.length ? 'não concordou' : 'concordou'}.

**Falhas:** ${falhas.length ? falhas.join('; ') : 'nenhuma'}.
`;
  return {
    sementes: { ensaio: SEMENTES.ensaioZN, teste: Object.fromEntries(PISTAS_A4.map((p) => [p, sementesTeste(p)])) },
    parametros: { condicoes: CONDICOES_A4.map((cd) => ({ ...cd, ...condicao(cd.modo, cd.v) })), busca: BUSCA_PADRAO, analise: ANALISE_PADRAO },
    relatorio,
  };
}

// A5

const Ls = Array.from({ length: 12 }, (_, i) => 0.04 + (0.21 * i) / 11);
const vs = Array.from({ length: 20 }, (_, i) => 0.2 * (i + 1));
const KP_MAXIMO_A5 = 10;

/** Kp ensaiados: passos de 25% da busca do ZN, partindo de 0,1, até 10 e depois descendo até 0,03. */
function sequenciaKp(): number[] {
  const subida: number[] = [];
  for (let k = BUSCA_PADRAO.kpInicial; k < KP_MAXIMO_A5; k *= BUSCA_PADRAO.fator) subida.push(k);
  subida.push(KP_MAXIMO_A5);
  const descida: number[] = [];
  for (let k = BUSCA_PADRAO.kpInicial / BUSCA_PADRAO.fator; k >= BUSCA_PADRAO.kpMinimo; k /= BUSCA_PADRAO.fator) descida.push(k);
  return [...subida, ...descida];
}

/** Ensaio do ZN, repetido com mais tempo quando cabem menos de 6 ciclos, como na busca. */
function ensaiar(robo: ParametrosRobo, controle: ParametrosControle, kp: number): Ensaio {
  const p = pista('sintonia');
  const e = executarEnsaio(p, robo, controle, kp, SEMENTES.ensaioZN, {}, DURACAO_ENSAIO);
  const duracao = e.t.length ? e.t[e.t.length - 1] : 0;
  if (Number.isFinite(e.periodo) && e.periodo * 6 > duracao) {
    return executarEnsaio(p, robo, controle, kp, SEMENTES.ensaioZN, {}, Math.min(BUSCA_PADRAO.duracaoMaxima, Math.ceil(e.periodo * 7)));
  }
  return e;
}

/** Resposta amortecida: não saiu, a oscilação não cresce e a razão de amplitudes é menor que 1. */
const amortecida = (e: Ensaio): boolean => !e.saiu && e.classificacao !== 'cresce' && e.razao < 1;

const CASOS_A5 = [
  { id: 'continuo', nome: 'Contínuo aproximado (T = 1 ms, d = 0)', tau: 0.05, periodo: 0.001, atraso: 0 },
  { id: 'continuo', nome: 'Contínuo aproximado (T = 1 ms, d = 0)', tau: 0.07, periodo: 0.001, atraso: 0 },
  { id: 'amostrado', nome: 'Amostrado (T = 5 ms, d = 1)', tau: 0.05, periodo: 0.005, atraso: 1 },
  { id: 'amostrado', nome: 'Amostrado (T = 5 ms, d = 2)', tau: 0.07, periodo: 0.005, atraso: 2 },
];

export function a5(): SaidaAtividade {
  const pontos: Record<string, unknown>[] = [];
  const discordantes: Record<string, unknown>[] = [];
  const tex: string[][] = [];
  const tab: string[][] = [];
  const kpsA5 = sequenciaKp();
  for (const caso of CASOS_A5) {
    const base = condicao('ideal', 1);
    let concordam = 0;
    let estabilizaveis = 0;
    let falsosEstaveis = 0;
    let falsosInstaveis = 0;
    let maiorDistancia = 0;
    for (const L of Ls) {
      for (const v of vs) {
        const robo = { ...base.robo, distanciaSensores: L, tauMotor: caso.tau, ruidoSensor: 0 };
        const controle = {
          ...base.controle, velocidadeBase: v, periodo: caso.periodo, atraso: caso.atraso, saturacaoAtiva: false, zonaMortaAtiva: false,
        };
        let achado: Ensaio | null = null;
        for (const kp of kpsA5) {
          const e = ensaiar(robo, controle, kp);
          if (amortecida(e)) {
            achado = e;
            break;
          }
        }
        const estab = achado !== null;
        const previsto = condicaoRouth(L, caso.tau, v);
        const distancia = (L - caso.tau * v) * 1000;
        const linha = {
          caso: caso.id, tau_m: caso.tau, T_ms: caso.periodo * 1000, d: caso.atraso, L_mm: L * 1000, v, estabilizavel: estab,
          previsto_routh: previsto, concorda: estab === previsto, distancia_fronteira_mm: distancia,
          kp_amortecido: achado?.kp, razao: achado?.razao, classificacao: achado?.classificacao,
        };
        pontos.push(linha);
        if (estab) estabilizaveis++;
        if (estab === previsto) concordam++;
        else {
          discordantes.push(linha);
          if (estab) falsosEstaveis++;
          else falsosInstaveis++;
          maiorDistancia = Math.max(maiorDistancia, Math.abs(distancia));
        }
      }
    }
    const total = Ls.length * vs.length;
    const pct = (100 * concordam) / total;
    const linha = [
      num(caso.tau, 2), num(pct, 1), `${concordam}/${total}`, String(falsosEstaveis), String(falsosInstaveis),
      falsosEstaveis + falsosInstaveis ? num(maiorDistancia, 1) : '-',
    ];
    tex.push([caso.id === 'continuo' ? 'Contínuo aprox.' : 'Amostrado', num(caso.periodo * 1000, 0), String(caso.atraso), ...linha]);
    tab.push([caso.nome, ...linha, String(estabilizaveis)]);
  }
  gravarCSV('A5', 'grade.csv', pontos);
  gravarCSV('A5', 'discordantes.csv', discordantes, Object.keys(pontos[0]));
  gravarJSON('A5', 'resumo.json', { kps: kpsA5 });
  gravar('A5', 'tabA5.tex', tabelaTex(
    'lrrrrrrrr',
    ['Caso', '$T$ (ms)', '$d$', '$\\tau_m$ (s)', 'Concord. (\\%)', 'Pontos', 'Estab. não prev.', 'Prev. não estab.', 'Maior dist. (mm)'],
    tex,
    'A5: concordância com L > tau_m v.',
  ));

  const listaDisc = discordantes
    .filter((d) => d.caso === 'continuo')
    .map((d) => [num(d.tau_m as number, 2), num(d.L_mm as number, 1), num(d.v as number, 1), d.estabilizavel ? 'estabilizável' : 'não estabilizável', num(d.distancia_fronteira_mm as number, 1)]);
  const relatorio = `## A5. Estabilidade e critério de Routh

**Parâmetros:** reta de sintonia, **ruído dos sensores desativado nesta atividade**, saturação e zona morta desligadas. Grade de 12 valores de L (40 a 250 mm) por 20 valores de v (0,2 a 4,0 m/s), para tau_m = 0,05 e 0,07 s. Demais parâmetros do robô no padrão. No caso amostrado, T = 5 ms e d = 1 para tau_m = 0,05 s (padrão do modo ideal) e d = 2 para tau_m = 0,07 s (padrão do modo real).

**Critério:** o ponto é estabilizável se algum Kp ensaiado em [0,03; 10] (passos de 25% da busca do ZN, ${kpsA5.length} valores) produz resposta amortecida: o robô não sai, a oscilação não é classificada como crescente e a razão de amplitudes é menor que 1 (ensaios sem oscilação têm razão 0). A distância à fronteira é L - tau_m v.

${tabelaMd(['Caso', 'tau_m (s)', 'Concordância (%)', 'Pontos', 'Estabilizáveis não previstos', 'Previstos não estabilizáveis', 'Maior distância discordante (mm)', 'Estabilizáveis'], tab)}

**Pontos discordantes no caso contínuo aproximado** (a lista completa, com o caso amostrado, está em A5/discordantes.csv):

${listaDisc.length ? tabelaMd(['tau_m (s)', 'L (mm)', 'v (m/s)', 'Resultado', 'L - tau_m v (mm)'], listaDisc) : 'Nenhum.'}

**Expectativa:** no contínuo aproximado, estabilizável se e somente se L > tau_m v: ${listaDisc.length === 0 ? 'concordou em todos os pontos' : `concordou, exceto em ${listaDisc.length} ponto(s) (tabela acima)${discordantes.filter((d) => d.caso === 'continuo').every((d) => Math.abs(d.distancia_fronteira_mm as number) < 1e-6) ? ', sobre a própria fronteira (L = tau_m v)' : ''}`}.

**Falhas:** nenhuma de execução.
`;
  return {
    sementes: { ensaio: SEMENTES.ensaioZN, observacao: 'sem ruído' },
    parametros: { L_m: Ls, v: vs, casos: CASOS_A5, kps: kpsA5, ruidoSensor: 0, saturacaoAtiva: false, zonaMortaAtiva: false },
    relatorio,
  };
}

// A6

const PERIODOS = [1, 2, 5, 10, 20];
const ATRASOS = [0, 1, 2, 3];

export function a6(): SaidaAtividade {
  const linhas: Record<string, unknown>[] = [];
  const tab: string[][] = [];
  const erros: { d: number; T: number; erro: number }[] = [];
  const semPar: string[] = [];
  const base = condicao('ideal', 1.5);
  const robo = { ...base.robo, ruidoSensor: 0 };
  const monotonia: { previsto: Map<string, number>; medido: Map<string, number> } = { previsto: new Map(), medido: new Map() };
  for (const d of ATRASOS) {
    for (const T of PERIODOS) {
      const controle = { ...base.controle, periodo: T / 1000, atraso: d };
      const previsto = kuJury(robo, controle);
      const b = buscarZN(robo, controle);
      const medido = b.resultado.encontrado ? b.resultado.ku : NaN;
      const erro = (100 * (medido - previsto)) / previsto;
      if (Number.isFinite(previsto)) monotonia.previsto.set(`${T}|${d}`, previsto);
      if (Number.isFinite(medido)) monotonia.medido.set(`${T}|${d}`, medido);
      if (Number.isFinite(erro)) erros.push({ d, T, erro });
      else semPar.push(`T = ${T} ms, d = ${d}: previsto ${Number.isFinite(previsto) ? num(previsto) : 'sem ganho estabilizante'}, medido ${Number.isFinite(medido) ? num(medido) : `sem Ku (${b.resultado.motivo.replace(/\.$/, '')})`}`);
      linhas.push({ T_ms: T, d, ku_previsto: previsto, ku_medido: medido, erro_relativo_pct: erro, pu_s: b.resultado.pu, ensaios: b.resultado.tentativas.length, motivo: b.resultado.motivo });
      tab.push([String(T), String(d), num(previsto), num(medido), num(erro, 1), num(b.resultado.pu, 4), String(b.resultado.tentativas.length)]);
    }
  }
  gravarCSV('A6', 'ku.csv', linhas);

  // Diagnóstico das diferenças: sensor perto do centro e oscilação abaixo do limiar da análise.
  const leituras = new Float64Array(NUM_SENSORES);
  const sensor = [0.1, 0.5, 1, 2, 3, 5, 10, 15].map((mm) => {
    lerSensores(pista('sintonia'), { x: 3, y: 0.3 - mm / 1000, theta: 0 }, robo, null, leituras);
    const e = calcularErro(leituras, robo.limiarLinha, { ultimoLado: 1 }).erro;
    return { desvio_mm: mm, erro_medido: e, razao_para_linear: e / (mm / 1000 / meiaLarguraBarra(robo)) };
  });
  gravarCSV('A6', 'sensor_perto_do_centro.csv', sensor);
  const residual = linhas.filter((l) => Number.isFinite(l.ku_previsto as number)).map((l) => {
    const controle = { ...base.controle, periodo: (l.T_ms as number) / 1000, atraso: l.d as number };
    const ensaio = executarEnsaio(pista('sintonia'), robo, controle, 1.2 * (l.ku_previsto as number), SEMENTES.ensaioZN);
    const fim = ensaio.t[ensaio.t.length - 1] - 0.5;
    return {
      T_ms: l.T_ms, d: l.d, kp: ensaio.kp, amplitude_final: Math.max(...ensaio.e.filter((_, i) => ensaio.t[i] >= fim).map(Math.abs)),
      classificacao: ensaio.classificacao, saiu: ensaio.saiu,
    };
  });
  gravarCSV('A6', 'ensaios_acima_do_previsto.csv', residual);
  const ocultas = residual.filter((r) => r.classificacao === 'amortece' || r.classificacao === 'sem oscilação');
  gravarJSON('A6', 'resumo.json', { erros });

  const porD = ATRASOS.map((d) => {
    const e = erros.filter((x) => x.d === d).map((x) => Math.abs(x.erro));
    return [String(d), String(e.length), num(media(e), 1), e.length ? num(Math.max(...e), 1) : '-'];
  });
  gravar('A6', 'tabA6.tex', tabelaTex(
    'rrrr',
    ['$d$ (amostras)', 'Pontos', 'Erro médio (\\%)', 'Erro máximo (\\%)'],
    porD,
    'A6: módulo do erro relativo entre Ku medido (ZN) e previsto (Jury).',
  ));

  const decresce = (m: Map<string, number>) => {
    let violacoes = 0;
    for (const T of PERIODOS) for (let i = 1; i < ATRASOS.length; i++) {
      const a = m.get(`${T}|${ATRASOS[i - 1]}`);
      const b = m.get(`${T}|${ATRASOS[i]}`);
      if (a !== undefined && b !== undefined && b > a) violacoes++;
    }
    for (const d of ATRASOS) for (let i = 1; i < PERIODOS.length; i++) {
      const a = m.get(`${PERIODOS[i - 1]}|${d}`);
      const b = m.get(`${PERIODOS[i]}|${d}`);
      if (a !== undefined && b !== undefined && b > a) violacoes++;
    }
    return violacoes === 0 ? 'concordou em todos os pares com valor' : `${violacoes} pares em que Ku aumentou`;
  };
  const relatorio = `## A6. Amostragem e atraso

**Parâmetros:** modo ideal **sem ruído**, 1,5 m/s, L = 150 mm, tau_m = 0,05 s, saturação do modo ideal (8 m/s). T em {1, 2, 5, 10, 20} ms e d em {0, 1, 2, 3}. Previsto: teste de Jury do modelo linearizado amostrado (ganhoCriticoLinear). Medido: busca automática do ZN na reta de sintonia.

${tabelaMd(['T (ms)', 'd', 'Ku previsto', 'Ku medido', 'Erro relativo (%)', 'Pu medido (s)', 'Ensaios'], tab)}

Módulo do erro relativo por d (apenas pontos com os dois valores):

${tabelaMd(['d', 'Pontos', 'Médio (%)', 'Máximo (%)'], porD)}

**Expectativa:** Ku diminui quando T ou d aumentam. Previsto: ${decresce(monotonia.previsto)}. Medido: ${decresce(monotonia.medido)}. Concordância numérica entre medido e previsto: erro absoluto médio de ${num(media(erros.map((e) => Math.abs(e.erro))), 1)}% e máximo de ${num(Math.max(...erros.map((e) => Math.abs(e.erro))), 1)}%.

**Diagnóstico** (ensaio com Kp 20% acima do Ku previsto; arquivos A6/ensaios_acima_do_previsto.csv e sensor_perto_do_centro.csv): a análise ainda classificou como amortecido em ${ocultas.length} de ${residual.length} pontos${ocultas.length ? `: ${ocultas.map((r) => `T = ${r.T_ms} ms, d = ${r.d} (amplitude nos últimos 0,5 s: ${num(r.amplitude_final, 4)})`).join('; ')}` : ''}. A análise ignora picos menores que ${num(ANALISE_PADRAO.amplitudeMinima, 2)}. Com desvio de ${num(sensor[0].desvio_mm, 1)} mm, o erro do sensor é ${num(100 * sensor[0].razao_para_linear, 0)}% do valor do modelo linear; com ${sensor[sensor.length - 1].desvio_mm} mm, ${num(100 * sensor[sensor.length - 1].razao_para_linear, 0)}%.

**Pontos sem comparação:** ${semPar.length ? semPar.join('; ') : 'nenhum'}.

**Falhas:** nenhuma de execução.
`;
  return {
    sementes: { ensaio: SEMENTES.ensaioZN, observacao: 'sem ruído' },
    parametros: { robo, controle: base.controle, T_ms: PERIODOS, d: ATRASOS, busca: BUSCA_PADRAO },
    relatorio,
  };
}
