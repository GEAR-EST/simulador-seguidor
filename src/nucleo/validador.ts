/**
 * Validador das regras de pista, baseadas em regras usuais de competições de
 * seguidor de linha:
 *  - linha de 19 mm e comprimento total de no máximo 60 m;
 *  - raio mínimo de arco de 100 mm;
 *  - distância mínima de 200 mm entre trechos diferentes e até a borda;
 *  - cruzamentos a 90 graus (tolerância de 5 graus), com 250 mm de reta antes e depois;
 *  - largada e chegada em uma reta;
 *  - circuito fechado.
 */
import { LARGURA_LINHA } from './parametros';
import { Pista, comprimentoSegmento, type DefinicaoPista } from './pista';

export const REGRAS = {
  larguraLinha: LARGURA_LINHA,
  comprimentoMaximo: 60,
  raioMinimo: 0.1,
  distanciaMinima: 0.2,
  anguloCruzamento: 90,
  toleranciaCruzamento: 5,
  retaCruzamento: 0.25,
  toleranciaFechamento: 0.005,
} as const;

export interface Cruzamento {
  x: number;
  y: number;
  s1: number;
  s2: number;
  angulo: number;
}

export interface ResultadoValidacao {
  valida: boolean;
  violacoes: string[];
  avisos: string[];
  comprimento: number;
  cruzamentos: Cruzamento[];
}

const PASSO_VALIDACAO = 0.01;

function formatarM(v: number): string {
  return `${(v * 1000).toFixed(0)} mm`;
}

export function validarPista(def: DefinicaoPista): ResultadoValidacao {
  const violacoes: string[] = [];
  const avisos: string[] = [];
  const pista = new Pista(def);
  const L = pista.comprimento;

  const maximo = def.comprimentoMaximo ?? REGRAS.comprimentoMaximo;
  if (L > maximo) violacoes.push(`Comprimento de ${L.toFixed(2)} m acima do máximo de ${maximo} m.`);
  if (maximo > REGRAS.comprimentoMaximo) avisos.push(`Pista mais longa que os 60 m das regras usuais (limite próprio de ${maximo} m).`);

  def.segmentos.forEach((seg, k) => {
    if (seg.tipo === 'arco' && seg.raio < REGRAS.raioMinimo - 1e-9) {
      violacoes.push(`Segmento ${k}: raio de ${formatarM(seg.raio)} abaixo do mínimo de 100 mm.`);
    }
    if (comprimentoSegmento(seg) <= 0) violacoes.push(`Segmento ${k}: comprimento nulo ou negativo.`);
  });

  // Circuito fechado
  if (def.fechada) {
    const f = pista.erroFechamento();
    if (f.distancia > REGRAS.toleranciaFechamento || f.angulo > 0.5) {
      violacoes.push(`Circuito não fecha: erro de ${formatarM(f.distancia)} e ${f.angulo.toFixed(2)} graus.`);
    }
  } else {
    avisos.push('Pista aberta (sintonia): a regra de circuito fechado não se aplica.');
  }

  // Largada em reta
  const segLargada = segmentoEm(def, def.largada);
  if (segLargada < 0 || def.segmentos[segLargada].tipo !== 'reta') {
    violacoes.push('A linha de largada e chegada não está sobre uma reta.');
  }

  // Amostragem uniforme para as verificações geométricas
  const nA = Math.max(2, Math.round(L / PASSO_VALIDACAO));
  const ultimo = def.fechada ? nA : nA + 1;
  const px: number[] = [];
  const py: number[] = [];
  const ps: number[] = [];
  for (let k = 0; k < ultimo; k++) {
    const s = (k * L) / nA;
    const p = pista.poseEm(s);
    px.push(p.x);
    py.push(p.y);
    ps.push(s);
  }
  const n = px.length;
  const distAoLongo = (a: number, b: number) => {
    const d = Math.abs(ps[a] - ps[b]);
    return def.fechada ? Math.min(d, L - d) : d;
  };

  // Cruzamentos: interseções entre trechos não vizinhos da linha amostrada
  const cruzamentos: Cruzamento[] = [];
  const nSeg = def.fechada ? n : n - 1;
  for (let a = 0; a < nSeg; a++) {
    const a2 = (a + 1) % n;
    for (let b = a + 2; b < nSeg; b++) {
      const b2 = (b + 1) % n;
      if (b2 === a) continue;
      if (distAoLongo(a, b) < 0.05) continue;
      const p = intersecao(px[a], py[a], px[a2], py[a2], px[b], py[b], px[b2], py[b2]);
      if (!p) continue;
      const s1 = ps[a] + p.t * (L / nA);
      const s2 = ps[b] + p.u * (L / nA);
      const h1 = pista.poseEm(s1).theta;
      const h2 = pista.poseEm(s2).theta;
      let ang = Math.abs(Math.atan2(Math.sin(h2 - h1), Math.cos(h2 - h1))) * (180 / Math.PI);
      if (ang > 90) ang = 180 - ang;
      cruzamentos.push({ x: p.x, y: p.y, s1, s2, angulo: ang });
    }
  }
  for (const c of cruzamentos) {
    const rotulo = `Cruzamento em (${c.x.toFixed(2)}; ${c.y.toFixed(2)}) m`;
    if (Math.abs(c.angulo - REGRAS.anguloCruzamento) > REGRAS.toleranciaCruzamento) {
      violacoes.push(`${rotulo}: ângulo de ${c.angulo.toFixed(1)} graus, fora de 90 +- 5 graus.`);
    }
    for (const s of [c.s1, c.s2]) {
      if (!retaAoRedor(def, s, REGRAS.retaCruzamento)) {
        violacoes.push(`${rotulo}: falta reta de 250 mm antes e depois.`);
        break;
      }
    }
  }

  // Distância mínima entre trechos diferentes. Dois pontos pertencem ao mesmo
  // trecho quando o caminho entre eles é curto em relação à distância em linha
  // reta (para arcos de até 180 graus, o caminho é no máximo pi/2 vezes a corda).
  const exento = (s: number) =>
    cruzamentos.some((c) => {
      const d1 = Math.abs(s - c.s1);
      const d2 = Math.abs(s - c.s2);
      const m = (d: number) => (def.fechada ? Math.min(d, L - d) : d);
      return m(d1) < REGRAS.retaCruzamento + 0.05 || m(d2) < REGRAS.retaCruzamento + 0.05;
    });
  const dMin = REGRAS.distanciaMinima - 0.002;
  const celula = REGRAS.distanciaMinima;
  const grade = new Map<string, number[]>();
  const chave = (x: number, y: number) => `${Math.floor(x / celula)},${Math.floor(y / celula)}`;
  for (let k = 0; k < n; k++) {
    const c = chave(px[k], py[k]);
    const lista = grade.get(c);
    if (lista) lista.push(k);
    else grade.set(c, [k]);
  }
  let piorDist = Infinity;
  let piorPar: [number, number] | null = null;
  for (let a = 0; a < n; a++) {
    const gx = Math.floor(px[a] / celula);
    const gy = Math.floor(py[a] / celula);
    for (let i = gx - 1; i <= gx + 1; i++) {
      for (let j = gy - 1; j <= gy + 1; j++) {
        const lista = grade.get(`${i},${j}`);
        if (!lista) continue;
        for (const b of lista) {
          if (b <= a) continue;
          const d = Math.hypot(px[a] - px[b], py[a] - py[b]);
          if (d >= dMin) continue;
          if (distAoLongo(a, b) <= (Math.PI / 2) * d + 0.01) continue;
          if (exento(ps[a]) && exento(ps[b])) continue;
          if (d < piorDist) {
            piorDist = d;
            piorPar = [a, b];
          }
        }
      }
    }
  }
  if (piorPar) {
    const [a, b] = piorPar;
    violacoes.push(
      `Trechos a ${formatarM(piorDist)} um do outro (mínimo de 200 mm), perto de s = ${ps[a].toFixed(2)} m e s = ${ps[b].toFixed(2)} m.`,
    );
  }

  // Distância até a borda da placa
  const placa = def.placa;
  let piorBorda = Infinity;
  for (let k = 0; k < n; k++) {
    piorBorda = Math.min(piorBorda, px[k] - placa.xmin, placa.xmax - px[k], py[k] - placa.ymin, placa.ymax - py[k]);
  }
  if (piorBorda < REGRAS.distanciaMinima - 1e-6) {
    violacoes.push(`Linha a ${formatarM(piorBorda)} da borda da pista (mínimo de 200 mm).`);
  }

  return { valida: violacoes.length === 0, violacoes, avisos, comprimento: L, cruzamentos };
}

