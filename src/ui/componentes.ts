/**
 * Componentes de interface: controles numéricos, interruptores, seções,
 * blocos de ajuda, métricas, avisos (toasts), confirmação e equações.
 */
import katex from 'katex';
import { icone, type NomeIcone } from './icones';

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  atributos: Record<string, string> = {},
  ...filhos: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(atributos)) {
    if (k === 'class') e.className = v;
    else e.setAttribute(k, v);
  }
  e.append(...filhos);
  return e;
}

/** Formata número em pt-BR. */
export function num(v: number, casas = 2): string {
  if (!Number.isFinite(v)) return Number.isNaN(v) ? '-' : v > 0 ? 'infinito' : '-infinito';
  return v.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });
}

/** Lê número digitado com vírgula ou ponto decimal. */
export function lerNumero(texto: string): number {
  const t = texto.trim().replace(/\s/g, '').replace(',', '.');
  if (t === '') return NaN;
  return Number(t);
}

/** Equação em LaTeX renderizada com KaTeX. */
export function formula(tex: string, bloco = false): HTMLElement {
  const s = el(bloco ? 'div' : 'span', { class: bloco ? 'formula bloco' : 'formula' });
  katex.render(tex, s, { displayMode: bloco, throwOnError: false, output: 'html' });
  return s;
}

/** Sigla com o significado ao passar o mouse. */
export function sigla(texto: string, significado: string): HTMLElement {
  return el('abbr', { title: significado }, texto);
}

let verificadorTrava: (chave: string) => boolean = () => false;
const controlesComChave: { chave: string; atualizar: () => void }[] = [];

/** Define quem diz se uma chave está travada e atualiza os controles. */
export function definirVerificadorTrava(f: (chave: string) => boolean): void {
  verificadorTrava = f;
  atualizarTravas();
}

export function atualizarTravas(): void {
  for (const c of controlesComChave) c.atualizar();
}

export interface DefControle {
  /** Chave do parâmetro, para desabilitar o controle quando travado. */
  chave?: string;
  rotulo: string;
  unidade?: string;
  ajuda: string;
  min: number;
  max: number;
  passo: number;
  /** Limites aceitos no campo numérico (podem ir além do deslizante). */
  minCampo?: number;
  maxCampo?: number;
  /** Fator de exibição: valor mostrado = valor interno * escala. */
  escala?: number;
  casas?: number;
  inteiro?: boolean;
  /** Sem deslizante: só o campo numérico. */
  somenteCampo?: boolean;
  /** Visível apenas no modo avançado. */
  avancado?: boolean;
  obter: () => number;
  definir: (v: number) => void;
  padrao: () => number;
}

export interface Controle {
  raiz: HTMLElement;
  atualizar(): void;
  habilitar(v: boolean): void;
}

