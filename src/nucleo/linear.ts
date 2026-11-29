/**
 * Modelo linearizado para pequenos desvios, usado na verificação do modelo (E4).
 *
 * Estado contínuo x = [y, theta, omega]:
 *   dy/dt = v theta,  dtheta/dt = omega,  domega/dt = (omega_cmd - omega) / tau_m
 * Controle proporcional amostrado com retentor de ordem zero e atraso de d amostras:
 *   omega_cmd[k] = -K (y + L theta)[k - d]
 * Em tempo contínuo e sem atraso, a equação característica é
 *   tau_m s^3 + s^2 + K L s + K v = 0,
 * estável para todo K > 0 se e somente se L > tau_m v (critério de Routh).
 */

export interface ParametrosLineares {
  /** Distância dos sensores ao eixo (m). */
  L: number;
  /** Constante de tempo do motor (s). */
  tau: number;
  /** Velocidade (m/s). */
  v: number;
  /** Período de amostragem (s). */
  T: number;
  /** Atraso em amostras. */
  d: number;
}

type Matriz = number[][];

function multiplicar(a: Matriz, b: Matriz): Matriz {
  const n = a.length;
  const m = b[0].length;
  const r: Matriz = Array.from({ length: n }, () => new Array(m).fill(0));
  for (let i = 0; i < n; i++) for (let k = 0; k < b.length; k++) for (let j = 0; j < m; j++) r[i][j] += a[i][k] * b[k][j];
  return r;
}

function identidade(n: number): Matriz {
  return Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));
}

/** Exponencial de matriz por escalonamento e quadratura com série de Taylor. */
export function exponencialMatriz(a: Matriz): Matriz {
  const n = a.length;
  let norma = 0;
  for (const linha of a) norma = Math.max(norma, linha.reduce((s, v) => s + Math.abs(v), 0));
  const q = Math.max(0, Math.ceil(Math.log2(norma + 1e-300)) + 1);
  const escala = 1 / 2 ** q;
  const as = a.map((l) => l.map((v) => v * escala));
  let termo = identidade(n);
  let soma = identidade(n);
  for (let k = 1; k <= 20; k++) {
    termo = multiplicar(termo, as).map((l) => l.map((v) => v / k));
    soma = soma.map((l, i) => l.map((v, j) => v + termo[i][j]));
  }
  for (let k = 0; k < q; k++) soma = multiplicar(soma, soma);
  return soma;
}

/** Discretização exata com retentor de ordem zero: retorna Phi (3x3) e Gamma (3x1). */
export function discretizar(p: ParametrosLineares): { phi: Matriz; gama: number[] } {
  // Matriz aumentada [[A, B], [0, 0]] de ordem 4.
  const m: Matriz = [
    [0, p.v, 0, 0],
    [0, 0, 1, 0],
    [0, 0, -1 / p.tau, 1 / p.tau],
    [0, 0, 0, 0],
  ].map((l) => l.map((v) => v * p.T));
  const e = exponencialMatriz(m);
  return {
    phi: [0, 1, 2].map((i) => [e[i][0], e[i][1], e[i][2]]),
    gama: [e[0][3], e[1][3], e[2][3]],
  };
}

/** Matriz de malha fechada do sistema amostrado com atraso, para o ganho K. */
export function matrizMalhaFechada(p: ParametrosLineares, K: number): Matriz {
  const { phi, gama } = discretizar(p);
  const d = Math.max(0, Math.round(p.d));
  const c = [1, p.L, 0];
  if (d === 0) {
    return phi.map((l, i) => l.map((v, j) => v - gama[i] * K * c[j]));
  }
  // Estado aumentado: [x (3), u[k-d], ..., u[k-1]] com u[k] = -K c x[k].
  const n = 3 + d;
  const a: Matriz = Array.from({ length: n }, () => new Array(n).fill(0));
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) a[i][j] = phi[i][j];
    a[i][3] = gama[i];
  }
  for (let k = 3; k < n - 1; k++) a[k][k + 1] = 1;
  for (let j = 0; j < 3; j++) a[n - 1][j] = -K * c[j];
  return a;
}

/** Polinômio característico pelo método de Faddeev-LeVerrier: coeficientes do maior para o menor grau. */
export function polinomioCaracteristico(a: Matriz): number[] {
  const n = a.length;
  const coef = [1];
  let mk = identidade(n).map((l) => l.map(() => 0));
  let c = 1;
  for (let k = 1; k <= n; k++) {
    const am = multiplicar(a, mk);
    mk = am.map((l, i) => l.map((v, j) => v + (i === j ? c : 0)));
    const amk = multiplicar(a, mk);
    let traco = 0;
    for (let i = 0; i < n; i++) traco += amk[i][i];
    c = -traco / k;
    coef.push(c);
  }
  return coef;
}

/**
 * Teste de estabilidade de Schur-Cohn (Jury): verdadeiro se todas as raízes do
 * polinômio estão estritamente dentro do círculo unitário.
 */
export function estavelDiscreto(coefMaiorParaMenor: number[]): boolean {
  let p = coefMaiorParaMenor.slice().reverse(); // p[i] multiplica z^i
  while (p.length > 1) {
    const n = p.length - 1;
    const an = p[n];
    const a0 = p[0];
    if (!(Math.abs(a0) < Math.abs(an))) return false;
    const q: number[] = [];
    for (let i = 0; i < n; i++) q.push(an * p[i + 1] - a0 * p[n - 1 - i]);
    p = q;
  }
  return true;
}

export function estavel(p: ParametrosLineares, K: number): boolean {
  return estavelDiscreto(polinomioCaracteristico(matrizMalhaFechada(p, K)));
}

/** Condição de Routh para o modelo contínuo com controle proporcional. */
export function condicaoRouth(L: number, tau: number, v: number): boolean {
  return L > tau * v;
}

/** Primeira coluna da tabela de Routh de tau s^3 + s^2 + K L s + K v. */
export function primeiraColunaRouth(L: number, tau: number, v: number, K: number): number[] {
  return [tau, 1, K * L - tau * K * v, K * v];
}

/**
 * Ganho crítico do modelo linearizado amostrado, por bissecção.
 * Retorna null quando nenhum ganho positivo estabiliza a malha, e Infinity
 * quando a malha é estável até o maior ganho testado.
 */
export function ganhoCriticoLinear(p: ParametrosLineares, kMaximo = 1e6): number | null {
  // Procura um ganho estável pequeno.
  let lo = 0;
  for (const k of [0.01, 0.1, 1, 10]) {
    if (estavel(p, k)) {
      lo = k;
      break;
    }
  }
  if (lo === 0) return null;
  let hi = lo * 2;
  while (estavel(p, hi)) {
    lo = hi;
    hi *= 2;
    if (hi > kMaximo) return Infinity;
  }
  for (let it = 0; it < 60; it++) {
    const mid = (lo + hi) / 2;
    if (estavel(p, mid)) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}
