/**
 * Painel Experimentos: executa E1 a E4 em Web Worker com sementes fixas e
 * permite baixar CSV e JSON com metadados. É o mesmo código do script
 * `npm run experimentos`.
 */
import { objetosParaCSV } from '../../nucleo/csv';
import { CONFIG_EXPERIMENTOS_PADRAO, type IdExperimento, type PistasExperimento, type ResultadoExperimentos } from '../../nucleo/experimentos';
import { SINTONIA_MANUAL } from '../../nucleo/referencia';
import type { MensagemDosExperimentos, MensagemParaExperimentos } from '../../trabalhadores/experimentos.worker';
import type { Aba, Aplicacao } from '../aplicacao';
import { baixarArquivo, botao, criarObservar, criarSecao, el, num } from '../componentes';

const DESCRICOES: Record<IdExperimento, string> = {
  E1: 'P, PD e PID na pista média a 1,0 m/s: ganhos de Ziegler-Nichols e sintonia manual de referência.',
  E2: 'Manual, Ziegler-Nichols e AG na pista média; AG com 10 sementes (média e desvio) e curva de convergência.',
  E3: 'Ganhos obtidos na pista média aplicados sem alteração nas pistas fácil e difícil.',
  E4: 'Ku e Pu em função de T e d, e verificação numérica da condição de Routh L > tau_m v.',
};