function segmentoEm(def: DefinicaoPista, s: number): number {
  let acumulado = 0;
  for (let k = 0; k < def.segmentos.length; k++) {
    const len = comprimentoSegmento(def.segmentos[k]);
    if (s >= acumulado - 1e-9 && s <= acumulado + len + 1e-9) return k;
    acumulado += len;
  }
  return -1;
}

/** Verifica se há reta contínua de pelo menos m metros antes e depois de s. */
function retaAoRedor(def: DefinicaoPista, s: number, m: number): boolean {
  let acumulado = 0;
  const segs = def.segmentos;
  for (let k = 0; k < segs.length; k++) {
    const len = comprimentoSegmento(segs[k]);
    if (s >= acumulado - 1e-9 && s <= acumulado + len + 1e-9) {
      if (segs[k].tipo !== 'reta') return false;
      // Considera retas vizinhas colineares como uma só.
      let antes = s - acumulado;
      let depois = acumulado + len - s;
      for (let j = k - 1; j >= 0 && segs[j].tipo === 'reta' && antes < m; j--) antes += comprimentoSegmento(segs[j]);
      for (let j = k + 1; j < segs.length && segs[j].tipo === 'reta' && depois < m; j++) depois += comprimentoSegmento(segs[j]);
      return antes >= m - 1e-6 && depois >= m - 1e-6;
    }
    acumulado += len;
  }
  return false;
}

function intersecao(
  x1: number, y1: number, x2: number, y2: number,
  x3: number, y3: number, x4: number, y4: number,
): { x: number; y: number; t: number; u: number } | null {
  const den = (x2 - x1) * (y4 - y3) - (y2 - y1) * (x4 - x3);
  if (Math.abs(den) < 1e-14) return null;
  const t = ((x3 - x1) * (y4 - y3) - (y3 - y1) * (x4 - x3)) / den;
  const u = ((x3 - x1) * (y2 - y1) - (y3 - y1) * (x2 - x1)) / den;
  if (t < 0 || t >= 1 || u < 0 || u >= 1) return null;
  return { x: x1 + t * (x2 - x1), y: y1 + t * (y2 - y1), t, u };
}
