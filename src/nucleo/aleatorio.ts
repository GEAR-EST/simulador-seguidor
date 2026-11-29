/**
 * Gerador pseudoaleatório com semente (mulberry32).
 * Todo sorteio do simulador passa por aqui, o que garante reprodutibilidade.
 */

export type FuncaoAleatoria = () => number;

/** Gerador mulberry32: retorna números uniformes em [0, 1). */
export function mulberry32(semente: number): FuncaoAleatoria {
  let a = semente >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Combina uma semente base com índices, gerando sementes independentes e reprodutíveis. */
export function derivarSemente(base: number, ...indices: number[]): number {
  let h = (base >>> 0) ^ 0x9e3779b9;
  for (const i of indices) {
    h = Math.imul(h ^ (i >>> 0), 0x85ebca6b);
    h ^= h >>> 13;
    h = Math.imul(h, 0xc2b2ae35);
    h ^= h >>> 16;
  }
  return h >>> 0;
}

export class Aleatorio {
  private readonly gerar: FuncaoAleatoria;
  private reserva: number | null = null;

  constructor(semente: number) {
    this.gerar = mulberry32(semente);
  }

  /** Uniforme em [0, 1). */
  uniforme(): number {
    return this.gerar();
  }

  /** Uniforme em [a, b). */
  entre(a: number, b: number): number {
    return a + (b - a) * this.gerar();
  }

  /** Inteiro uniforme em [0, n). */
  inteiro(n: number): number {
    return Math.floor(this.gerar() * n);
  }

  /** Normal padrão pelo método de Box-Muller. */
  gaussiana(): number {
    if (this.reserva !== null) {
      const r = this.reserva;
      this.reserva = null;
      return r;
    }
    let u = 0;
    while (u <= Number.EPSILON) u = this.gerar();
    const v = this.gerar();
    const raio = Math.sqrt(-2 * Math.log(u));
    this.reserva = raio * Math.sin(2 * Math.PI * v);
    return raio * Math.cos(2 * Math.PI * v);
  }
}
