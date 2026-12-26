import type { LizaEstado } from "./tipos";
import type { Ponto } from "./use-olhar";

// Expressões da Liza: cada estado é uma pose (olhar, pálpebra, sobrancelha,
// boca, bochecha e postura). Puro, sem React; quem desenha é liza-blob.

export type Boca = "sorriso" | "o" | "aberta" | "reta" | "onda" | "triste" | "falando";
export type Forma = "oval" | "arco" | "aperto" | "fenda";
/** alto: quanto sobe (unidades do viewBox); giro em graus: positivo sobe o
 *  canto interno (aflita, acolhedora), negativo desce (brava) */
export type PoseSobrancelha = { alto: number; giro: number } | null;

export type Pose = {
  alvo: Ponto | null;
  sx: number;
  sy: number;
  palpebra: number;
  forma: Forma;
  /** forma só do olho direito: é assim que ela dá uma piscadela */
  formaDir?: Forma;
  boca: Boca;
  /** escala e deslocamento da boca (o bico pensativo vai pro lado) */
  bocaEscala: number;
  bocaX: number;
  sobrEsq: PoseSobrancelha;
  sobrDir: PoseSobrancelha;
  /** curvatura do topo só do olho direito: o "hmm" de quem está pensando é
      a pálpebra descendo, não o olho inteiro diminuindo */
  topoDir: number;
  /** bochecha rosada (0–1) */
  bochecha: number;
  /** olhos brilhando: o "deu certo" */
  brilhoExtra: boolean;
  /** curvatura do topo do olho: 1 = redondo; <1 a pálpebra desce em curva */
  olhoTopo: number;
  /** curvatura da base: <1 e ela sobe, o olho que sorri */
  olhoBaixo: number;
  /** inclinação do olho em graus, espelhada: positivo derruba o canto
      EXTERNO (sono, carinho); negativo derruba o interno e lê como raiva */
  olhoTilt: number;
  corpo: { sx: number; sy: number; rotate: number };
};

export const BASE: Pose = {
  alvo: null,
  sx: 1,
  sy: 1,
  palpebra: -0.35,
  forma: "oval",
  boca: "sorriso",
  bocaEscala: 1,
  bocaX: 0,
  sobrEsq: null,
  sobrDir: null,
  topoDir: 1,
  bochecha: 0,
  brilhoExtra: false,
  olhoTopo: 1,
  olhoBaixo: 1,
  olhoTilt: 0,
  corpo: { sx: 1, sy: 1, rotate: 0 },
};

/** Humor de bichinho: camada interna, por cima do `estado` externo. Só vale
 *  enquanto ela está de boa; qualquer estado de trabalho sobrescreve. */
export type Humor = "neutro" | "timida" | "cochilo" | "irritado" | "tonto";

const TIMIDA: Pose = { ...BASE, forma: "arco", bochecha: 1, corpo: { sx: 1.03, sy: 0.95, rotate: 0 } };

export function poseDoHumor(humor: Humor): Pose | null {
  switch (humor) {
    case "tonto":
      return { ...BASE, alvo: { x: 0, y: 0 }, forma: "aperto", boca: "onda", corpo: { sx: 1, sy: 0.97, rotate: -3 } };
    case "irritado":
      // sem mudar de cor: vermelho é a cor de risco da interface
      return {
        ...BASE,
        alvo: { x: -0.8, y: 0.1 },
        palpebra: 0.2,
        olhoBaixo: 0.8,
        boca: "o",
        bocaEscala: 0.6,
        bocaX: -1.5,
        sobrEsq: { alto: -3, giro: -14 },
        sobrDir: { alto: -3, giro: -14 },
        corpo: { sx: 1.04, sy: 0.95, rotate: -3 },
      };
    case "timida":
      return TIMIDA;
    case "cochilo":
      return { ...BASE, alvo: { x: 0, y: 0.35 }, forma: "fenda", boca: "o", bocaEscala: 0.6, olhoTilt: 6, corpo: { sx: 1, sy: 0.96, rotate: -2 } };
    default:
      return null;
  }
}

export const POSE_SORRINDO = TIMIDA;

