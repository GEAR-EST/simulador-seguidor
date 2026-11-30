import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  ETAPAS, GANHOS_BASE, NIVEIS, PISTAS_TREINO, condicoesDoNivel, correrEtapa, etapasVencidas, falhou, limpa, medalha, novaCampanha,
  proximaEtapa, registrarEtapa, terminou, velocidadeDaEquipe, criarSimulacaoEtapa, type ResultadoEtapa,
} from '../src/nucleo/campeonato';
import { APTIDAO_INCOMPLETA, aptidaoDe } from '../src/nucleo/genetico';
import { MODOS } from '../src/nucleo/modos';
import { PADRAO_CONTROLE } from '../src/nucleo/parametros';
import { Pista, type DefinicaoPista } from '../src/nucleo/pista';

const carregar = (id: string) => new Pista(JSON.parse(readFileSync(new URL(`../src/pistas/${id}.json`, import.meta.url), 'utf-8')) as DefinicaoPista);
const r = (pista: string, completa: boolean): ResultadoEtapa => ({
  pista, completa, tempo: completa ? 10 : NaN, erroRMS: 0.2, progresso: completa ? 1 : 0.4, motivo: completa ? 'completa' : 'saida', ganhos: GANHOS_BASE, tentativa: 1,
});

describe('Campeonato', () => {
  it('níveis aplicam o modo e a velocidade', () => {
    for (const n of NIVEIS) {
      const c = condicoesDoNivel(n);
      expect(c.controle.velocidadeBase).toBe(n.velocidadeBase);
      expect(c.robo.tauMotor).toBe(MODOS[n.modo].robo.tauMotor);
      expect(c.controle.atraso).toBe(MODOS[n.modo].controle.atraso);
    }
    expect(PISTAS_TREINO.every((p) => (ETAPAS as readonly string[]).includes(p))).toBe(true);
  });

  it('corrida limpa até o fim vale ouro; parar antes vale menos', () => {
    const c = novaCampanha('manual');
    for (const p of ETAPAS) registrarEtapa(c, r(p, true));
    expect(terminou(c)).toBe(true);
    expect(medalha(c)).toBe('ouro');
    const d = novaCampanha('manual');
    for (const p of ETAPAS.slice(0, 6)) registrarEtapa(d, r(p, true));
    registrarEtapa(d, r(ETAPAS[6], false));
    expect(falhou(d)).toBe(true);
    expect(medalha(d)).toBe('prata');
    expect(etapasVencidas(d)).toBe(6);
  });

  it('continuar depois de falhar conta retentativa e perde o troféu', () => {
    const c = novaCampanha('zn');
    registrarEtapa(c, r('facil', true));
    registrarEtapa(c, r('facil_b', false));
    expect(proximaEtapa(c)).toBe(1);
    registrarEtapa(c, r('facil_b', true));
    expect(c.retentativas).toBe(1);
    expect(proximaEtapa(c)).toBe(2);
    for (const p of ETAPAS.slice(2)) registrarEtapa(c, r(p, true));
    expect(terminou(c)).toBe(true);
    expect(limpa(c)).toBe(false);
    expect(medalha(c)).toBeNull();
  });

  it('a equipe Base completa a primeira etapa no nível iniciante e é a mesma para todos', () => {
    expect(GANHOS_BASE).toEqual({ kp: PADRAO_CONTROLE.kp, ki: PADRAO_CONTROLE.ki, kd: PADRAO_CONTROLE.kd });
    const res = correrEtapa(carregar('facil'), NIVEIS[0], GANHOS_BASE, 0, 1);
    expect(res.completa).toBe(true);
    const de_novo = correrEtapa(carregar('facil'), NIVEIS[0], GANHOS_BASE, 0, 1);
    expect(de_novo).toEqual(res);
  });
});

describe('Aptidão de volta completa nunca passa de 2', () => {
  it('mesmo com volta muito lenta', () => {
    const lenta = { numero: 1, tempo: 100, erroRMS: 0.9, erroMax: 1, saidas: 0, completa: true, valida: true, motivo: 'completa' as const, progresso: 1, duracao: 100 };
    expect(aptidaoDe(lenta, 10, { pesoTempo: 0.5, pesoErro: 0.5 })).toBeLessThan(APTIDAO_INCOMPLETA);
    expect(aptidaoDe(lenta, 10, { pesoTempo: 1, pesoErro: 0 })).toBeLessThan(APTIDAO_INCOMPLETA);
  });
});

describe('Níveis novos e velocidade livre', () => {
  it('os níveis ficam mais rápidos e os mais difíceis têm tempo limite apertado', () => {
    const fixos = NIVEIS.filter((n) => !n.livre);
    expect(fixos.map((n) => n.id)).toEqual(['iniciante', 'competidor', 'profissional', 'elite', 'lenda']);
    expect(NIVEIS.find((n) => n.id === 'elite')?.fatorTempoLimite).toBe(2);
    expect(NIVEIS.find((n) => n.id === 'lenda')?.modo).toBe('real');
  });

  it('na velocidade livre a equipe usa a própria velocidade; nos demais, a do nível', () => {
    const livre = NIVEIS.find((n) => n.id === 'livre_ideal');
    const fixo = NIVEIS.find((n) => n.id === 'competidor');
    if (!livre || !fixo) throw new Error('nível ausente');
    expect(velocidadeDaEquipe(livre, { kp: 1, ki: 0, kd: 0.03, v: 3.2 })).toBe(3.2);
    expect(velocidadeDaEquipe(fixo, { kp: 1, ki: 0, kd: 0.03, v: 3.2 })).toBe(2.5);
    const sim = criarSimulacaoEtapa(carregar('facil'), livre, { kp: 1, ki: 0, kd: 0.03, v: 3.2 }, 0);
    expect(sim.controle.velocidadeBase).toBe(3.2);
  });
});
