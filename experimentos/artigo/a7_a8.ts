/** A7 (algoritmo genético) e A8 (comparação entre métodos). */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { EQUIPES, ETAPAS, GANHOS_BASE, NIVEIS, correrEtapa, etapasVencidas, falhou, medalha, novaCampanha, registrarEtapa, tempoTotal, type IdEquipe } from '../../src/nucleo/campeonato';
import {
  AlgoritmoGenetico, CONFIG_AG_PADRAO, FAIXAS_PADRAO, fronteiraPareto, linhasGeracoes, linhasIndividuos, pesosDeSuavidade, testarRobustez,
  type Avaliacao, type ConfigAG, type ResultadoGeracao,
} from '../../src/nucleo/genetico';
import { tabelaZN } from '../../src/nucleo/zieglerNichols';
import { buscarZN, NOMES_PISTA } from './a4_a6';
import {
  PASTA_ARTIGO, SEMENTES, VOLTAS_TESTE, condicao, correrVolta, desvio, gravar, gravarCSV, gravarJSON, linhaResumo, media, num, pista, resumir,
  sementesTeste, tabelaMd, tabelaTex, testar, type Condicao, type Ganhos, type SaidaAtividade, type Volta,
} from './comum';
import { wilcoxon } from './wilcoxon';

const PISTA_AG = 'media';
export const GERACOES_AG = 12;
const SUAVIDADES = [0, 0.25, 0.5, 0.75, 1];

export const CONDICOES_A8 = [
  { id: 'C1', nome: 'C1 (ideal, 2,5 m/s)', modo: 'ideal' as const, v: 2.5, nivel: 'competidor' as const },
  { id: 'C2', nome: 'C2 (real, 1,5 m/s)', modo: 'real' as const, v: 1.5, nivel: 'profissional' as const },
];

export function configAG(semente: number, s: number): ConfigAG {
  return {
    ...CONFIG_AG_PADRAO,
    populacao: 20,
    geracoes: GERACOES_AG,
    sementesAvaliacao: 3,
    semente,
    faixas: structuredClone(FAIXAS_PADRAO),
    ...pesosDeSuavidade(s),
  };
}

export interface Busca {
  semente: number;
  s: number;
  config: ConfigAG;
  historico: ResultadoGeracao[];
  melhor: Avaliacao;
  /** Voltas simuladas na busca: indivíduos avaliados vezes sorteios por indivíduo. */
  voltas: number;
}

const cacheBuscas = new Map<string, Busca>();

export function buscarAG(c: Condicao, semente: number, s: number, usarCache = true): Busca {
  const chave = `${c.modo}|${c.controle.velocidadeBase}|${semente}|${s}`;
  const guardada = cacheBuscas.get(chave);
  if (guardada && usarCache) return guardada;
  const config = configAG(semente, s);
  const ag = new AlgoritmoGenetico(config, pista(PISTA_AG), c.robo, c.controle);
  const historico = ag.executar();
  const busca: Busca = {
    semente, s, config, historico, melhor: historico[historico.length - 1].melhor, voltas: ag.avaliados * config.sementesAvaliacao,
  };
  cacheBuscas.set(chave, busca);
  return busca;
}

const GANHOS = ['kp', 'ki', 'kd'] as const;

/** Ganhos a menos de 5% (da largura da faixa) de um limite. */
function noLimite(g: Ganhos): string[] {
  return GANHOS.filter((k) => {
    const [a, b] = FAIXAS_PADRAO[k];
    return g[k] - a < 0.05 * (b - a) || b - g[k] < 0.05 * (b - a);
  });
}

