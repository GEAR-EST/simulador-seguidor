import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { copiarControle, copiarRobo } from '../src/nucleo/parametros';
import { Pista, type DefinicaoPista } from '../src/nucleo/pista';
import { simularVolta } from '../src/nucleo/simulacao';

const carregar = (id: string) => new Pista(JSON.parse(readFileSync(new URL(`../src/pistas/${id}.json`, import.meta.url), 'utf-8')) as DefinicaoPista);
const ids = ['facil', 'facil_b', 'media', 'media_b', 'dificil', 'dificil_b', 'extrema', 'extrema_b'];

describe('Linha de base (ganhos padrão, só P fraco)', () => {
  it('completa as pistas fáceis', () => {
    for (const id of ['facil', 'facil_b']) expect(simularVolta(carregar(id), copiarRobo(), copiarControle()).resultado.completa).toBe(true);
  });

  it('não completa as pistas médias: há o que melhorar sintonizando', () => {
    for (const id of ['media', 'media_b']) expect(simularVolta(carregar(id), copiarRobo(), copiarControle()).resultado.completa).toBe(false);
  });
});

describe('Um PD bem ajustado completa todas as pistas no modo ideal', () => {
  for (const id of ids) {
    it(`pista ${id}`, () => {
      const { resultado } = simularVolta(carregar(id), copiarRobo(), copiarControle({ kp: 1, ki: 0, kd: 0.03, velocidadeBase: 1.5 }));
      expect(resultado.completa).toBe(true);
    });
  }
});
