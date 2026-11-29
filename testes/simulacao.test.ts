import { describe, expect, it } from 'vitest';
import { Aleatorio, mulberry32 } from '../src/nucleo/aleatorio';
import { copiarControle, copiarRobo } from '../src/nucleo/parametros';
import { Pista, type DefinicaoPista } from '../src/nucleo/pista';
import { Simulacao, simularVolta } from '../src/nucleo/simulacao';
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
    expect(resultado.tempo).toBeGreaterThan((0.8 * pista.comprimento) / copiarControle().velocidadeBase);
  });

  it('a volta é concluída com outros períodos de amostragem', () => {
    for (const periodo of [0.002, 0.004]) {
      const { resultado } = simularVolta(pista, copiarRobo(), copiarControle({ periodo }));
      expect(resultado.completa).toBe(true);
    }
  });

  it('ao sair da pista no modo parar, a corrida termina como incompleta', () => {
    const { resultado, sim } = simularVolta(pista, copiarRobo(), copiarControle({ kp: 0, ki: 0, kd: 0 }));
    expect(resultado.completa).toBe(false);
    expect(resultado.motivo).toBe('saida');
    expect(resultado.progresso).toBeGreaterThanOrEqual(0);
    expect(resultado.progresso).toBeLessThan(1);
    expect(sim.estado).toBe('encerrada');
  });

  it('ao sair da pista no modo repetir, o robô recomeça da largada', () => {
    const sim = new Simulacao(pista, copiarRobo(), copiarControle({ kp: 0, ki: 0, kd: 0 }), { aoFimDaVolta: 'repetir' });
    const inicio = { x: sim.x, y: sim.y };
    let saiu = false;
    sim.aoFimDeVolta = (r) => {
      if (r.motivo === 'saida' && !saiu) {
        saiu = true;
        expect(sim.x).toBeCloseTo(inicio.x, 9);
        expect(sim.y).toBeCloseTo(inicio.y, 9);
      }
    };
    sim.executarAteFim(20);
    expect(saiu).toBe(true);
    expect(sim.numeroVolta).toBeGreaterThan(1);
    expect(sim.emAndamento).toBe(true);
  });

  it('andar no sentido contrário encerra a volta', () => {
    // Robô colocado de costas: o controle o mantém na linha, mas andando para trás na pista.
    const sim = new Simulacao(pista, copiarRobo(), copiarControle({ kp: 1, kd: 0.02 }));
    sim.theta += Math.PI;
    sim.executarAteFim(10);
    expect(sim.resultados.at(-1)?.motivo).toBe('contramao');
  });
});
