/**
 * Barra de 8 sensores analógicos de refletância.
 * Cada sensor mede a fração da sua área quadrada coberta pela linha. O valor
 * representa o contraste com a linha, por isso independe do tema da pista.
 */
import type { Aleatorio } from './aleatorio';
import { LARGURA_LINHA, LEITURA_MAXIMA, NUM_SENSORES, type ParametrosRobo } from './parametros';
import type { Pista, Pose } from './pista';

/** Abaixo deste valor a leitura é ignorada na média ponderada, como na biblioteca QTR. */
const LIMIAR_RUIDO_MEDIA = 50;
const POSICAO_CENTRO = ((NUM_SENSORES - 1) * 1000) / 2;

/** Posição lateral do sensor i no referencial do robô (positivo à esquerda). O sensor 0 é o da esquerda. */
export function posicaoLateralSensor(i: number, robo: ParametrosRobo): number {
  return ((NUM_SENSORES - 1) / 2 - i) * robo.espacamentoSensores;
}

/** Função erro (aproximação de Abramowitz e Stegun 7.1.26, erro menor que 1,5e-7). */
function erf(x: number): number {
  const sinal = x < 0 ? -1 : 1;
  const a = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * a);
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-a * a);
  return sinal * y;
}

/** Integral da função degrau suavizada por uma gaussiana de desvio s. */
function integralDegrau(z: number, s: number): number {
  const u = z / s;
  return z * 0.5 * (1 + erf(u / Math.SQRT2)) + (s * Math.exp(-0.5 * u * u)) / Math.sqrt(2 * Math.PI);
}

/**
 * Fração da área quadrada do sensor (lado `lado`) coberta pela linha, em função
 * da distância d do centro do sensor à linha central. A borda da linha é
 * suavizada por uma gaussiana de desvio `suavizacao`, que representa o
 * espalhamento óptico do sensor. Com suavização zero, a cobertura é geométrica.
 */
export function coberturaSensor(d: number, lado: number, suavizacao = 0): number {
  const a = lado / 2;
  const w = LARGURA_LINHA / 2;
  d = Math.abs(d);
  if (suavizacao <= 0) {
    const f = (w + a - d) / lado;
    return f <= 0 ? 0 : f >= 1 ? 1 : f;
  }
  if (d > w + a + 5 * suavizacao) return 0;
  const G = (x: number) => integralDegrau(x + w, suavizacao) - integralDegrau(x - w, suavizacao);
  const f = (G(d + a) - G(d - a)) / lado;
  return f <= 0 ? 0 : f >= 1 ? 1 : f;
}

/** Lê os 8 sensores na pose dada e grava os valores (0 a 1000) em saida. */
export function lerSensores(
  pista: Pista,
  pose: Pose,
  robo: ParametrosRobo,
  rng: Aleatorio | null,
  saida: Float64Array,
): void {
  const c = Math.cos(pose.theta);
  const s = Math.sin(pose.theta);
  const L = robo.distanciaSensores;
  for (let i = 0; i < NUM_SENSORES; i++) {
    const ly = posicaoLateralSensor(i, robo);
    const x = pose.x + L * c - ly * s;
    const y = pose.y + L * s + ly * c;
    const d = pista.distanciaLinha(x, y);
    let v = LEITURA_MAXIMA * coberturaSensor(d, robo.areaSensor, robo.suavizacaoSensor);
    if (rng && robo.ruidoSensor > 0) v += LEITURA_MAXIMA * robo.ruidoSensor * rng.gaussiana();
    saida[i] = v < 0 ? 0 : v > LEITURA_MAXIMA ? LEITURA_MAXIMA : v;
  }
}

export interface EstadoLinha {
  /** Último lado em que a linha foi vista: +1 esquerda, -1 direita. */
  ultimoLado: number;
}

/**
 * Converte as leituras no erro normalizado e em [-1, 1], com 0 no centro da barra.
 * O erro é positivo quando a linha está à esquerda do centro da barra, de modo que
 * ganhos positivos façam o robô virar para a linha.
 * Retorna também se a linha está perdida.
 */
export function calcularErro(
  leituras: Float64Array,
  limiar: number,
  estado: EstadoLinha,
): { erro: number; perdida: boolean } {
  let soma = 0;
  let ponderada = 0;
  let vista = false;
  for (let i = 0; i < NUM_SENSORES; i++) {
    const v = leituras[i];
    if (v > limiar) vista = true;
    if (v > LIMIAR_RUIDO_MEDIA) {
      soma += v;
      ponderada += v * i * 1000;
    }
  }
  if (!vista || soma === 0) {
    return { erro: estado.ultimoLado >= 0 ? 1 : -1, perdida: true };
  }
  const posicao = ponderada / soma;
  let erro = (POSICAO_CENTRO - posicao) / POSICAO_CENTRO;
  erro = erro < -1 ? -1 : erro > 1 ? 1 : erro;
  if (erro > 0) estado.ultimoLado = 1;
  else if (erro < 0) estado.ultimoLado = -1;
  return { erro, perdida: false };
}

/** Retângulos (referencial do robô) que formam a carcaça projetada no chão. */
export function retangulosCarcaca(robo: ParametrosRobo): { x0: number; x1: number; y0: number; y1: number }[] {
  const L = robo.distanciaSensores;
  const meiaBarra = meiaLarguraVisualBarra(robo);
  const rets = [
    { x0: -0.05, x1: 0.05, y0: -0.085, y1: 0.085 },
    { x0: L - 0.01, x1: L + 0.012, y0: -meiaBarra, y1: meiaBarra },
  ];
  if (L - 0.01 > 0.05) rets.push({ x0: 0.05, x1: L - 0.01, y0: -0.012, y1: 0.012 });
  return rets;
}

/** Meia largura física da placa da barra de sensores (m). */
export function meiaLarguraVisualBarra(robo: ParametrosRobo): number {
  return ((NUM_SENSORES - 1) / 2) * robo.espacamentoSensores + 0.008;
}

/** Indica se alguma parte da linha está sob a carcaça projetada do robô. */
export function carcacaSobreLinha(pista: Pista, pose: Pose, robo: ParametrosRobo): boolean {
  const rets = retangulosCarcaca(robo);
  const margem = LARGURA_LINHA / 2;
  const c = Math.cos(pose.theta);
  const s = Math.sin(pose.theta);
  const alcance = robo.distanciaSensores + 0.03;
  return pista.algumaAmostraNaRegiao(
    pose.x - alcance,
    pose.y - alcance,
    pose.x + alcance,
    pose.y + alcance,
    (i) => {
      const dx = pista.xs[i] - pose.x;
      const dy = pista.ys[i] - pose.y;
      const lx = dx * c + dy * s;
      const ly = -dx * s + dy * c;
      for (const r of rets) {
        if (lx >= r.x0 - margem && lx <= r.x1 + margem && ly >= r.y0 - margem && ly <= r.y1 + margem) return true;
      }
      return false;
    },
  );
}
