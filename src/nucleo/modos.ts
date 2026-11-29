/**
 * Modos de simulação: robô ideal e robô "real".
 * O modo real deixa o problema de controle mais próximo de um robô de verdade:
 * motor mais lento, sensores mais ruidosos, atraso maior, zona morta e um limite
 * de velocidade de roda mais baixo. Escolher um modo aplica estes valores; no
 * modo avançado da interface eles ainda podem ser ajustados um a um.
 */
import type { ParametrosControle, ParametrosRobo } from './parametros';

export type ModoFisico = 'ideal' | 'real';

export interface DefinicaoModo {
  nome: string;
  descricao: string;
  robo: Pick<ParametrosRobo, 'tauMotor' | 'ruidoSensor'>;
  controle: Pick<ParametrosControle, 'atraso' | 'zonaMortaAtiva' | 'velocidadeMinima' | 'saturacaoAtiva' | 'velocidadeMaxima'>;
}

export const MODOS: Record<ModoFisico, DefinicaoModo> = {
  ideal: {
    nome: 'Ideal',
    descricao: 'Motores rápidos, pouco ruído e muita folga de velocidade: bom para entender o efeito de cada ganho.',
    robo: { tauMotor: 0.05, ruidoSensor: 0.01 },
    controle: { atraso: 1, zonaMortaAtiva: false, velocidadeMinima: 0.15, saturacaoAtiva: true, velocidadeMaxima: 8 },
  },
  real: {
    nome: 'Real',
    descricao: 'Motor mais lento, ruído maior, atraso de 2 amostras, zona morta e rodas limitadas a 4 m/s.',
    robo: { tauMotor: 0.07, ruidoSensor: 0.03 },
    controle: { atraso: 2, zonaMortaAtiva: true, velocidadeMinima: 0.2, saturacaoAtiva: true, velocidadeMaxima: 4 },
  },
};
