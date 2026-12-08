import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { AlgoritmoGenetico, avaliar, CONFIG_AG_PADRAO, FAIXAS_PADRAO, fronteiraPareto, genesAtivos } from '../src/nucleo/genetico';
import { MODOS } from '../src/nucleo/modos';
import { copiarControle, copiarRobo } from '../src/nucleo/parametros';
import { Pista, type DefinicaoPista } from '../src/nucleo/pista';
import { simularVolta } from '../src/nucleo/simulacao';
import { BuscaGanhoCritico, buscarGanhoCritico } from '../src/nucleo/zieglerNichols';

const carregar = (id: string) => new Pista(JSON.parse(readFileSync(new URL(`../src/pistas/${id}.json`, import.meta.url), 'utf-8')) as DefinicaoPista);
const facil = carregar('facil');
const sintonia = carregar('sintonia');

describe('Velocidade como quarto gene do AG', () => {
  const faixas = { kp: [0, 5] as [number, number], ki: [0, 6] as [number, number], kd: [0, 0.3] as [number, number], v: [0.8, 3] as [number, number] };

  it('só entra quando ligada', () => {
    expect(genesAtivos({ evoluirVelocidade: false, faixas })).toEqual(['kp', 'ki', 'kd']);
    expect(genesAtivos({ evoluirVelocidade: true, faixas })).toEqual(['kp', 'ki', 'kd', 'v']);
  });

  it('os indivíduos ficam dentro da faixa de velocidade e o robô usa essa velocidade', () => {
    const ag = new AlgoritmoGenetico({ populacao: 8, geracoes: 2, faixas, evoluirVelocidade: true }, facil, copiarRobo(), copiarControle());
    const h = ag.executar();
    for (const r of h) for (const p of r.populacao) {
      expect(p.genes.v).toBeGreaterThanOrEqual(0.8);
      expect(p.genes.v).toBeLessThanOrEqual(3);
    }
  });

  it('um robô mais rápido tem t/t_ref menor que 1', () => {
    const cfg = { ...CONFIG_AG_PADRAO, pesoTempo: 1, pesoErro: 0 };
    const lento = avaliar(cfg, facil, copiarRobo(), copiarControle({ velocidadeBase: 1 }), { kp: 1, ki: 0, kd: 0.03, v: 1 });
    const rapido = avaliar(cfg, facil, copiarRobo(), copiarControle({ velocidadeBase: 1 }), { kp: 1, ki: 0, kd: 0.03, v: 1.5 });
    expect(lento.completa && rapido.completa).toBe(true);
    expect(rapido.aptidao).toBeLessThan(lento.aptidao);
    expect(rapido.aptidao).toBeLessThan(0.8);
  });
});

describe('Fronteira de Pareto', () => {
  it('mantém só os pontos não dominados, em ordem de tempo', () => {
    const p = (tempo: number, erroRMS: number, completa = true) => ({ tempo, erroRMS, completa });
    const pontos = [p(10, 0.5), p(9, 0.6), p(11, 0.3), p(10.5, 0.55), p(12, 0.4), p(8, 0.1, false), p(9.5, 0.45)];
    expect(fronteiraPareto(pontos)).toEqual([p(9, 0.6), p(9.5, 0.45), p(11, 0.3)]);
  });
});

describe('Faixa de busca fixa', () => {
  it('Kp de 0 a 10, Ki de 0 a 30 e Kd de 0 a 0,5, e é a faixa padrão do AG', () => {
    expect(FAIXAS_PADRAO).toEqual({ kp: [0, 10], ki: [0, 30], kd: [0, 0.5] });
    expect(CONFIG_AG_PADRAO.faixas).toEqual(FAIXAS_PADRAO);
  });
});

describe('Ziegler-Nichols escolhe o melhor ensaio', () => {
  it('Ku é o ensaio com razão mais perto de 1 entre os candidatos', () => {
    const kp = new BuscaGanhoCritico().proximoKp();
    const r = buscarGanhoCritico(sintonia, copiarRobo(), copiarControle());
    expect(r.encontrado).toBe(true);
    const ku = r.tentativas.find((t) => t.kp === r.ku);
    expect(ku).toBeDefined();
    const candidatos = r.tentativas.filter((t) => t.kp <= Math.min(...r.tentativas.filter((x) => x.classificacao === 'sustentada' || x.classificacao === 'cresce').map((x) => x.kp)) + 1e-12 && Number.isFinite(t.razao) && t.razao > 0 && t.picos.length >= 3);
    for (const c of candidatos) expect(Math.abs(Math.log((ku as typeof c).razao))).toBeLessThanOrEqual(Math.abs(Math.log(c.razao)) + 1e-12);
    expect(kp).toBeCloseTo(0.1);
    expect(new BuscaGanhoCritico().config.kpMaximo).toBeGreaterThanOrEqual(200);
  });
});

describe('Modos ideal e real e saturação', () => {
  it('o modo real é mais difícil: motor mais lento, mais ruído, mais atraso e menos folga', () => {
    expect(MODOS.real.robo.tauMotor).toBeGreaterThan(MODOS.ideal.robo.tauMotor);
    expect(MODOS.real.robo.ruidoSensor).toBeGreaterThan(MODOS.ideal.robo.ruidoSensor);
    expect(MODOS.real.controle.atraso).toBeGreaterThan(MODOS.ideal.controle.atraso);
    expect(MODOS.real.controle.velocidadeMaxima).toBeLessThan(MODOS.ideal.controle.velocidadeMaxima);
  });

  it('a simulação mede a fração do tempo com as rodas saturadas', () => {
    const folgado = simularVolta(facil, copiarRobo(), copiarControle({ velocidadeBase: 1 })).sim;
    const justo = simularVolta(facil, copiarRobo(), copiarControle({ velocidadeBase: 1, velocidadeMaxima: 1.1, kp: 2 })).sim;
    expect(folgado.fracaoSaturada).toBe(0);
    expect(justo.fracaoSaturada).toBeGreaterThan(0.05);
  });
});
