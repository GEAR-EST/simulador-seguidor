/**
 * Controlador PID discreto, executado a cada período T com retentor de ordem zero.
 *   u[k] = Kp e[k] + Ki T soma(e) + Kd (e[k] - e[k-1]) / T
 * O erro usado é o medido d amostras antes (atraso de leitura).
 */

export interface SaidaPID {
  u: number;
  p: number;
  i: number;
  d: number;
  /** Erro efetivamente usado pelo controlador (após o atraso). */
  erro: number;
}

export class ControladorPID {
  kp: number;
  ki: number;
  kd: number;
  readonly periodo: number;
  readonly atraso: number;
  private soma = 0;
  private anterior = 0;
  private primeiro = true;
  private readonly fila: number[] = [];

  constructor(kp: number, ki: number, kd: number, periodo: number, atraso: number) {
    this.kp = kp;
    this.ki = ki;
    this.kd = kd;
    this.periodo = periodo;
    this.atraso = Math.max(0, Math.round(atraso));
  }

  reiniciar(): void {
    this.soma = 0;
    this.anterior = 0;
    this.primeiro = true;
    this.fila.length = 0;
  }

  /** Executa uma amostra do controlador com o erro medido agora. */
  passo(erroMedido: number): SaidaPID {
    // Atraso de d amostras: no início, a fila é preenchida com a primeira medida.
    if (this.fila.length === 0) for (let k = 0; k < this.atraso; k++) this.fila.push(erroMedido);
    this.fila.push(erroMedido);
    const e = this.fila.shift() as number;

    if (this.primeiro) {
      this.anterior = e;
      this.primeiro = false;
    }
    this.soma += e;
    const p = this.kp * e;
    const i = this.ki * this.periodo * this.soma;
    const d = (this.kd * (e - this.anterior)) / this.periodo;
    this.anterior = e;
    return { u: p + i + d, p, i, d, erro: e };
  }
}
