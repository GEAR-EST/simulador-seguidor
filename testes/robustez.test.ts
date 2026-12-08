import { describe, expect, it } from 'vitest';
import { AlgoritmoGenetico, CONFIG_AG_PADRAO, avaliar, testarRobustez } from '../src/nucleo/genetico';
import { MODOS } from '../src/nucleo/modos';
import { PADRAO_CONTROLE, PADRAO_ROBO, copiarControle, copiarRobo } from '../src/nucleo/parametros';
import { Pista, type DefinicaoPista } from '../src/nucleo/pista';
import facil from '../src/pistas/facil.json';
import mediaB from '../src/pistas/media_b.json';

const pista = new Pista(facil as DefinicaoPista);
const ganhos = { kp: 0.8, ki: 0.2, kd: 0.01 };

describe('Avaliação robusta do AG (várias sementes de ruído)', () => {
  it('usa o número de sorteios configurado e guarda o pior', () => {
    const a = avaliar({ ...CONFIG_AG_PADRAO, sementesAvaliacao: 3 }, pista, copiarRobo(), copiarControle(), ganhos);
    expect(a.sementesAvaliacao).toBe(3);
    expect(a.sementePior).toBeGreaterThanOrEqual(0);
    expect(a.sementePior).toBeLessThan(3);
    expect(a.completasAvaliacao).toBeLessThanOrEqual(3);
  });

  it('a aptidão com mais sorteios nunca é melhor que com menos (pior caso)', () => {
    const um = avaliar({ ...CONFIG_AG_PADRAO, sementesAvaliacao: 1 }, pista, copiarRobo(), copiarControle(), ganhos);
    const tres = avaliar({ ...CONFIG_AG_PADRAO, sementesAvaliacao: 3 }, pista, copiarRobo(), copiarControle(), ganhos);
    expect(tres.aptidao).toBeGreaterThanOrEqual(um.aptidao);
  });

  it('a busca continua reprodutível', () => {
    const cfg = { populacao: 6, geracoes: 2, semente: 5 };
    const a = new AlgoritmoGenetico(cfg, pista, copiarRobo(), copiarControle()).executar();
    const b = new AlgoritmoGenetico(cfg, pista, copiarRobo(), copiarControle()).executar();
    expect(a.map((g) => g.melhor)).toEqual(b.map((g) => g.melhor));
  });

  it('o teste de robustez conta voltas completas e é reprodutível', () => {
    const r1 = testarRobustez(CONFIG_AG_PADRAO, pista, copiarRobo(), copiarControle(), ganhos, 10);
    const r2 = testarRobustez(CONFIG_AG_PADRAO, pista, copiarRobo(), copiarControle(), ganhos, 10);
    expect(r1).toEqual(r2);
    expect(r1.total).toBe(10);
    expect(r1.completas).toBe(10);
  });

  it('o caso relatado (Média B, ideal, 5 m/s) aparece como frágil', () => {
    const m = MODOS.ideal;
    const robo = { ...PADRAO_ROBO, ...m.robo };
    const controle = { ...PADRAO_CONTROLE, ...m.controle, velocidadeBase: 5 };
    const r = testarRobustez(CONFIG_AG_PADRAO, new Pista(mediaB as DefinicaoPista), robo, controle,
      { kp: 1.889, ki: 1.562, kd: 0.1755 }, 20);
    expect(r.completas / r.total).toBeLessThan(0.9);
  });
});
