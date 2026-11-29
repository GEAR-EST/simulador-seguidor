/**
 * Componentes de interface: controle numérico com deslizante, interruptor,
 * seções, bloco "O que observar", métricas e avisos.
 */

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

export interface DefControle {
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
  const raiz = el('div', { class: 'controle' });
  const rotulo = el('label', { class: 'controle-rotulo' }, d.rotulo, d.unidade ? el('small', {}, ` (${d.unidade})`) : '');
  const campo = el('input', { type: 'text', inputmode: 'decimal', 'aria-label': d.rotulo });
  const padrao = el('button', { type: 'button', class: 'botao-padrao', title: 'Voltar ao valor padrão' }, 'padrão');
  const deslizante = el('input', {
    type: 'range',
    min: String(d.min * escala),
    max: String(d.max * escala),
    step: String(d.passo * escala),
    'aria-label': d.rotulo,
  });
  const ajuda = el('div', { class: 'controle-ajuda' }, d.ajuda);
  raiz.append(el('div', { class: 'controle-linha' }, rotulo, campo, padrao), deslizante, ajuda);
  pai.appendChild(raiz);

  const minC = d.minCampo ?? d.min;
  const maxC = d.maxCampo ?? d.max;
  const aplicar = (interno: number) => {
    let v = Math.min(maxC, Math.max(minC, interno));
    if (d.inteiro) v = Math.round(v);
    d.definir(v);
  };

  deslizante.addEventListener('input', () => aplicar(Number(deslizante.value) / escala));
  const confirmarCampo = () => {
    const v = lerNumero(campo.value) / escala;
    if (!Number.isFinite(v) || v < minC - 1e-12 || v > maxC + 1e-12) {
      campo.classList.add('invalido');
      campo.title = `Informe um valor entre ${num(minC * escala, casas)} e ${num(maxC * escala, casas)}`;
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
    const v = d.obter();
    if (document.activeElement !== campo) {
      campo.value = num(v * escala, d.inteiro ? 0 : casas);
      campo.classList.remove('invalido');
    }
    deslizante.value = String(v * escala);
    padrao.classList.toggle('alterado', Math.abs(v - d.padrao()) > 1e-12);
  }
  atualizar();
  return {
    raiz,
    atualizar,
    habilitar(v: boolean) {
      campo.disabled = !v;
      deslizante.disabled = !v;
      padrao.disabled = !v;
      raiz.style.opacity = v ? '1' : '0.5';
    },
  };
}

export function criarInterruptor(
  pai: HTMLElement,
  rotulo: string,
  ajuda: string,
  obter: () => boolean,
  definir: (v: boolean) => void,
): Controle {
  const raiz = el('div', { class: 'controle' });
  const caixa = el('input', { type: 'checkbox' });
  raiz.append(el('label', { class: 'interruptor' }, caixa, rotulo), el('div', { class: 'controle-ajuda' }, ajuda));
  caixa.addEventListener('change', () => definir(caixa.checked));
  pai.appendChild(raiz);
  const atualizar = () => {
    caixa.checked = obter();
  };
  atualizar();
  return {
    raiz,
    atualizar,
    habilitar(v) {
      caixa.disabled = !v;
    },
  };
}

export function criarSecao(pai: HTMLElement, titulo: string, acoes: HTMLElement[] = []): HTMLElement {
  const s = el('section', { class: 'secao' });
  const t = el('h3', { class: 'secao-titulo' }, titulo);
  if (acoes.length) t.appendChild(el('span', { class: 'acoes' }, ...acoes));
  s.appendChild(t);
  pai.appendChild(s);
  return s;
}

export function criarObservar(pai: HTMLElement, itens: string[], aberto = false): HTMLElement {
  const d = el('details', { class: 'observar' });
  if (aberto) d.open = true;
  const ul = el('ul', {});
  for (const i of itens) ul.appendChild(el('li', {}, i));
  d.append(el('summary', {}, 'O que observar'), ul);
  pai.appendChild(d);
  return d;
}

export interface Metrica {
  definir(v: string, classe?: string): void;
}

export function criarMetricas(pai: HTMLElement, rotulos: string[]): Metrica[] {
  const grade = el('div', { class: 'metricas' });
  pai.appendChild(grade);
  return rotulos.map((r) => {
    const valor = el('div', { class: 'metrica-valor' }, '-');
    grade.appendChild(el('div', { class: 'metrica' }, el('div', { class: 'metrica-rotulo' }, r), valor));
    return {
      definir(v: string, classe?: string) {
        valor.textContent = v;
        valor.style.color = classe === 'erro' ? 'var(--erro)' : classe === 'ok' ? 'var(--ok)' : '';
      },
    };
  });
}

export function botao(rotulo: string, aoClicar: () => void, classe = 'botao', titulo = ''): HTMLButtonElement {
  const b = el('button', { type: 'button', class: classe, title: titulo }, rotulo);
  b.addEventListener('click', aoClicar);
  return b;
}

let containerAvisos: HTMLElement | null = null;

/** Mostra um aviso breve sobre o palco. */
export function avisar(texto: string, tipo: '' | 'erro' | 'ok' = '', duracao = 2600): void {
  containerAvisos ??= document.getElementById('avisos');
  if (!containerAvisos) return;
  const a = el('div', { class: `aviso ${tipo}` }, texto);
  containerAvisos.appendChild(a);
  while (containerAvisos.children.length > 3) containerAvisos.firstChild?.remove();
  setTimeout(() => {
    a.style.opacity = '0';
    setTimeout(() => a.remove(), 300);
  }, duracao);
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
}
