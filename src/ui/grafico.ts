/**
 * Gráficos simples em canvas 2D: linhas (com janela rolante opcional) e dispersão.
 */

export interface Serie {
  nome: string;
  cor: string;
  x: number[];
  y: number[];
  /** Desenha apenas marcadores, sem linha. */
  pontos?: boolean;
  tracejada?: boolean;
  /** Escondida pelo usuário na legenda. */
  oculta?: boolean;
}

export interface OpcoesGrafico {
  altura?: number;
  rotuloX?: string;
  rotuloY?: string;
  /** Janela rolante no eixo x (descarta pontos mais antigos). */
  janelaX?: number;
  yMin?: number;
  yMax?: number;
  /** Faixa simétrica em torno de zero. */
  simetrico?: boolean;
  /** Mínimo de amplitude da faixa automática em y. */
  faixaMinimaY?: number;
  linhaZero?: boolean;
  formatoX?: (v: number) => string;
  formatoY?: (v: number) => string;
}

const COR_EIXO = '#8a93a0';
const COR_GRADE = '#eef0f2';
const FONTE = '11px "Segoe UI", system-ui, sans-serif';

function formatoPadrao(v: number): string {
  const a = Math.abs(v);
  const casas = a >= 100 ? 0 : a >= 10 ? 1 : a >= 1 ? 2 : 3;
  return v.toLocaleString('pt-BR', { maximumFractionDigits: casas });
}

/** Passo "redondo" para as marcas dos eixos. */
function passoRedondo(faixa: number, alvo: number): number {
  const bruto = faixa / Math.max(1, alvo);
  const pot = 10 ** Math.floor(Math.log10(bruto));
  const n = bruto / pot;
  return (n < 1.5 ? 1 : n < 3.5 ? 2 : n < 7.5 ? 5 : 10) * pot;
}

export class Grafico {
  readonly canvas: HTMLCanvasElement;
  readonly series: Serie[] = [];
  private readonly opcoes: OpcoesGrafico;
  private sujo = true;
  /** Linhas verticais de marcação (por exemplo, cruzamentos de zero). */
  marcasX: number[] = [];
  /** Pontos de destaque. */
  destaques: { x: number; y: number; cor: string }[] = [];

  constructor(pai: HTMLElement, opcoes: OpcoesGrafico = {}) {
    this.opcoes = opcoes;
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'grafico';
    this.canvas.style.height = `${opcoes.altura ?? 150}px`;
    pai.appendChild(this.canvas);
    new ResizeObserver(() => {
      this.sujo = true;
      this.desenhar();
    }).observe(this.canvas);
  }

  adicionarSerie(nome: string, cor: string, extra: Partial<Serie> = {}): Serie {
    const s: Serie = { nome, cor, x: [], y: [], ...extra };
    this.series.push(s);
    return s;
  }

  adicionarPonto(s: Serie, x: number, y: number): void {
    s.x.push(x);
    s.y.push(y);
    const j = this.opcoes.janelaX;
    if (j !== undefined) {
      let corte = 0;
      while (corte < s.x.length && s.x[corte] < x - j) corte++;
      if (corte > 200) {
        s.x.splice(0, corte);
        s.y.splice(0, corte);
      }
    }
    this.sujo = true;
  }

  limpar(): void {
    for (const s of this.series) {
      s.x.length = 0;
      s.y.length = 0;
    }
    this.marcasX = [];
    this.destaques = [];
    this.sujo = true;
  }

  marcarSujo(): void {
    this.sujo = true;
  }

  /** Redesenha se houve mudança. Pode ser chamado a cada quadro. */
  desenhar(): void {
    if (!this.sujo) return;
    this.sujo = false;
    const c = this.canvas;
    const dpr = window.devicePixelRatio || 1;
    const w = c.clientWidth;
    const h = c.clientHeight;
    if (w === 0 || h === 0) return;
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
    }
    const g = c.getContext('2d') as CanvasRenderingContext2D;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    g.font = FONTE;

