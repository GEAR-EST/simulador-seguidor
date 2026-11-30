import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { NIVEIS, condicoesDoNivel, correrEtapa, criarSimulacaoEtapa, velocidadeDaEquipe } from '../src/nucleo/campeonato';
import { Pista, type DefinicaoPista } from '../src/nucleo/pista';
import { LojaParametros } from '../src/ui/estado';

const carregar = (id: string) => new Pista(JSON.parse(readFileSync(new URL(`../src/pistas/${id}.json`, import.meta.url), 'utf-8')) as DefinicaoPista);
const fixos = NIVEIS.filter((n) => !n.livre);
const livres = NIVEIS.filter((n) => n.livre);
const ganhos = { kp: 3, ki: 5, kd: 0.1 };

/** Começa uma temporada como a aba Campeonato faz. */
function temporada(nivelId: string) {
  const nivel = NIVEIS.find((n) => n.id === nivelId)!;
  const loja = new LojaParametros();
  const { robo, controle } = condicoesDoNivel(nivel);
  const atual = loja.valores.controle;
  const ctrl = { ...controle, kp: atual.kp, ki: atual.ki, kd: atual.kd, velocidadeBase: nivel.livre ? atual.velocidadeBase : controle.velocidadeBase };
  loja.iniciarTrava(`Temporada ${nivel.nome}`, robo, ctrl, nivel.modo, nivel.livre ? ['velocidadeBase'] : []);
  return { nivel, loja };
}

describe('Campeonato de velocidade fixa não aceita outra velocidade', () => {
  it('a velocidade inscrita (por exemplo, do gene do AG) é ignorada nos níveis fixos', () => {
    for (const n of fixos) {
      expect(velocidadeDaEquipe(n, { ...ganhos, v: 8 })).toBe(n.velocidadeBase);
      const sim = criarSimulacaoEtapa(carregar('facil'), n, { ...ganhos, v: 8 }, 0);
      expect(sim.controle.velocidadeBase).toBe(n.velocidadeBase);
    }
  });

  it('a etapa com v = 8 dá exatamente o mesmo resultado que sem velocidade', () => {
    const pista = carregar('media');
    for (const n of fixos) {
      const com = correrEtapa(pista, n, { ...ganhos, v: 8 }, 2, 1);
      const sem = correrEtapa(pista, n, ganhos, 2, 1);
      expect({ ...com, ganhos: null }).toEqual({ ...sem, ganhos: null });
    }
  });

  it('na velocidade livre, a velocidade inscrita vale', () => {
    for (const n of livres) {
      expect(velocidadeDaEquipe(n, { ...ganhos, v: 2.7 })).toBe(2.7);
      expect(criarSimulacaoEtapa(carregar('facil'), n, { ...ganhos, v: 2.7 }, 0).controle.velocidadeBase).toBe(2.7);
    }
  });

  it('na temporada fixa a loja não deixa mudar a velocidade por nenhum caminho', () => {
    for (const n of fixos) {
      const { nivel, loja } = temporada(n.id);
      const v0 = nivel.velocidadeBase;
      expect(loja.valores.controle.velocidadeBase).toBe(v0);

      // Aplicar o melhor do AG: ganhos entram, a velocidade é recusada.
      loja.aplicarGanhos(ganhos, 'AG', true);
      loja.definirControle('velocidadeBase', 7.5);
      expect(loja.valores.controle.velocidadeBase).toBe(v0);
      expect(loja.valores.controle.kp).toBe(ganhos.kp);

      // Desfazer, restaurar padrões e "Voltar ao robô do treino".
      loja.desfazer();
      loja.desfazer();
      expect(loja.valores.controle.velocidadeBase).toBe(v0);
      loja.restaurarPadroes();
      expect(loja.valores.controle.velocidadeBase).toBe(v0);
      loja.restaurarParametros(loja.valores.robo, { ...loja.valores.controle, velocidadeBase: 7.5 }, nivel.modo);
      expect(loja.valores.controle.velocidadeBase).toBe(v0);
      loja.desfazer();
      expect(loja.valores.controle.velocidadeBase).toBe(v0);
    }
  });

  it('na temporada livre a velocidade pode mudar e o desfazer não fura as outras travas', () => {
    for (const n of livres) {
      const { nivel, loja } = temporada(n.id);
      const tau = loja.valores.robo.tauMotor;
      loja.definirControle('velocidadeBase', 3.3);
      expect(loja.valores.controle.velocidadeBase).toBe(3.3);
      loja.definirRobo('tauMotor', tau * 2);
      expect(loja.valores.robo.tauMotor).toBe(tau);
      loja.desfazer();
      expect(loja.valores.robo.tauMotor).toBe(tau);
      expect(loja.valores.modoFisico).toBe(nivel.modo);
    }
  });
});
