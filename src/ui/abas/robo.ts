/**
 * Aba Robô: parâmetros físicos editáveis e a condição de Routh do modelo linearizado.
 */
import { LIMITES, PADRAO_ROBO, ganhoLinearDeKp, type ParametrosRobo } from '../../nucleo/parametros';
import { condicaoRouth } from '../../nucleo/linear';
import type { Aba, Aplicacao } from '../aplicacao';
import { botao, criarControle, criarObservar, criarSecao, el, num, type Controle } from '../componentes';

export function criarAbaRobo(app: Aplicacao): Aba {
  const raiz = el('div', {});
  const loja = app.loja;
  const r = () => loja.valores.robo;
  const controles: Controle[] = [];

  criarObservar(raiz, [
    'Aumente L (distância dos sensores ao eixo): o robô enxerga a curva antes e fica mais estável.',
    'Aumente a constante de tempo do motor: as rodas respondem mais devagar e o robô tende a oscilar.',
    'Mudanças nesta aba reiniciam a simulação, porque alteram o modelo do robô.',
  ]);

  const routh = el('div', { class: 'caixa-info' });
  raiz.appendChild(routh);

  const sec = criarSecao(raiz, 'Geometria e motores', [
    botao('Restaurar padrões', () => loja.restaurarPadroes(), 'botao pequeno', 'Volta todos os parâmetros aos valores padrão'),
  ]);
  const def = (
    chave: keyof ParametrosRobo, rotulo: string, unidade: string, ajuda: string,
    min: number, max: number, passo: number, escala: number, casas: number,
  ) =>
    criarControle(sec, {
      rotulo, unidade, ajuda, min, max, passo, escala, casas,
      obter: () => r()[chave] as number,
      definir: (v) => loja.definirRobo(chave, v as never),
      padrao: () => PADRAO_ROBO[chave] as number,
    });

  controles.push(
    def('distanciaSensores', 'Distância dos sensores ao eixo, L', 'mm', 'A haste muda de comprimento no modelo 3D.',
      LIMITES.distanciaSensores[0], LIMITES.distanciaSensores[1], 0.001, 1000, 0),
    def('distanciaRodas', 'Distância entre rodas, b', 'mm', 'Rodas mais afastadas giram o robô mais devagar para a mesma diferença de velocidade.',
      0.08, 0.24, 0.001, 1000, 0),
    def('diametroRoda', 'Diâmetro da roda', 'mm', 'Só muda o visual: o modelo trabalha com a velocidade da roda.', 0.02, 0.06, 0.001, 1000, 0),
    def('tauMotor', 'Constante de tempo do motor, tau_m', 's', 'Tempo para a roda chegar a cerca de 63% da velocidade comandada.',
      0.005, 0.3, 0.005, 1, 3),
    def('espacamentoSensores', 'Espaçamento entre sensores', 'mm', 'Distância entre sensores vizinhos da barra.', 0.006, 0.014, 0.0001, 1000, 3),
    def('areaSensor', 'Lado da área de leitura', 'mm', 'Cada sensor mede quanto desta área a linha cobre.', 0.002, 0.008, 0.0005, 1000, 1),
    def('suavizacaoSensor', 'Suavização da leitura', 'mm', 'Espalhamento óptico: quanto maior, mais gradual a transição entre linha e fundo.',
      0, 0.006, 0.0005, 1000, 1),
    def('limiarLinha', 'Limiar de linha perdida', '0 a 1000', 'Se todos os sensores ficam abaixo deste valor, a linha é considerada perdida.',
      50, 600, 10, 1, 0),
  );

  const secInfo = criarSecao(raiz, 'Valores derivados');
  const info = el('div', { class: 'cartao texto-apoio' });
  secInfo.appendChild(info);

  function atualizar() {
    for (const ct of controles) ct.atualizar();
    const v = loja.valores;
    const L = v.robo.distanciaSensores;
    const tau = v.robo.tauMotor;
    const vb = v.controle.velocidadeBase;
    const ok = condicaoRouth(L, tau, vb);
    routh.className = ok ? 'caixa-info' : 'caixa-alerta';
    routh.textContent = ok
      ? `Condição de Routh satisfeita: L = ${num(L * 1000, 0)} mm é maior que tau_m v = ${num(tau * vb * 1000, 0)} mm. O modelo contínuo com controle P é estável para qualquer ganho; o ganho crítico vem da amostragem e do atraso.`
      : `Atenção: L = ${num(L * 1000, 0)} mm é menor que tau_m v = ${num(tau * vb * 1000, 0)} mm. Pelo critério de Routh, com controle só P o robô é instável para qualquer ganho.`;
    const largura = 7 * v.robo.espacamentoSensores;
    info.textContent = `Largura útil da barra: ${num(largura * 1000, 1)} mm. Ganho do modelo linearizado: K = 2 Kp / (b W) = ${num(ganhoLinearDeKp(1, v.robo), 0)} Kp, em rad/s por metro de desvio, com W = ${num(largura * 500, 1)} mm.`;
  }
  loja.aoMudar(atualizar);
  atualizar();

  return { id: 'robo', titulo: 'Robô', raiz };
}