export function criarControle(pai: HTMLElement, d: DefControle): Controle {
  const escala = d.escala ?? 1;
  const casas = d.casas ?? 2;
  const raiz = el('div', { class: `controle${d.avancado ? ' avancado' : ''}${d.somenteCampo ? ' so-campo' : ''}` });
  const rotulo = el('label', { class: 'controle-rotulo' }, d.rotulo, d.unidade ? el('small', {}, ` (${d.unidade})`) : '');
  const campo = el('input', { type: 'text', inputmode: 'decimal', 'aria-label': d.rotulo });
  const padrao = el('button', { type: 'button', class: 'botao-padrao', title: 'Voltar ao valor padrão' }, 'padrão');
  const linha = el('div', { class: 'controle-linha' }, rotulo, campo, padrao);
  raiz.appendChild(linha);
  let deslizante: HTMLInputElement | null = null;
  if (!d.somenteCampo) {
    deslizante = el('input', {
      type: 'range',
      min: String(d.min * escala),
      max: String(d.max * escala),
      step: String(d.passo * escala),
      'aria-label': d.rotulo,
    });
    raiz.appendChild(deslizante);
  }
  raiz.appendChild(el('div', { class: 'controle-ajuda' }, d.ajuda));
  pai.appendChild(raiz);

  const minC = d.minCampo ?? d.min;
  const maxC = d.maxCampo ?? d.max;
  const aplicar = (interno: number) => {
    let v = Math.min(maxC, Math.max(minC, interno));
    if (d.inteiro) v = Math.round(v);
    d.definir(v);
  };

  deslizante?.addEventListener('input', () => aplicar(Number((deslizante as HTMLInputElement).value) / escala));
  const confirmarCampo = () => {
    const v = lerNumero(campo.value) / escala;
    if (!Number.isFinite(v) || v < minC - 1e-12 || v > maxC + 1e-12 || (d.inteiro && Math.abs(v - Math.round(v)) > 1e-9)) {
      campo.classList.add('invalido');
      const faixa = `${num(minC * escala, d.inteiro ? 0 : casas)} a ${num(maxC * escala, d.inteiro ? 0 : casas)}`;
      campo.title = `Use um valor ${d.inteiro ? 'inteiro ' : ''}de ${faixa}`;
      avisar(`${d.rotulo}: use um valor ${d.inteiro ? 'inteiro ' : ''}de ${faixa}.`, 'aviso');
      return;
    }
    campo.classList.remove('invalido');
    campo.title = '';
    aplicar(v);
  };
  campo.addEventListener('change', confirmarCampo);
  campo.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter') confirmarCampo();
    if (ev.key === 'Escape') atualizar();
    ev.stopPropagation();
  });
  padrao.addEventListener('click', () => aplicar(d.padrao()));

  function atualizar() {
    if (d.chave) {
      const t = verificadorTrava(d.chave);
      campo.disabled = t;
      if (deslizante) deslizante.disabled = t;
      padrao.disabled = t;
      raiz.classList.toggle('desabilitado', t);
      raiz.title = t ? 'Fixo durante a temporada do campeonato' : '';
    }
    const v = d.obter();
    if (document.activeElement !== campo) {
      campo.value = num(v * escala, d.inteiro ? 0 : casas);
      campo.classList.remove('invalido');
    }
    if (deslizante) deslizante.value = String(v * escala);
    padrao.classList.toggle('alterado', Math.abs(v - d.padrao()) > 1e-12);
  }
  atualizar();
  if (d.chave) controlesComChave.push({ chave: d.chave, atualizar });
  return {
    raiz,
    atualizar,
    habilitar(v: boolean) {
      campo.disabled = !v;
      if (deslizante) deslizante.disabled = !v;
      padrao.disabled = !v;
      raiz.classList.toggle('desabilitado', !v);
    },
  };
}

export function criarInterruptor(
  pai: HTMLElement,
  rotulo: string,
  ajuda: string,
  obter: () => boolean,
  definir: (v: boolean) => void,
  avancado = false,
  chave?: string,
): Controle {
  const raiz = el('div', { class: `controle${avancado ? ' avancado' : ''}` });
  const caixa = el('input', { type: 'checkbox', role: 'switch' });
  raiz.append(el('label', { class: 'interruptor' }, caixa, el('span', { class: 'trilho-interruptor' }), rotulo), el('div', { class: 'controle-ajuda' }, ajuda));
  caixa.addEventListener('change', () => definir(caixa.checked));
  pai.appendChild(raiz);
  const atualizar = () => {
    caixa.checked = obter();
    if (chave) {
      const t = verificadorTrava(chave);
      caixa.disabled = t;
      raiz.classList.toggle('desabilitado', t);
    }
  };
  atualizar();
  if (chave) controlesComChave.push({ chave, atualizar });
  return {
    raiz,
    atualizar,
    habilitar(v) {
      caixa.disabled = !v;
    },
  };
}

/** Seção com título; recolhível quando `recolhivel` é informado (true = aberta). */
export function criarSecao(pai: HTMLElement, titulo: string, acoes: HTMLElement[] = [], opcoes: { recolhivel?: boolean; avancado?: boolean } = {}): HTMLElement {
  if (opcoes.recolhivel !== undefined) {
    const d = el('details', { class: `secao recolhivel${opcoes.avancado ? ' avancado' : ''}` });
    d.open = opcoes.recolhivel;
    const resumo = el('summary', { class: 'secao-titulo' }, el('span', { class: 'titulo-com-seta' }, icone('abrir', 14), titulo));
    if (acoes.length) resumo.appendChild(el('span', { class: 'acoes' }, ...acoes));
    d.appendChild(resumo);
    pai.appendChild(d);
    return d;
  }
  const s = el('section', { class: `secao${opcoes.avancado ? ' avancado' : ''}` });
  const t = el('h3', { class: 'secao-titulo' }, titulo);
  if (acoes.length) t.appendChild(el('span', { class: 'acoes' }, ...acoes));
  s.appendChild(t);
  pai.appendChild(s);
  return s;
}

export function criarObservar(pai: HTMLElement, itens: (string | Node)[], aberto = false, titulo = 'O que observar'): HTMLElement {
  const d = el('details', { class: 'observar' });
  if (aberto) d.open = true;
  const ul = el('ul', {});
  for (const i of itens) ul.appendChild(el('li', {}, i));
  d.append(el('summary', {}, icone('olho', 15), titulo), ul);
  pai.appendChild(d);
  return d;
}