export function criarAbaExperimentos(app: Aplicacao): Aba {
  const raiz = el('div', {});
  criarObservar(raiz, [
    'Os experimentos usam os parâmetros padrão do robô e do controlador, com v_base = 1,0 m/s, independentemente do que estiver nas outras abas.',
    'As sementes são fixas: a mesma versão do simulador gera exatamente os mesmos arquivos.',
    'E2 e E3 executam o AG 10 vezes e podem levar alguns minutos.',
  ], true);

  const sec = criarSecao(raiz, 'Experimentos');
  const marcados = new Set<IdExperimento>(['E1', 'E2', 'E3', 'E4']);
  for (const id of ['E1', 'E2', 'E3', 'E4'] as IdExperimento[]) {
    const caixa = el('input', { type: 'checkbox' });
    caixa.checked = true;
    caixa.addEventListener('change', () => (caixa.checked ? marcados.add(id) : marcados.delete(id)));
    sec.appendChild(el('div', { class: 'controle' }, el('label', { class: 'interruptor' }, caixa, id), el('div', { class: 'controle-ajuda' }, DESCRICOES[id])));
  }
  const cfg = CONFIG_EXPERIMENTOS_PADRAO;
  sec.appendChild(
    el('p', { class: 'cartao mono', style: 'font-size: 12px' },
      `Sementes de ruído: ${cfg.sementesRuido.join(', ')}. Sementes do AG: ${cfg.sementesAG.join(', ')}. ` +
      `AG: população ${cfg.ag.populacao}, até ${cfg.ag.geracoes} gerações, paciência ${cfg.ag.paciencia}. ` +
      `Sintonia manual de referência (PID): Kp = ${num(SINTONIA_MANUAL.PID.kp, 2)}, Ki = ${num(SINTONIA_MANUAL.PID.ki, 2)}, Kd = ${num(SINTONIA_MANUAL.PID.kd, 3)}.`),
  );
  const btExecutar = botao('Executar', () => executar(), 'botao primario');
  const btCancelar = botao('Cancelar', () => cancelar(), 'botao');
  btCancelar.disabled = true;
  sec.appendChild(el('div', { class: 'linha-botoes' }, btExecutar, btCancelar));
  const progresso = el('p', { class: 'texto-apoio', style: 'margin-top: 8px' }, 'Pronto.');
  sec.appendChild(progresso);

  const secRes = criarSecao(raiz, 'Resultados');
  const resultados = el('div', {});
  secRes.appendChild(resultados);

  let worker: Worker | null = null;
  let inicio = 0;

  function executar() {
    const ids = (['E1', 'E2', 'E3', 'E4'] as IdExperimento[]).filter((i) => marcados.has(i));
    if (ids.length === 0) return;
    worker?.terminate();
    worker = new Worker(new URL('../../trabalhadores/experimentos.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (ev: MessageEvent<MensagemDosExperimentos>) => receber(ev.data);
    const pistas = {
      facil: app.pistas.get('facil')?.def,
      media: app.pistas.get('media')?.def,
      dificil: app.pistas.get('dificil')?.def,
      sintonia: app.pistas.get('sintonia')?.def,
    } as PistasExperimento;
    const msg: MensagemParaExperimentos = { ids, pistas, config: {} };
    worker.postMessage(msg);
    inicio = performance.now();
    btExecutar.disabled = true;
    btCancelar.disabled = false;
    resultados.innerHTML = '';
    progresso.textContent = 'Iniciando...';
  }

  function cancelar() {
    worker?.terminate();
    worker = null;
    btExecutar.disabled = false;
    btCancelar.disabled = true;
    progresso.textContent = 'Cancelado.';
  }

  function receber(m: MensagemDosExperimentos) {
    const t = ((performance.now() - inicio) / 1000).toFixed(0);
    if (m.tipo === 'progresso') {
      progresso.textContent = `[${t} s] ${m.texto}`;
      return;
    }
    btExecutar.disabled = false;
    btCancelar.disabled = true;
    worker?.terminate();
    worker = null;
    if (m.tipo === 'erro') {
      progresso.textContent = `Erro: ${m.texto}`;
      return;
    }
    progresso.textContent = `Concluído em ${t} s.`;
    mostrar(m.resultado);
  }

  function mostrar(r: ResultadoExperimentos) {
    resultados.innerHTML = '';
    resultados.appendChild(
      el('div', { class: 'linha-botoes', style: 'margin-bottom: 12px' },
        botao('Baixar metadados (JSON)', () => baixarArquivo('metadados.json', JSON.stringify(r.metadados, null, 2), 'application/json'), 'botao pequeno'),
        botao('Baixar tudo (JSON)', () => baixarArquivo('resultados.json', JSON.stringify(r, null, 2), 'application/json'), 'botao pequeno')),
    );
    for (const s of r.saidas) {
      resultados.appendChild(el('h4', { style: 'margin: 14px 0 6px' }, s.titulo));
      for (const t of s.tabelas) {
        const linhas = t.linhas;
        resultados.appendChild(
          el('div', { class: 'linha-botoes', style: 'align-items: center; margin: 6px 0' },
            el('span', { class: 'mono', style: 'font-size: 12px' }, `${t.nome}.csv (${linhas.length} linhas)`),
            botao('Baixar CSV', () => baixarArquivo(`${t.nome}.csv`, objetosParaCSV(linhas)), 'botao pequeno')),
        );
        resultados.appendChild(el('p', { class: 'controle-ajuda' }, t.descricao));
        if (linhas.length > 0 && linhas.length <= 20) resultados.appendChild(tabelaResumo(linhas));
      }
    }
  }

  return { id: 'experimentos', titulo: 'Experimentos', raiz };
}

function tabelaResumo(linhas: Record<string, unknown>[]): HTMLElement {
  const cols = Object.keys(linhas[0]);
  const t = el('table', { class: 'tabela' });
  t.appendChild(el('tr', {}, ...cols.map((c) => el('th', {}, c))));
  for (const l of linhas) {
    t.appendChild(
      el('tr', {}, ...cols.map((c) => {
        const v = l[c];
        return el('td', {}, typeof v === 'number' ? (Number.isInteger(v) ? String(v) : Number.isFinite(v) ? num(v, Math.abs(v) >= 100 ? 1 : 4) : '-') : typeof v === 'boolean' ? (v ? 'sim' : 'não') : String(v));
      })),
    );
  }
  return el('div', { class: 'rolagem-tabela', style: 'max-height: 260px' }, t);
}