export function a7(): SaidaAtividade {
  const c = condicao('ideal', 2.5);
  const convergencia = SEMENTES.ag.map((semente) => buscarAG(c, semente, 0.5));
  const compromisso = SUAVIDADES.map((s) => buscarAG(c, SEMENTES.ag[0], s));
  const todas = [...new Set([...convergencia, ...compromisso])];

  for (const b of todas) {
    gravarCSV('A7', `geracoes_semente${b.semente}_s${b.s}.csv`, linhasGeracoes(b.historico));
    gravarCSV('A7', `individuos_semente${b.semente}_s${b.s}.csv`, linhasIndividuos(b.historico));
    gravarCSV('A7', `pareto_semente${b.semente}_s${b.s}.csv`, fronteiraPareto(b.historico.flatMap((h) => h.populacao)).map(
      (a) => ({ tempo_s: a.tempo, erro_rms: a.erroRMS, ...a.genes })));
  }

  // Convergência: nas buscas encerradas antes por paciência, o último valor é repetido.
  const conv = Array.from({ length: GERACOES_AG + 1 }, (_, g) => {
    const h = convergencia.map((b) => b.historico[Math.min(g, b.historico.length - 1)]);
    return {
      geracao: g,
      melhor_media: media(h.map((x) => x.melhor.aptidao)),
      melhor_dp: desvio(h.map((x) => x.melhor.aptidao)),
      media_completas_media: media(h.map((x) => x.mediaCompletas).filter(Number.isFinite)),
      media_completas_dp: desvio(h.map((x) => x.mediaCompletas).filter(Number.isFinite)),
      buscas_ativas: convergencia.filter((b) => g < b.historico.length).length,
    };
  });
  gravarCSV('A7', 'convergencia.csv', conv);

  const fronteira = fronteiraPareto(compromisso.flatMap((b) => b.historico.flatMap((h) => h.populacao)));
  gravarCSV('A7', 'pareto_conjunto.csv', fronteira.map((a) => ({ tempo_s: a.tempo, erro_rms: a.erroRMS, ...a.genes })));

  const linhas = todas.map((b) => {
    const t = testar(PISTA_AG, c, b.melhor.genes).resumo;
    const rb = testarRobustez(b.config, pista(PISTA_AG), c.robo, c.controle, b.melhor.genes, 20);
    return {
      semente: b.semente, s: b.s, kp: b.melhor.genes.kp, ki: b.melhor.genes.ki, kd: b.melhor.genes.kd,
      aptidao_treino: b.melhor.aptidao, geracoes: b.historico.length - 1, voltas_busca: b.voltas,
      robustez_completas: rb.completas, robustez_total: rb.total, classificacao: rb.completas / rb.total >= 0.9 ? 'robusto' : 'frágil',
      ganhos_no_limite: noLimite(b.melhor.genes).join(' '),
      ...(linhaResumo(t) as { pct_completas: number; tempo: number; erro_rms: number }),
    };
  });
  gravarCSV('A7', 'melhores.csv', linhas);
  gravarJSON('A7', 'resumo.json', { melhores: linhas });

  const totalBusca = todas.reduce((n, b) => n + b.voltas, 0);
  const limite = linhas.filter((l) => l.ganhos_no_limite !== '');
  const faixa = GANHOS.map((k) => {
    const v = linhas.map((l) => l[k]);
    return [k, `${FAIXAS_PADRAO[k][0]} a ${String(FAIXAS_PADRAO[k][1]).replace('.', ',')}`, num(Math.min(...v)), num(media(v)), num(Math.max(...v)),
      String(todas.filter((b) => noLimite(b.melhor.genes).includes(k)).length)];
  });
  const tab = linhas.map((l) => [
    String(l.semente), num(l.s, 2), num(l.kp), num(l.ki), num(l.kd), num(l.aptidao_treino, 4), String(l.geracoes), String(l.voltas_busca),
    num(l.pct_completas, 0), num(l.tempo), num(l.erro_rms), `${l.robustez_completas}/${l.robustez_total} (${l.classificacao})`, l.ganhos_no_limite || '-',
  ]);
  const porS = SUAVIDADES.map((s) => linhas.find((l) => l.semente === SEMENTES.ag[0] && l.s === s)!);
  const nCrescTempo = porS.slice(1).filter((l, i) => l.tempo >= porS[i].tempo).length;
  const nCaiErro = porS.slice(1).filter((l, i) => l.erro_rms <= porS[i].erro_rms).length;

  const relatorio = `## A7. Sintonia por algoritmo genético

**Parâmetros:** pista Média A, ideal a 2,5 m/s, faixa fixa padrão (Kp 0 a 10, Ki 0 a 30, Kd 0 a 0,5), 20 indivíduos, até ${GERACOES_AG} gerações após a inicial, pior de 3 sorteios; mutação, elites e paciência no padrão (${num(CONFIG_AG_PADRAO.taxaMutacao, 1)}; ${CONFIG_AG_PADRAO.elites}; ${CONFIG_AG_PADRAO.paciencia}). Convergência: sementes ${SEMENTES.ag.join(', ')} com s = 0,5. Compromisso: semente ${SEMENTES.ag[0]} com s em {0; 0,25; 0,5; 0,75; 1} (a de s = 0,5 é a mesma da convergência). Teste: ${VOLTAS_TESTE} voltas novas.

${tabelaMd(['Semente', 's', 'Kp', 'Ki', 'Kd', 'Aptidão (treino)', 'Gerações', 'Voltas na busca', 'Completas no teste (%)', 'Tempo (s)', 'Erro RMS', 'Robustez', 'Ganhos a menos de 5% do limite'], tab)}

**Distribuição dos ganhos finais (${todas.length} buscas):**

${tabelaMd(['Ganho', 'Faixa', 'Mínimo', 'Média', 'Máximo', 'Buscas a menos de 5% de um limite'], faixa)}

**Custo:** ${totalBusca} voltas simuladas nas ${todas.length} buscas (média de ${num(totalBusca / todas.length, 0)} por busca), sem contar os testes de robustez e de avaliação.

**Fronteira de Pareto:** ${fronteira.length} pontos na união das cinco buscas de compromisso (valores do treino, pior de 3 sorteios), em A7/pareto_conjunto.csv. Os pontos de teste são médias de ${VOLTAS_TESTE} voltas e não são a mesma medida.

**Expectativa:** ao aumentar s, o tempo cresce e o erro diminui. Pares consecutivos em que o tempo não diminuiu: ${nCrescTempo} de 4; em que o erro não aumentou: ${nCaiErro} de 4. ${nCrescTempo === 4 && nCaiErro === 4 ? 'Concordou.' : 'Não concordou em todos os pares.'} Entre os cinco valores de s, o tempo de volta vai de ${num(Math.min(...porS.map((l) => l.tempo)))} a ${num(Math.max(...porS.map((l) => l.tempo)))} s e o erro RMS de ${num(Math.min(...porS.map((l) => l.erro_rms)))} a ${num(Math.max(...porS.map((l) => l.erro_rms)))}.

**Falhas:** nenhuma de execução. Buscas que terminaram com algum ganho a menos de 5% de um limite da faixa: ${limite.length} de ${todas.length}.
`;
  return {
    sementes: { ag: SEMENTES.ag, teste: sementesTeste(PISTA_AG), robustez: 'derivarSemente(semente da busca, 104729, i)' },
    parametros: { pista: PISTA_AG, condicao: c, config: configAG(SEMENTES.ag[0], 0.5), suavidades: SUAVIDADES },
    relatorio,
  };
}

