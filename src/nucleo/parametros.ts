/**
 * Parâmetros do robô e do controlador, com valores padrão.
 * Unidades do SI: metros, segundos, metros por segundo.
 */

export const LARGURA_LINHA = 0.019;
export const NUM_SENSORES = 8;
/** Valor máximo de leitura de um sensor já calibrado (como na biblioteca QTR). */
export const LEITURA_MAXIMA = 1000;

export interface ParametrosRobo {
  /** Distância entre as rodas motrizes, b (m). */
  distanciaRodas: number;
  /** Diâmetro da roda (m). Só afeta o visual e a conversão para rotação. */
  diametroRoda: number;
  /** Distância da barra de sensores ao eixo das rodas, L (m). */
  distanciaSensores: number;
  /** Espaçamento entre sensores vizinhos (m). */
  espacamentoSensores: number;
  /** Lado da área quadrada lida por cada sensor (m). */
  areaSensor: number;
  /** Suavização da borda da linha vista pelo sensor: desvio de uma gaussiana (m). */
  suavizacaoSensor: number;
  /** Constante de tempo dos motores, tau_m (s). */
  tauMotor: number;
  /** Desvio padrão do ruído, como fração da leitura máxima. */
  ruidoSensor: number;
  /** Abaixo deste valor (0 a 1000) em todos os sensores, a linha é considerada perdida. */
  limiarLinha: number;
}

export interface ParametrosControle {
  kp: number;
  ki: number;
  kd: number;
  /** Período de amostragem do controlador, T (s). */
  periodo: number;
  /** Atraso de leitura em amostras, d. */
  atraso: number;
  /** Velocidade base das rodas (m/s). */
  velocidadeBase: number;
  saturacaoAtiva: boolean;
  /** Velocidade máxima de roda quando a saturação está ativa (m/s). */
  velocidadeMaxima: number;
  zonaMortaAtiva: boolean;
  /** Abaixo deste módulo o motor não gira, como o PWM mínimo de motores reais (m/s). */
  velocidadeMinima: number;
}

export const PADRAO_ROBO: Readonly<ParametrosRobo> = Object.freeze({
  distanciaRodas: 0.16,
  diametroRoda: 0.032,
  distanciaSensores: 0.15,
  espacamentoSensores: 0.009525,
  areaSensor: 0.004,
  suavizacaoSensor: 0.003,
  tauMotor: 0.05,
  ruidoSensor: 0.01,
  limiarLinha: 200,
});

/**
 * Ganhos padrão: só o termo P, fraco de propósito. É a linha de base que o
 * estudante deve superar sintonizando o PID. Não é resultado de nenhum experimento.
 */
export const PADRAO_CONTROLE: Readonly<ParametrosControle> = Object.freeze({
  kp: 0.5,
  ki: 0,
  kd: 0,
  periodo: 0.005,
  atraso: 1,
  velocidadeBase: 1.0,
  saturacaoAtiva: true,
  velocidadeMaxima: 8.0,
  zonaMortaAtiva: false,
  velocidadeMinima: 0.15,
});

/** Faixas válidas dos parâmetros, usadas pela interface e pela validação. */
export const LIMITES = {
  distanciaSensores: [0.04, 0.25],
  periodo: [0.001, 0.02],
  atraso: [0, 5],
  velocidadeBase: [0.2, 8.0],
} as const;

/** Meia largura útil da barra: distância do centro ao sensor mais externo (m). */
export function meiaLarguraBarra(robo: ParametrosRobo): number {
  return ((NUM_SENSORES - 1) / 2) * robo.espacamentoSensores;
}

/**
 * Converte Kp (m/s por unidade de erro normalizado) no ganho K do modelo
 * linearizado (rad/s por metro de desvio), K = 2 Kp / (b W).
 */
export function ganhoLinearDeKp(kp: number, robo: ParametrosRobo): number {
  return (2 * kp) / (robo.distanciaRodas * meiaLarguraBarra(robo));
}

export function kpDeGanhoLinear(k: number, robo: ParametrosRobo): number {
  return (k * robo.distanciaRodas * meiaLarguraBarra(robo)) / 2;
}

export function copiarRobo(r: Partial<ParametrosRobo> = {}): ParametrosRobo {
  return { ...PADRAO_ROBO, ...r };
}

export function copiarControle(c: Partial<ParametrosControle> = {}): ParametrosControle {
  return { ...PADRAO_CONTROLE, ...c };
}
