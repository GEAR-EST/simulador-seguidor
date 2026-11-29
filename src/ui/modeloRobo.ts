/**
 * Modelo 3D do robô, com presets e peças trocáveis (ver aparencia.ts):
 * placa de circuito com componentes, bateria e fios, motores com engrenagem,
 * rodas com pneu e aro (2 ou 4), ventoinha opcional, haste vazada ou dupla e
 * barra de sensores reta ou curva com LEDs que acendem com a leitura.
 * Referencial local: x para a frente, y para cima, z para a direita do robô.
 * O visual não altera a física, que é a do modelo diferencial.
 */
import * as THREE from 'three';
import { NUM_SENSORES, type ParametrosRobo } from '../nucleo/parametros';
import { posicaoLateralSensor } from '../nucleo/sensores';
import { PRESETS, type AparenciaRobo } from './aparencia';

export interface OpcoesModelo {
  /** Robô fantasma: semitransparente, simplificado, de uma cor só. */
  fantasma?: boolean;
  cor?: number;
  opacidade?: number;
  aparencia?: AparenciaRobo;
}

const COR_METAL = 0xb8bec6;
const COR_CHIP = 0x15171b;
const ALTURA_PLACA = 0.017;

export class ModeloRobo {
  readonly grupo = new THREE.Group();
  private corpo = new THREE.Group();
  private readonly fantasma: boolean;
  private readonly opcoes: OpcoesModelo;
  private robo: ParametrosRobo;
  private aparencia: AparenciaRobo;
  private leds: THREE.MeshStandardMaterial[] = [];
  private helice: THREE.Object3D | null = null;
  private readonly destaque: THREE.Mesh;
  private materiais: THREE.Material[] = [];

