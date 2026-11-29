import { describe, expect, it } from 'vitest';
import { condicaoRouth, estavel, ganhoCriticoLinear, primeiraColunaRouth } from '../src/nucleo/linear';
import { copiarControle, copiarRobo } from '../src/nucleo/parametros';
import { Simulacao } from '../src/nucleo/simulacao';
import { maximoNaJanela, retaDeTeste } from './auxiliares';

/** Ensaio só P na reta, sem ruído e sem saturação. */
function ensaioP(L: number, kp: number, periodo: number, atraso: number) {
  const sim = new Simulacao(
    retaDeTeste(),
    copiarRobo({ distanciaSensores: L, ruidoSensor: 0 }),
    copiarControle({ kp, ki: 0, kd: 0, periodo, atraso, saturacaoAtiva: false }),
    { reposicionarAoSair: false },
  );
  const t: number[] = [];
  const e: number[] = [];
  sim.aoAmostrar = (s) => {
    t.push(s.telemetria.t);
    e.push(s.telemetria.e);
  };
  sim.executarAteFim(2.5);
  return { inicio: maximoNaJanela(t, e, 0.1, 0.5), fim: maximoNaJanela(t, e, 2, 2.5), saidas: sim.saidasTotais };
}

describe('Teste 3: linearização e critério de Routh', () => {
  it('Routh: primeira coluna positiva se e somente se L > tau_m v', () => {
    for (const [L, tau] of [[0.1, 0.05], [0.04, 0.05], [0.2, 0.15], [0.1, 0.15]]) {
      const col = primeiraColunaRouth(L, tau, 1, 100);
      expect(col.every((c) => c > 0)).toBe(condicaoRouth(L, tau, 1));
    }
  });

  it('modelo linear amostrado com T = 0,1 ms e d = 0: estável para ganhos muito altos quando L > tau_m v', () => {
    const p = { L: 0.1, tau: 0.05, v: 1, T: 0.0001, d: 0 };
    for (const K of [100, 1000, 10000, 50000]) expect(estavel(p, K)).toBe(true);
  });

  it('modelo linear: instável para qualquer ganho quando L < tau_m v', () => {
    const p = { L: 0.1, tau: 0.15, v: 1, T: 0.0001, d: 0 };
    for (const K of [0.1, 1, 10, 100, 1000]) expect(estavel(p, K)).toBe(false);
    expect(ganhoCriticoLinear(p)).toBeNull();
  });

  it('modelo linear com T = 5 ms: ganho crítico finito para d = 0, 1 e 2, decrescente com d', () => {
    const k = [0, 1, 2].map((d) => ganhoCriticoLinear({ L: 0.1, tau: 0.05, v: 1, T: 0.005, d }) as number);
    for (const v of k) expect(Number.isFinite(v)).toBe(true);
    expect(k[0]).toBeGreaterThan(k[1]);
    expect(k[1]).toBeGreaterThan(k[2]);
  });

  it('simulador completo, T = 0,1 ms, d = 0, L > tau_m v: controle P estável com ganhos muito altos', () => {
    for (const kp of [5, 20, 50]) {
      const r = ensaioP(0.1, kp, 0.0001, 0);
      expect(r.saidas).toBe(0);
      expect(r.fim).toBeLessThan(0.01);
    }
  });

  it('simulador completo, L < tau_m v: a resposta diverge', () => {
    for (const kp of [0.2, 0.5, 2]) {
      const r = ensaioP(0.04, kp, 0.0001, 0);
      expect(r.saidas > 0 || r.fim > r.inicio).toBe(true);
    }
  });
});
