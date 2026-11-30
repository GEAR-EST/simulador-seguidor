/**
 * Pista formada por segmentos de reta e arco.
 * A partir da definição em JSON, gera amostras da linha central a cada 5 mm
 * e uma grade espacial para consultas rápidas de distância.
 */

export type Segmento =
  | { tipo: 'reta'; comprimento: number }
  | { tipo: 'arco'; raio: number; /** graus, positivo para a esquerda */ angulo: number };

export interface Retangulo {
  xmin: number;
  ymin: number;
  xmax: number;
  ymax: number;
}

export interface DefinicaoPista {
  id: string;
  nome: string;
  descricao: string;
  /** Circuito fechado (pistas de prova) ou aberto (pista de sintonia). */
  fechada: boolean;
  /** Pose inicial do primeiro segmento: metros e graus. */
  inicio: { x: number; y: number; angulo: number };
  segmentos: Segmento[];
  /** Posição da linha de largada e chegada, em metros ao longo da pista. */
  largada: number;
  /** Placa (borda da pista), em metros. */
  placa: Retangulo;
  /** Deslocamento lateral inicial do robô em metros (positivo para a esquerda). */
  deslocamentoInicial?: number;
  /** Comprimento máximo próprio (m), para pistas de treino além das regras usuais. */
  comprimentoMaximo?: number;
}

export interface Pose {
  x: number;
  y: number;
  theta: number;
}

export const PASSO_AMOSTRA = 0.005;
const CELULA = 0.04;

interface InicioSegmento extends Pose {
  s: number;
  comprimento: number;
}

export function comprimentoSegmento(seg: Segmento): number {
  return seg.tipo === 'reta' ? seg.comprimento : seg.raio * Math.abs((seg.angulo * Math.PI) / 180);
}

/** Pose ao percorrer a distância u dentro de um segmento, a partir da pose p. */
export function avancarNoSegmento(p: Pose, seg: Segmento, u: number): Pose {
  if (seg.tipo === 'reta') {
    return { x: p.x + u * Math.cos(p.theta), y: p.y + u * Math.sin(p.theta), theta: p.theta };
  }
  const sinal = Math.sign(seg.angulo) || 1;
  const r = seg.raio;
  const cx = p.x - sinal * r * Math.sin(p.theta);
  const cy = p.y + sinal * r * Math.cos(p.theta);
  const h = p.theta + (sinal * u) / r;
  return { x: cx + sinal * r * Math.sin(h), y: cy - sinal * r * Math.cos(h), theta: h };
}

export class Pista {
  readonly def: DefinicaoPista;
  readonly comprimento: number;
  /** Número de amostras (para pista fechada, a última coincide com a primeira). */
  readonly n: number;
  /** Número de amostras distintas, usado no cálculo circular de índices. */
  readonly nCiclo: number;
  readonly xs: Float64Array;
  readonly ys: Float64Array;
  readonly hs: Float64Array;
  readonly ss: Float64Array;
  readonly segmentoDe: Int32Array;
  readonly inicios: InicioSegmento[] = [];
  readonly limites: Retangulo;

  private readonly gx0: number;
  private readonly gy0: number;
  private readonly gnx: number;
  private readonly gny: number;
  private readonly celInicio: Int32Array;
  private readonly celItens: Int32Array;

  constructor(def: DefinicaoPista) {
    this.def = def;
    const xs: number[] = [];
    const ys: number[] = [];
    const hs: number[] = [];
    const ss: number[] = [];
    const sg: number[] = [];
    let p: Pose = { x: def.inicio.x, y: def.inicio.y, theta: (def.inicio.angulo * Math.PI) / 180 };
    let s = 0;
    def.segmentos.forEach((seg, k) => {
      const len = comprimentoSegmento(seg);
      this.inicios.push({ ...p, s, comprimento: len });
      const m = Math.max(1, Math.ceil(len / PASSO_AMOSTRA));
      for (let j = 0; j < m; j++) {
        const q = avancarNoSegmento(p, seg, (len * j) / m);
        xs.push(q.x);
        ys.push(q.y);
        hs.push(q.theta);
        ss.push(s + (len * j) / m);
        sg.push(k);
      }
      p = avancarNoSegmento(p, seg, len);
      s += len;
    });
    xs.push(p.x);
    ys.push(p.y);
    hs.push(p.theta);
    ss.push(s);
    sg.push(def.segmentos.length - 1);

    this.comprimento = s;
    this.n = xs.length;
    this.nCiclo = def.fechada ? this.n - 1 : this.n;
    this.xs = Float64Array.from(xs);
    this.ys = Float64Array.from(ys);
    this.hs = Float64Array.from(hs);
    this.ss = Float64Array.from(ss);
    this.segmentoDe = Int32Array.from(sg);

    let xmin = Infinity;
    let ymin = Infinity;
    let xmax = -Infinity;
    let ymax = -Infinity;
    for (let i = 0; i < this.n; i++) {
      xmin = Math.min(xmin, xs[i]);
      ymin = Math.min(ymin, ys[i]);
      xmax = Math.max(xmax, xs[i]);
      ymax = Math.max(ymax, ys[i]);
    }
    this.limites = { xmin, ymin, xmax, ymax };

    // Grade espacial: cada célula guarda os trechos (i, i+1) que a tocam.
    this.gx0 = xmin - CELULA;
    this.gy0 = ymin - CELULA;
    this.gnx = Math.ceil((xmax - xmin) / CELULA) + 3;
    this.gny = Math.ceil((ymax - ymin) / CELULA) + 3;
    const nCel = this.gnx * this.gny;
    const contagem = new Int32Array(nCel + 1);
    const celulasDoTrecho = (i: number, f: (c: number) => void) => {
      const ax = this.cx(xs[i]);
      const ay = this.cy(ys[i]);
      const bx = this.cx(xs[i + 1]);
      const by = this.cy(ys[i + 1]);
      for (let gx = Math.min(ax, bx); gx <= Math.max(ax, bx); gx++) {
        for (let gy = Math.min(ay, by); gy <= Math.max(ay, by); gy++) f(gy * this.gnx + gx);
      }
    };
    for (let i = 0; i < this.n - 1; i++) celulasDoTrecho(i, (c) => contagem[c + 1]++);
    for (let c = 0; c < nCel; c++) contagem[c + 1] += contagem[c];
    this.celInicio = Int32Array.from(contagem);
    this.celItens = new Int32Array(contagem[nCel]);
    const cursor = Int32Array.from(contagem);
    for (let i = 0; i < this.n - 1; i++) celulasDoTrecho(i, (c) => (this.celItens[cursor[c]++] = i));
  }

