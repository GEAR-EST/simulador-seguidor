/**
 * Modelo 3D do robô: chassi baixo e compacto, rodas largas, ventoinha central,
 * haste com barra de sensores curvada e LEDs que acendem com a leitura.
 * Referencial local: x para a frente, y para cima, z para a direita do robô.
 * O visual tem 2 rodas motrizes e um apoio dianteiro; a física é a do modelo diferencial.
 */
import * as THREE from 'three';
import { NUM_SENSORES, type ParametrosRobo } from '../nucleo/parametros';
import { posicaoLateralSensor } from '../nucleo/sensores';

const COR_CHASSI = 0xe9eaec;
const COR_PLACA = 0x262a31;
const COR_DESTAQUE = 0x2563eb;
const COR_PNEU = 0x1b1d21;
const COR_CUBO = 0x9aa1ab;
const COR_LED = 0xff3b30;

export interface OpcoesModelo {
  /** Robô fantasma: semitransparente, de uma cor só, sem sombra. */
  fantasma?: boolean;
  cor?: number;
  opacidade?: number;
}

export class ModeloRobo {
  readonly grupo = new THREE.Group();
  private readonly materiais: THREE.Material[] = [];
  private readonly leds: THREE.MeshStandardMaterial[] = [];
  private readonly helice = new THREE.Group();
  private haste: THREE.Group = new THREE.Group();
  private barra: THREE.Group = new THREE.Group();
  private readonly destaque: THREE.Mesh;
  private readonly fantasma: boolean;
  private readonly rodas: THREE.Object3D[] = [];
  private robo: ParametrosRobo;