    const o = this.opcoes;
    let xmin = Infinity;
    let xmax = -Infinity;
    let ymin = Infinity;
    let ymax = -Infinity;
    for (const s of this.series) {
      if (s.oculta) continue;
      for (let i = 0; i < s.x.length; i++) {
        if (!Number.isFinite(s.y[i])) continue;
        xmin = Math.min(xmin, s.x[i]);
        xmax = Math.max(xmax, s.x[i]);
        ymin = Math.min(ymin, s.y[i]);
        ymax = Math.max(ymax, s.y[i]);
      }
    }
    if (o.janelaX !== undefined && Number.isFinite(xmax)) xmin = Math.max(xmin, xmax - o.janelaX);
    if (!Number.isFinite(xmin)) {
      xmin = 0;
      xmax = 1;
      ymin = 0;
      ymax = 1;
    }
    if (o.janelaX !== undefined) xmin = Math.min(xmin, xmax - o.janelaX);
    if (xmax - xmin < 1e-9) xmax = xmin + 1;
    if (o.simetrico) {
      const m = Math.max(Math.abs(ymin), Math.abs(ymax), (o.faixaMinimaY ?? 0) / 2, 1e-6);
      ymin = -m;
      ymax = m;
    }
    if (o.yMin !== undefined) ymin = o.yMin;
    if (o.yMax !== undefined) ymax = o.yMax;
    if (o.faixaMinimaY && ymax - ymin < o.faixaMinimaY) {
      const meio = (ymax + ymin) / 2;
      ymin = meio - o.faixaMinimaY / 2;
      ymax = meio + o.faixaMinimaY / 2;
    }
    if (ymax - ymin < 1e-9) {
      ymin -= 1;
      ymax += 1;
    } else if (o.yMin === undefined && o.yMax === undefined && !o.simetrico) {
      const folga = (ymax - ymin) * 0.08;
      ymin -= folga;
      ymax += folga;
    }

    const fy = o.formatoY ?? formatoPadrao;
    const fx = o.formatoX ?? formatoPadrao;
    const passoY = passoRedondo(ymax - ymin, 4);
    let larguraRotulo = 0;
    for (let v = Math.ceil(ymin / passoY) * passoY; v <= ymax + 1e-9; v += passoY) {
      larguraRotulo = Math.max(larguraRotulo, g.measureText(fy(Math.abs(v) < passoY / 1e6 ? 0 : v)).width);
    }
    const esq = Math.ceil(larguraRotulo) + 12 + (o.rotuloY ? 12 : 0);
    const dir = 10;
    const topo = 8;
    const base = 22 + (o.rotuloX ? 12 : 0);
    const pw = w - esq - dir;
    const ph = h - topo - base;
    const px = (x: number) => esq + ((x - xmin) / (xmax - xmin)) * pw;
    const py = (y: number) => topo + (1 - (y - ymin) / (ymax - ymin)) * ph;

    // Grade e rótulos
    g.strokeStyle = COR_GRADE;
    g.fillStyle = COR_EIXO;
    g.lineWidth = 1;
    g.textAlign = 'right';
    g.textBaseline = 'middle';
    for (let v = Math.ceil(ymin / passoY) * passoY; v <= ymax + 1e-9; v += passoY) {
      const y = Math.round(py(v)) + 0.5;
      g.beginPath();
      g.moveTo(esq, y);
      g.lineTo(esq + pw, y);
      g.stroke();
      g.fillText(fy(Math.abs(v) < passoY / 1e6 ? 0 : v), esq - 6, y);
    }
    const passoX = passoRedondo(xmax - xmin, Math.max(2, Math.floor(pw / 70)));
    g.textAlign = 'center';
    g.textBaseline = 'top';
    for (let v = Math.ceil(xmin / passoX) * passoX; v <= xmax + 1e-9; v += passoX) {
      const x = Math.round(px(v)) + 0.5;
      g.beginPath();
      g.moveTo(x, topo);
      g.lineTo(x, topo + ph);
      g.stroke();
      g.fillText(fx(Math.abs(v) < passoX / 1e6 ? 0 : v), x, topo + ph + 5);
    }
    if (o.rotuloX) {
      g.fillText(o.rotuloX, esq + pw / 2, h - 13);
    }
    if (o.rotuloY) {
      g.save();
      g.translate(10, topo + ph / 2);
      g.rotate(-Math.PI / 2);
      g.textBaseline = 'middle';
      g.fillText(o.rotuloY, 0, 0);
      g.restore();
    }
    g.strokeStyle = COR_EIXO;
    g.strokeRect(esq + 0.5, topo + 0.5, pw, ph);
    if (o.linhaZero && ymin < 0 && ymax > 0) {
      g.strokeStyle = '#c5cad1';
      g.beginPath();
      g.moveTo(esq, py(0));
      g.lineTo(esq + pw, py(0));
      g.stroke();
    }

