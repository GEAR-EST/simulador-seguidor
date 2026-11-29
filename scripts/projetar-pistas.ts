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

const PROJETOS: Projeto[] = [
  {
    id: 'facil',
    nome: 'Fácil',
    descricao: 'Cerca de 8 m, retas e curvas largas em U, sem cruzamento.',
    fechada: true,
    largada: 0.35,
    margem: 0.3,
    itens: [
      ['R', '?'],
      ['A', 0.45, 90],
      ['R', 0.6],
      ['A', 0.45, 90],
      ['R', 0.3],
      ['A', 0.35, 90],
      ['A', 0.3, -180],
      ['A', 0.3, 180],
      ['R', '?'],
      ['A', 0.45, 90],
    ],
  },
  {
    id: 'media',
    nome: 'Média',
    descricao: 'Cerca de 20 m, zigue-zague, curvas em S, curvas em U e um cruzamento.',
    fechada: true,
    largada: 0.35,
    margem: 0.3,
    itens: [
      ['R', 1.2],
      ...laco(0.35, 0.3),
      ['R', 1.6],
      ['A', 0.4, 90],
      ['R', 0.3],
      ...zigueZague(0.15, 90, 0.5, 4),
      ['R', '?'],
      ['A', 0.4, 90],
      ['R', 0.4],
      ...ondas(0.25, 120, 4),
      ['R', '?'],
      ['A', 0.4, 90],
      ['R', 0.3],
      ...pente(0.25, 0.8, 3, 1),
      ['R', 1.2],
      ['A', 0.4, 90],
    ],
  },
  {
    id: 'dificil',
    nome: 'Difícil',
    descricao: 'Cerca de 55 m, curvas fechadas perto do raio mínimo, sequências de S e dois cruzamentos.',
    fechada: true,
    largada: 0.35,
    margem: 0.3,
    itens: [
      ['R', 1.2],
      ...laco(0.3, 0.25),
      ['R', 0.5],
      ...pente(0.11, 0.7, 7, 1),
      ['R', 0.5],
      ...ondas(0.15, 140, 6),
      ['R', 0.5],
      ['A', 0.3, 90],
      ['R', 0.4],
      ...zigueZague(0.1, 110, 0.45, 6),
      ['R', 0.7],
      ...laco(0.3, 0.25),
      ['R', '?'],
      ['A', 0.3, 90],
      ['R', 0.4],
      ...ondas(0.12, 160, 8),
      ['R', 0.5],
      ...pente(0.11, 0.6, 5, -1),
      ['R', '?'],
      ['A', 0.3, 90],
      ['R', 0.4],
      ...pente(0.12, 0.9, 9, 1),
      ['R', 0.5],
      ...zigueZague(0.12, 100, 0.4, 4),
      ['R', 0.4],
      ['A', 0.3, 90],
    ],
  },
  {
    id: 'sintonia',
    nome: 'Sintonia',
    descricao: 'Reta de 6 m; o robô parte deslocado 15 mm para o lado. Usada pelo Ziegler-Nichols.',
    fechada: false,
    largada: 0.3,
    deslocamentoInicial: 0.015,
    margem: 0.3,
    itens: [['R', 6]],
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
</svg>`;
}

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const pastaPrevias = process.argv[2];
let falhas = 0;
for (const p of PROJETOS) {
  const segmentos = resolver(p);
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