  constructor(robo: ParametrosRobo, opcoes: OpcoesModelo = {}) {
    this.robo = { ...robo };
    this.fantasma = !!opcoes.fantasma;
    const mat = (cor: number, extra: THREE.MeshStandardMaterialParameters = {}) => {
      const m = this.fantasma
        ? new THREE.MeshStandardMaterial({
            color: opcoes.cor ?? COR_DESTAQUE,
            transparent: true,
            opacity: opcoes.opacidade ?? 0.28,
            depthWrite: false,
            roughness: 0.8,
          })
        : new THREE.MeshStandardMaterial({ color: cor, roughness: 0.6, metalness: 0.05, ...extra });
      this.materiais.push(m);
      return m;
    };

    // Chassi: placa inferior arredondada e placa de circuito por cima.
    const forma = retanguloArredondado(-0.055, 0.05, -0.068, 0.068, 0.02);
    const base = new THREE.Mesh(
      new THREE.ExtrudeGeometry(forma, { depth: 0.004, bevelEnabled: false }),
      mat(COR_CHASSI),
    );
    base.rotation.x = Math.PI / 2;
    base.position.y = 0.014;
    this.grupo.add(base);
    const formaPlaca = retanguloArredondado(-0.045, 0.042, -0.05, 0.05, 0.012);
    const placa = new THREE.Mesh(
      new THREE.ExtrudeGeometry(formaPlaca, { depth: 0.002, bevelEnabled: false }),
      mat(COR_PLACA),
    );
    placa.rotation.x = Math.PI / 2;
    placa.position.y = 0.02;
    this.grupo.add(placa);

    // Rodas largas e motores.
    for (const lado of [-1, 1]) {
      const roda = new THREE.Group();
      const raio = robo.diametroRoda / 2;
      const pneu = new THREE.Mesh(new THREE.CylinderGeometry(raio, raio, 0.022, 28), mat(COR_PNEU, { roughness: 0.95 }));
      pneu.rotation.x = Math.PI / 2;
      roda.add(pneu);
      const cubo = new THREE.Mesh(new THREE.CylinderGeometry(raio * 0.55, raio * 0.55, 0.023, 20), mat(COR_CUBO, { metalness: 0.4 }));
      cubo.rotation.x = Math.PI / 2;
      roda.add(cubo);
      roda.position.set(0, raio, (lado * robo.distanciaRodas) / 2);
      this.grupo.add(roda);
      this.rodas.push(roda);
      const motor = new THREE.Mesh(new THREE.CylinderGeometry(0.0065, 0.0065, 0.03, 16), mat(COR_CUBO, { metalness: 0.5 }));
      motor.rotation.x = Math.PI / 2;
      motor.position.set(0, raio, lado * 0.052);
      this.grupo.add(motor);
    }

    // Apoio dianteiro.
    const apoio = new THREE.Mesh(new THREE.SphereGeometry(0.006, 12, 8), mat(COR_CUBO));
    apoio.position.set(0.04, 0.006, 0);
    this.grupo.add(apoio);

    // Ventoinha central: duto e hélice.
    const duto = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.022, 32, 1, true), mat(COR_PLACA, { side: THREE.DoubleSide }));
    duto.position.set(-0.008, 0.032, 0);
    this.grupo.add(duto);
    const anel = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.0025, 8, 32), mat(COR_DESTAQUE));
    anel.rotation.x = Math.PI / 2;
    anel.position.set(-0.008, 0.043, 0);
    this.grupo.add(anel);
    const pa = mat(COR_CUBO);
    for (let k = 0; k < 5; k++) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.019, 0.0015, 0.007), pa);
      p.position.x = 0.0105;
      p.rotation.x = 0.4;
      const braco = new THREE.Group();
      braco.rotation.y = (k * 2 * Math.PI) / 5;
      braco.add(p);
      this.helice.add(braco);
    }
    this.helice.position.set(-0.008, 0.036, 0);
    this.grupo.add(this.helice);

    // Anel de destaque no chão (usado para o melhor indivíduo do AG).
    this.destaque = new THREE.Mesh(
      new THREE.RingGeometry(0.11, 0.125, 48),
      new THREE.MeshBasicMaterial({ color: COR_DESTAQUE, transparent: true, opacity: 0.85, depthWrite: false }),
    );
    this.destaque.rotation.x = -Math.PI / 2;
    this.destaque.position.set(0.03, 0.0015, 0);
    this.destaque.visible = false;
    this.grupo.add(this.destaque);

    this.construirHasteEBarra(mat);
    if (!this.fantasma) {
      this.grupo.traverse((o) => {
        if (o instanceof THREE.Mesh && o !== this.destaque) o.castShadow = true;
      });
    }
  }

  /** Haste e barra de sensores; refeitas quando L muda. */
  private construirHasteEBarra(mat?: (cor: number, extra?: THREE.MeshStandardMaterialParameters) => THREE.MeshStandardMaterial): void {
    const criar = mat ?? ((cor: number) => this.novoMaterial(cor));
    this.grupo.remove(this.haste);
    this.grupo.remove(this.barra);
    this.haste = new THREE.Group();
    this.barra = new THREE.Group();
    this.leds.length = 0;
    const L = this.robo.distanciaSensores;

    // Duas hastes que partem do chassi e convergem na barra.
    const matHaste = criar(COR_CUBO, { metalness: 0.3 });
    for (const lado of [-1, 1]) {
      const a = new THREE.Vector3(0.04, 0.017, lado * 0.035);
      const b = new THREE.Vector3(L - 0.008, 0.009, lado * 0.028);
      const comp = a.distanceTo(b);
      const h = new THREE.Mesh(new THREE.BoxGeometry(comp, 0.003, 0.006), matHaste);
      h.position.copy(a).add(b).multiplyScalar(0.5);
      h.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x);
      h.rotation.z = Math.atan2(b.y - a.y, Math.hypot(b.x - a.x, b.z - a.z));
      this.haste.add(h);
    }

    // Barra curvada: faixa em arco cujo vértice fica na linha dos sensores.
    const raioCurva = 0.16;
    const meia = posicaoLateralSensor(0, this.robo) + 0.014;
    const ang = Math.asin(Math.min(0.95, meia / raioCurva));
    const forma = new THREE.Shape();
    const rIn = raioCurva - 0.009;
    const rOut = raioCurva + 0.009;
    // A forma fica no plano XY e é girada para o chão; y da forma vira -z do robô.
    forma.absarc(0, 0, rOut, -ang, ang, false);
    forma.absarc(0, 0, rIn, ang, -ang, true);
    forma.closePath();
    const pcb = new THREE.Mesh(new THREE.ExtrudeGeometry(forma, { depth: 0.0016, bevelEnabled: false, curveSegments: 24 }), criar(COR_DESTAQUE));
    pcb.rotation.x = -Math.PI / 2;
    pcb.position.set(L - raioCurva, 0.008, 0);
    this.barra.add(pcb);

    for (let i = 0; i < NUM_SENSORES; i++) {
      const lateral = posicaoLateralSensor(i, this.robo);
      const m = this.fantasma
        ? (this.materiais[0] as THREE.MeshStandardMaterial)
        : new THREE.MeshStandardMaterial({ color: 0x3a1010, emissive: COR_LED, emissiveIntensity: 0 });
      if (!this.fantasma) {
        this.materiais.push(m);
        this.leds.push(m);
      }
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.0018, 0.0035), m);
      led.position.set(L, 0.0105, -lateral);
      this.barra.add(led);
    }
    if (!this.fantasma) {
      for (const g of [this.haste, this.barra]) g.traverse((o) => o instanceof THREE.Mesh && (o.castShadow = true));
    }
    this.grupo.add(this.haste);
    this.grupo.add(this.barra);
  }

  private novoMaterial(cor: number): THREE.MeshStandardMaterial {
    const base = this.materiais[0] as THREE.MeshStandardMaterial;
    const m = this.fantasma ? base : new THREE.MeshStandardMaterial({ color: cor, roughness: 0.6 });
    if (!this.fantasma) this.materiais.push(m);
    return m;
  }

  atualizarRobo(robo: ParametrosRobo): void {
    const mudouL = robo.distanciaSensores !== this.robo.distanciaSensores || robo.espacamentoSensores !== this.robo.espacamentoSensores;
    this.robo = { ...robo };
    for (const [k, roda] of this.rodas.entries()) roda.position.z = ((k === 0 ? -1 : 1) * robo.distanciaRodas) / 2;
    if (mudouL) this.construirHasteEBarra();
  }

  /** Posiciona o robô a partir da pose da pista (x, y no plano, theta). */
  definirPose(x: number, y: number, theta: number): void {
    this.grupo.position.set(x, 0, -y);
    this.grupo.rotation.y = theta;
  }

  /** Acende os LEDs conforme as leituras (0 a 1000). */
  definirLeituras(leituras: ArrayLike<number>): void {
    for (let i = 0; i < this.leds.length; i++) this.leds[i].emissiveIntensity = (leituras[i] / 1000) * 2.2;
  }

  girarHelice(dt: number): void {
    this.helice.rotation.y += dt * 40;
  }

  definirDestaque(ativo: boolean): void {
    this.destaque.visible = ativo;
  }

  descartar(): void {
    this.grupo.traverse((o) => {
      if (o instanceof THREE.Mesh) o.geometry.dispose();
    });
    for (const m of this.materiais) m.dispose();
    (this.destaque.material as THREE.Material).dispose();
  }
}

/** Retângulo de cantos arredondados no plano XY, com y da forma mapeado para z do robô. */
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
