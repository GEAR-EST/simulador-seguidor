/**
 * Histórico de execuções: cada volta concluída ou encerrada na aba Pilotar,
 * salvo no navegador, exportável em CSV e apagável.
 */
import { objetosParaCSV } from '../../nucleo/csv';
import type { Aplicacao } from '../aplicacao';
import { avisar, baixarArquivo, botao, confirmar, criarSecao, el, num } from '../componentes';

export interface RegistroVolta {
  data: string;
  pista: string;
  origem: string;
  kp: number;
  ki: number;
  kd: number;
  v_base: number;
  T_ms: number;
  d: number;
  tempo_s: number | null;
  erro_rms: number;
  erro_max: number;
  saidas: number;
  completa: boolean;
  valida: boolean;
  motivo?: string;
  progresso?: number;
}

const CHAVE = 'seguidor.historico.v1';
const LIMITE = 2000;

export class Historico {
  registros: RegistroVolta[] = [];
  readonly aoMudar = new Set<() => void>();

  constructor() {
    try {
      this.registros = JSON.parse(localStorage.getItem(CHAVE) ?? '[]') as RegistroVolta[];
    } catch {
      this.registros = [];
    }
  }

  adicionar(r: RegistroVolta): void {
    this.registros.push(r);
    if (this.registros.length > LIMITE) this.registros.shift();
    this.salvar();
  }

  apagar(): void {
    this.registros = [];
    this.salvar();
  }

  private salvar(): void {
    try {
      localStorage.setItem(CHAVE, JSON.stringify(this.registros));
    } catch {
      // Sem armazenamento: mantém só na memória.
    }
    for (const f of this.aoMudar) f();
  }

  csv(): string {
    return objetosParaCSV(this.registros as unknown as Record<string, unknown>[], [
      'data', 'pista', 'origem', 'kp', 'ki', 'kd', 'v_base', 'T_ms', 'd', 'tempo_s', 'erro_rms', 'erro_max', 'motivo', 'progresso', 'completa', 'valida',
    ]);
  }
}

/** Página do histórico, mostrada na janela de configurações. */
export function criarPaginaHistorico(app: Aplicacao, historico: Historico): HTMLElement {
  const raiz = el('div', {});
  raiz.appendChild(el('p', { class: 'texto-apoio' }, 'Cada volta da aba Pilotar entra aqui com os ganhos usados e a origem deles (manual, Ziegler-Nichols ou algoritmo genético). Compare tempo e erro RMS de voltas válidas na mesma pista.'));

  const btExportar = botao('Exportar CSV', () => baixarArquivo('historico_voltas.csv', historico.csv()), 'botao pequeno', '', 'baixar');
  const btApagar = botao('Apagar', async () => {
    const n = historico.registros.length;
    if (n === 0) return;
    if (await confirmar('Apagar histórico', `As ${n} voltas registradas serão apagadas deste navegador. Não é possível desfazer.`, 'Apagar histórico', true)) {
      historico.apagar();
      avisar(`${n} voltas apagadas do histórico.`, 'sucesso');
    }
  }, 'botao pequeno perigo', '', 'lixeira');
  const sec = criarSecao(raiz, 'Voltas registradas', [btExportar, btApagar]);
  const resumo = el('p', { class: 'texto-apoio' });
  const tabela = el('table', { class: 'tabela' });
  sec.append(resumo, el('div', { class: 'rolagem-tabela', style: 'max-height: 620px' }, tabela));

  function desenhar() {
    const regs = historico.registros;
    resumo.textContent = regs.length === 0 ? 'Nenhuma volta registrada ainda.' : `${regs.length} voltas registradas, mais recentes no topo.`;
    btExportar.disabled = regs.length === 0;
    btApagar.disabled = regs.length === 0;
    tabela.innerHTML = '';
    tabela.appendChild(
      el('tr', {}, ...['Data', 'Pista', 'Origem', 'Kp', 'Ki', 'Kd', 'v (m/s)', 'Tempo (s)', 'RMS', 'Válida'].map((c) => el('th', {}, c))),
    );
    for (const r of [...regs].reverse()) {
      tabela.appendChild(
        el('tr', {},
          el('td', { title: r.data }, new Date(r.data).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })),
          el('td', {}, r.pista), el('td', {}, r.origem),
          el('td', {}, num(r.kp, 3)), el('td', {}, num(r.ki, 3)), el('td', {}, num(r.kd, 4)), el('td', {}, num(r.v_base, 2)),
          el('td', {}, r.tempo_s === null ? (r.motivo === 'contramao' ? 'contramão' : r.motivo === 'tempo' ? 'tempo' : 'saiu') : num(r.tempo_s, 3)),
          el('td', {}, num(r.erro_rms, 3)),
          el('td', {}, el('span', { class: `etiqueta ${r.valida ? 'ok' : 'erro'}` }, r.valida ? 'sim' : 'não'))),
      );
    }
  }
  historico.aoMudar.add(desenhar);
  desenhar();

  app.aoFimVolta.add((r, sim) => {
    if (!app.emPilotar) return;
    const c = sim.controle;
    historico.adicionar({
      data: new Date().toISOString(),
      pista: sim.pista.def.nome,
      origem: app.loja.valores.origem,
      kp: sim.pid.kp,
      ki: sim.pid.ki,
      kd: sim.pid.kd,
      v_base: c.velocidadeBase,
      T_ms: c.periodo * 1000,
      d: c.atraso,
      tempo_s: r.completa ? r.tempo : null,
      motivo: r.motivo,
      progresso: r.progresso,
      erro_rms: r.erroRMS,
      erro_max: r.erroMax,
      saidas: r.saidas,
      completa: r.completa,
      valida: r.valida,
    });
  });

  return raiz;
}
