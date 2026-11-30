import { describe, expect, it } from 'vitest';
import {
  APTIDAO_INCOMPLETA, APTIDAO_MAXIMA, AlgoritmoGenetico, CONFIG_AG_PADRAO, aptidaoDe, avaliar, pesosDeSuavidade,
} from '../src/nucleo/genetico';
import { copiarControle, copiarRobo } from '../src/nucleo/parametros';
import { Pista, type DefinicaoPista } from '../src/nucleo/pista';
import type { ResultadoVolta } from '../src/nucleo/simulacao';
import facil from '../src/pistas/facil.json';

const pista = new Pista(facil as DefinicaoPista);
const pequeno = { populacao: 8, geracoes: 4, paciencia: 10 };

describe('Teste 2: reprodutibilidade do AG', () => {
  it('a mesma semente gera a mesma busca', () => {
    const a = new AlgoritmoGenetico({ ...pequeno, semente: 11 }, pista, copiarRobo(), copiarControle()).executar();
    const b = new AlgoritmoGenetico({ ...pequeno, semente: 11 }, pista, copiarRobo(), copiarControle()).executar();
    expect(a.map((g) => g.populacao)).toEqual(b.map((g) => g.populacao));
  });

  it('sementes diferentes geram buscas diferentes', () => {
    const a = new AlgoritmoGenetico({ ...pequeno, semente: 1 }, pista, copiarRobo(), copiarControle()).executar();
    const b = new AlgoritmoGenetico({ ...pequeno, semente: 2 }, pista, copiarRobo(), copiarControle()).executar();
    expect(a[0].populacao[0].genes).not.toEqual(b[0].populacao[0].genes);
  });

  it('o melhor indivíduo nunca piora (elitismo)', () => {
    const h = new AlgoritmoGenetico({ ...pequeno, geracoes: 6, semente: 3 }, pista, copiarRobo(), copiarControle()).executar();
    for (let i = 1; i < h.length; i++) expect(h[i].melhor.aptidao).toBeLessThanOrEqual(h[i - 1].melhor.aptidao);
  });

  it('respeita a faixa de busca e a semeadura', () => {
    const faixas = { kp: [0, 5] as [number, number], ki: [0, 6] as [number, number], kd: [0, 0.3] as [number, number] };
    const semente = { kp: 0.8, ki: 1, kd: 0.01 };
    const ag = new AlgoritmoGenetico({ ...pequeno, faixas, sementesIniciais: [semente] }, pista, copiarRobo(), copiarControle());
    const g0 = ag.passo();
    expect(g0?.populacao.some((p) => p.genes.kp === semente.kp && p.genes.kd === semente.kd)).toBe(true);
    for (const p of g0?.populacao ?? []) {
      expect(p.genes.kp).toBeLessThanOrEqual(5);
      expect(p.genes.ki).toBeLessThanOrEqual(6);
      expect(p.genes.kd).toBeLessThanOrEqual(0.3 + 1e-12);
    }
  });
});

describe('Teste 6: a aptidão penaliza volta incompleta e saída de pista', () => {
  const base: ResultadoVolta = {
    numero: 1, tempo: 8, erroRMS: 0.1, erroMax: 0.3, saidas: 0, completa: true, valida: true, motivo: 'completa', progresso: 1, duracao: 8,
  };
  const pesos = pesosDeSuavidade(0.5);
  const incompleta = (progresso: number, motivo: ResultadoVolta['motivo'] = 'saida'): ResultadoVolta => ({
    ...base, tempo: NaN, completa: false, valida: false, saidas: 1, motivo, progresso,
  });

  it('volta incompleta é sempre pior que qualquer volta completa', () => {
    const pior = aptidaoDe({ ...base, tempo: 2.9 * 8, erroRMS: 1 }, 8, { pesoTempo: 0.5, pesoErro: 0.5 });
    expect(aptidaoDe(incompleta(0.99), 8, pesos)).toBeGreaterThan(pior);
    expect(aptidaoDe(incompleta(0), 8, pesos)).toBe(APTIDAO_MAXIMA);
  });

  it('entre voltas incompletas, quem foi mais longe é melhor', () => {
    expect(aptidaoDe(incompleta(0.8), 8, pesos)).toBeLessThan(aptidaoDe(incompleta(0.3), 8, pesos));
    expect(aptidaoDe(incompleta(0.5, 'contramao'), 8, pesos)).toBeCloseTo(2.5);
  });

  it('fórmula da volta completa: w_t (t / t_ref) + w_e erro_RMS', () => {
    expect(aptidaoDe(base, 8, { pesoTempo: 0.3, pesoErro: 0.7 })).toBeCloseTo(0.3 * 1 + 0.7 * 0.1);
  });

  it('na simulação, sair da pista encerra a avaliação com progresso parcial', () => {
    const cfg = { ...CONFIG_AG_PADRAO };
    const ruim = avaliar(cfg, pista, copiarRobo(), copiarControle(), { kp: 0, ki: 0, kd: 0 });
    expect(ruim.completa).toBe(false);
    expect(ruim.motivo).toBe('saida');
    expect(ruim.aptidao).toBeGreaterThan(APTIDAO_INCOMPLETA);
    expect(ruim.aptidao).toBeLessThanOrEqual(APTIDAO_MAXIMA);
    const bom = avaliar(cfg, pista, copiarRobo(), copiarControle(), { kp: 1, ki: 0, kd: 0.02 });
    expect(bom.completa).toBe(true);
    expect(bom.aptidao).toBeLessThan(APTIDAO_INCOMPLETA);
  });

  it('o controle rápido ou suave define os pesos', () => {
    expect(pesosDeSuavidade(0)).toEqual({ pesoTempo: 1, pesoErro: 0 });
    expect(pesosDeSuavidade(1)).toEqual({ pesoTempo: 0, pesoErro: 1 });
  });
});