  constructor(robo: ParametrosRobo, opcoes: OpcoesModelo = {}) {
    this.robo = { ...robo };
    this.opcoes = opcoes;
    this.fantasma = !!opcoes.fantasma;
    this.aparencia = opcoes.aparencia ?? { preset: PRESETS[0].id, ...structuredClone(PRESETS[0].aparencia) };
    this.destaque = new THREE.Mesh(
      new THREE.RingGeometry(0.13, 0.148, 56),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.95, depthWrite: false }),
    );
    this.destaque.rotation.x = -Math.PI / 2;
    this.destaque.position.set(0.04, 0.0016, 0);
    this.destaque.visible = false;
    this.grupo.add(this.destaque);
    this.construir();
  }

  // Construção

  private mat(cor: string | number, extra: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial {
    const m = this.fantasma
      ? new THREE.MeshStandardMaterial({
          color: this.opcoes.cor ?? 0x2563eb, transparent: true, opacity: this.opcoes.opacidade ?? 0.3, depthWrite: false, roughness: 0.8,
        })
      : new THREE.MeshStandardMaterial({ color: cor, roughness: 0.55, metalness: 0.05, ...extra });
    this.materiais.push(m);
    return m;
  }

  private construir(): void {
    this.grupo.remove(this.corpo);
    this.descartarCorpo();
    this.corpo = new THREE.Group();
    this.leds = [];
    this.helice = null;
    if (this.fantasma) this.construirSimplificado();
    else this.construirDetalhado();
    this.grupo.add(this.corpo);
  }

  /** Versão leve para os fantasmas do algoritmo genético. */
  private construirSimplificado(): void {
    const m = this.mat(0);
    const L = this.robo.distanciaSensores;
    const b = this.robo.distanciaRodas;
    const r = this.robo.diametroRoda / 2;
    const placa = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.004, 0.125), m);
    placa.position.set(-0.005, ALTURA_PLACA, 0);
    this.corpo.add(placa);
    const xs = this.aparencia.rodas === 4 ? [-0.02, 0.02] : [0];
    for (const lado of [-1, 1]) {
      for (const x of xs) {
        const roda = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.02, 14), m);
        roda.rotation.x = Math.PI / 2;
        roda.position.set(x, r, (lado * b) / 2);
        this.corpo.add(roda);
      }
    }
    const haste = new THREE.Mesh(new THREE.BoxGeometry(Math.max(0.001, L - 0.06), 0.003, 0.024), m);
    haste.position.set((L + 0.05) / 2, 0.012, 0);
    this.corpo.add(haste);
    const meia = posicaoLateralSensor(0, this.robo) + 0.012;
    const barra = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.003, 2 * meia), m);
    barra.position.set(L, 0.009, 0);
    this.corpo.add(barra);
  }

  private construirDetalhado(): void {
    const ap = this.aparencia;
    const c = ap.cores;
    const L = this.robo.distanciaSensores;
    const b = this.robo.distanciaRodas;
    const raioRoda = this.robo.diametroRoda / 2;
    const mPlaca = this.mat(c.placa, { roughness: 0.45 });
    const mImpresso = this.mat(c.impresso, { roughness: 0.85 });
    const mBarra = this.mat(c.barra, { roughness: 0.45 });
    const mPneu = this.mat(c.pneu, { roughness: 0.95 });
    const mAro = this.mat(c.aro, { metalness: 0.3, roughness: 0.5 });
    const mDetalhe = this.mat(c.detalhe, { roughness: 0.6 });
    const mMetal = this.mat(COR_METAL, { metalness: 0.75, roughness: 0.35 });
    const mChip = this.mat(COR_CHIP, { roughness: 0.4 });
    const mCobre = this.mat(0xc9a227, { metalness: 0.8, roughness: 0.3 });

    // Placa do chassi com furos de fixação.
    const forma = retanguloArredondado(-0.058, 0.05, -0.064, 0.064, 0.014);
    for (const [x, z] of [[-0.048, -0.054], [-0.048, 0.054], [0.04, -0.054], [0.04, 0.054]]) {
      const f = new THREE.Path();
      f.absarc(x, z, 0.0022, 0, Math.PI * 2, true);
      forma.holes.push(f);
    }
    this.corpo.add(placaExtrudada(forma, 0.0016, mPlaca, ALTURA_PLACA));

    // Asas laterais com LEDs nas pontas.
    if (ap.asas) {
      const asa = retanguloArredondado(0.026, 0.044, -0.118, 0.118, 0.008);
      this.corpo.add(placaExtrudada(asa, 0.0016, mPlaca, ALTURA_PLACA + 0.0002));
      for (const lado of [-1, 1]) {
        const mLed = this.mat(c.led, { emissive: new THREE.Color(c.led), emissiveIntensity: 1.6 });
        this.corpo.add(caixa(0.007, 0.002, 0.005, mLed, 0.035, ALTURA_PLACA + 0.0025, lado * 0.111));
      }
    }

    // Parafusos nos cantos.
    for (const [x, z] of [[-0.048, -0.054], [-0.048, 0.054], [0.04, -0.054], [0.04, 0.054]]) {
      const p = cilindroY(0.0028, 0.0022, mMetal, x, ALTURA_PLACA + 0.0027, z);
      this.corpo.add(p);
    }

    // Microcontrolador, drivers, capacitores, barra de pinos, botão e LED de estado.
    const topo = ALTURA_PLACA + 0.0016;
    this.corpo.add(caixa(0.034, 0.0022, 0.02, this.mat(0x0f3d6e, { roughness: 0.4 }), 0.018, topo + 0.0011, 0));
    this.corpo.add(caixa(0.012, 0.0015, 0.012, mChip, 0.018, topo + 0.0029, 0));
    for (const lado of [-1, 1]) {
      this.corpo.add(caixa(0.009, 0.0014, 0.009, mChip, 0.022, topo + 0.0007, lado * 0.035));
      this.corpo.add(cilindroY(0.0028, 0.006, this.mat(0x1f2937), -0.006, topo + 0.003, lado * 0.022));
      this.corpo.add(cilindroY(0.0028, 0.0004, mMetal, -0.006, topo + 0.0062, lado * 0.022));
    }
    for (let k = 0; k < 6; k++) {
      this.corpo.add(caixa(0.0025, 0.0025, 0.0025, mChip, 0.038, topo + 0.0012, -0.008 + k * 0.0026));
      this.corpo.add(caixa(0.0006, 0.004, 0.0006, mCobre, 0.038, topo + 0.0035, -0.008 + k * 0.0026));
    }
    this.corpo.add(caixa(0.006, 0.002, 0.006, mChip, -0.05, topo + 0.001, -0.03));
    this.corpo.add(cilindroY(0.0018, 0.0018, this.mat(0xe5e7eb), -0.05, topo + 0.0028, -0.03));
    const mLedEstado = this.mat(c.led, { emissive: new THREE.Color(c.led), emissiveIntensity: 1.2 });
    this.corpo.add(caixa(0.002, 0.001, 0.0016, mLedEstado, -0.05, topo + 0.0005, 0.03));

    // Bateria com fita e fios.
    const xBat = -0.03;
    const yBat = topo + 0.008;
    this.corpo.add(caixa(0.022, 0.012, 0.07, mDetalhe, xBat, yBat, 0));
    this.corpo.add(caixa(0.0225, 0.0122, 0.012, this.mat(0xe5e7eb, { roughness: 0.9 }), xBat, yBat, 0.016));
    this.corpo.add(caixa(0.0235, 0.0126, 0.006, mImpresso, xBat, yBat, -0.022));
    this.corpo.add(fio([[xBat + 0.006, yBat + 0.004, -0.035], [xBat + 0.02, yBat + 0.016, -0.03], [0.012, topo + 0.006, -0.01]], 0.0012, this.mat(0xdc2626)));
    this.corpo.add(fio([[xBat + 0.002, yBat + 0.004, -0.035], [xBat + 0.016, yBat + 0.013, -0.024], [0.01, topo + 0.006, -0.004]], 0.0012, this.mat(0x111111)));
    this.corpo.add(caixa(0.008, 0.005, 0.005, this.mat(0xeab308), 0.008, topo + 0.0035, -0.012));

    // Motores, suportes impressos, engrenagens e rodas.
    const xsRodas = ap.rodas === 4 ? [-0.019, 0.019] : [0];
    for (const lado of [-1, 1]) {
      for (const x of xsRodas) {
        const zRoda = (lado * b) / 2;
        this.corpo.add(cilindroZ(0.0065, 0.026, mMetal, x, raioRoda, lado * (b / 2 - 0.03)));
        this.corpo.add(caixa(0.016, 0.014, 0.012, mImpresso, x, raioRoda, lado * (b / 2 - 0.042)));
        const engrenagem = new THREE.Mesh(engrenagemGeo(raioRoda * 0.82, 20, 0.003), this.mat(0x2b2b2b, { roughness: 0.7 }));
        engrenagem.rotation.y = lado > 0 ? 0 : Math.PI;
        engrenagem.position.set(x, raioRoda, zRoda - lado * 0.0125);
        this.corpo.add(engrenagem);
        this.corpo.add(roda(raioRoda, 0.02, mPneu, mAro, x, zRoda, lado));
      }
    }

    // Ventoinha central: duto, anel, hélice e motor.
    if (ap.ventoinha) {
      const xv = 0.005;
      const yv = topo + 0.012;
      const duto = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.02, 36, 1, true), this.mat(c.impresso, { side: THREE.DoubleSide, roughness: 0.85 }));
      duto.position.set(xv, yv, 0);
      this.corpo.add(duto);
      const anel = new THREE.Mesh(new THREE.TorusGeometry(0.0225, 0.0022, 8, 40), mDetalhe);
      anel.rotation.x = Math.PI / 2;
      anel.position.set(xv, yv + 0.01, 0);
      this.corpo.add(anel);
      const helice = new THREE.Group();
      const mPa = this.mat(0x9ca3af, { metalness: 0.3 });
      for (let k = 0; k < 7; k++) {
        const pa = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.0012, 0.006), mPa);
        pa.position.x = 0.01;
        pa.rotation.x = 0.45;
        const braco = new THREE.Group();
        braco.rotation.y = (k * 2 * Math.PI) / 7;
        braco.add(pa);
        helice.add(braco);
      }
      helice.add(cilindroY(0.006, 0.006, mDetalhe, 0, 0.001, 0));
      helice.position.set(xv, yv + 0.002, 0);
      this.corpo.add(helice);
      this.helice = helice;
      this.corpo.add(cilindroY(0.009, 0.01, mMetal, xv, yv - 0.007, 0));
    }

    // Haste até a barra de sensores.
    const xIni = 0.046;
    const xFim = L - 0.012;
    if (ap.haste === 'dupla') {
      for (const lado of [-1, 1]) {
        const a = new THREE.Vector3(xIni, ALTURA_PLACA + 0.003, lado * 0.034);
        const bb = new THREE.Vector3(xFim, 0.011, lado * 0.026);
        this.corpo.add(barraEntre(a, bb, 0.0022, mImpresso));
        this.corpo.add(caixa(0.008, 0.006, 0.008, mImpresso, xIni, ALTURA_PLACA + 0.003, lado * 0.034));
      }
      // Cabo plano colorido entre a placa e a barra.
      this.corpo.add(caboPlano(new THREE.Vector3(0.03, topo + 0.003, 0), new THREE.Vector3(xFim, 0.0125, 0), 0.012, true, this.materiais));
    } else if (xFim > xIni + 0.01) {
      const comp = xFim - xIni;
      for (const lado of [-1, 1]) this.corpo.add(caixa(comp, 0.004, 0.005, mImpresso, xIni + comp / 2, 0.012, lado * 0.0115));
      const n = Math.max(1, Math.round(comp / 0.03));
      for (let k = 0; k <= n; k++) this.corpo.add(caixa(0.004, 0.0035, 0.028, mImpresso, xIni + (k * comp) / n, 0.012, 0));
      this.corpo.add(caixa(0.012, 0.006, 0.03, mImpresso, xIni, ALTURA_PLACA, 0));
      this.corpo.add(caboPlano(new THREE.Vector3(0.03, topo + 0.003, 0), new THREE.Vector3(xFim, 0.0145, 0), 0.008, false, this.materiais));
    }

    // Barra de sensores.
    const meia = posicaoLateralSensor(0, this.robo) + 0.014;
    const yBarra = 0.008;
    if (ap.barra === 'curva') {
      const raioCurva = 0.15;
      const ang = Math.asin(Math.min(0.95, meia / raioCurva));
      const f = new THREE.Shape();
      f.absarc(0, 0, raioCurva + 0.009, -ang, ang, false);
      f.absarc(0, 0, raioCurva - 0.009, ang, -ang, true);
      f.closePath();
      const pcb = placaExtrudada(f, 0.0016, mBarra, yBarra);
      pcb.position.x = L - raioCurva;
      this.corpo.add(pcb);
    } else {
      this.corpo.add(placaExtrudada(retanguloArredondado(L - 0.008, L + 0.009, -meia, meia, 0.004), 0.0016, mBarra, yBarra));
    }
    // Suporte central da barra e patim.
    this.corpo.add(caixa(0.012, 0.006, 0.016, mImpresso, L - 0.008, yBarra + 0.004, 0));
    this.corpo.add(cilindroY(0.0016, 0.002, mMetal, L - 0.012, yBarra + 0.0075, -0.005));
    this.corpo.add(cilindroY(0.0016, 0.002, mMetal, L - 0.012, yBarra + 0.0075, 0.005));
    const patim = new THREE.Mesh(new THREE.SphereGeometry(0.004, 12, 8), mMetal);
    patim.position.set(L - 0.004, yBarra - 0.003, 0);
    this.corpo.add(patim);

    for (let i = 0; i < NUM_SENSORES; i++) {
      const z = -posicaoLateralSensor(i, this.robo);
      this.corpo.add(caixa(0.004, 0.0016, 0.0042, mChip, L + 0.002, yBarra + 0.0024, z));
      const led = new THREE.MeshStandardMaterial({ color: 0x2a0d0d, emissive: new THREE.Color(c.led), emissiveIntensity: 0 });
      this.materiais.push(led);
      this.leds.push(led);
      this.corpo.add(caixa(0.0022, 0.0012, 0.0018, led, L - 0.0035, yBarra + 0.0022, z));
    }

    this.corpo.traverse((o) => {
      if (o instanceof THREE.Mesh) o.castShadow = true;
    });
  }

  private descartarCorpo(): void {
    this.corpo.traverse((o) => {
      if (o instanceof THREE.Mesh) o.geometry.dispose();
    });
    for (const m of this.materiais) m.dispose();
    this.materiais = [];
  }

  // Atualização

  atualizarRobo(robo: ParametrosRobo): void {
    const mudou =
      robo.distanciaSensores !== this.robo.distanciaSensores ||
      robo.espacamentoSensores !== this.robo.espacamentoSensores ||
      robo.distanciaRodas !== this.robo.distanciaRodas ||
      robo.diametroRoda !== this.robo.diametroRoda;
    this.robo = { ...robo };
    if (mudou) this.construir();
  }

  definirAparencia(ap: AparenciaRobo): void {
    this.aparencia = structuredClone(ap);
    this.construir();
  }

  /** Posiciona o robô a partir da pose da pista (x, y no plano, theta). */
  definirPose(x: number, y: number, theta: number): void {
    this.grupo.position.set(x, 0, -y);
    this.grupo.rotation.y = theta;
  }

  /** Acende os LEDs conforme as leituras (0 a 1000). */
  definirLeituras(leituras: ArrayLike<number>): void {
    for (let i = 0; i < this.leds.length; i++) this.leds[i].emissiveIntensity = (leituras[i] / 1000) * 2.6;
  }

  girarHelice(dt: number): void {
    if (this.helice) this.helice.rotation.y += dt * 40;
  }

  definirDestaque(ativo: boolean): void {
    this.destaque.visible = ativo;
  }

  descartar(): void {
    this.descartarCorpo();
    this.destaque.geometry.dispose();
    (this.destaque.material as THREE.Material).dispose();
  }
}

