/**
 * Histórico de execuções: cada volta concluída ou encerrada na aba Pilotar,
 * salvo no navegador, exportável em CSV e apagável.
 */
import { objetosParaCSV } from '../../nucleo/csv';
import type { Aba, Aplicacao } from '../aplicacao';
import { baixarArquivo, botao, criarObservar, criarSecao, el, num } from '../componentes';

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
      'data', 'pista', 'origem', 'kp', 'ki', 'kd', 'v_base', 'T_ms', 'd', 'tempo_s', 'erro_rms', 'erro_max', 'saidas', 'completa', 'valida',
    ]);
  }
}

export function criarAbaHistorico(app: Aplicacao, historico: Historico): Aba {
  const raiz = el('div', {});
  criarObservar(raiz, [
    'Cada volta da aba Pilotar entra aqui com os ganhos usados e a origem deles (manual, Ziegler-Nichols ou AG).',
    'Compare tempo e erro RMS de voltas válidas com ganhos de origens diferentes na mesma pista.',
  ]);

  const btExportar = botao('Exportar CSV', () => baixarArquivo('historico_voltas.csv', historico.csv()), 'botao pequeno');
  const btApagar = botao('Apagar', () => {
    if (historico.registros.length === 0) return;
    if (confirm(`Apagar as ${historico.registros.length} voltas do histórico? Esta ação não pode ser desfeita.`)) historico.apagar();
  }, 'botao pequeno perigo');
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
      el('tr', {}, ...['Data', 'Pista', 'Origem', 'Kp', 'Ki', 'Kd', 'v (m/s)', 'Tempo (s)', 'RMS', 'Saídas', 'Válida'].map((c) => el('th', {}, c))),
    );
    for (const r of [...regs].reverse()) {
      tabela.appendChild(
        el('tr', {},
          el('td', { title: r.data }, new Date(r.data).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })),
          el('td', {}, r.pista), el('td', {}, r.origem),
          el('td', {}, num(r.kp, 3)), el('td', {}, num(r.ki, 3)), el('td', {}, num(r.kd, 4)), el('td', {}, num(r.v_base, 2)),
          el('td', {}, r.tempo_s === null ? 'incompleta' : num(r.tempo_s, 3)),
          el('td', {}, num(r.erro_rms, 3)), el('td', {}, String(r.saidas)),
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
      erro_rms: r.erroRMS,
      erro_max: r.erroMax,
      saidas: r.saidas,
      completa: r.completa,
      valida: r.valida,
    });
  });

  return { id: 'historico', titulo: 'Histórico', raiz };
}
