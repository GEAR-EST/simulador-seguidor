import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { executarExperimentos, type ConfigExperimentos, type PistasExperimento } from '../src/nucleo/experimentos';
import { VERSAO } from '../src/nucleo/versao';
import dificil from '../src/pistas/dificil.json';
import facil from '../src/pistas/facil.json';
import media from '../src/pistas/media.json';
import sintonia from '../src/pistas/sintonia.json';

const pistas = { facil, media, dificil, sintonia } as unknown as PistasExperimento;

/** Configuração reduzida, só para testar o mecanismo. */
const reduzida: Partial<ConfigExperimentos> = {
  sementesRuido: [101, 102],
  sementesAG: [1, 2],
  ag: { populacao: 6, geracoes: 2, paciencia: 5 },
  periodosE4: [0.005],
  atrasosE4: [0, 1],
  distanciasE4: [0.04, 0.1],
  tausE4: [0.05],
};

describe('Teste 2: reprodutibilidade do modo experimento', () => {
  it('a mesma configuração gera exatamente os mesmos resultados', () => {
    const a = executarExperimentos(['E1', 'E2', 'E3', 'E4'], pistas, reduzida);
    const b = executarExperimentos(['E1', 'E2', 'E3', 'E4'], pistas, reduzida);
    expect(a.saidas).toEqual(b.saidas);
  });

  it('gera as tabelas esperadas e os metadados', () => {
    const r = executarExperimentos(['E1', 'E4'], pistas, reduzida);
    expect(r.saidas.map((s) => s.id)).toEqual(['E1', 'E4']);
    expect(r.saidas[0].tabelas[0].linhas).toHaveLength(6);
    const m = r.metadados as Record<string, unknown>;
    expect(m.versao).toBe(VERSAO);
    expect(m.sementes).toBeDefined();
    expect(m.robo).toBeDefined();
    expect(m.controle).toBeDefined();
  });

  it('E4 concorda com o critério de Routh', () => {
    const r = executarExperimentos(['E4'], pistas, reduzida);
    const routh = r.saidas[0].tabelas[1].linhas;
    for (const l of routh) {
      if (l.routh_estavel_para_todo_K) {
        expect(l.K_critico_linear_T01ms).not.toBe('instável para todo K');
        expect(['amortece', 'sem oscilação']).toContain(l.simulador_kp_5);
      } else {
        expect(l.K_critico_linear_T01ms).toBe('instável para todo K');
        expect(l.simulador_kp_5).toBe('cresce');
      }
    }
  });
});

describe('Versão', () => {
  it('a versão registrada nos metadados coincide com package.json', () => {
    const pacote = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf-8')) as { version: string };
    expect(VERSAO).toBe(pacote.version);
  });
});