// Peças

function caixa(dx: number, dy: number, dz: number, m: THREE.Material, x: number, y: number, z: number): THREE.Mesh {
  const c = new THREE.Mesh(new THREE.BoxGeometry(dx, dy, dz), m);
  c.position.set(x, y, z);
  return c;
}

function cilindroY(r: number, h: number, m: THREE.Material, x: number, y: number, z: number): THREE.Mesh {
  const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 16), m);
  c.position.set(x, y, z);
  return c;
}

function cilindroZ(r: number, comp: number, m: THREE.Material, x: number, y: number, z: number): THREE.Mesh {
  const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, comp, 18), m);
  c.rotation.x = Math.PI / 2;
  c.position.set(x, y, z);
  return c;
}

/** Forma plana (plano x-z do robô) extrudada para cima a partir de y. */
function placaExtrudada(forma: THREE.Shape, espessura: number, m: THREE.Material, y: number): THREE.Mesh {
  const malha = new THREE.Mesh(new THREE.ExtrudeGeometry(forma, { depth: espessura, bevelEnabled: false, curveSegments: 20 }), m);
  // A forma usa (x, z); girar -90 graus em x leva o eixo y da forma para -z.
  malha.rotation.x = -Math.PI / 2;
  malha.scale.y = -1;
  malha.position.y = y;
  return malha;
}