    g.save();
    g.beginPath();
    g.rect(esq, topo, pw, ph);
    g.clip();
    g.strokeStyle = 'rgba(37, 99, 235, 0.35)';
    g.setLineDash([3, 3]);
    for (const m of this.marcasX) {
      if (m < xmin || m > xmax) continue;
      g.beginPath();
      g.moveTo(px(m), topo);
      g.lineTo(px(m), topo + ph);
      g.stroke();
    }
    g.setLineDash([]);
    for (const s of this.series) {
      if (s.oculta) continue;
      g.strokeStyle = s.cor;
      g.fillStyle = s.cor;
      g.lineWidth = 1.6;
      if (s.pontos) {
        for (let i = 0; i < s.x.length; i++) {
          if (!Number.isFinite(s.y[i])) continue;
          g.beginPath();
          g.arc(px(s.x[i]), py(s.y[i]), 3, 0, 2 * Math.PI);
          g.fill();
        }
        continue;
      }
      g.setLineDash(s.tracejada ? [5, 4] : []);
      g.beginPath();
      let iniciou = false;
      // Reduz pontos quando há mais pontos que pixels.
      const salto = Math.max(1, Math.floor(s.x.length / (pw * 2)));
      for (let i = 0; i < s.x.length; i += salto) {
        if (s.x[i] < xmin || !Number.isFinite(s.y[i])) {
          iniciou = false;
          continue;
        }
        const x = px(s.x[i]);
        const y = py(s.y[i]);
        if (!iniciou) {
          g.moveTo(x, y);
          iniciou = true;
        } else g.lineTo(x, y);
      }
      g.stroke();
      g.setLineDash([]);
    }
    for (const d of this.destaques) {
      g.fillStyle = d.cor;
      g.beginPath();
      g.arc(px(d.x), py(d.y), 3.5, 0, 2 * Math.PI);
      g.fill();
    }
    g.restore();
  }
}

/** Dispersão com cor por valor (escala de destaque: escuro é melhor). */
export class GraficoDispersao {
  readonly canvas: HTMLCanvasElement;
  private pontos: { x: number; y: number; v: number }[] = [];
  private destaque: { x: number; y: number } | null = null;
  private faixa = { xmin: 0, xmax: 1, ymin: 0, ymax: 1 };
  private readonly rotulos: { x: string; y: string };

  constructor(pai: HTMLElement, rotuloX: string, rotuloY: string, altura = 220) {
    this.rotulos = { x: rotuloX, y: rotuloY };
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'grafico';
    this.canvas.style.height = `${altura}px`;
    pai.appendChild(this.canvas);
    new ResizeObserver(() => this.desenhar()).observe(this.canvas);
  }

  definir(
    pontos: { x: number; y: number; v: number }[],
    faixa: { xmin: number; xmax: number; ymin: number; ymax: number },
    destaque: { x: number; y: number } | null,
  ): void {
    this.pontos = pontos;
    this.faixa = faixa;
    this.destaque = destaque;
    this.desenhar();
  }

