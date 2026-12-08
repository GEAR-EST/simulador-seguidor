/**
 * Ferramenta de projeto das pistas.
 *
 * Cada pista é descrita como uma sequência de retas e arcos. Duas retas podem
 * ficar com comprimento a determinar ('?'); o script resolve um sistema linear
 * 2x2 para que o circuito feche exatamente, calcula a placa com margem, valida
 * as regras e grava os arquivos em src/pistas/.
 *
 * Uso: npx tsx scripts/projetar-pistas.ts [pasta-para-previas-svg]
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Pista, avancarNoSegmento, type DefinicaoPista, type Pose, type Segmento } from '../src/nucleo/pista';
import { validarPista } from '../src/nucleo/validador';

type Item = ['R', number | '?'] | ['A', number, number];

interface Projeto {
  /** Comprimento máximo próprio (m); as pistas extremas podem passar dos 60 m das regras. */
  comprimentoMaximo?: number;
  id: string;
  nome: string;
  descricao: string;
  fechada: boolean;
  itens: Item[];
  largada: number;
  deslocamentoInicial?: number;
  margem: number;
}

/** Bloco de laço com cruzamento a 90 graus, curvando para a direita (giro total de -360 graus). */
function laco(raio: number, saida: number): Item[] {
  return [['A', raio, -270], ['R', raio + 0.3], ['A', saida, -90]];
}

/**
 * Pente: curvas em U alternadas cujas pernas ficam perpendiculares ao sentido
 * de avanço. lado = +1 abre as pernas para a esquerda do percurso. Giro total nulo.
 */
function pente(raio: number, perna: number, n: number, lado: 1 | -1): Item[] {
  const itens: Item[] = [['A', raio, 90 * lado], ['R', perna]];
  let u = -lado;
  for (let k = 0; k < n; k++) {
    itens.push(['A', raio, 180 * u]);
    itens.push(['R', perna]);
    u = -u as 1 | -1;
  }
  // Volta ao sentido original: depois de n curvas em U, a perna aponta para fora (n par) ou de volta (n ímpar).
  itens.push(['A', raio, n % 2 === 0 ? -90 * lado : 90 * lado]);
  return itens;
}

/** Zigue-zague: curvas de mesmo raio alternando +ang e -ang, com retas entre elas. Giro total nulo. */
function zigueZague(raio: number, ang: number, perna: number, n: number): Item[] {
  const itens: Item[] = [['A', raio, ang / 2]];
  let lado = -1;
  for (let k = 0; k < n; k++) {
    itens.push(['R', perna]);
    itens.push(['A', raio, k === n - 1 ? (lado * ang) / 2 : lado * ang]);
    lado = -lado;
  }
  return itens;
}

/**
 * Excursão: sai do percurso para um lado (lado = -1 direita, +1 esquerda), percorre
 * uma perna, faz uma curva em U e volta pela mesma perna, retomando o rumo original.
 * As pernas de ida e volta são iguais, então o desvio não muda a posição final.
 */
function excursao(lado: 1 | -1, raio: number, raioU: number, perna: Item[]): Item[] {
  return [['A', raio, 90 * lado], ...perna, ['A', raioU, -180 * lado], ...perna, ['A', raio, 90 * lado]];
}

/** Sequência de curvas em S (ondas sem reta), com giro total nulo. */
function ondas(raio: number, ang: number, n: number): Item[] {
  const itens: Item[] = [['A', raio, ang / 2]];
  let lado = -1;
  for (let k = 0; k < n; k++) {
    itens.push(['A', raio, k === n - 1 ? (lado * ang) / 2 : lado * ang]);
    lado = -lado;
  }
  return itens;
}

const C8 = Math.SQRT2 * (1.3 - 0.5);

