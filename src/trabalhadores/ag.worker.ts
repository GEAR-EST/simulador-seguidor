/**
 * Worker do algoritmo genético: avalia a população em segundo plano, sem travar
 * a renderização, e envia o resultado de cada geração.
 */
import { AlgoritmoGenetico, testarRobustez, type ConfigAG, type ResultadoGeracao, type Robustez } from '../nucleo/genetico';
import type { ParametrosControle, ParametrosRobo } from '../nucleo/parametros';
import { Pista, type DefinicaoPista } from '../nucleo/pista';

export type MensagemParaAG =
  | { tipo: 'iniciar'; config: ConfigAG; pista: DefinicaoPista; robo: ParametrosRobo; controle: ParametrosControle }
  | { tipo: 'parar' };

export type MensagemDoAG =
  | { tipo: 'geracao'; resultado: ResultadoGeracao; robustez: Robustez }
  | { tipo: 'progresso'; avaliados: number; geracao: number }
  | { tipo: 'fim'; motivo: string };

const escopo = self as unknown as { postMessage(m: MensagemDoAG): void; onmessage: ((ev: MessageEvent<MensagemParaAG>) => void) | null };
let execucao = 0;

escopo.onmessage = (ev) => {
  const m = ev.data;
  if (m.tipo === 'parar') {
    execucao++;
    return;
  }
  const minha = ++execucao;
  const pista = new Pista(m.pista);
  const ag = new AlgoritmoGenetico(m.config, pista, m.robo, m.controle);
  ag.aoAvaliar = (n) => {
    if (n % 4 === 0) escopo.postMessage({ tipo: 'progresso', avaliados: n, geracao: ag.geracao + 1 });
  };
  const passo = () => {
    if (minha !== execucao) return;
    const r = ag.passo();
    if (!r) {
      const motivo = ag.geracao >= ag.config.geracoes ? 'Número máximo de gerações atingido.' : `Sem melhora por ${ag.config.paciencia} gerações (paciência).`;
      escopo.postMessage({ tipo: 'fim', motivo });
      return;
    }
    // O melhor da geração passa por um teste com 20 sorteios de ruído novos.
    const robustez = testarRobustez(ag.config, pista, m.robo, m.controle, r.melhor.genes, 20);
    escopo.postMessage({ tipo: 'geracao', resultado: r, robustez });
    // Devolve o controle ao laço de eventos para receber um pedido de parada.
    setTimeout(passo, 0);
  };
  setTimeout(passo, 0);
};
