// Emblemas do apelido da dupla, em papel recortado: a mesma família do avião
// e das artes dos encontros (sombra deslocada, face clara, vinco de luz e
// detalhe em tinta). Um quadrado de 96 unidades serve à cena e ao cartaz.

export type CamadaEmblema = {
  d: string;
  cor: string;
  /** Com largura, a camada é traço; sem, é recorte preenchido. */
  traco?: number;
  opacidade?: number;
  /** Recorte de papel recebe o grão; traços e sombras, não. */
  grao?: boolean;
};

type Ponto = readonly [number, number];

const TINTA = "#243526";
const CREME = "#fff7d8";
const LUZ = "#fffded";
const FAGULHA = "#f5f5dc";
const SOMBRA = "#16261d";
const OLIVA = "#9d8d22";

function r(n: number) {
  return Math.round(n * 10) / 10;
}
const ponto = ([x, y]: Ponto) => `${r(x)} ${r(y)}`;
/** Polígono fechado, já no quadrado de 96. */
const poligono = (pontos: readonly Ponto[]) =>
  `M${pontos.map(ponto).join(" L")} Z`;
const linha = (pontos: readonly Ponto[]) => `M${pontos.map(ponto).join(" L")}`;
const deslocar = (pontos: readonly Ponto[], dx: number, dy: number) =>
  pontos.map(([x, y]) => [x + dx, y + dy] as const);
function circulo(cx: number, cy: number, raio: number) {
  return `M${r(cx - raio)} ${r(cy)} A${raio} ${raio} 0 1 0 ${r(cx + raio)} ${r(cy)} A${raio} ${raio} 0 1 0 ${r(cx - raio)} ${r(cy)} Z`;
}

// Abre-caminhos: o avião do cartaz final (ilustracao-cartaz-papel.ts) trazido
// para o quadrado, com as mesmas facetas e cores.
const noQuadrado = (pontos: readonly Ponto[]) =>
  pontos.map(([x, y]) => [48 + (x - 5.5) * 0.38, 50 + (y + 4) * 0.38] as const);
const SILHUETA_AVIAO = noQuadrado([
  [-92, -18],
  [118, -60],
  [70, 92],
  [-5, 82],
  [-16, 18],
]);

const CARREIRA: CamadaEmblema[] = [
  {
    d: "M3 88 Q7 80 14 78 M19 77 Q25 77 27 81 M26 86 Q22 90 18 86 M17 81 Q17 73 25 70 M30 68 Q33 67 36 67",
    cor: FAGULHA,
    traco: 2.6,
    opacidade: 0.85,
  },
  { d: poligono(deslocar(SILHUETA_AVIAO, 1.5, 5.5)), cor: SOMBRA, opacidade: 0.24 },
  { d: poligono(noQuadrado([[-27, -1], [-14, 66], [114, -82]])), cor: "#3f694c", grao: true },
  { d: poligono(noQuadrado([[-14, 66], [48, 29], [114, -82]])), cor: "#548741", grao: true },
  { d: poligono(noQuadrado([[-103, -35], [114, -82], [-27, -1]])), cor: CREME, grao: true },
  { d: poligono(noQuadrado([[-8, 16], [114, -82], [64, 74]])), cor: "#bade7b", grao: true },
  { d: poligono(noQuadrado([[-8, 16], [114, -82], [-14, 66]])), cor: "#ffdf5d", grao: true },
  {
    d: poligono(noQuadrado([[-8, 16], [64, 74], [44, 27], [114, -82]])),
    cor: "#eaffac",
    grao: true,
  },
  { d: linha(noQuadrado([[-102, -35], [114, -82], [-8, 16]])), cor: LUZ, traco: 1.4 },
];

// Bússola própria: caixa redonda com argola, mostrador creme, rosa dos ventos
// em tinta e a agulha de duas cores apontando um norte que é só seu.
const C = 48;
const ANGULO = (20 * Math.PI) / 180;
const ponta = (k: number): Ponto => [C + Math.sin(ANGULO) * k, C - Math.cos(ANGULO) * k];
const lado = (k: number): Ponto => [C + Math.cos(ANGULO) * k, C + Math.sin(ANGULO) * k];
const NORTE = ponta(23);
const SUL = ponta(-23);
const ESQ = lado(-6.5);
const DIR = lado(6.5);
const CENTRO: Ponto = [C, C];