  desenhar(): void {
    const c = this.canvas;
    const dpr = window.devicePixelRatio || 1;
    const w = c.clientWidth;
    const h = c.clientHeight;
    if (w === 0) return;
    c.width = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
    const g = c.getContext('2d') as CanvasRenderingContext2D;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.font = FONTE;
    const esq = 50;
    const base = 34;
    const topo = 8;
    const dir = 10;
    const pw = w - esq - dir;
    const ph = h - topo - base;
    const { xmin, xmax, ymin, ymax } = this.faixa;
    const px = (x: number) => esq + ((x - xmin) / (xmax - xmin || 1)) * pw;
    const py = (y: number) => topo + (1 - (y - ymin) / (ymax - ymin || 1)) * ph;
    g.strokeStyle = COR_GRADE;
    g.fillStyle = COR_EIXO;
    g.textAlign = 'right';
    g.textBaseline = 'middle';
    const py5 = passoRedondo(ymax - ymin, 4);
    for (let v = Math.ceil(ymin / py5) * py5; v <= ymax + 1e-12; v += py5) {
      g.beginPath();
      g.moveTo(esq, py(v));
      g.lineTo(esq + pw, py(v));
      g.stroke();
      g.fillText(formatoPadrao(v), esq - 6, py(v));
    }
    const px5 = passoRedondo(xmax - xmin, 5);
    g.textAlign = 'center';
    g.textBaseline = 'top';
    for (let v = Math.ceil(xmin / px5) * px5; v <= xmax + 1e-12; v += px5) {
      g.beginPath();
      g.moveTo(px(v), topo);
      g.lineTo(px(v), topo + ph);
      g.stroke();
      g.fillText(formatoPadrao(v), px(v), topo + ph + 5);
    }
    g.fillText(this.rotulos.x, esq + pw / 2, h - 13);
    g.save();
    g.translate(11, topo + ph / 2);
    g.rotate(-Math.PI / 2);
    g.textBaseline = 'middle';
    g.fillText(this.rotulos.y, 0, 0);
    g.restore();
    g.strokeStyle = COR_EIXO;
    g.strokeRect(esq + 0.5, topo + 0.5, pw, ph);

    const finitos = this.pontos.filter((p) => Number.isFinite(p.v));
    const vmin = Math.min(...finitos.map((p) => p.v));
    const vmax = Math.max(...finitos.map((p) => p.v));
    for (const p of this.pontos) {
      const k = Number.isFinite(p.v) && vmax > vmin ? (p.v - vmin) / (vmax - vmin) : 1;
      // Melhor aptidão (menor) em azul escuro; pior em cinza claro.
      const cor = Number.isFinite(p.v) ? misturar([30, 64, 175], [203, 213, 225], Math.sqrt(k)) : 'rgb(230,232,235)';
      g.fillStyle = cor;
      g.beginPath();
      g.arc(px(p.x), py(p.y), 4, 0, 2 * Math.PI);
      g.fill();
    }
    if (this.destaque) {
      g.strokeStyle = '#c0262d';
      g.lineWidth = 2;
      g.beginPath();
      g.arc(px(this.destaque.x), py(this.destaque.y), 7, 0, 2 * Math.PI);
      g.stroke();
    }
  }
}

function misturar(a: number[], b: number[], k: number): string {
  const c = a.map((v, i) => Math.round(v + (b[i] - v) * k));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

/**
 * Legenda do gráfico. Itens ligados a séries funcionam como botões:
 * um clique esconde ou mostra a série.
 */
export function criarLegenda(
  pai: HTMLElement,
  itens: { nome: string; cor: string; series?: Serie[]; grafico?: Grafico }[],
): HTMLElement {
  const el = document.createElement('div');
  el.className = 'legenda';
  for (const it of itens) {
    const marca = document.createElement('i');
    marca.style.background = it.cor;
    if (it.series && it.grafico) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'item-legenda';
      b.title = 'Clique para esconder ou mostrar';
      b.setAttribute('aria-pressed', 'true');
      b.append(marca, it.nome);
      const series = it.series;
      const grafico = it.grafico;
      b.addEventListener('click', () => {
        const ocultar = !series[0].oculta;
        for (const s of series) s.oculta = ocultar;
        b.setAttribute('aria-pressed', String(!ocultar));
        grafico.marcarSujo();
        grafico.desenhar();
      });
      el.appendChild(b);
    } else {
      const s = document.createElement('span');
      s.append(marca, it.nome);
      el.appendChild(s);
    }
  }
  pai.appendChild(el);
  return el;
}

