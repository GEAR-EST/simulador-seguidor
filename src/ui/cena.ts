/**
 * Cena 3D: placa, linha, marca de largada, robôs, trilha e câmeras.
 * Coordenadas da pista (x, y) viram (x, 0, -y) na cena, com y para cima.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { LARGURA_LINHA } from '../nucleo/parametros';
import type { Pista } from '../nucleo/pista';

export type ModoCamera = 'topo' | 'livre' | 'seguir';
export type TemaPista = 'claro' | 'escuro';

const TEMAS: Record<TemaPista, { placa: number; linha: number }> = {
  claro: { placa: 0xf7f7f4, linha: 0x111111 },
  escuro: { placa: 0x161616, linha: 0xf5f5f5 },
};

const MAX_TRILHA = 60000;
const DURACAO_TRANSICAO = 0.8;

interface PoseCamera {
  pos: THREE.Vector3;
  alvo: THREE.Vector3;
}

export class Cena3D {
  readonly renderizador: THREE.WebGLRenderer;
  readonly cena = new THREE.Scene();
  private readonly orto: THREE.OrthographicCamera;
  private readonly persp: THREE.PerspectiveCamera;
  private camAtiva: THREE.Camera;
  private readonly orbita: OrbitControls;
  private readonly container: HTMLElement;
  private grupoPista = new THREE.Group();
  private matPlaca = new THREE.MeshStandardMaterial({ color: TEMAS.claro.placa, roughness: 0.95 });
  private matLinha = new THREE.MeshBasicMaterial({ color: TEMAS.claro.linha });
  private centro = new THREE.Vector3();
  private extensao = { w: 4, h: 4 };

  modoCamera: ModoCamera = 'topo';
  private transicao: { t: number; de: PoseCamera; para: () => PoseCamera; fim: () => void } | null = null;
  /** Alvo seguido pela câmera "seguir": posição e direção do robô. */
  alvoSeguir = { x: 0, y: 0, theta: 0 };
  private poseSeguir: PoseCamera | null = null;

  private readonly trilhaPos = new Float32Array(MAX_TRILHA * 3);
  private trilhaN = 0;
  private readonly trilha: THREE.Line;
  private ultimoPontoTrilha: { x: number; y: number } | null = null;
  private readonly trilhasExtras: THREE.Line[] = [];

  constructor(container: HTMLElement) {
    this.container = container;
    this.renderizador = new THREE.WebGLRenderer({ antialias: true });
    this.renderizador.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderizador.shadowMap.enabled = true;
    this.renderizador.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderizador.setClearColor(0xe9ecef);
    container.prepend(this.renderizador.domElement);

    this.orto = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 100);
    this.orto.up.set(0, 0, -1);
    this.persp = new THREE.PerspectiveCamera(45, 1, 0.01, 200);
    this.camAtiva = this.orto;
    this.orbita = new OrbitControls(this.persp, this.renderizador.domElement);
    this.orbita.enableDamping = true;
    this.orbita.maxPolarAngle = Math.PI / 2 - 0.05;
    this.orbita.minDistance = 0.15;
    this.orbita.maxDistance = 40;
    this.orbita.enabled = false;

    const hemi = new THREE.HemisphereLight(0xffffff, 0xb8bec6, 1.6);
    this.cena.add(hemi);
    const sol = new THREE.DirectionalLight(0xffffff, 1.6);
    sol.position.set(3, 8, 4);
    sol.castShadow = true;
    sol.shadow.mapSize.set(2048, 2048);
    sol.shadow.bias = -0.0005;
    this.cena.add(sol);
    this.cena.add(sol.target);
    this.sol = sol;

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.trilhaPos, 3));
    geo.setDrawRange(0, 0);
    this.trilha = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0x2563eb }));
    this.trilha.frustumCulled = false;
    this.cena.add(this.trilha);
    this.cena.add(this.grupoPista);

    new ResizeObserver(() => this.redimensionar()).observe(container);
    this.renderizador.domElement.addEventListener('wheel', (ev) => this.aplicarRoda(ev), { passive: false });
    this.redimensionar();
  }

  private readonly sol: THREE.DirectionalLight;

  get elemento(): HTMLCanvasElement {
    return this.renderizador.domElement;
  }

  /** Monta a geometria da pista: placa, faixa da linha e marca de largada. */
  definirPista(pista: Pista): void {
    this.cena.remove(this.grupoPista);
    this.grupoPista.traverse((o) => {
      if (o instanceof THREE.Mesh) o.geometry.dispose();
    });
    this.grupoPista = new THREE.Group();
    const { xmin, ymin, xmax, ymax } = pista.def.placa;
    const w = xmax - xmin;
    const h = ymax - ymin;
    this.centro.set((xmin + xmax) / 2, 0, -(ymin + ymax) / 2);
    this.extensao = { w, h };

    const placa = new THREE.Mesh(new THREE.BoxGeometry(w, 0.012, h), this.matPlaca);
    placa.position.set(this.centro.x, -0.006, this.centro.z);
    placa.receiveShadow = true;
    this.grupoPista.add(placa);

    // Faixa da linha: tira de triângulos ao longo das amostras.
    const n = pista.n;
    const pos = new Float32Array(n * 2 * 3);
    const meia = LARGURA_LINHA / 2;
    for (let i = 0; i < n; i++) {
      const nx = -Math.sin(pista.hs[i]);
      const ny = Math.cos(pista.hs[i]);
      pos.set([pista.xs[i] + nx * meia, 0.0004, -(pista.ys[i] + ny * meia)], i * 6);
      pos.set([pista.xs[i] - nx * meia, 0.0004, -(pista.ys[i] - ny * meia)], i * 6 + 3);
    }
    const indices: number[] = [];
    for (let i = 0; i < n - 1; i++) {
      const a = 2 * i;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    const geoLinha = new THREE.BufferGeometry();
    geoLinha.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geoLinha.setIndex(indices);
    const linha = new THREE.Mesh(geoLinha, this.matLinha);
    this.grupoPista.add(linha);

    // Marca de largada (só visual, não é lida pelos sensores).
    const l = pista.poseEm(pista.def.largada);
    const marca = new THREE.Mesh(
      new THREE.PlaneGeometry(0.012, 0.14),
      new THREE.MeshBasicMaterial({ color: 0x2563eb, transparent: true, opacity: 0.75, depthWrite: false }),
    );
    marca.rotation.x = -Math.PI / 2;
    marca.rotation.z = l.theta;
    marca.position.set(l.x, 0.0008, -l.y);
    this.grupoPista.add(marca);

    this.cena.add(this.grupoPista);

    // Sombra cobrindo a placa.
    const cam = this.sol.shadow.camera;
    const r = Math.max(w, h) / 2 + 0.5;
    cam.left = -r;
    cam.right = r;
    cam.top = r;
    cam.bottom = -r;
    cam.updateProjectionMatrix();
    this.sol.position.set(this.centro.x + 2, 8, this.centro.z + 3);
    this.sol.target.position.copy(this.centro);

    this.limparTrilha();
    this.ajustarOrto();
    if (this.modoCamera === 'livre') {
      this.orbita.target.copy(this.centro);
      this.persp.position.copy(this.poseLivre().pos);
    }
  }

  definirTema(tema: TemaPista): void {
    this.matPlaca.color.setHex(TEMAS[tema].placa);
    this.matLinha.color.setHex(TEMAS[tema].linha);
  }

  adicionar(obj: THREE.Object3D): void {
    this.cena.add(obj);
  }

  remover(obj: THREE.Object3D): void {
    this.cena.remove(obj);
  }

  // Trilha do caminho percorrido

  limparTrilha(): void {
    this.trilhaN = 0;
    this.ultimoPontoTrilha = null;
    this.trilha.geometry.setDrawRange(0, 0);
    for (const t of this.trilhasExtras) {
      this.cena.remove(t);
      t.geometry.dispose();
    }
    this.trilhasExtras.length = 0;
  }

  set trilhaVisivel(v: boolean) {
    this.trilha.visible = v;
    for (const t of this.trilhasExtras) t.visible = v;
  }

  adicionarPontoTrilha(x: number, y: number): void {
    const u = this.ultimoPontoTrilha;
    if (u && Math.hypot(x - u.x, y - u.y) < 0.005) return;
    if (this.trilhaN >= MAX_TRILHA) return;
    this.trilhaPos.set([x, 0.0012, -y], this.trilhaN * 3);
    this.trilhaN++;
    this.ultimoPontoTrilha = { x, y };
    const geo = this.trilha.geometry;
    geo.setDrawRange(0, this.trilhaN);
    (geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }

  /** Desenha uma trilha completa de uma vez (por exemplo, a do melhor indivíduo no modo rápido). */
  desenharTrilhaFixa(xs: ArrayLike<number>, ys: ArrayLike<number>, cor = 0x2563eb): void {
    const pos = new Float32Array(xs.length * 3);
    for (let i = 0; i < xs.length; i++) pos.set([xs[i], 0.0014, -ys[i]], i * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const linha = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: cor }));
    linha.visible = this.trilha.visible;
    this.trilhasExtras.push(linha);
    this.cena.add(linha);
  }

  // Câmeras

  private redimensionar(): void {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (w === 0 || h === 0) return;
    this.renderizador.setSize(w, h);
    this.persp.aspect = w / h;
    this.persp.updateProjectionMatrix();
    this.ajustarOrto();
  }

  /** Meia altura visível da vista de cima, com margem. */
  private meiaAlturaTopo(): number {
    const aspecto = this.container.clientWidth / Math.max(1, this.container.clientHeight);
    return Math.max(this.extensao.h / 2, this.extensao.w / 2 / aspecto) * 1.06;
  }

  /** Zoom da vista de cima (1 = pista inteira). Com zoom, a câmera acompanha o robô. */
  zoomTopo = 1;
  private readonly centroTopo = new THREE.Vector3();
  /** Avisado quando o zoom da vista de cima muda. */
  aoMudarZoom: ((zoom: number) => void) | null = null;

  private ajustarOrto(): void {
    const aspecto = this.container.clientWidth / Math.max(1, this.container.clientHeight);
    const mh = this.meiaAlturaTopo() / this.zoomTopo;
    const c = this.zoomTopo > 1.01 ? this.centroTopo : this.centro;
    this.orto.left = -mh * aspecto;
    this.orto.right = mh * aspecto;
    this.orto.top = mh;
    this.orto.bottom = -mh;
    this.orto.position.set(c.x, 30, c.z);
    this.orto.lookAt(c);
    this.orto.updateProjectionMatrix();
  }

  /** Volta a vista de cima para a pista inteira. */
  recentralizar(): void {
    this.zoomTopo = 1;
    this.ajustarOrto();
    this.aoMudarZoom?.(1);
  }

  private aplicarRoda(ev: WheelEvent): void {
    if (this.modoCamera !== 'topo' || this.transicao) return;
    ev.preventDefault();
    const anterior = this.zoomTopo;
    this.zoomTopo = Math.min(15, Math.max(1, this.zoomTopo * (ev.deltaY < 0 ? 1.15 : 1 / 1.15)));
    if (anterior <= 1.01 && this.zoomTopo > 1.01) this.centroTopo.set(this.alvoSeguir.x, 0, -this.alvoSeguir.y);
    this.ajustarOrto();
    this.aoMudarZoom?.(this.zoomTopo);
  }

  /** Pose da câmera perspectiva que reproduz a vista de cima. */
  private poseTopo(): PoseCamera {
    const dist = this.meiaAlturaTopo() / Math.tan(THREE.MathUtils.degToRad(this.persp.fov / 2));
    return { pos: new THREE.Vector3(this.centro.x, dist, this.centro.z + 0.001), alvo: this.centro.clone() };
  }

  private poseLivre(): PoseCamera {
    const r = Math.max(this.extensao.w, this.extensao.h);
    return {
      pos: new THREE.Vector3(this.centro.x, r * 0.75, this.centro.z + r * 0.85),
      alvo: this.centro.clone(),
    };
  }

  private poseSeguirAlvo(): PoseCamera {
    const { x, y, theta } = this.alvoSeguir;
    const atras = 0.42;
    return {
      pos: new THREE.Vector3(x - atras * Math.cos(theta), 0.3, -(y - atras * Math.sin(theta))),
      alvo: new THREE.Vector3(x + 0.35 * Math.cos(theta), 0, -(y + 0.35 * Math.sin(theta))),
    };
  }

  definirCamera(modo: ModoCamera): void {
    if (modo !== 'topo' && this.zoomTopo !== 1) this.recentralizar();
    if (modo === this.modoCamera && !this.transicao) return;
    const anterior = this.modoCamera;
    this.modoCamera = modo;
    this.orbita.enabled = false;
    // A transição sempre usa a câmera perspectiva; a vista de cima passa a ortográfica no fim.
    let de: PoseCamera;
    if (this.camAtiva === this.orto || anterior === 'topo') de = this.poseTopo();
    else de = { pos: this.persp.position.clone(), alvo: this.alvoAtualPersp() };
    this.camAtiva = this.persp;
    const para = modo === 'topo' ? () => this.poseTopo() : modo === 'livre' ? () => this.poseLivre() : () => this.poseSeguirAlvo();
    this.transicao = {
      t: 0,
      de,
      para,
      fim: () => {
        if (modo === 'topo') this.camAtiva = this.orto;
        if (modo === 'livre') {
          this.orbita.target.copy(this.centro);
          this.orbita.enabled = true;
        }
        if (modo === 'seguir') this.poseSeguir = this.poseSeguirAlvo();
      },
    };
  }

  private alvoPersp = new THREE.Vector3();

  private alvoAtualPersp(): THREE.Vector3 {
    if (this.modoCamera === 'livre' || this.orbita.enabled) return this.orbita.target.clone();
    return this.alvoPersp.clone();
  }

  private aplicarPose(p: PoseCamera): void {
    this.persp.position.copy(p.pos);
    this.persp.up.set(0, 1, 0);
    this.persp.lookAt(p.alvo);
    this.alvoPersp.copy(p.alvo);
  }

  renderizar(dt: number): void {
    if (this.transicao) {
      const tr = this.transicao;
      tr.t = Math.min(1, tr.t + dt / DURACAO_TRANSICAO);
      const k = tr.t * tr.t * (3 - 2 * tr.t);
      const para = tr.para();
      this.aplicarPose({ pos: tr.de.pos.clone().lerp(para.pos, k), alvo: tr.de.alvo.clone().lerp(para.alvo, k) });
      if (tr.t >= 1) {
        this.transicao = null;
        tr.fim();
      }
    } else if (this.modoCamera === 'seguir') {
      const alvo = this.poseSeguirAlvo();
      const atual = this.poseSeguir ?? alvo;
      const a = 1 - Math.exp(-dt * 10);
      atual.pos.lerp(alvo.pos, a);
      atual.alvo.lerp(alvo.alvo, a);
      this.poseSeguir = atual;
      this.aplicarPose(atual);
    } else if (this.modoCamera === 'topo' && this.zoomTopo > 1.01) {
      // Com zoom, a vista de cima acompanha o robô suavemente.
      const a = 1 - Math.exp(-dt * 16);
      this.centroTopo.lerp(new THREE.Vector3(this.alvoSeguir.x, 0, -this.alvoSeguir.y), a);
      this.ajustarOrto();
    } else if (this.modoCamera === 'livre') {
      this.orbita.update();
    }
    this.renderizador.render(this.cena, this.camAtiva);
  }
}