const PESSOAL: CamadaEmblema[] = [
  { d: "M41 15 Q41 4 48 4 Q55 4 55 15", cor: OLIVA, traco: 4.5 },
  { d: circulo(C + 2, C + 6, 37), cor: SOMBRA, opacidade: 0.22 },
  { d: circulo(C, C + 4, 37), cor: OLIVA, grao: true },
  { d: circulo(C, C, 37), cor: "#ffdf5d", grao: true },
  { d: circulo(C, C, 29), cor: CREME, grao: true },
  { d: "M20 39 Q27 18 50 15", cor: LUZ, traco: 2.4 },
  { d: "M48 22 V27 M48 69 V74 M22 48 H27 M69 48 H74", cor: TINTA, traco: 3 },
  {
    d: "M30.2 30.2 L32.3 32.3 M65.8 30.2 L63.7 32.3 M30.2 65.8 L32.3 63.7 M65.8 65.8 L63.7 63.7",
    cor: TINTA,
    traco: 1.8,
    opacidade: 0.55,
  },
  { d: poligono([SUL, ESQ, CENTRO]), cor: "#75988a", grao: true },
  { d: poligono([SUL, CENTRO, DIR]), cor: "#3f694c", grao: true },
  { d: poligono([NORTE, ESQ, CENTRO]), cor: "#F3AD42", grao: true },
  { d: poligono([NORTE, CENTRO, DIR]), cor: "#d9822b", grao: true },
  { d: circulo(C, C, 3.6), cor: TINTA },
  { d: circulo(C - 0.9, C - 0.9, 1.2), cor: LUZ },
];

// Caça-porquês: livro aberto com a pergunta desenhada na página.
const ESTUDOS: CamadaEmblema[] = [
  {
    d: "M8 34 Q28 25 48 35 Q68 25 88 34 V84 Q68 76 48 86 Q28 76 8 84 Z",
    cor: SOMBRA,
    opacidade: 0.22,
  },
  {
    d: "M6 30 Q28 21 48 31 Q68 21 90 30 V79 Q68 71 48 81 Q28 71 6 79 Z",
    cor: "#548741",
    grao: true,
  },
  { d: "M11 25 Q30 16 48 27 V75 Q30 64 11 73 Z", cor: CREME, grao: true },
  { d: "M48 27 Q66 16 85 25 V73 Q66 64 48 75 Z", cor: "#ffe98a", grao: true },
  { d: "M14 26 Q30 18 46 27", cor: LUZ, traco: 2 },
  { d: "M48 27 V75", cor: OLIVA, traco: 2.2 },
  {
    d: "M18 36 Q28 31 40 36 M18 45 Q28 40 40 45 M18 54 Q26 50 34 53",
    cor: TINTA,
    traco: 2.6,
    opacidade: 0.75,
  },
  { d: "M59 39 Q59 31 66.5 31 Q74 31 74 38.5 Q74 44 67 46.5 V52", cor: TINTA, traco: 4.4 },
  { d: circulo(67, 59.5, 2.8), cor: TINTA },
  { d: "M80 10 L84 3 M88 17 L95 15", cor: FAGULHA, traco: 2.6 },
];

// Faz-ponte: ponte de papel sobre a água, com duas pessoas que se encontram no alto.
const CONVIVENCIA: CamadaEmblema[] = [
  {
    d: "M3 76 Q15 70 27 76 T51 76 T75 76 T93 75 V90 Q48 96 3 90 Z",
    cor: "#4ca9c2",
    grao: true,
  },
  {
    d: "M10 76 V53 Q48 21 86 53 V76 H76 V64 Q48 41 20 64 V76 Z",
    cor: SOMBRA,
    opacidade: 0.22,
  },
  { d: "M8 72 V50 Q48 16 88 50 V72 H78 V60 Q48 36 18 60 V72 Z", cor: "#548741", grao: true },
  { d: "M8 66 V46 Q48 12 88 46 V66 H78 V56 Q48 32 18 56 V66 Z", cor: "#bade7b", grao: true },
  { d: "M10 45 Q48 14 86 45", cor: "#eaffac", traco: 2.4 },
  { d: "M3 82 Q15 77 27 82 T51 82 T75 82 T93 81", cor: "#6dc6c6", traco: 3.2 },
  { d: "M24 33 Q24 25 32 25 Q40 25 40 33 Z", cor: "#F3AD42", grao: true },
  { d: circulo(32, 18.5, 5), cor: "#ffdf5d", grao: true },
  { d: "M56 33 Q56 25 64 25 Q72 25 72 33 Z", cor: "#4ca9c2", grao: true },
  { d: circulo(64, 18.5, 5), cor: "#6dc6c6", grao: true },
  { d: "M38 29 Q43 25 47.5 25.5", cor: "#F3AD42", traco: 3.4 },
  { d: "M58 29 Q53 25 48.5 25.5", cor: "#4ca9c2", traco: 3.4 },
  { d: "M44 6 L46 1 M52 6 L50 1", cor: FAGULHA, traco: 2.4 },
];