interface GanhosManuais {
  C1?: EntradaManual;
  C2?: EntradaManual;
  participante_experiencia_previa_pid?: string | null;
}
interface EntradaManual {
  kp: number | null;
  ki: number | null;
  kd: number | null;
  tentativas: number | null;
  tempo_min: number | null;
}

function lerManual(): GanhosManuais | null {
  try {
    return JSON.parse(readFileSync(join(PASTA_ARTIGO, 'ganhos_manuais.json'), 'utf8')) as GanhosManuais;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw e;
  }
}

interface Equipe {
  id: IdEquipe;
  nome: string;
  /** Um conjunto de ganhos, ou cinco no caso do AG (um por semente). */
  ganhos: Ganhos[];
  /** Índice do conjunto usado nos rastros e no campeonato. */
  principal: number;
  /** Voltas (ou ensaios) gastos na sintonia, por conjunto de ganhos. */
  esforco: number;
  esforcoTexto: string;
}

const PISTAS_A8 = ['facil', 'media', 'dificil'];
const pm = (v: number[], casas: number, tex: boolean): string => {
  const m = media(v);
  if (!Number.isFinite(m)) return '-';
  const dp = desvio(v);
  return Number.isFinite(dp) ? `${num(m, casas)} ${tex ? '$\\pm$' : '±'} ${num(dp, casas)}` : num(m, casas);
};

