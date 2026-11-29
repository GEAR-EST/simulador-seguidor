/**
 * Aparência do robô: presets visuais (inspirados em robôs de competição),
 * cores e peças. Só muda o visual; a física continua a do modelo diferencial.
 */

export interface CoresRobo {
  /** Placa de circuito do chassi. */
  placa: string;
  /** Peças impressas em 3D (suportes, haste vazada, duto). */
  impresso: string;
  /** Placa da barra de sensores. */
  barra: string;
  pneu: string;
  aro: string;
  led: string;
  /** Bateria e detalhes. */
  detalhe: string;
}

export interface AparenciaRobo {
  preset: string;
  cores: CoresRobo;
  rodas: 2 | 4;
  barra: 'curva' | 'reta';
  ventoinha: boolean;
  haste: 'simples' | 'dupla';
  /** Asas laterais com LEDs nas pontas. */
  asas: boolean;
}

export interface Preset {
  id: string;
  nome: string;
  descricao: string;
  aparencia: Omit<AparenciaRobo, 'preset'>;
}

export const PRESETS: Preset[] = [
  {
    id: 'placa_azul',
    nome: 'Placa azul',
    descricao: 'Quatro rodas amarelas, hastes brancas e barra vermelha.',
    aparencia: {
      cores: { placa: '#1e40af', impresso: '#f4f4f5', barra: '#dc2626', pneu: '#facc15', aro: '#22d3ee', led: '#ff3b30', detalhe: '#7c3aed' },
      rodas: 4, barra: 'reta', ventoinha: false, haste: 'dupla', asas: false,
    },
  },
  {
    id: 'classico',
    nome: 'Clássico',
    descricao: 'Placa escura, barra curva azul e ventoinha.',
    aparencia: {
      cores: { placa: '#23272e', impresso: '#e9eaec', barra: '#2563eb', pneu: '#1b1d21', aro: '#9aa1ab', led: '#ff3b30', detalhe: '#2563eb' },
      rodas: 2, barra: 'curva', ventoinha: true, haste: 'dupla', asas: false,
    },
  },
  {
    id: 'impresso_preto',
    nome: 'Impresso preto',
    descricao: 'Chassi impresso em 3D, haste vazada e barra branca.',
    aparencia: {
      cores: { placa: '#f1f1ee', impresso: '#1f2124', barra: '#f1f1ee', pneu: '#151515', aro: '#2b2b2b', led: '#ef4444', detalhe: '#e11d74' },
      rodas: 4, barra: 'reta', ventoinha: false, haste: 'simples', asas: false,
    },
  },
  {
    id: 'placa_branca',
    nome: 'Placa branca',
    descricao: 'Placa branca larga com asas, rodas duplas e ventoinha.',
    aparencia: {
      cores: { placa: '#f8fafc', impresso: '#2a2a2a', barra: '#f8fafc', pneu: '#1a1a1a', aro: '#3a3a3a', led: '#ef4444', detalhe: '#111111' },
      rodas: 4, barra: 'reta', ventoinha: true, haste: 'simples', asas: true,
    },
  },
  {
    id: 'neon',
    nome: 'Neon roxo',
    descricao: 'Tudo preto, LEDs roxos e barra curva.',
    aparencia: {
      cores: { placa: '#18181b', impresso: '#18181b', barra: '#1c1c20', pneu: '#111111', aro: '#3f3f46', led: '#c026d3', detalhe: '#a855f7' },
      rodas: 4, barra: 'curva', ventoinha: true, haste: 'simples', asas: true,
    },
  },
];

export const ROTULOS_CORES: Record<keyof CoresRobo, string> = {
  placa: 'Placa do chassi',
  impresso: 'Peças impressas',
  barra: 'Barra de sensores',
  pneu: 'Pneus',
  aro: 'Aros',
  led: 'LEDs',
  detalhe: 'Bateria e detalhes',
};

const CHAVE = 'seguidor.aparencia.v2';

function dePreset(p: Preset): AparenciaRobo {
  return { preset: p.id, ...structuredClone(p.aparencia) };
}

export class LojaAparencia {
  valor: AparenciaRobo;
  private readonly ouvintes = new Set<(a: AparenciaRobo) => void>();

  constructor() {
    let v = dePreset(PRESETS[0]);
    try {
      const bruto = localStorage.getItem(CHAVE);
      if (bruto) {
        const salvo = JSON.parse(bruto) as Partial<AparenciaRobo>;
        v = { ...v, ...salvo, cores: { ...v.cores, ...salvo.cores } };
      }
    } catch {
      // Usa o padrão.
    }
    this.valor = v;
  }

  aoMudar(f: (a: AparenciaRobo) => void): void {
    this.ouvintes.add(f);
  }

  definir(parcial: Partial<AparenciaRobo>): void {
    this.valor = { ...this.valor, ...parcial, preset: parcial.preset ?? 'personalizado' };
    this.notificar();
  }

  definirCor(chave: keyof CoresRobo, cor: string): void {
    this.valor = { ...this.valor, preset: 'personalizado', cores: { ...this.valor.cores, [chave]: cor } };
    this.notificar();
  }

  aplicarPreset(id: string): void {
    const p = PRESETS.find((x) => x.id === id);
    if (!p) return;
    this.valor = dePreset(p);
    this.notificar();
  }

  private notificar(): void {
    try {
      localStorage.setItem(CHAVE, JSON.stringify(this.valor));
    } catch {
      // Sem armazenamento.
    }
    for (const f of this.ouvintes) f(this.valor);
  }
}