export function poseDe(estado: LizaEstado, momento: boolean): Pose {
  switch (estado) {
    case "atento":
      // a atenção vem do corpo inclinado e da sobrancelha, não do olho maior
      // (escalar o olho lia como susto)
      return {
        ...BASE,
        alvo: { x: 0.2, y: -0.25 },
        olhoBaixo: 0.95,
        sobrEsq: { alto: 1.5, giro: 0 },
        sobrDir: { alto: 1.5, giro: 0 },
        corpo: { sx: 1, sy: 1, rotate: 5 },
      };
    case "ouvindo":
      // a pessoa está digitando: olha pro campo e inclina a cabeça
      return {
        ...BASE,
        alvo: { x: -0.35, y: 0.75 },
        palpebra: 0.02,
        bocaEscala: 0.85,
        sobrEsq: { alto: 1, giro: 4 },
        sobrDir: { alto: 1, giro: 4 },
        corpo: { sx: 1, sy: 1, rotate: -4 },
      };
    case "aberto":
      return momento
        ? { ...BASE, alvo: { x: 0, y: -0.2 }, forma: "arco", boca: "aberta", bochecha: 1 }
        // acenou, acomodou: solta o olhar pra acompanhar quem está com ela
        : BASE;
    case "consultando":
      // uma sobrancelha sobe com o olho, a pálpebra do outro desce
      return {
        ...BASE,
        alvo: { x: 0.6, y: -0.8 },
        palpebra: -0.1,
        boca: "o",
        bocaEscala: 0.75,
        bocaX: 2.6,
        olhoTopo: 1.12,
        topoDir: 0.66,
        olhoBaixo: 0.88,
        sobrEsq: { alto: 3, giro: 5 },
        sobrDir: { alto: -2, giro: -3 },
      };
    case "escrevendo":
      // concentração: pálpebra a meio caminho, olhar de quem lê com atenção
      return { ...BASE, alvo: { x: 0, y: 0.3 }, sy: 0.92, palpebra: 0.08, olhoBaixo: 0.85, boca: "reta" };
    case "falando":
      // olha pra quem ouve, com a base do olho subindo: "tô contando coisa"
      return {
        ...BASE,
        alvo: { x: 0, y: 0.15 },
        boca: "falando",
        olhoBaixo: 0.74,
        sobrEsq: { alto: 0.5, giro: 0 },
        sobrDir: { alto: 0.5, giro: 0 },
      };
    case "pronto":
      // deu certo: piscadela, bochecha e olho brilhando
      return momento
        ? { ...BASE, alvo: { x: 0, y: -0.15 }, sx: 1.05, sy: 1.05, formaDir: "arco", boca: "aberta", bochecha: 1, brilhoExtra: true, sobrEsq: { alto: 2, giro: 0 } }
        : BASE;
    case "acolhendo":
      // assunto difícil: olhar macio, sem sorriso aberto e sem drama
      return {
        ...BASE,
        alvo: { x: 0, y: 0.1 },
        palpebra: 0,
        olhoTilt: 4,
        olhoBaixo: 0.92,
        bocaEscala: 0.8,
        sobrEsq: { alto: 0, giro: 12 },
        sobrDir: { alto: 0, giro: 12 },
        corpo: { sx: 1, sy: 1, rotate: -4 },
      };
    case "erro":
      // "ops" curto e assenta num chateado contido: empatia, não drama
      return {
        ...BASE,
        alvo: { x: -0.1, y: 0.3 },
        sx: 0.94,
        sy: 0.94,
        boca: momento ? "o" : "triste",
        bocaEscala: momento ? 0.8 : 1,
        sobrEsq: { alto: 0, giro: 18 },
        sobrDir: { alto: 0, giro: 18 },
        palpebra: 0.04,
        olhoTilt: 5,
        olhoTopo: 0.94,
        corpo: { sx: 1.015, sy: 0.97, rotate: -5 },
      };
    case "sonolento":
      // linha curva pendendo nos cantos externos; preenchida lia como brava
      return { ...BASE, alvo: { x: 0, y: 0.4 }, forma: "fenda", boca: "o", bocaEscala: 0.6, olhoTilt: 6 };
    default:
      return BASE;
  }
}