function retanguloArredondado(x0: number, x1: number, z0: number, z1: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(x0 + r, z0);
  s.lineTo(x1 - r, z0);
  s.quadraticCurveTo(x1, z0, x1, z0 + r);
  s.lineTo(x1, z1 - r);
  s.quadraticCurveTo(x1, z1, x1 - r, z1);
  s.lineTo(x0 + r, z1);
  s.quadraticCurveTo(x0, z1, x0, z1 - r);
  s.lineTo(x0, z0 + r);
  s.quadraticCurveTo(x0, z0, x0 + r, z0);
  return s;
}

/** Pneu com bordas arredondadas (torno) e aro com raios. */
function roda(raio: number, largura: number, mPneu: THREE.Material, mAro: THREE.Material, x: number, z: number, lado: number): THREE.Group {
  const g = new THREE.Group();
  const ri = raio * 0.68;
  const c = largura * 0.22;
  const pts: THREE.Vector2[] = [];
  const meio = largura / 2;
  pts.push(new THREE.Vector2(ri, -meio));
  for (let k = 0; k <= 6; k++) {
    const a = -Math.PI / 2 + (k / 6) * (Math.PI / 2);
    pts.push(new THREE.Vector2(raio - c + c * Math.cos(a), -meio + c + c * Math.sin(a)));
  }
  for (let k = 0; k <= 6; k++) {
    const a = (k / 6) * (Math.PI / 2);
    pts.push(new THREE.Vector2(raio - c + c * Math.cos(a), meio - c + c * Math.sin(a)));
  }
  pts.push(new THREE.Vector2(ri, meio));
  const pneu = new THREE.Mesh(new THREE.LatheGeometry(pts, 36), mPneu);
  pneu.rotation.x = Math.PI / 2;
  g.add(pneu);
  const aro = new THREE.Mesh(new THREE.CylinderGeometry(ri, ri, largura * 0.86, 28), mAro);
  aro.rotation.x = Math.PI / 2;
  g.add(aro);
  // Raios na face externa.
  for (let k = 0; k < 5; k++) {
    const raioAro = new THREE.Mesh(new THREE.BoxGeometry(ri * 1.7, ri * 0.22, 0.0015), mAro);
    raioAro.rotation.z = (k * Math.PI) / 5;
    raioAro.position.z = lado * (largura * 0.44);
    g.add(raioAro);
  }
  g.position.set(x, raio, z);
  return g;
}

