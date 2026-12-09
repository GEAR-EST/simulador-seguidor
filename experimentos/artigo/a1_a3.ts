/** A1 (proporcional), A2 (derivativo) e A3 (integral). */
import type { ModoFisico } from '../../src/nucleo/modos';
import {
  FATOR_TEMPO_LIMITE, SEMENTES, VOLTAS_TESTE, condicao, correrVolta, gravarCSV, gravarJSON, lerJSON, linhaResumo, media, num, pista,
  resumir, sementesTeste, tabelaMd, testar, type Ganhos, type Resumo, type SaidaAtividade, type Volta,
} from './comum';
import { a3Saturacao } from './a3_saturacao';

const PISTA_A1 = 'media';
const V = 1.5;

type Linha = Resumo & { kp: number; kd: number };

const kps = Array.from({ length: 20 }, (_, i) => 0.1 * 100 ** (i / 19));
const kds = Array.from({ length: 21 }, (_, i) => (0.5 * i) / 20);

/** Entre as configurações que completam 100%, a de menor erro RMS; sem nenhuma, a de maior taxa de conclusão. */
function melhorPorErro<T extends Resumo>(linhas: T[]): { linha: T; todasCompletas: boolean } {
  const cheias = linhas.filter((l) => l.pct_completas === 100);
  const taxa = Math.max(...linhas.map((l) => l.pct_completas));
  const candidatas = cheias.length ? cheias : linhas.filter((l) => l.pct_completas === taxa);
  return { linha: candidatas.reduce((a, b) => (b.erro_rms < a.erro_rms ? b : a)), todasCompletas: cheias.length > 0 };
}

function varrerKp(modo: ModoFisico): Linha[] {
  const c = condicao(modo, V);
  return kps.map((kp) => ({ kp, kd: 0, ...testar(PISTA_A1, c, { kp, ki: 0, kd: 0 }).resumo }));
}

interface EscolhasA1 {
  a: number | null;
  b: number;
  c: number | null;
  b_completa_tudo: boolean;
  b_real: number;
  b_real_completa_tudo: boolean;
}

