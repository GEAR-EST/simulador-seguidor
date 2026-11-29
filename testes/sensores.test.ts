import { describe, expect, it } from 'vitest';
import { Aleatorio } from '../src/nucleo/aleatorio';
import { copiarRobo, NUM_SENSORES } from '../src/nucleo/parametros';
import { calcularErro, coberturaSensor, lerSensores } from '../src/nucleo/sensores';
import { retaDeTeste } from './auxiliares';

describe('Teste 5: erro normalizado dos sensores', () => {
  const pista = retaDeTeste(0);
  const robo = copiarRobo();
  const p0 = pista.poseEm(1);

  it('a cobertura vai de 1 sobre a linha a 0 longe dela', () => {
    expect(coberturaSensor(0, 0.004, 0.003)).toBeGreaterThan(0.99);
    expect(coberturaSensor(0.03, 0.004, 0.003)).toBe(0);
    expect(coberturaSensor(0.0095, 0.004, 0.003)).toBeGreaterThan(0.3);
    expect(coberturaSensor(0.0095, 0.004, 0.003)).toBeLessThan(0.7);
  });

  it('o erro fica em [-1, 1] para qualquer deslocamento e ruído', () => {
    const rng = new Aleatorio(3);
    const leituras = new Float64Array(NUM_SENSORES);
    const estado = { ultimoLado: 1 };
    for (let k = 0; k <= 400; k++) {
      const desloc = -0.1 + k * 0.0005;
      const pose = { x: p0.x, y: p0.y + desloc, theta: (k % 7) * 0.05 - 0.15 };
      lerSensores(pista, pose, { ...robo, ruidoSensor: 0.05 }, rng, leituras);
      const { erro } = calcularErro(leituras, robo.limiarLinha, estado);
      expect(erro).toBeGreaterThanOrEqual(-1);
      expect(erro).toBeLessThanOrEqual(1);
    }
  });

  it('o erro é zero com a linha no centro e positivo com a linha à esquerda', () => {
    const leituras = new Float64Array(NUM_SENSORES);
    const estado = { ultimoLado: 1 };
    lerSensores(pista, { ...p0 }, robo, null, leituras);
    expect(calcularErro(leituras, robo.limiarLinha, estado).erro).toBeCloseTo(0, 6);
    // Robô deslocado para a direita (y negativo): a linha fica à esquerda da barra.
    lerSensores(pista, { x: p0.x, y: p0.y - 0.015, theta: 0 }, robo, null, leituras);
    expect(calcularErro(leituras, robo.limiarLinha, estado).erro).toBeGreaterThan(0.3);
  });

  it('mantém o sinal do último lado visto quando a linha é perdida', () => {
    const leituras = new Float64Array(NUM_SENSORES);
    const estado = { ultimoLado: 1 };
    // Linha vista à direita (robô deslocado para a esquerda), depois perdida.
    lerSensores(pista, { x: p0.x, y: p0.y + 0.025, theta: 0 }, robo, null, leituras);
    const visto = calcularErro(leituras, robo.limiarLinha, estado);
    expect(visto.perdida).toBe(false);
    expect(visto.erro).toBeLessThan(0);
    lerSensores(pista, { x: p0.x, y: p0.y + 0.2, theta: 0 }, robo, null, leituras);
    const perdido = calcularErro(leituras, robo.limiarLinha, estado);
    expect(perdido.perdida).toBe(true);
    expect(perdido.erro).toBe(-1);

    // E o contrário: linha vista à esquerda, depois perdida.
    lerSensores(pista, { x: p0.x, y: p0.y - 0.025, theta: 0 }, robo, null, leituras);
    expect(calcularErro(leituras, robo.limiarLinha, estado).erro).toBeGreaterThan(0);
    lerSensores(pista, { x: p0.x, y: p0.y - 0.2, theta: 0 }, robo, null, leituras);
    expect(calcularErro(leituras, robo.limiarLinha, estado).erro).toBe(1);
  });

  it('o erro cresce de forma aproximadamente linear com o desvio na região central', () => {
    const leituras = new Float64Array(NUM_SENSORES);
    const estado = { ultimoLado: 1 };
    const W = 3.5 * robo.espacamentoSensores;
    for (const y of [0.005, 0.01, 0.015, 0.02]) {
      lerSensores(pista, { x: p0.x, y: p0.y - y, theta: 0 }, robo, null, leituras);
      const e = calcularErro(leituras, robo.limiarLinha, estado).erro;
      expect(Math.abs(e - y / W)).toBeLessThan(0.08);
    }
  });
});