const PROJETOS: Projeto[] = [
  {
    id: 'facil',
    nome: 'Fácil A',
    descricao: 'Curvas largas em U e um laço com cruzamento.',
    fechada: true,
    largada: 0.35,
    margem: 0.3,
    itens: [
      ['R', 1.3],
      ...laco(0.4, 0.35),
      ['R', '?'],
      ['A', 0.45, 90],
      ['R', 0.6],
      ['A', 0.45, 90],
      ['R', 0.3],
      ['A', 0.4, 90],
      ['A', 0.35, -180],
      ['A', 0.35, 180],
      ['R', '?'],
      ['A', 0.45, 90],
    ],
  },
  {
    id: 'facil_b',
    nome: 'Fácil B',
    descricao: 'Oito com curvas largas e um cruzamento no meio.',
    fechada: true,
    largada: 0.3,
    margem: 0.3,
    itens: [
      ['R', C8 / 2],
      ['A', 0.5, 135],
      ['R', 1.3],
      ['R', 1.3],
      ['A', 0.5, -135],
      ['R', C8],
      ['A', 0.5, -135],
      ['R', 1.3],
      ['R', 1.3],
      ['A', 0.5, 135],
      ['R', C8 / 2],
    ],
  },
  {
    id: 'media',
    nome: 'Média A',
    descricao: 'Zigue-zague fechado, sequência de S, curvas em U e dois laços com cruzamento.',
    fechada: true,
    largada: 0.35,
    margem: 0.3,
    itens: [
      ['R', 1.2],
      ...laco(0.35, 0.3),
      ['R', 1.6],
      ['A', 0.4, 90],
      ['R', 0.3],
      ...zigueZague(0.12, 90, 0.45, 4),
      ['R', '?'],
      ['A', 0.4, 90],
      ['R', 0.4],
      ...ondas(0.15, 150, 4),
      ['R', 0.7],
      ...laco(0.3, 0.25),
      ['R', '?'],
      ['A', 0.4, 90],
      ['R', 0.3],
      ...pente(0.2, 0.8, 3, 1),
      ['R', 1.2],
      ['A', 0.4, 90],
    ],
  },
  {
    id: 'media_b',
    nome: 'Média B',
    descricao: 'Grade com dois cruzamentos, curvas em S fechadas e um laço.',
    fechada: true,
    largada: 0.35,
    margem: 0.3,
    itens: [
      ['R', 1.6],
      ...pente(0.25, 1.4, 1, 1),
      ['R', 0.5],
      ...ondas(0.15, 140, 4),
      ['R', 0.3],
      ['A', 0.3, 90],
      ['R', 0.4],
      ...pente(0.25, 3.05, 0, 1),
      ['R', '?'],
      ['A', 0.3, 90],
      ['R', 0.7],
      ...laco(0.3, 0.25),
      ['R', '?'],
      ['A', 0.3, 90],
      ['R', 0.3],
      ...ondas(0.2, 120, 4),
      ['R', 0.3],
      ['A', 0.3, 90],
    ],
  },
  {
    id: 'dificil',
    nome: 'Difícil A',
    descricao: 'Grade de nove cruzamentos, longas sequências de S e curvas perto do raio mínimo.',
    fechada: true,
    largada: 0.35,
    margem: 0.3,
    itens: [
      ['R', 1.5],
      ...pente(0.25, 2.0, 2, 1),
      ['R', 0.5],
      ...ondas(0.12, 160, 8),
      ['R', 0.4],
      ['A', 0.3, -90],
      ['R', 0.3],
      ...zigueZague(0.1, 110, 0.4, 6),
      ['R', 0.5],
      ['A', 0.3, -90],
      ['R', 0.3],
      ['A', 0.3, -90],
      ['R', 1.46],
      ...pente(0.25, 3.5, 2, 1),
      ['R', '?'],
      ['A', 0.3, 90],
      ['R', 0.7],
      ...laco(0.3, 0.25),
      ['R', '?'],
      ['A', 0.3, 90],
      ['R', 0.3],
      ...ondas(0.15, 150, 8),
      ['R', 0.3],
      ...pente(0.11, 0.45, 5, 1),
      ['R', 0.3],
      ['A', 0.3, 90],
    ],
  },
  {
    id: 'dificil_b',
    nome: 'Difícil B',
    descricao: 'Grade de oito cruzamentos, laço, pente de curvas em U e trechos de S.',
    fechada: true,
    largada: 0.35,
    margem: 0.3,
    itens: [
      ['R', 1.0],
      ...pente(0.25, 2.0, 3, 1),
      ['R', 0.3],
      ['A', 0.3, 90],
      ['R', 0.2],
      ...pente(0.25, 2.45, 1, 1),
      ['R', 0.4],
      ...zigueZague(0.12, 90, 0.45, 6),
      ['R', '?'],
      ['A', 0.3, 90],
      ['R', 0.7],
      ...laco(0.3, 0.25),
      ['R', 0.8],
      ...pente(0.11, 0.7, 5, -1),
      ['R', '?'],
      ['A', 0.3, 90],
      ['R', 0.3],
      ...ondas(0.12, 160, 10),
      ['R', 0.4],
      ...zigueZague(0.12, 90, 0.45, 6),
      ['R', 0.3],
      ['A', 0.3, 90],
    ],
  },
  {
    id: 'extrema',
    comprimentoMaximo: 90,
    nome: 'Extrema A',
    descricao: 'Grade de cruzamentos, longas excursões de S e zigue-zague, grampos no raio mínimo e chicanes.',
    fechada: true,
    largada: 0.35,
    margem: 0.3,
    itens: [
      ['R', 1.5],
      ...pente(0.25, 2.0, 2, 1),
      ['R', 0.5],
      ...ondas(0.1, 150, 10),
      ['R', 0.4],
      ['A', 0.3, -90],
      ['R', 0.3],
      ...zigueZague(0.1, 110, 0.4, 6),
      ['R', 0.5],
      ['A', 0.3, -90],
      ['R', 0.3],
      ['A', 0.3, -90],
      ['R', 1.46],
      ...pente(0.25, 3.5, 2, 1),
      ['R', 1.2],
      ...excursao(-1, 0.3, 0.4, [['R', 0.5], ...ondas(0.1, 150, 12), ['R', 0.6]]),
      ['R', 0.4],
      ...excursao(-1, 0.3, 0.4, [['R', 0.5], ...zigueZague(0.1, 90, 0.3, 8), ['R', 0.6]]),
      ['R', '?'],
      ['A', 0.3, 90],
      ['R', 0.7],
      ...laco(0.3, 0.25),
      ['R', '?'],
      ['A', 0.3, 90],
      ['R', 0.3],
      ...ondas(0.1, 160, 8),
      ['R', 0.3],
      ...zigueZague(0.1, 90, 0.25, 8),
      ['R', 0.3],
      ...pente(0.105, 0.45, 9, 1),
      ['R', 0.3],
      ['A', 0.3, 90],
    ],
  },
  {
    id: 'extrema_b',
    comprimentoMaximo: 90,
    nome: 'Extrema B',
    descricao: 'Grade de oito cruzamentos, excursões de S e zigue-zague pelo meio, laço e grampos seguidos.',
    fechada: true,
    largada: 0.35,
    margem: 0.3,
    itens: [
      ['R', 1.0],
      ...pente(0.25, 2.0, 3, 1),
      ['R', 0.3],
      ['A', 0.3, 90],
      ['R', 0.2],
      ...pente(0.25, 2.45, 1, 1),
      ['R', 0.4],
      ...zigueZague(0.1, 90, 0.3, 4),
      ['R', 0.6],
      ...excursao(1, 0.3, 0.4, [['R', 0.3], ...ondas(0.1, 150, 6), ['R', 0.3]]),
      ['R', 0.4],
      ...excursao(1, 0.3, 0.4, [['R', 0.3], ...zigueZague(0.1, 90, 0.3, 4), ['R', 0.3]]),
      ['R', '?'],
      ['A', 0.3, 90],
      ['R', 0.7],
      ...laco(0.3, 0.25),
      ['R', 0.8],
      ...pente(0.105, 0.7, 7, -1),
      ['R', '?'],
      ['A', 0.3, 90],
      ['R', 0.3],
      ...ondas(0.12, 160, 12),
      ['R', 0.4],
      ...zigueZague(0.1, 90, 0.3, 10),
      ['R', 0.3],
      ['A', 0.3, 90],
    ],
  },
  {
    id: 'sintonia',
    nome: 'Sintonia',
    descricao: 'Reta de 30 m; o robô parte deslocado 15 mm para o lado. Usada pelo Ziegler-Nichols.',
    fechada: false,
    largada: 0.3,
    deslocamentoInicial: 0.015,
    margem: 0.3,
    itens: [['R', 30]],
  },
];