// Mão na massa: caixa de papel sendo montada, com as abas ainda abertas.
const TOPO: Ponto = [48, 26];
const DIREITA: Ponto = [78, 40];
const FRENTE: Ponto = [48, 54];
const ESQUERDA: Ponto = [18, 40];
const desce = ([x, y]: Ponto, k = 30): Ponto => [x, y + k];

const PROJETOS: CamadaEmblema[] = [
  {
    d: poligono([desce(ESQUERDA, 34), desce(FRENTE, 36), desce(DIREITA, 34), [48, 62]]),
    cor: SOMBRA,
    opacidade: 0.22,
  },
  { d: poligono([ESQUERDA, TOPO, [42, 9], [13, 23]]), cor: "#ccf291", grao: true },
  { d: poligono([TOPO, DIREITA, [84, 24], [54, 9]]), cor: "#bade7b", grao: true },
  { d: poligono([TOPO, DIREITA, FRENTE, ESQUERDA]), cor: "#3f694c" },
  {
    d: poligono([ESQUERDA, FRENTE, desce(FRENTE), desce(ESQUERDA)]),
    cor: "#ffdf5d",
    grao: true,
  },
  {
    d: poligono([FRENTE, DIREITA, desce(DIREITA), desce(FRENTE)]),
    cor: "#d8ae25",
    grao: true,
  },
  { d: poligono([ESQUERDA, FRENTE, [37, 63], [6, 49]]), cor: CREME, grao: true },
  { d: poligono([FRENTE, DIREITA, [91, 49], [60, 63]]), cor: "#fff2b8", grao: true },
  { d: linha([ESQUERDA, FRENTE, DIREITA]), cor: LUZ, traco: 1.8 },
  { d: "M48 64 V84", cor: OLIVA, traco: 1.6, opacidade: 0.8 },
  { d: "M70 8 L74 2 M78 14 L85 12", cor: FAGULHA, traco: 2.4 },
];

// Repertório: estrela de papel dobrada, com as pontas em duas faces.
const MEIO: Ponto = [48, 48];
const PONTAS: Ponto[] = [
  [48, 8],
  [87, 48],
  [48, 88],
  [9, 48],
];
const CANTOS: Ponto[] = [
  [58, 38],
  [58, 58],
  [38, 58],
  [38, 38],
];
const CLARAS = ["#ffdf5d", "#bade7b", "#ffdf5d", "#bade7b"];
const ESCURAS = ["#d8ae25", "#548741", "#d8ae25", "#548741"];

const REPERTORIO: CamadaEmblema[] = [
  {
    d: poligono([[50, 14], [60, 44], [89, 54], [60, 64], [50, 94], [40, 64], [11, 54], [40, 44]]),
    cor: SOMBRA,
    opacidade: 0.22,
  },
  ...PONTAS.flatMap((p, i): CamadaEmblema[] => [
    { d: poligono([p, CANTOS[(i + 3) % 4], MEIO]), cor: CLARAS[i], grao: true },
    { d: poligono([p, MEIO, CANTOS[i]]), cor: ESCURAS[i], grao: true },
  ]),
  { d: "M48 9 L39 38 L10 47", cor: LUZ, traco: 1.6 },
  { d: "M78 12 L80 18 L86 20 L80 22 L78 28 L76 22 L70 20 L76 18 Z", cor: "#F3AD42" },
];

const EMBLEMAS: Record<string, CamadaEmblema[]> = {
  carreira: CARREIRA,
  pessoal: PESSOAL,
  estudos: ESTUDOS,
  convivencia: CONVIVENCIA,
  projetos: PROJETOS,
  repertorio: REPERTORIO,
};

export const camadasDoEmblema = (id: string): CamadaEmblema[] =>
  EMBLEMAS[id] ?? REPERTORIO;

/** O mesmo emblema no canvas do cartaz, no quadrado de 96 já posicionado e escalado. */
export function desenharEmblemaCanvas(ctx: CanvasRenderingContext2D, id: string) {
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const camada of camadasDoEmblema(id)) {
    ctx.globalAlpha = camada.opacidade ?? 1;
    const caminho = new Path2D(camada.d);
    if (camada.traco) {
      ctx.strokeStyle = camada.cor;
      ctx.lineWidth = camada.traco;
      ctx.stroke(caminho);
    } else {
      ctx.fillStyle = camada.cor;
      ctx.fill(caminho);
    }
  }
  ctx.restore();
}