export function a1(): SaidaAtividade {
  const ideal = varrerKp('ideal');
  const real = varrerKp('real');
  const a = ideal.find((l) => l.pct_completas < 50) ?? null;
  const b = melhorPorErro(ideal);
  const c = [...ideal].reverse().find((l) => l.pct_completas > 0) ?? null;
  const bReal = melhorPorErro(real);
  const escolhas: EscolhasA1 = {
    a: a?.kp ?? null,
    b: b.linha.kp,
    c: c?.kp ?? null,
    b_completa_tudo: b.todasCompletas,
    b_real: bReal.linha.kp,
    b_real_completa_tudo: bReal.todasCompletas,
  };

  for (const [nome, linhas] of [['ideal', ideal], ['real', real]] as const) {
    gravarCSV('A1', `varredura_kp_${nome}.csv`, linhas.map((l) => ({ ...linhaResumo(l), kp: l.kp })));
  }

  // Rastro de uma volta de cada valor escolhido.
  const cond = condicao('ideal', V);
  const rastros: Record<string, unknown>[] = [];
  const usados: { rotulo: string; kp: number; semente: number; motivo: string; progresso: number; variacaoU: number }[] = [];
  for (const [rotulo, kp] of [['a', escolhas.a], ['b', escolhas.b], ['c', escolhas.c]] as const) {
    if (kp === null) continue;
    const controle = { ...cond.controle, kp, ki: 0, kd: 0 };
    const voltas = sementesTeste(PISTA_A1).map((s) => correrVolta(pista(PISTA_A1), cond.robo, controle, s));
    // Para (a), a primeira volta; para (b) e (c), a primeira volta completa.
    const escolhida = rotulo === 'a' ? voltas[0] : (voltas.find((v) => v.r.completa) ?? voltas[0]);
    const v = correrVolta(pista(PISTA_A1), cond.robo, controle, escolhida.semente, true);
    usados.push({ rotulo, kp, semente: v.semente, motivo: v.r.motivo, progresso: v.r.progresso, variacaoU: v.variacaoU });
    for (const m of v.amostras) rastros.push({ rotulo, kp, t: m.t, s: m.s, x: m.x, y: m.y, e: m.e });
  }
  gravarCSV('A1', 'rastros.csv', rastros);
  gravarJSON('A1', 'resumo.json', { escolhas, rastros: usados });

  const linhaEscolha = (rotulo: string, kp: number | null) => {
    const l = ideal.find((x) => x.kp === kp);
    return l ? [rotulo, num(l.kp), num(l.pct_completas, 0), num(l.erro_rms), l.desfecho, num(l.variacao_u, 4)] : [rotulo, '-', '-', '-', '-', '-'];
  };
  const completam = ideal.filter((l) => l.pct_completas === 100);
  const relatorio = `## A1. Só o proporcional

**Parâmetros:** pista Média A, ${num(V, 1)} m/s, Ki = Kd = 0, 20 valores de Kp em escala logarítmica de 0,1 a 10, ${VOLTAS_TESTE} voltas por valor. A varredura foi feita nos modos ideal e real (o real serve à A2).

**Valores escolhidos automaticamente (modo ideal):**

${tabelaMd(['Escolha', 'Kp', 'Completas (%)', 'Erro RMS', 'Desfecho', 'Variação de u (m/s)'], [
    linhaEscolha('(a) menor Kp com menos de 50%', escolhas.a),
    linhaEscolha('(b) menor erro entre os de 100%', escolhas.b),
    linhaEscolha('(c) maior Kp que completa alguma volta', escolhas.c),
  ])}

Kp (b) no modo real: ${bReal.todasCompletas ? `${num(escolhas.b_real)} (completa 100%), erro RMS ${num(bReal.linha.erro_rms)}.` : `**não existe**, porque nenhum Kp completou 100% (maior taxa: ${num(Math.max(...real.map((l) => l.pct_completas)), 0)}%). Regra de reserva, fixada antes de simular: entre os de maior taxa, o de menor erro RMS. Ela dá Kp = ${num(escolhas.b_real)}, que percorre em média ${num(100 * bReal.linha.progresso, 0)}% da volta; o erro RMS (${num(bReal.linha.erro_rms)}) vem de voltas incompletas.`}

**Números principais:** valores de Kp que completaram 100% das voltas: ${completam.length} de 20 no ideal${completam.length ? ` (${completam.map((l) => num(l.kp)).join('; ')})` : ''} e ${real.filter((l) => l.pct_completas === 100).length} de 20 no real.

**Rastros salvos:** ${usados.map((u) => `(${u.rotulo}) semente ${u.semente}, desfecho ${u.motivo}, ${num(100 * u.progresso, 0)}% da volta`).join('; ')}.

**Expectativa:** ganho baixo sai nas curvas: ${a && a.desfechos.saida > a.voltas / 2 ? 'concordou' : 'não concordou'} ((a): ${a ? `${a.desfechos.saida} saídas em ${a.voltas}` : 'não existe'}). Ganho alto oscila: ${c && b.linha.variacao_u < c.variacao_u ? 'a variação de u em (c) é maior que em (b)' : 'a variação de u em (c) não é maior que em (b)'}.

**Falhas:** ${!escolhas.a ? 'não houve Kp com menos de 50% de conclusão. ' : ''}${!b.todasCompletas ? 'nenhum Kp completou 100% no ideal. ' : ''}${!bReal.todasCompletas ? 'o Kp (b) do modo real não existe pela definição.' : escolhas.a && escolhas.c ? 'nenhuma.' : ''}
`;
  return {
    sementes: { teste: sementesTeste(PISTA_A1) },
    parametros: { pista: PISTA_A1, ideal: condicao('ideal', V), real: condicao('real', V), kps, fator_tempo_limite: FATOR_TEMPO_LIMITE, base_semente: SEMENTES.teste },
    relatorio,
  };
}

interface ResumoA2 {
  ideal: Ganhos;
  real: Ganhos;
  real_kp_ideal: Ganhos;
}

