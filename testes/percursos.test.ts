import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { copiarControle, copiarRobo } from '../src/nucleo/parametros';
import { Pista, type DefinicaoPista } from '../src/nucleo/pista';
import { simularVolta } from '../src/nucleo/simulacao';

const ids = ['facil', 'facil_b', 'media', 'media_b', 'dificil', 'dificil_b', 'extrema', 'extrema_b'];

describe('Os ganhos padrão completam todas as pistas no modo ideal', () => {
  for (const id of ids) {
    it(`pista ${id}`, () => {
      const def = JSON.parse(readFileSync(new URL(`../src/pistas/${id}.json`, import.meta.url), 'utf-8')) as DefinicaoPista;
      const { resultado } = simularVolta(new Pista(def), copiarRobo(), copiarControle());
      expect(resultado.completa).toBe(true);
      expect(resultado.valida).toBe(true);
    });
  }
});
