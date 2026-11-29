import { describe, expect, it } from 'vitest';
import type { DefinicaoPista } from '../src/nucleo/pista';
import { validarPista } from '../src/nucleo/validador';
import dificil from '../src/pistas/dificil.json';
import facil from '../src/pistas/facil.json';
import media from '../src/pistas/media.json';
import sintonia from '../src/pistas/sintonia.json';

const pistas = { facil, media, dificil, sintonia } as Record<string, DefinicaoPista>;

describe('Teste 1: as pistas passam no validador de regras', () => {
  for (const [id, def] of Object.entries(pistas)) {
    it(`pista ${id}`, () => {
      const r = validarPista(def);
      expect(r.violacoes).toEqual([]);
      expect(r.valida).toBe(true);
    });
  }

  it('as pistas de prova são circuitos fechados com os tamanhos pedidos', () => {
    const rf = validarPista(pistas.facil);
    const rm = validarPista(pistas.media);
    const rd = validarPista(pistas.dificil);
    expect(rf.comprimento).toBeGreaterThan(6);
    expect(rf.comprimento).toBeLessThan(10);
    expect(rf.cruzamentos).toHaveLength(0);
    expect(rm.comprimento).toBeGreaterThan(17);
    expect(rm.comprimento).toBeLessThan(25);
    expect(rm.cruzamentos).toHaveLength(1);
    expect(rd.comprimento).toBeGreaterThanOrEqual(50);
    expect(rd.comprimento).toBeLessThanOrEqual(60);
    expect(rd.cruzamentos.length).toBeGreaterThanOrEqual(1);
    expect(rd.cruzamentos.length).toBeLessThanOrEqual(2);
    for (const def of [pistas.facil, pistas.media, pistas.dificil]) expect(def.fechada).toBe(true);
  });

  it('a pista de sintonia é uma reta com o robô deslocado', () => {
    expect(pistas.sintonia.segmentos).toHaveLength(1);
    expect(pistas.sintonia.segmentos[0].tipo).toBe('reta');
    expect(pistas.sintonia.deslocamentoInicial).toBeGreaterThan(0);
  });
});

describe('O validador acusa violações', () => {
  const base: DefinicaoPista = {
    id: 't', nome: 't', descricao: '', fechada: true, inicio: { x: 1, y: 0.5, angulo: 0 },
    segmentos: [
      { tipo: 'reta', comprimento: 1 }, { tipo: 'arco', raio: 0.3, angulo: 180 },
      { tipo: 'reta', comprimento: 1 }, { tipo: 'arco', raio: 0.3, angulo: 180 },
    ],
    largada: 0.3, placa: { xmin: 0, ymin: 0, xmax: 3, ymax: 1.6 },
  };

  it('um oval correto passa', () => {
    expect(validarPista(base).violacoes).toEqual([]);
  });

  it('raio abaixo de 100 mm', () => {
    const def = structuredClone(base);
    def.segmentos[1] = { tipo: 'arco', raio: 0.08, angulo: 180 };
    def.segmentos[3] = { tipo: 'arco', raio: 0.08, angulo: 180 };
    const r = validarPista(def);
    expect(r.violacoes.some((v) => v.includes('raio'))).toBe(true);
    expect(r.violacoes.some((v) => v.includes('200 mm'))).toBe(true);
  });

  it('circuito aberto', () => {
    const def = structuredClone(base);
    def.segmentos[2] = { tipo: 'reta', comprimento: 0.8 };
    expect(validarPista(def).violacoes.some((v) => v.includes('não fecha'))).toBe(true);
  });

  it('largada fora de reta e linha perto da borda', () => {
    const def = structuredClone(base);
    def.largada = 1.2;
    def.placa = { xmin: 0.9, ymin: 0, xmax: 3, ymax: 1.6 };
    const r = validarPista(def);
    expect(r.violacoes.some((v) => v.includes('largada'))).toBe(true);
    expect(r.violacoes.some((v) => v.includes('borda'))).toBe(true);
  });

  it('comprimento acima de 60 m', () => {
    const def = structuredClone(base);
    def.segmentos[0] = { tipo: 'reta', comprimento: 30 };
    def.segmentos[2] = { tipo: 'reta', comprimento: 30 };
    def.placa.xmax = 32;
    expect(validarPista(def).violacoes.some((v) => v.includes('60 m'))).toBe(true);
  });

  it('cruzamento fora de 90 graus', () => {
    // Laço que cruza a reta inicial a cerca de 60 graus.
    const def: DefinicaoPista = {
      id: 'x', nome: 'x', descricao: '', fechada: false, inicio: { x: 0.5, y: 1.5, angulo: 0 },
      segmentos: [{ tipo: 'reta', comprimento: 1.5 }, { tipo: 'arco', raio: 0.3, angulo: 240 }, { tipo: 'reta', comprimento: 1.2 }],
      largada: 0.3, placa: { xmin: 0, ymin: 0, xmax: 3, ymax: 3 },
    };
    expect(validarPista(def).violacoes.some((v) => v.includes('ângulo'))).toBe(true);
  });
});