export function a2(): SaidaAtividade {
  const esc = lerJSON<{ escolhas: EscolhasA1 }>('A1', 'resumo.json')!.escolhas;
  const melhores = {} as ResumoA2;
  const linhasTab: string[][] = [];
  const optimos: Record<string, { kd: number; pct: number }> = {};
  // "real_kp_ideal" é complementar: o modo real com o mesmo Kp do ideal.
  for (const [serie, modo, kp, nome] of [
    ['ideal', 'ideal', esc.b, 'ideal'],
    ['real', 'real', esc.b_real, 'real'],
    ['real_kp_ideal', 'real', esc.b, 'real com o Kp do ideal (complementar)'],
  ] as const) {
    const c = condicao(modo, V);
    const linhas: Linha[] = kds.map((kd) => ({ kp, kd, ...testar(PISTA_A1, c, { kp, ki: 0, kd }).resumo }));
    gravarCSV('A2', `varredura_kd_${serie}.csv`, linhas.map((l) => ({ kd: l.kd, kp: l.kp, ...linhaResumo(l) })));
    const m = melhorPorErro(linhas);
    melhores[serie] = { kp, ki: 0, kd: m.linha.kd };
    optimos[serie] = { kd: m.linha.kd, pct: m.linha.pct_completas };
    const ultimo = linhas[linhas.length - 1];
    linhasTab.push([
      nome, num(kp), num(m.linha.kd), num(m.linha.erro_rms), num(m.linha.pct_completas, 0), num(m.linha.variacao_u, 4),
      `${num(linhas[0].erro_rms)} (${num(linhas[0].pct_completas, 0)}%)`, `${num(ultimo.erro_rms)} (${num(ultimo.pct_completas, 0)}%)`,
      String(linhas.filter((l) => l.pct_completas === 100).length),
    ]);
  }
  gravarJSON('A2', 'resumo.json', { melhores });

  const compara = (serie: 'real' | 'real_kp_ideal') => {
    const o = optimos[serie];
    const sinal = o.kd < optimos.ideal.kd ? 'menor que o' : o.kd > optimos.ideal.kd ? 'maior que o' : 'igual ao';
    return `Kd ótimo ${num(o.kd)}, ${sinal} do ideal (${num(optimos.ideal.kd)}), com ${num(o.pct, 0)}% de voltas completas`;
  };
  const relatorio = `## A2. A ação derivativa

**Parâmetros:** pista Média A, ${num(V, 1)} m/s, Ki = 0, 21 valores de Kd de 0 a 0,5, ${VOLTAS_TESTE} voltas por valor. Kp fixo no valor (b) da A1 de cada modo. A variação de u é a média de |u[k] - u[k-1]| entre amostras.

${tabelaMd(['Modo', 'Kp', 'Kd de menor erro', 'Erro RMS no mínimo', 'Completas (%)', 'Variação de u (m/s)', 'RMS em Kd = 0', 'RMS em Kd = 0,5', 'Valores com 100%'], linhasTab)}

**Expectativa** (no real, Kd ótimo menor ou mínimo mais raso):

- Pelo protocolo (Kp (b) do modo real): ${compara('real')}.${optimos.real.pct === 0 ? ' Como nenhuma volta se completa, a comparação **não é conclusiva**.' : ''}
- Complementar (mesmo Kp nos dois modos): ${compara('real_kp_ideal')}.

**Falhas:** nenhuma de execução. A série complementar não estava no pedido; foi acrescentada porque o Kp (b) do modo real não existe.
`;
  return {
    sementes: { teste: sementesTeste(PISTA_A1) },
    parametros: { pista: PISTA_A1, kp_ideal: esc.b, kp_real: esc.b_real, kds, ideal: condicao('ideal', V), real: condicao('real', V) },
    relatorio,
  };
}

const PISTA_A3 = 'facil';
/** Curva longa da Fácil A: arco de raio 0,4 m e 270 graus (segundo segmento). */
function curvaLonga(): { inicio: number; fim: number; raio: number; angulo: number } {
  const p = pista(PISTA_A3);
  let melhor = { inicio: 0, fim: 0, raio: 0, angulo: 0 };
  p.def.segmentos.forEach((seg, k) => {
    if (seg.tipo !== 'arco') return;
    const ini = p.inicios[k];
    if (ini.comprimento > melhor.fim - melhor.inicio) melhor = { inicio: ini.s, fim: ini.s + ini.comprimento, raio: seg.raio, angulo: seg.angulo };
  });
  return melhor;
}