function segmentosDe(itens: Item[], valores: number[]): Segmento[] {
  let k = 0;
  return itens.map((it) => {
    if (it[0] === 'R') return { tipo: 'reta', comprimento: it[1] === '?' ? valores[k++] : it[1] };
    return { tipo: 'arco', raio: it[1], angulo: it[2] };
  });
}

function fim(segs: Segmento[]): Pose {
  let p: Pose = { x: 0, y: 0, theta: 0 };
  for (const s of segs) {
    const len = s.tipo === 'reta' ? s.comprimento : s.raio * Math.abs((s.angulo * Math.PI) / 180);
    p = avancarNoSegmento(p, s, len);
  }
  return p;
}

function imprimirPoses(segs: Segmento[]): void {
  let q: Pose = { x: 0, y: 0, theta: 0 };
  segs.forEach((sg, i) => {
    const len = sg.tipo === 'reta' ? sg.comprimento : sg.raio * Math.abs((sg.angulo * Math.PI) / 180);
    q = avancarNoSegmento(q, sg, len);
    const d = sg.tipo === 'reta' ? `R ${sg.comprimento.toFixed(3)}` : `A ${sg.raio} ${sg.angulo}`;
    console.log(`   ${String(i).padStart(3)} ${d.padEnd(14)} -> (${q.x.toFixed(3)}, ${q.y.toFixed(3)}) ${((q.theta * 180) / Math.PI).toFixed(0)}`);
  });
}