/** Engrenagem plana (perfil com dentes), no plano x-y, extrudada em z. */
function engrenagemGeo(raio: number, dentes: number, espessura: number): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  const rExt = raio;
  const rInt = raio * 0.88;
  for (let k = 0; k < dentes * 4; k++) {
    const a = (k / (dentes * 4)) * Math.PI * 2;
    const r = k % 4 === 1 || k % 4 === 2 ? rExt : rInt;
    if (k === 0) s.moveTo(r * Math.cos(a), r * Math.sin(a));
    else s.lineTo(r * Math.cos(a), r * Math.sin(a));
  }
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: espessura, bevelEnabled: false });
  geo.translate(0, 0, -espessura / 2);
  return geo;
}

function barraEntre(a: THREE.Vector3, b: THREE.Vector3, raio: number, m: THREE.Material): THREE.Mesh {
  const dir = b.clone().sub(a);
  const c = new THREE.Mesh(new THREE.CylinderGeometry(raio, raio, dir.length(), 10), m);
  c.position.copy(a).add(b).multiplyScalar(0.5);
  c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return c;
}

function fio(pontos: number[][], raio: number, m: THREE.Material): THREE.Mesh {
  const curva = new THREE.CatmullRomCurve3(pontos.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
  return new THREE.Mesh(new THREE.TubeGeometry(curva, 16, raio, 6, false), m);
}

/** Cabo plano (fita) entre a placa e a barra; colorido (arco-íris) ou branco. */
function caboPlano(a: THREE.Vector3, b: THREE.Vector3, largura: number, colorido: boolean, materiais: THREE.Material[]): THREE.Group {
  const g = new THREE.Group();
  const cores = colorido ? [0x8b4513, 0xdc2626, 0xf97316, 0xeab308, 0x16a34a, 0x2563eb, 0x7c3aed, 0x6b7280] : [0xf3f4f6];
  const meio = a.clone().lerp(b, 0.5);
  meio.y += 0.02;
  const curva = new THREE.QuadraticBezierCurve3(a, meio, b);
  const n = cores.length;
  cores.forEach((cor, i) => {
    const off = ((i + 0.5) / n - 0.5) * largura;
    const pts = curva.getPoints(16).map((p) => new THREE.Vector3(p.x, p.y, p.z + off));
    const m = new THREE.MeshStandardMaterial({ color: cor, roughness: 0.7 });
    materiais.push(m);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, (largura / n) * 0.5, 4, false), m));
  });
  return g;
}