  private cx(x: number): number {
    return Math.min(this.gnx - 1, Math.max(0, Math.floor((x - this.gx0) / CELULA)));
  }

  private cy(y: number): number {
    return Math.min(this.gny - 1, Math.max(0, Math.floor((y - this.gy0) / CELULA)));
  }

  /** Pose sobre a linha central na posição s (m) ao longo da pista. */
  poseEm(s: number): Pose {
    if (this.def.fechada) s = ((s % this.comprimento) + this.comprimento) % this.comprimento;
    else s = Math.min(Math.max(s, 0), this.comprimento);
    let k = this.inicios.length - 1;
    while (k > 0 && this.inicios[k].s > s) k--;
    const ini = this.inicios[k];
    return avancarNoSegmento(ini, this.def.segmentos[k], s - ini.s);
  }

  /** Índice de amostra mais próximo de s. */
  indiceDe(s: number): number {
    const i = Math.round(s / PASSO_AMOSTRA);
    return this.def.fechada ? ((i % this.nCiclo) + this.nCiclo) % this.nCiclo : Math.min(Math.max(i, 0), this.n - 1);
  }

  /** Distância do ponto (x, y) à linha central mais próxima, limitada ao alcance de uma célula. */
  distanciaLinha(x: number, y: number): number {
    const gx = this.cx(x);
    const gy = this.cy(y);
    let melhor = CELULA;
    const xs = this.xs;
    const ys = this.ys;
    for (let a = Math.max(0, gx - 1); a <= Math.min(this.gnx - 1, gx + 1); a++) {
      for (let b = Math.max(0, gy - 1); b <= Math.min(this.gny - 1, gy + 1); b++) {
        const c = b * this.gnx + a;
        for (let k = this.celInicio[c]; k < this.celInicio[c + 1]; k++) {
          const i = this.celItens[k];
          const x1 = xs[i];
          const y1 = ys[i];
          const dx = xs[i + 1] - x1;
          const dy = ys[i + 1] - y1;
          const l2 = dx * dx + dy * dy;
          let t = l2 > 0 ? ((x - x1) * dx + (y - y1) * dy) / l2 : 0;
          t = t < 0 ? 0 : t > 1 ? 1 : t;
          const ex = x1 + t * dx - x;
          const ey = y1 + t * dy - y;
          const d = Math.sqrt(ex * ex + ey * ey);
          if (d < melhor) melhor = d;
        }
      }
    }
    return melhor;
  }

  /**
   * Percorre as amostras da linha dentro de um retângulo alinhado aos eixos.
   * Interrompe quando o visitante retorna true e devolve se houve interrupção.
   */
  algumaAmostraNaRegiao(xmin: number, ymin: number, xmax: number, ymax: number, visitar: (i: number) => boolean): boolean {
    const ax = this.cx(xmin);
    const bx = this.cx(xmax);
    const ay = this.cy(ymin);
    const by = this.cy(ymax);
    for (let gx = ax; gx <= bx; gx++) {
      for (let gy = ay; gy <= by; gy++) {
        const c = gy * this.gnx + gx;
        for (let k = this.celInicio[c]; k < this.celInicio[c + 1]; k++) {
          if (visitar(this.celItens[k])) return true;
        }
      }
    }
    return false;
  }

  /** Busca local da amostra mais próxima de (x, y) em torno do índice de referência. */
  indiceProximoLocal(x: number, y: number, ref: number, atras: number, frente: number): number {
    let melhor = ref;
    let dMelhor = Infinity;
    const fechada = this.def.fechada;
    for (let k = -atras; k <= frente; k++) {
      let i = ref + k;
      if (fechada) i = ((i % this.nCiclo) + this.nCiclo) % this.nCiclo;
      else if (i < 0 || i >= this.n) continue;
      const dx = this.xs[i] - x;
      const dy = this.ys[i] - y;
      const d = dx * dx + dy * dy;
      if (d < dMelhor) {
        dMelhor = d;
        melhor = i;
      }
    }
    return melhor;
  }

  /** Erro de fechamento do circuito: distância e diferença de ângulo entre o fim e o início. */
  erroFechamento(): { distancia: number; angulo: number } {
    const n = this.n - 1;
    const dist = Math.hypot(this.xs[n] - this.xs[0], this.ys[n] - this.ys[0]);
    let da = this.hs[n] - this.hs[0];
    da = Math.atan2(Math.sin(da), Math.cos(da));
    return { distancia: dist, angulo: (Math.abs(da) * 180) / Math.PI };
  }
}
