/**
 * Complemento da A3: o mesmo ensaio com o limite de velocidade de roda reduzido,
 * para que o motor sature de fato. A grade de limites, as métricas, o critério de
 * acúmulo e a regra do caso da figura foram fixados antes de simular.
 */
import {
  condicao, correrVolta, gravarCSV, gravarJSON, linhaResumo, media, num, pista, resumir, sementesTeste, tabelaMd,
  type Ganhos, type Volta,
} from './comum';

/** Limites por roda (m/s). 1,8 é o que a roda externa pede na curva; 4 e 8 são os padrões dos modos real e ideal. */
const LIMITES_RODA = [1.6, 1.8, 2, 2.5, 3, 4, 8];
/** Das 20 voltas pareadas, quantas precisam piorar para o caso contar como acúmulo. */
const MINIMO_PAREADAS = 15;

interface Curva {
  inicio: number;
  fim: number;
  raio: number;
}

interface Metricas {
  integralMax: number;
  picoApos: number;
}

export function a3Saturacao(idPista: string, v: number, g: Ganhos, kis: number[], curva: Curva): { relatorio: string; parametros: unknown } {
  const p = pista(idPista);
  const c = condicao('ideal', v);
  const sementes = sementesTeste(idPista);
  // Trecho observado depois da curva: o segmento seguinte inteiro.
  const seguinte = p.inicios.findIndex((i) => Math.abs(i.s - curva.fim) < 1e-6);
  if (seguinte < 0) throw new Error('A3: não há segmento depois da curva longa.');
  const fimJanela = curva.fim + p.inicios[seguinte].comprimento;

  const correr = (ki: number, limite: number | null): Volta[] => {
    const controle = {
      ...c.controle, kp: g.kp, ki, kd: g.kd,
      saturacaoAtiva: limite !== null,
      velocidadeMaxima: limite ?? c.controle.velocidadeMaxima,
    };
    return sementes.map((s) => correrVolta(p, c.robo, controle, s, true));
  };

  // O sinal do erro na curva sem integrador e sem saturação define o "lado oposto".
  const naCurva = (volta: Volta) => volta.amostras.filter((m) => m.s >= curva.inicio && m.s <= curva.fim);
  const referencia = media(correr(0, null).map((x) => media(naCurva(x).map((m) => m.e))));
  const oposto = referencia < 0 ? 1 : -1;
  const metricas = (volta: Volta): Metricas => ({
    integralMax: Math.max(0, ...volta.amostras.map((m) => Math.abs(m.I))),
    picoApos: Math.max(0, ...volta.amostras.filter((m) => m.s > curva.fim && m.s <= fimJanela).map((m) => oposto * m.e)),
  });
  // Uma amostra satura quando alguma roda pede mais que o limite: |v| + |u| > limite.
  const pctSaturada = (amostras: Volta['amostras'], limite: number | null) =>
    limite === null || !amostras.length ? 0 : (100 * amostras.filter((m) => v + Math.abs(m.u) > limite).length) / amostras.length;

  const linhas: Record<string, unknown>[] = [];
  const tab: string[][] = [];
  const casos: { ki: number; limite: number; pct: number; satCurva: number; piorI: number; piorPico: number; acumulo: boolean }[] = [];
  const completasSemIntegrador = new Map<number, number>();
  const guardadas = new Map<string, Volta[]>();

  for (const ki of kis) {
    const semLimite = correr(ki, null);
    for (const limite of [null, ...LIMITES_RODA]) {
      const voltas = limite === null ? semLimite : correr(ki, limite);
      guardadas.set(`${ki}|${limite}`, voltas);
      const r = resumir(voltas);
      const m = voltas.map(metricas);
      const base = semLimite.map(metricas);
      const erroCurva = media(voltas.map((x) => media(naCurva(x).map((a) => a.e))).filter(Number.isFinite));
      const integralMax = media(m.map((x) => x.integralMax));
      const picoApos = media(m.map((x) => x.picoApos));
      const sat = media(voltas.map((x) => pctSaturada(x.amostras, limite)));
      const satCurva = media(voltas.map((x) => pctSaturada(naCurva(x), limite)));
      const piorI = m.filter((x, i) => x.integralMax > base[i].integralMax).length;
      const piorPico = m.filter((x, i) => x.picoApos > base[i].picoApos).length;
      const acumulo = ki > 0 && limite !== null && piorI >= MINIMO_PAREADAS && piorPico >= MINIMO_PAREADAS;
      if (ki === 0 && limite !== null) completasSemIntegrador.set(limite, r.pct_completas);
      if (limite !== null) casos.push({ ki, limite, pct: r.pct_completas, satCurva, piorI, piorPico, acumulo });
      linhas.push({
        ki, limite_roda: limite ?? 'sem', pct_amostras_saturadas: sat, pct_saturadas_na_curva: satCurva,
        erro_medio_curva: erroCurva, parcela_i_max_media: integralMax, pico_oposto_apos_curva: picoApos,
        pareadas_i_maior: limite === null ? '' : piorI, pareadas_pico_maior: limite === null ? '' : piorPico,
        acumulo_pelo_criterio: acumulo, ...linhaResumo(r),
      });
      tab.push([
        num(ki), limite === null ? 'sem limite' : num(limite, 1), num(sat, 1), num(satCurva, 1), num(erroCurva, 4), num(integralMax),
        num(picoApos), limite === null ? '-' : `${piorI} / ${piorPico}`, num(r.erro_rms), num(r.pct_completas, 0), num(r.tempo, 2),
      ]);
    }
  }
  gravarCSV('A3', 'saturacao_resultados.csv', linhas);

  // Caso da figura: o menor limite em que o controle sem integrador ainda completa todas as voltas.
  const limiteFigura = LIMITES_RODA.find((l) => completasSemIntegrador.get(l) === 100) ?? null;
  const series: Record<string, unknown>[] = [];
  if (limiteFigura !== null) {
    for (const ki of kis) {
      for (const limite of [null, limiteFigura]) {
        for (const m of guardadas.get(`${ki}|${limite}`)![0].amostras) {
          series.push({ ki, saturacao: limite !== null, t: m.t, s: m.s, e: m.e, I: m.I, u: m.u });
        }
      }
    }
  }
  gravarCSV('A3', 'saturacao_series.csv', series, ['ki', 'saturacao', 't', 's', 'e', 'I', 'u']);
  gravarJSON('A3', 'saturacao_resumo.json', {
    limites_roda: LIMITES_RODA, limite_figura: limiteFigura, fim_janela: fimJanela, minimo_pareadas: MINIMO_PAREADAS,
    semente_serie: sementes[0], casos,
  });

  const comAcumulo = casos.filter((x) => x.acumulo);
  const externa = v * (1 + c.robo.distanciaRodas / (2 * curva.raio));
  const descrever = (x: (typeof casos)[number]) =>
    `Ki = ${num(x.ki)} com ${num(x.limite, 1)} m/s (${num(x.pct, 0)}% de voltas completas)`;
  const magnitude = comAcumulo.map((x) => {
    const valor = (limite: number | 'sem', coluna: string) => linhas.find((l) => l.ki === x.ki && l.limite_roda === limite)![coluna] as number;
    return `Em ${descrever(x)}, a maior parcela I média passa de ${num(valor('sem', 'parcela_i_max_media'))} para ${num(valor(x.limite, 'parcela_i_max_media'))} m/s e o pico oposto médio de ${num(valor('sem', 'pico_oposto_apos_curva'))} para ${num(valor(x.limite, 'pico_oposto_apos_curva'))}, em relação ao caso sem limite.`;
  }).join(' ');
  const relatorio = `### A3 complementar. Com o motor saturando

**Não estava no pedido original.** Foi acrescentado porque, com o limite padrão, quase nenhuma amostra satura.

**Fixado antes de simular:** mesmos Kp, Kd, Ki, pista, velocidade e sementes da A3; limite por roda em ${LIMITES_RODA.map((l) => num(l, 1)).join('; ')} m/s, mais o caso sem limite. A roda externa pede ${num(externa, 2)} m/s na curva longa em regime. Critério de acúmulo: com Ki > 0, em pelo menos ${MINIMO_PAREADAS} das ${sementes.length} voltas pareadas, tanto a maior parcela I quanto o pico de erro para o lado oposto depois da curva (até s = ${num(fimJanela, 2)} m) são maiores que na mesma volta sem limite.

${tabelaMd(['Ki', 'Limite (m/s)', 'Saturadas (%)', 'Saturadas na curva (%)', 'Erro médio na curva', 'Maior parcela I (m/s)', 'Pico oposto após a curva', 'Voltas piores (I / pico)', 'Erro RMS', 'Completas (%)', 'Tempo (s)'], tab)}

**Resultado pelo critério:** ${comAcumulo.length ? `houve acúmulo em ${comAcumulo.length} de ${casos.filter((x) => x.ki > 0).length} casos com Ki > 0: ${comAcumulo.map(descrever).join('; ')}.` : `**nenhum** dos ${casos.filter((x) => x.ki > 0).length} casos com Ki > 0 atendeu ao critério.`}

${magnitude}

**Ressalvas:** o corte é feito em cada roda separadamente. Com a roda externa no limite, a interna continua reduzindo, então o robô ainda consegue virar e anda mais devagar. O limite reduzido muda, portanto, a velocidade e o tempo de volta, além do que o integrador acumula. Uma parcela I maior pode vir também do maior tempo gasto na curva; o ensaio não separa os dois efeitos. O simulador não tem anti-acúmulo (anti-windup).

**Figura:** ${limiteFigura === null ? 'não gerada, porque sem integrador nenhum limite da grade completou todas as voltas.' : `figA3_saturacao, limite de ${num(limiteFigura, 1)} m/s (o menor da grade em que o controle sem integrador completa todas as voltas), primeira semente.`}
`;
  return { relatorio, parametros: { limites_roda: LIMITES_RODA, minimo_pareadas: MINIMO_PAREADAS, fim_janela: fimJanela } };
}