export function a8(): SaidaAtividade {
  const manual = lerManual();
  const avisos: string[] = [];
  const linhas: Record<string, unknown>[] = [];
  const porVolta: Record<string, unknown>[] = [];
  const rastros: Record<string, unknown>[] = [];
  const estatisticas: Record<string, unknown>[] = [];
  const campeonato: { condicao: string; nivel: string; equipe: string; vencidas: number; completasIsoladas: number; tempo: number; medalha: string; etapas: string }[] = [];
  const ganhosUsados: Record<string, unknown>[] = [];
  const tex: string[][] = [];
  const tab: string[][] = [];

  for (const cd of CONDICOES_A8) {
    const c = condicao(cd.modo, cd.v);
    const equipes: Equipe[] = [{ id: 'base', nome: 'Base', ganhos: [{ ...GANHOS_BASE }], principal: 0, esforco: 0, esforcoTexto: '0' }];

    const m = manual?.[cd.id as 'C1' | 'C2'];
    if (m && m.kp !== null && m.ki !== null && m.kd !== null) {
      equipes.push({ id: 'manual', nome: 'Manual', ganhos: [{ kp: m.kp, ki: m.ki, kd: m.kd }], principal: 0, esforco: m.tentativas ?? NaN, esforcoTexto: m.tentativas === null ? '-' : String(m.tentativas) });
    } else {
      avisos.push(`${cd.id}: equipe Manual ausente (experimentos/artigo/ganhos_manuais.json sem ganhos).`);
    }

    const zn = buscarZN(c.robo, c.controle);
    if (zn.resultado.encontrado) {
      const pid = tabelaZN(zn.resultado.ku, zn.resultado.pu)[2];
      equipes.push({ id: 'zn', nome: 'ZN', ganhos: [{ kp: pid.kp, ki: pid.ki, kd: pid.kd }], principal: 0, esforco: zn.execucoes, esforcoTexto: `${zn.execucoes} ensaios` });
    } else {
      avisos.push(`${cd.id}: equipe ZN ausente (${zn.resultado.motivo.replace(/\.$/, '')}).`);
    }

    const buscas = SEMENTES.ag.map((s) => buscarAG(c, s, 0.5));
    // O conjunto principal é o de melhor aptidão no treino, nunca pelo teste.
    const principal = buscas.reduce((best, b, i) => (b.melhor.aptidao < buscas[best].melhor.aptidao ? i : best), 0);
    const esforcoAG = media(buscas.map((b) => b.voltas));
    equipes.push({ id: 'ag', nome: 'AG', ganhos: buscas.map((b) => ({ kp: b.melhor.genes.kp, ki: b.melhor.genes.ki, kd: b.melhor.genes.kd })), principal, esforco: esforcoAG, esforcoTexto: num(esforcoAG, 0) });

    for (const e of equipes) {
      e.ganhos.forEach((g, i) => ganhosUsados.push({ condicao: cd.id, equipe: e.nome, semente: e.id === 'ag' ? SEMENTES.ag[i] : '', principal: i === e.principal, no_limite: noLimite(g).join(' '), kp: g.kp, ki: g.ki, kd: g.kd, voltas_sintonia: e.id === 'ag' ? buscas[i].voltas : e.esforco }));
    }

    const rmsPorSemente = new Map<string, number[]>();
    for (const p of PISTAS_A8) {
      for (const e of equipes) {
        const conjuntos: Volta[][] = e.ganhos.map((g) => testar(p, c, g).voltas);
        const voltas = conjuntos.flat();
        const r = resumir(voltas);
        const completas = voltas.filter((v) => v.r.completa);
        conjuntos.forEach((vs, i) => vs.forEach((v) => porVolta.push({
          condicao: cd.id, pista: p, equipe: e.nome, conjunto: i + 1, semente: v.semente, completa: v.r.completa, motivo: v.r.motivo,
          tempo_s: v.r.tempo, erro_rms: v.r.erroRMS, progresso: v.r.progresso,
        })));
        // Valor pareado por semente de teste; no AG, a média dos cinco conjuntos.
        rmsPorSemente.set(`${p}|${e.id}`, sementesTeste(p).map((_, i) => media(conjuntos.map((vs) => vs[i].r.erroRMS))));
        linhas.push({ condicao: cd.id, equipe: e.nome, pista: p, ...linhaResumo(r), voltas_sintonia: e.esforco });
        const comum = [num(r.pct_completas, 0)];
        const rms = voltas.map((v) => v.r.erroRMS);
        const tempos = completas.map((v) => v.r.tempo);
        tex.push([e.nome, cd.id, NOMES_PISTA[p], ...comum, pm(tempos, 2, true), pm(rms, 3, true), e.esforcoTexto]);
        tab.push([e.nome, cd.id, NOMES_PISTA[p], ...comum, pm(tempos, 2, false), pm(rms, 3, false),
          `${r.desfechos.completa}/${r.desfechos.saida}/${r.desfechos.contramao}/${r.desfechos.tempo}`, e.esforcoTexto]);
      }
    }

    for (const p of ['media', 'dificil']) {
      for (const outra of ['zn', 'manual'] as const) {
        const x = rmsPorSemente.get(`${p}|ag`);
        const y = rmsPorSemente.get(`${p}|${outra}`);
        if (!x || !y) continue;
        const w = wilcoxon(x, y);
        estatisticas.push({
          condicao: cd.id, pista: p, comparacao: `AG x ${outra === 'zn' ? 'ZN' : 'Manual'}`, n: w.n, w_mais: w.wMais, w_menos: w.wMenos,
          p_bilateral: w.p, mediana_diferenca: w.medianaDiferenca,
        });
      }
    }

    // Rastros na Média A com a primeira semente de teste.
    for (const e of equipes) {
      const g = e.ganhos[e.principal];
      const v = correrVolta(pista('media'), c.robo, { ...c.controle, ...g }, sementesTeste('media')[0], true);
      for (const a of v.amostras) rastros.push({ condicao: cd.id, equipe: e.nome, s: a.s, x: a.x, y: a.y });
    }

    // Campeonato: mesmas regras do simulador (semente fixa por etapa).
    const nivel = NIVEIS.find((n) => n.id === cd.nivel)!;
    for (const e of equipes) {
      const g = e.ganhos[e.principal];
      const resultados = ETAPAS.map((id, i) => correrEtapa(pista(id), nivel, g, i, 1));
      const campanha = novaCampanha(e.id);
      for (const r of resultados) {
        registrarEtapa(campanha, r);
        if (falhou(campanha)) break;
      }
      campeonato.push({
        condicao: cd.id, nivel: nivel.nome, equipe: EQUIPES.find((q) => q.id === e.id)!.nome, vencidas: etapasVencidas(campanha),
        completasIsoladas: resultados.filter((r) => r.completa).length, tempo: tempoTotal(campanha),
        medalha: medalha(campanha) ?? '-', etapas: resultados.map((r) => (r.completa ? '1' : '0')).join(''),
      });
    }
  }

  gravarCSV('A8', 'resultados.csv', linhas);
  gravarCSV('A8', 'voltas.csv', porVolta);
  gravarCSV('A8', 'ganhos.csv', ganhosUsados);
  gravarCSV('A8', 'rastros.csv', rastros);
  gravarCSV('A8', 'wilcoxon.csv', estatisticas);
  gravar('A8', 'tabA8.tex', tabelaTex(
    'lllrrrr',
    ['Equipe', 'Cond.', 'Pista', 'Compl. (\\%)', 'Tempo (s)', 'Erro RMS', 'Voltas na sintonia'],
    tex,
    'A8: média e desvio padrão; tempo só das voltas completas. AG: cinco conjuntos (100 voltas por pista), esforço médio por busca.',
  ));

  // Classificação do campeonato: etapas vencidas e depois menor tempo total, como no simulador.
  const classificacao = CONDICOES_A8.flatMap((cd) => campeonato
    .filter((x) => x.condicao === cd.id)
    .sort((a, b) => b.vencidas - a.vencidas || a.tempo - b.tempo)
    .map((x, i) => ({ posicao: i + 1, ...x })));
  gravarCSV('A8', 'campeonato.csv', classificacao);
  gravar('A8', 'tabA8_campeonato.tex', tabelaTex(
    'llrlrr',
    ['Nível', 'Equipe', 'Pos.', 'Medalha', 'Etapas vencidas', 'Tempo total (s)'],
    classificacao.map((x) => [x.nivel, x.equipe, String(x.posicao), x.medalha, `${x.vencidas} de ${ETAPAS.length}`, x.vencidas ? num(x.tempo, 2) : '-']),
    'A8: campeonato. Competidor usa os ganhos de C1 e Profissional os de C2.',
  ));
  gravarJSON('A8', 'resumo.json', { avisos, estatisticas, classificacao });

  const comparaMedia = (l: Record<string, unknown>) => {
    const dif = l.mediana_diferenca as number;
    return (l.p_bilateral as number) < 0.05 ? (dif < 0 ? 'AG com erro menor' : 'AG com erro maior') : 'sem diferença a 5%';
  };
  const relatorio = `## A8. Comparação entre métodos e generalização

**Parâmetros:** C1 (ideal, 2,5 m/s) e C2 (real, 1,5 m/s), sintonia separada por condição. Equipes: Base (Kp = 0,5); Manual (ganhos_manuais.json); ZN (regra PID na reta de sintonia); AG (Média A, sementes ${SEMENTES.ag.join(', ')}, s = 0,5, mesma configuração da A7). Teste: ${VOLTAS_TESTE} voltas novas em Fácil A, Média A e Difícil A.

A equipe AG reúne os cinco conjuntos de ganhos (100 voltas por pista); o esforço é a média por busca. Nos rastros e no campeonato vale o conjunto de melhor aptidão no treino. O erro RMS inclui as voltas incompletas, até o ponto em que terminaram; o tempo é só das completas. O esforço do ZN é o número de ensaios na reta, e não de voltas.

${manual && ganhosUsados.some((g) => g.equipe === 'Manual') ? `**Sintonia manual:** experiência prévia com PID: ${manual.participante_experiencia_previa_pid ?? 'não informada'}; ${CONDICOES_A8.map((cd) => `${cd.id}: ${manual[cd.id as 'C1' | 'C2']?.tentativas ?? '-'} tentativas em ${manual[cd.id as 'C1' | 'C2']?.tempo_min ?? '-'} min`).join('; ')}.

` : ''}**Ganhos:**

${tabelaMd(['Cond.', 'Equipe', 'Semente', 'Principal', 'Kp', 'Ki', 'Kd', 'A menos de 5% do limite do AG'], ganhosUsados.map((g) => [String(g.condicao), String(g.equipe), String(g.semente || '-'), g.principal ? 'sim' : 'não', num(g.kp as number), num(g.ki as number), num(g.kd as number), g.equipe === 'AG' ? String(g.no_limite || '-') : '-']))}

**Resultados** (desfechos: completa/saída/contramão/tempo):

${tabelaMd(['Equipe', 'Cond.', 'Pista', 'Completas (%)', 'Tempo (s)', 'Erro RMS', 'Desfechos', 'Sintonia'], tab)}

**Wilcoxon pareado no erro RMS** (bilateral, exato; pareado por semente de teste, no AG com a média dos cinco conjuntos; diferença = AG menos a outra equipe; sem correção para comparações múltiplas):

${estatisticas.length ? tabelaMd(['Cond.', 'Pista', 'Comparação', 'n', 'W+', 'W-', 'p', 'Mediana da diferença', 'Leitura a 5%'], estatisticas.map((l) => [
    String(l.condicao), NOMES_PISTA[l.pista as string], String(l.comparacao), String(l.n), num(l.w_mais as number, 1), num(l.w_menos as number, 1),
    (l.p_bilateral as number).toExponential(2).replace('.', ','), num(l.mediana_diferenca as number, 4), comparaMedia(l),
  ])) : 'Nenhuma comparação possível.'}

**Campeonato** (Competidor com os ganhos de C1; Profissional, que é real a 2,5 m/s, com os de C2, sintonizados a 1,5 m/s):

${tabelaMd(['Nível', 'Posição', 'Equipe', 'Etapas vencidas na corrida limpa', 'Etapas completas correndo todas', 'Tempo total (s)', 'Medalha', 'Etapas (1 = completa)'], classificacao.map((x) => [x.nivel, String(x.posicao), x.equipe, `${x.vencidas} de 8`, `${x.completasIsoladas} de 8`, x.vencidas ? num(x.tempo, 2) : '-', x.medalha, x.etapas]))}

**Expectativa:** não havia uma previsão numérica; os resultados estão acima.

**Falhas e avisos:** ${avisos.length ? avisos.join(' ') : 'nenhum.'}
`;
  return {
    sementes: { ensaio: SEMENTES.ensaioZN, ag: SEMENTES.ag, teste: Object.fromEntries(PISTAS_A8.map((p) => [p, sementesTeste(p)])), campeonato: 'sementeEtapa(i) = 2026 + 17 i' },
    parametros: { condicoes: CONDICOES_A8.map((cd) => ({ ...cd, ...condicao(cd.modo, cd.v) })), config_ag: configAG(SEMENTES.ag[0], 0.5), manual },
    relatorio,
  };
}