export function a3(): SaidaAtividade {
  const g = lerJSON<{ melhores: ResumoA2 }>('A2', 'resumo.json')!.melhores.ideal;
  const curva = curvaLonga();
  // Ki moderado definido antes de simular: tempo integral Ti = Kp / Ki igual à duração da curva longa.
  const duracaoCurva = (curva.fim - curva.inicio) / V;
  const kiModerado = g.kp / duracaoCurva;
  const kis = [0, kiModerado, 30];
  const linhas: Record<string, unknown>[] = [];
  const series: Record<string, unknown>[] = [];
  const tab: string[][] = [];
  const mediaCurva: Record<string, number> = {};
  const saturacoes: number[] = [];
  const dentro = (v: Volta) => v.amostras.filter((m) => m.s >= curva.inicio && m.s <= curva.fim);

  for (const ki of kis) {
    for (const saturacao of [false, true]) {
      const c = condicao('ideal', V);
      const controle = { ...c.controle, kp: g.kp, ki, kd: g.kd, saturacaoAtiva: saturacao };
      const voltas = sementesTeste(PISTA_A3).map((s) => correrVolta(pista(PISTA_A3), c.robo, controle, s, true));
      const r = resumir(voltas);
      const erroCurva = media(voltas.map((v) => media(dentro(v).map((m) => m.e))).filter(Number.isFinite));
      const absI = Math.max(...voltas.map((v) => Math.max(0, ...v.amostras.map((m) => Math.abs(m.I)))));
      const sat = 100 * media(voltas.map((v) => v.fracaoSaturada));
      if (saturacao) saturacoes.push(sat);
      mediaCurva[`${ki}|${saturacao}`] = erroCurva;
      linhas.push({ ki, saturacao, erro_medio_curva: erroCurva, parcela_i_max: absI, pct_amostras_saturadas: sat, ...linhaResumo(r) });
      tab.push([num(ki), saturacao ? 'ligada' : 'desligada', num(erroCurva, 4), num(r.erro_rms), num(r.pct_completas, 0), num(absI), num(sat, 2)]);
      for (const m of voltas[0].amostras) series.push({ ki, saturacao, t: m.t, s: m.s, e: m.e, I: m.I, u: m.u });
    }
  }
  gravarCSV('A3', 'resultados.csv', linhas);
  gravarCSV('A3', 'series.csv', series);
  gravarJSON('A3', 'resumo.json', { kp: g.kp, kd: g.kd, ki_moderado: kiModerado, curva, semente_serie: sementesTeste(PISTA_A3)[0] });

  const reduz = Math.abs(mediaCurva[`${kiModerado}|true`]) < Math.abs(mediaCurva['0|true']);
  const iguais = kis.every((ki) => {
    const [x, y] = [false, true].map((s) => linhas.find((l) => l.ki === ki && l.saturacao === s)!);
    return x.erro_rms === y.erro_rms && x.pct_completas === y.pct_completas;
  });
  const difSaturacao = Math.max(...kis.map((ki) => {
    const [x, y] = [false, true].map((s) => linhas.find((l) => l.ki === ki && l.saturacao === s)!);
    return Math.abs((x.erro_rms as number) - (y.erro_rms as number));
  }));
  const complemento = a3Saturacao(PISTA_A3, V, g, kis, curva);
  const relatorio = `## A3. A ação integral

**Parâmetros:** pista Fácil A (a de curva de raio constante mais extensa entre todas as pistas: raio ${num(curva.raio, 2)} m, ${Math.abs(curva.angulo)} graus, de s = ${num(curva.inicio, 2)} a ${num(curva.fim, 2)} m), modo ideal a ${num(V, 1)} m/s, Kp = ${num(g.kp)} e Kd = ${num(g.kd)} (melhores da A2, ideal), ${VOLTAS_TESTE} voltas por caso. Saturação ligada usa o limite padrão do modo ideal, 8 m/s por roda.

**Ki moderado:** ${num(kiModerado)}, definido antes de simular pela regra Ti = Kp / Ki igual à duração da curva longa a ${num(V, 1)} m/s (${num(duracaoCurva)} s), para que o integrador atue na escala de tempo da curva.

${tabelaMd(['Ki', 'Saturação', 'Erro médio na curva', 'Erro RMS', 'Completas (%)', 'Maior módulo da parcela I (m/s)', 'Amostras saturadas (%)'], tab)}

**Expectativa:** o integrador reduz o módulo do erro médio na curva (Ki moderado contra Ki = 0): ${reduz ? 'concordou' : 'não concordou'}. Acúmulo durante a saturação: ${saturacoes.every((s) => s === 0) ? 'não pôde ser observado, porque nenhuma amostra saturou com o limite de 8 m/s' : `a saturação atingiu no máximo ${num(Math.max(...saturacoes), 2)}% das amostras`}${iguais ? '; os resultados com saturação ligada e desligada foram idênticos' : `; entre saturação ligada e desligada o erro RMS mudou no máximo ${num(difSaturacao, 4)}`}. Com Ki = 30 não houve perda de voltas. **Com o limite padrão, estes dados não mostram acúmulo do integrador por saturação.**

**Falhas:** nenhuma de execução. O simulador não tem anti-acúmulo (anti-windup).

${complemento.relatorio}`;
  return {
    sementes: { teste: sementesTeste(PISTA_A3) },
    parametros: { pista: PISTA_A3, condicao: condicao('ideal', V), kp: g.kp, kd: g.kd, kis, saturacao: [false, true], curva, complemento: complemento.parametros },
    relatorio,
  };
}