export interface PontoPareto {
  id: number;
  tempo: number;
  erroRMS: number;
  geracao: number;
  completa: boolean;
  progresso: number;
}

/**
 * Todos os indivíduos avaliados: tempo de volta x erro RMS, cor pela geração,
 * fronteira de Pareto e o melhor pela aptidão. Voltas incompletas ficam numa
 * faixa cinza à direita, na altura do quanto percorreram.
 */
export class GraficoPareto {
  readonly canvas: HTMLCanvasElement;
  private pontos: PontoPareto[] = [];
  private fronteira: PontoPareto[] = [];
  private melhor: PontoPareto | null = null;
  private selecionado: PontoPareto | null = null;
  private geracaoDestaque = -1;
  private ultimaGeracao = 0;
  private posicoes: { p: PontoPareto; x: number; y: number }[] = [];
  aoSelecionar: ((p: PontoPareto) => void) | null = null;

  constructor(pai: HTMLElement, altura = 260) {
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'grafico';
    this.canvas.style.height = `${altura}px`;
    this.canvas.style.cursor = 'crosshair';
    pai.appendChild(this.canvas);
    new ResizeObserver(() => this.desenhar()).observe(this.canvas);
    this.canvas.addEventListener('click', (ev) => {
      const r = this.canvas.getBoundingClientRect();
      const x = ev.clientX - r.left;
      const y = ev.clientY - r.top;
      let melhor: { p: PontoPareto; d: number } | null = null;
      for (const q of this.posicoes) {
        const d = Math.hypot(q.x - x, q.y - y);
        if (d < 9 && (!melhor || d < melhor.d)) melhor = { p: q.p, d };
      }
      if (melhor) {
        this.selecionado = melhor.p;
        this.desenhar();
        this.aoSelecionar?.(melhor.p);
      }
    });
  }

  definir(pontos: PontoPareto[], fronteira: PontoPareto[], melhor: PontoPareto | null, geracaoDestaque: number): void {
    this.pontos = pontos;
    this.fronteira = fronteira;
    this.melhor = melhor;
    this.geracaoDestaque = geracaoDestaque;
    this.ultimaGeracao = pontos.reduce((m, p) => Math.max(m, p.geracao), 0);
    if (this.selecionado && !pontos.includes(this.selecionado)) this.selecionado = null;
    this.desenhar();
  }

  limpar(): void {
    this.definir([], [], null, -1);
  }

