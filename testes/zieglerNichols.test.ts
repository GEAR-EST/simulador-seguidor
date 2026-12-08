import { describe, expect, it } from 'vitest';
import { copiarControle, copiarRobo } from '../src/nucleo/parametros';
import { Pista, type DefinicaoPista } from '../src/nucleo/pista';
import { analisarOscilacao, buscarGanhoCritico, executarEnsaio, tabelaZN } from '../src/nucleo/zieglerNichols';
import sintonia from '../src/pistas/sintonia.json';

const pista = new Pista(sintonia as DefinicaoPista);

describe('Teste 4: ganho crítico finito com T = 5 ms e d = 1', () => {
  const r = buscarGanhoCritico(pista, copiarRobo(), copiarControle({ periodo: 0.005, atraso: 1 }));

  it('o modo automático encontra Ku e Pu finitos', () => {
    expect(r.encontrado).toBe(true);
    expect(Number.isFinite(r.ku)).toBe(true);
    expect(r.ku).toBeGreaterThan(0);
    expect(Number.isFinite(r.pu)).toBe(true);
    expect(r.pu).toBeGreaterThan(0);
  });

  it('abaixo de Ku a oscilação amortece e acima dela não amortece', () => {
    const abaixo = executarEnsaio(pista, copiarRobo(), copiarControle(), 0.7 * r.ku, 7);
    const acima = executarEnsaio(pista, copiarRobo(), copiarControle(), 1.3 * r.ku, 7);
    expect(abaixo.classificacao).toBe('amortece');
    expect(['sustentada', 'cresce']).toContain(acima.classificacao);
  });

  it('o ganho crítico diminui com o atraso d', () => {
    const ku0 = buscarGanhoCritico(pista, copiarRobo(), copiarControle({ atraso: 0 })).ku;
    const ku2 = buscarGanhoCritico(pista, copiarRobo(), copiarControle({ atraso: 2 })).ku;
    expect(ku0).toBeGreaterThan(r.ku);
    expect(r.ku).toBeGreaterThan(ku2);
  });

  it('sem ganho crítico quando L < tau_m v', () => {
    const s = buscarGanhoCritico(pista, copiarRobo({ distanciaSensores: 0.04 }), copiarControle());
    expect(s.encontrado).toBe(false);
  });

  it('a busca é reprodutível', () => {
    const r2 = buscarGanhoCritico(pista, copiarRobo(), copiarControle({ periodo: 0.005, atraso: 1 }));
    expect(r2.ku).toBe(r.ku);
    expect(r2.pu).toBe(r.pu);
  });
});

describe('Análise de oscilação e tabela', () => {
  it('mede período e razão de uma senoide amortecida conhecida', () => {
    const t: number[] = [];
    const e: number[] = [];
    const P = 0.2;
    const razao = 0.8;
    for (let k = 0; k < 3000; k++) {
      const tk = k * 0.001;
      t.push(tk);
      e.push(0.5 * razao ** (tk / P) * Math.sin((2 * Math.PI * tk) / P));
    }
    const a = analisarOscilacao(t, e, { inicio: 0 });
    expect(a.periodo).toBeCloseTo(P, 3);
    expect(a.razao).toBeCloseTo(razao, 2);
    expect(a.classificacao).toBe('amortece');
  });

  it('tabela do segundo método', () => {
    const [p, pi, pid] = tabelaZN(2, 0.4);
    expect(p.kp).toBeCloseTo(1);
    expect(pi.kp).toBeCloseTo(0.9);
    expect(pi.ki).toBeCloseTo(0.9 / (0.4 / 1.2));
    expect(pid.kp).toBeCloseTo(1.2);
    expect(pid.ki).toBeCloseTo(1.2 / 0.2);
    expect(pid.kd).toBeCloseTo(1.2 * 0.05);
  });
});

describe('Busca do ganho crítico em alta velocidade', () => {
  it('termina em poucos ensaios e concorda com o modelo linear', () => {
    // Robô ideal: tau_m v = 0,15 m a 3 m/s, igual a L; com amostragem e atraso não há Ku.
    for (const v of [3, 4]) {
      const r = buscarGanhoCritico(pista, copiarRobo(), copiarControle({ velocidadeBase: v }));
      expect(r.encontrado).toBe(false);
      expect(r.tentativas.length).toBeLessThan(15);
      expect(r.tentativas.every((t) => t.kp > 0)).toBe(true);
    }
    const ok = buscarGanhoCritico(pista, copiarRobo(), copiarControle({ velocidadeBase: 2 }));
    expect(ok.encontrado).toBe(true);
    expect(ok.tentativas.every((t) => t.kp > 0)).toBe(true);
  });
});
