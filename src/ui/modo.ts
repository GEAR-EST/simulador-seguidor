/**
 * Modo Básico (padrão) e Avançado. No Básico, elementos marcados com a
 * classe "avancado" ficam ocultos e a interface mostra só o essencial do PID e do AG.
 */
const CHAVE = 'seguidor.modo.v1';
const ouvintes = new Set<(avancado: boolean) => void>();

let avancado = (() => {
  try {
    return localStorage.getItem(CHAVE) === 'avancado';
  } catch {
    return false;
  }
})();

export function modoAvancado(): boolean {
  return avancado;
}

export function definirModoAvancado(v: boolean): void {
  avancado = v;
  document.body.classList.toggle('modo-basico', !v);
  document.body.classList.toggle('modo-avancado', v);
  try {
    localStorage.setItem(CHAVE, v ? 'avancado' : 'basico');
  } catch {
    // Sem armazenamento: vale só nesta sessão.
  }
  for (const f of ouvintes) f(v);
}

export function aoMudarModo(f: (avancado: boolean) => void): void {
  ouvintes.add(f);
}

export function aplicarModoInicial(): void {
  definirModoAvancado(avancado);
}
