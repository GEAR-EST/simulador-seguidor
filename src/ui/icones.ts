/**
 * Ícones vetoriais (Lucide), empacotados no site.
 */
import {
  Activity, Bot, ChevronLeft, ChevronRight, BookOpen, Camera, ChevronDown, CircleAlert, CircleCheck, Download, Dna, ExternalLink, Eye, Flag, Gauge,
  GripVertical, History, Info, Keyboard, Lock, Map, Palette, PanelRightClose, PanelRightOpen, Pause, Play, Repeat, RotateCcw,
  Route, Settings, SkipForward, SlidersHorizontal, Square, Target, Trash2, TriangleAlert, Trophy, Undo2, Video, X,
  createElement, type IconNode,
} from 'lucide';

const MAPA = {
  atividade: Activity, voltar: ChevronLeft, avancar: ChevronRight, robo: Bot, manual: BookOpen, camera: Camera, abrir: ChevronDown, alerta: CircleAlert,
  sucesso: CircleCheck, baixar: Download, dna: Dna, externo: ExternalLink, olho: Eye, bandeira: Flag, medidor: Gauge,
  arrastar: GripVertical, historico: History, info: Info, teclado: Keyboard, cadeado: Lock, mapa: Map, paleta: Palette,
  recolher: PanelRightClose, expandir: PanelRightOpen, pausar: Pause, iniciar: Play, repetir: Repeat, reiniciar: RotateCcw,
  trilha: Route, engrenagem: Settings, pular: SkipForward, ajustes: SlidersHorizontal, parar: Square, alvo: Target,
  lixeira: Trash2, aviso: TriangleAlert, trofeu: Trophy, desfazer: Undo2, video: Video, fechar: X,
} satisfies Record<string, IconNode>;

export type NomeIcone = keyof typeof MAPA;

export function icone(nome: NomeIcone, tamanho = 16): SVGElement {
  const svg = createElement(MAPA[nome]);
  svg.setAttribute('width', String(tamanho));
  svg.setAttribute('height', String(tamanho));
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('icone');
  return svg;
}