export interface Metrica {
  definir(v: string, classe?: '' | 'ok' | 'erro' | 'aviso'): void;
}

export function criarMetricas(pai: HTMLElement, rotulos: string[]): Metrica[] {
  const grade = el('div', { class: 'metricas' });
  pai.appendChild(grade);
  return rotulos.map((r) => {
    const valor = el('div', { class: 'metrica-valor' }, '-');
    grade.appendChild(el('div', { class: 'metrica' }, el('div', { class: 'metrica-rotulo' }, r), valor));
    return {
      definir(v: string, classe = '') {
        valor.textContent = v;
        valor.dataset.estado = classe;
      },
    };
  });
}

export function botao(rotulo: string, aoClicar: () => void, classe = 'botao', titulo = '', ic?: NomeIcone): HTMLButtonElement {
  const b = el('button', { type: 'button', class: classe, title: titulo });
  if (ic) b.appendChild(icone(ic, 15));
  if (rotulo) b.appendChild(document.createTextNode(rotulo));
  b.addEventListener('click', aoClicar);
  return b;
}

// Avisos (toasts)

export type TipoAviso = 'sucesso' | 'info' | 'aviso' | 'erro' | 'ok' | '';

const ICONE_AVISO: Record<string, NomeIcone> = { sucesso: 'sucesso', info: 'info', aviso: 'aviso', erro: 'alerta' };

/**
 * Mostra um aviso breve no canto da tela. `acao` acrescenta um botão (por
 * exemplo, "Desfazer"). Avisos com a mesma chave substituem o anterior.
 */
export function avisar(texto: string, tipo: TipoAviso = 'info', opcoes: { acao?: { rotulo: string; executar: () => void }; chave?: string; duracao?: number } = {}): void {
  const t = tipo === 'ok' ? 'sucesso' : tipo === '' ? 'info' : tipo;
  const container = document.getElementById('avisos');
  if (!container) return;
  if (opcoes.chave) container.querySelector(`[data-chave="${opcoes.chave}"]`)?.remove();
  const a = el('div', { class: `aviso t-${t}`, role: t === 'erro' ? 'alert' : 'status' }, icone(ICONE_AVISO[t], 17), el('span', { class: 'aviso-texto' }, texto));
  if (opcoes.chave) a.dataset.chave = opcoes.chave;
  if (opcoes.acao) {
    const acao = opcoes.acao;
    a.appendChild(botao(acao.rotulo, () => {
      acao.executar();
      a.remove();
    }, 'aviso-acao'));
  }
  a.appendChild(botao('', () => a.remove(), 'aviso-fechar', 'Fechar', 'fechar'));
  container.appendChild(a);
  while (container.children.length > 3) container.firstChild?.remove();
  // Os avisos ficam num popover para aparecer acima das janelas modais.
  if (container.hasAttribute('popover')) {
    try {
      if (container.matches(':popover-open')) container.hidePopover();
      container.showPopover();
    } catch {
      // Navegador sem suporte a popover: o aviso continua no fluxo normal.
    }
  }
  setTimeout(() => {
    a.classList.add('saindo');
    setTimeout(() => a.remove(), 300);
  }, opcoes.duracao ?? (opcoes.acao ? 6000 : 3200));
}

/** Diálogo de confirmação próprio da página. */
export function confirmar(titulo: string, texto: string, rotuloConfirmar = 'Confirmar', perigo = false): Promise<boolean> {
  return new Promise((resolver) => {
    const dialogo = el('dialog', { class: 'dialogo-confirmacao' });
    const ok = botao(rotuloConfirmar, () => fechar(true), perigo ? 'botao perigo-cheio' : 'botao primario');
    const cancelar = botao('Cancelar', () => fechar(false), 'botao');
    dialogo.append(
      el('h3', {}, icone(perigo ? 'aviso' : 'info', 18), titulo),
      el('p', {}, texto),
      el('div', { class: 'linha-botoes direita' }, cancelar, ok),
    );
    dialogo.addEventListener('cancel', (ev) => {
      ev.preventDefault();
      fechar(false);
    });
    function fechar(v: boolean) {
      dialogo.close();
      dialogo.remove();
      resolver(v);
    }
    document.body.appendChild(dialogo);
    dialogo.showModal();
    cancelar.focus();
  });
}

/** Baixa um arquivo de texto gerado no navegador. */
export function baixarArquivo(nome: string, conteudo: string, tipo = 'text/csv;charset=utf-8'): void {
  const blob = new Blob([conteudo], { type: tipo });
  const url = URL.createObjectURL(blob);
  const a = el('a', { href: url, download: nome });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  avisar(`Arquivo ${nome} gerado.`, 'sucesso');
}
