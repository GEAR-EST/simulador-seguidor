import { Pista, type DefinicaoPista } from '../src/nucleo/pista';

/** Reta aberta de 4 m com o robô deslocado 15 mm, usada em testes de estabilidade. */
export function retaDeTeste(deslocamento = 0.015): Pista {
  const def: DefinicaoPista = {
    id: 'reta-teste',
    nome: 'Reta de teste',
    descricao: '',
    fechada: false,
    inicio: { x: 0.3, y: 0.3, angulo: 0 },
    segmentos: [{ tipo: 'reta', comprimento: 4 }],
    largada: 0.3,
    placa: { xmin: 0, ymin: 0, xmax: 4.6, ymax: 0.6 },
    deslocamentoInicial: deslocamento,
  };
  return new Pista(def);
}

/** Maior módulo de e(t) dentro de uma janela de tempo. */
export function maximoNaJanela(t: number[], e: number[], ini: number, fim: number): number {
  let m = 0;
  for (let i = 0; i < t.length; i++) if (t[i] >= ini && t[i] < fim) m = Math.max(m, Math.abs(e[i]));
  return m;
}
