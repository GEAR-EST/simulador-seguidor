import { describe, expect, it } from 'vitest';
import { Aleatorio, mulberry32 } from '../src/nucleo/aleatorio';
import { copiarControle, copiarRobo } from '../src/nucleo/parametros';
import { Pista, type DefinicaoPista } from '../src/nucleo/pista';
import { simularVolta } from '../src/nucleo/simulacao';
import facil from '../src/pistas/facil.json';

const pista = new Pista(facil as DefinicaoPista);

describe('Simulação básica e reprodutibilidade', () => {
  it('o gerador com semente repete a sequência', () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    for (let i = 0; i < 100; i++) expect(a()).toBe(b());
    const g = new Aleatorio(5);
    const h = new Aleatorio(5);
    for (let i = 0; i < 50; i++) expect(g.gaussiana()).toBe(h.gaussiana());
  });

  it('a mesma semente gera a mesma volta, bit a bit', () => {
    const r1 = simularVolta(pista, copiarRobo(), copiarControle(), { semente: 9, registrarSerie: true });
    const r2 = simularVolta(pista, copiarRobo(), copiarControle(), { semente: 9, registrarSerie: true });
    expect(r1.resultado).toEqual(r2.resultado);
    expect(r1.sim.serie).toEqual(r2.sim.serie);
  });

  it('sementes diferentes mudam o ruído e o resultado', () => {
    const r1 = simularVolta(pista, copiarRobo(), copiarControle(), { semente: 1 });
    const r2 = simularVolta(pista, copiarRobo(), copiarControle(), { semente: 2 });
    expect(r1.resultado.erroRMS).not.toBe(r2.resultado.erroRMS);
  });

  it('com os ganhos padrão o robô completa a pista fácil sem sair', () => {
    const { resultado } = simularVolta(pista, copiarRobo(), copiarControle());
    expect(resultado.completa).toBe(true);
    expect(resultado.saidas).toBe(0);
    expect(resultado.tempo).toBeGreaterThan(0.8 * pista.comprimento);
  });

  it('a volta é concluída com outros períodos de amostragem', () => {
    for (const periodo of [0.002, 0.004]) {
      const { resultado } = simularVolta(pista, copiarRobo(), copiarControle({ periodo }));
      expect(resultado.completa).toBe(true);
    }
  });
});
