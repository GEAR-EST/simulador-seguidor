/**
 * Sintonia manual de referência usada nos experimentos E1 a E3.
 *
 * Valores escolhidos à mão, antes dos experimentos, como faria um estudante na
 * aba Pilotar com a pista média a 1,0 m/s e os parâmetros padrão do robô:
 *  - P: Kp alto o bastante para fazer as curvas fechadas sem perder a linha.
 *  - PD: o mesmo Kp com um Kd pequeno para amortecer a oscilação nas retas.
 *  - PID: o PD acrescido de um Ki pequeno para reduzir o desvio persistente nas curvas longas.
 * São entradas do experimento, não resultados. Qualquer outra escolha pode ser
 * testada alterando este arquivo; os metadados de cada execução registram os valores usados.
 */
import type { Genes } from './genetico';

export const SINTONIA_MANUAL: Record<'P' | 'PD' | 'PID', Genes> = {
  P: { kp: 0.6, ki: 0, kd: 0 },
  PD: { kp: 0.8, ki: 0, kd: 0.02 },
  PID: { kp: 0.8, ki: 1.0, kd: 0.02 },
};