  desenhar(): void {
    const c = this.canvas;
    const dpr = window.devicePixelRatio || 1;
    const w = c.clientWidth;
    const h = c.clientHeight;
    if (w === 0) return;
    c.width = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
    const g = c.getContext('2d') as CanvasRenderingContext2D;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.font = FONTE;
    this.posicoes = [];
    const esq = 52;
    const base = 34;
    const topo = 10;
    const faixaInc = 46;
    const dir = 8 + faixaInc;
    const pw = w - esq - dir;
    const ph = h - topo - base;
    const completas = this.pontos.filter((p) => p.completa);
    if (completas.length === 0 && this.pontos.length === 0) {
      g.fillStyle = COR_EIXO;
      g.textAlign = 'center';
      g.fillText('Sem indivíduos ainda: inicie uma busca.', w / 2, h / 2);
      return;
    }
    let xmin = Math.min(...completas.map((p) => p.tempo));
    let xmax = Math.max(...completas.map((p) => p.tempo));
    let ymin = 0;
    let ymax = Math.max(...completas.map((p) => p.erroRMS));
    if (!Number.isFinite(xmin)) [xmin, xmax, ymax] = [0, 1, 1];
    const fx = (xmax - xmin) * 0.06 || 0.5;
    xmin -= fx;
    xmax += fx;
    ymax = ymax * 1.08 || 1;
    const px = (x: number) => esq + ((x - xmin) / (xmax - xmin)) * pw;
    const py = (y: number) => topo + (1 - (y - ymin) / (ymax - ymin)) * ph;

    g.strokeStyle = COR_GRADE;
    g.fillStyle = COR_EIXO;
    g.textAlign = 'right';
    g.textBaseline = 'middle';
    const passoY = passoRedondo(ymax - ymin, 4);
    for (let v = 0; v <= ymax + 1e-12; v += passoY) {
      g.beginPath();
      g.moveTo(esq, py(v));
      g.lineTo(esq + pw, py(v));
      g.stroke();
      g.fillText(formatoPadrao(v), esq - 6, py(v));
    }
    const passoX = passoRedondo(xmax - xmin, 5);
    g.textAlign = 'center';
    g.textBaseline = 'top';
    for (let v = Math.ceil(xmin / passoX) * passoX; v <= xmax + 1e-12; v += passoX) {
      g.beginPath();
      g.moveTo(px(v), topo);
      g.lineTo(px(v), topo + ph);
      g.stroke();
      g.fillText(formatoPadrao(v), px(v), topo + ph + 5);
    }
    g.fillText('tempo de volta (s): menor é mais rápido', esq + pw / 2, h - 13);
    g.save();
    g.translate(11, topo + ph / 2);
    g.rotate(-Math.PI / 2);
    g.textBaseline = 'middle';
    g.fillText('erro RMS: menor é mais preciso', 0, 0);
    g.restore();
    g.strokeStyle = COR_EIXO;
    g.strokeRect(esq + 0.5, topo + 0.5, pw, ph);

    // Faixa das voltas incompletas
    const xi = esq + pw + 8;
    g.fillStyle = '#f1f2f4';
    g.fillRect(xi, topo, faixaInc - 8, ph);
    g.fillStyle = COR_EIXO;
    g.textAlign = 'center';
    g.fillText('incomp.', xi + (faixaInc - 8) / 2, topo + ph + 5);
    const ultima = Math.max(1, this.ultimaGeracao);
    const corGer = (gen: number) => misturar([204, 232, 228], [15, 118, 110], gen / ultima);
    let n = 0;
    for (const p of this.pontos) {
      let x: number;
      let y: number;
      if (p.completa) {
        x = px(p.tempo);
        y = py(p.erroRMS);
        g.fillStyle = corGer(p.geracao);
      } else {
        // Espalha horizontalmente para os pontos não se sobreporem.
        x = xi + 6 + ((n++ * 7) % (faixaInc - 20));
        y = topo + (1 - Math.min(1, Math.max(0, p.progresso))) * ph;
        g.fillStyle = '#b8bec6';
      }
      g.beginPath();
      g.arc(x, y, p.geracao === this.geracaoDestaque ? 4 : 3, 0, 2 * Math.PI);
      g.fill();
      if (p.geracao === this.geracaoDestaque) {
        g.strokeStyle = '#1f2937';
        g.lineWidth = 1;
        g.stroke();
      }
      this.posicoes.push({ p, x, y });
    }
    // Fronteira de Pareto
    if (this.fronteira.length > 0) {
      g.strokeStyle = '#d97706';
      g.lineWidth = 2;
      g.beginPath();
      this.fronteira.forEach((p, i) => (i === 0 ? g.moveTo(px(p.tempo), py(p.erroRMS)) : g.lineTo(px(p.tempo), py(p.erroRMS))));
      g.stroke();
      g.fillStyle = '#d97706';
      for (const p of this.fronteira) {
        g.beginPath();
        g.arc(px(p.tempo), py(p.erroRMS), 3.5, 0, 2 * Math.PI);
        g.fill();
      }
    }
    const anel = (p: PontoPareto | null, cor: string, r: number) => {
      if (!p || !p.completa) return;
      g.strokeStyle = cor;
      g.lineWidth = 2.5;
      g.beginPath();
      g.arc(px(p.tempo), py(p.erroRMS), r, 0, 2 * Math.PI);
      g.stroke();
    };
    anel(this.melhor, '#c0262d', 8);
    anel(this.selecionado, '#2563eb', 11);
  }
}