function resolver(p: Projeto): Segmento[] {
  const incog = p.itens.filter((i) => i[0] === 'R' && i[1] === '?').length;
  if (incog === 0) return segmentosDe(p.itens, []);
  if (incog !== 2) throw new Error(`${p.id}: são necessárias 2 retas incógnitas`);
  const base = fim(segmentosDe(p.itens, [0, 0]));
  const ea = fim(segmentosDe(p.itens, [1, 0]));
  const eb = fim(segmentosDe(p.itens, [0, 1]));
  const ax = ea.x - base.x;
  const ay = ea.y - base.y;
  const bx = eb.x - base.x;
  const by = eb.y - base.y;
  const det = ax * by - ay * bx;
  if (Math.abs(det) < 1e-9) throw new Error(`${p.id}: retas incógnitas paralelas`);
  const a = (-base.x * by + base.y * bx) / det;
  const b = (-ax * base.y + ay * base.x) / det;
  const giro = segmentosDe(p.itens, [a, b]).reduce((acc, s) => acc + (s.tipo === 'arco' ? s.angulo : 0), 0);
  console.log(`${p.id}: retas resolvidas a = ${a.toFixed(4)} m, b = ${b.toFixed(4)} m, giro total ${giro} graus`);
  if (a < 0.1 || b < 0.1) console.log(`  ATENÇÃO: reta resolvida curta ou negativa`);
  return segmentosDe(p.itens, [Math.round(a * 1e5) / 1e5, Math.round(b * 1e5) / 1e5]);
}

function svg(pista: Pista, def: DefinicaoPista): string {
  const { xmin, ymin, xmax, ymax } = def.placa;
  const esc = 120;
  const w = (xmax - xmin) * esc;
  const h = (ymax - ymin) * esc;
  const pts: string[] = [];
  for (let i = 0; i < pista.n; i += 2) pts.push(`${((pista.xs[i] - xmin) * esc).toFixed(1)},${((ymax - pista.ys[i]) * esc).toFixed(1)}`);
  const l = pista.poseEm(def.largada);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
<rect width="${w}" height="${h}" fill="#f4f4f2" stroke="#999"/>
<polyline points="${pts.join(' ')}" fill="none" stroke="#111" stroke-width="${0.019 * esc}"/>
<circle cx="${(l.x - xmin) * esc}" cy="${(ymax - l.y) * esc}" r="6" fill="#d33"/>
${validarPista(def).cruzamentos.map((c) => `<circle cx="${(c.x - xmin) * esc}" cy="${(ymax - c.y) * esc}" r="5" fill="none" stroke="#2563eb" stroke-width="2"/>`).join('')}
</svg>`;
}

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const pastaPrevias = process.argv[2];
let falhas = 0;
for (const p of PROJETOS) {
  const segmentos = resolver(p);
  if (process.env.POSES === p.id) imprimirPoses(segmentos);
  const provisoria: DefinicaoPista = {
    id: p.id, nome: p.nome, descricao: p.descricao, fechada: p.fechada,
    inicio: { x: 0, y: 0, angulo: 0 }, segmentos, largada: p.largada,
    placa: { xmin: 0, ymin: 0, xmax: 1, ymax: 1 },
  };
  const pr = new Pista(provisoria);
  const m = p.margem;
  const arred = (v: number) => Math.round(v * 100) / 100;
  // Translada para que a placa comece na origem.
  const dx = -(pr.limites.xmin - m);
  const dy = -(pr.limites.ymin - m);
  const def: DefinicaoPista = {
    ...provisoria,
    inicio: { x: arred(dx), y: arred(dy), angulo: 0 },
    placa: {
      xmin: 0,
      ymin: 0,
      xmax: Math.ceil((pr.limites.xmax - pr.limites.xmin + 2 * m) * 10) / 10,
      ymax: Math.ceil((pr.limites.ymax - pr.limites.ymin + 2 * m) * 10) / 10,
    },
  };
  if (p.deslocamentoInicial !== undefined) def.deslocamentoInicial = p.deslocamentoInicial;
  if (p.comprimentoMaximo !== undefined) def.comprimentoMaximo = p.comprimentoMaximo;
  const r = validarPista(def);
  console.log(`  comprimento ${r.comprimento.toFixed(2)} m, placa ${def.placa.xmax} x ${def.placa.ymax} m, cruzamentos ${r.cruzamentos.length}`);
  for (const v of r.violacoes) console.log(`  VIOLAÇÃO: ${v}`);
  if (!r.valida) falhas++;
  writeFileSync(join(raiz, 'src', 'pistas', `${p.id}.json`), JSON.stringify(def, null, 2) + '\n');
  if (pastaPrevias) {
    mkdirSync(pastaPrevias, { recursive: true });
    writeFileSync(join(pastaPrevias, `${p.id}.svg`), svg(new Pista(def), def));
  }
}
process.exit(falhas > 0 ? 1 : 0);
