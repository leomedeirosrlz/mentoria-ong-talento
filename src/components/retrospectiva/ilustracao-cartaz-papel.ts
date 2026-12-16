import type { PaletaCartaz } from "./cartaz-impresso";

export type TonsIlustracao = {
  creme: string;
  lima: string;
  limaClaro: string;
  amarelo: string;
  amareloSombra: string;
  verdeFolha: string;
  verdeSombra: string;
  escuro: string;
  brilho: string;
  traco: string;
};

type Ponto = readonly [number, number];

type Transform = {
  cx: number;
  cy: number;
  sx: number;
  sy: number;
  rad: number;
};

const TONS_CLAROS: TonsIlustracao = {
  creme: "#fff7d8",
  lima: "#bade7b",
  limaClaro: "#eaffac",
  amarelo: "#ffdf5d",
  amareloSombra: "#9d8d22",
  verdeFolha: "#548741",
  verdeSombra: "#3f694c",
  escuro: "#243526",
  brilho: "#fffded",
  traco: "#243526",
};

const TONS_ESCUROS: TonsIlustracao = {
  creme: "#f7f6df",
  lima: "#ccf291",
  limaClaro: "#eaffac",
  amarelo: "#ffd531",
  amareloSombra: "#b8961c",
  verdeFolha: "#75988a",
  verdeSombra: "#3e6552",
  escuro: "#16261d",
  brilho: "#fffef2",
  traco: "#f3f4ef",
};

export function tonsDaIlustracao(
  papelHex: string,
  paleta?: PaletaCartaz,
): TonsIlustracao {
  const escuro =
    paleta === "petroleo" ||
    paleta === "mata" ||
    papelHex.toLowerCase() === "#183639" ||
    papelHex.toLowerCase() === "#283121";
  return escuro ? TONS_ESCUROS : TONS_CLAROS;
}

let tileGraoEditorial: HTMLCanvasElement | null = null;

function obterTileGraoEditorial(): HTMLCanvasElement | null {
  if (tileGraoEditorial) return tileGraoEditorial;
  if (typeof document === "undefined") return null;
  const tile = document.createElement("canvas");
  tile.width = 128;
  tile.height = 128;
  const g = tile.getContext("2d");
  if (!g) return null;

  const pixels = g.createImageData(128, 128);
  let seed = 918273;
  for (let i = 0; i < pixels.data.length; i += 4) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const n1 = seed >>> 24;
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const n2 = seed >>> 24;
    // Média triangular para grão de papel mais orgânico (menos digital)
    const valor = Math.round((n1 + n2) * 0.5);
    pixels.data.set([valor, Math.max(0, valor - 4), Math.max(0, valor - 10), 255], i);
  }
  g.putImageData(pixels, 0, 0);
  tileGraoEditorial = tile;
  return tile;
}

/**
 * Grão de papel algodão / serigrafia aplicado sobre toda a superfície do cartaz,
 * incluindo o centro, sem depender de imagens externas.
 */
export function aplicarGraoEditorial(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  forca = 0.24,
): void {
  const tile = obterTileGraoEditorial();
  if (!tile) return;
  const padrao = ctx.createPattern(tile, "repeat");
  if (!padrao) return;

  ctx.save();
  ctx.fillStyle = padrao;
  ctx.globalCompositeOperation = "soft-light";
  ctx.globalAlpha = forca;
  ctx.fillRect(0, 0, w, h);

  // Micro-toque quente uniforme para unir ilustrações e tipografia ao papel
  ctx.globalCompositeOperation = "overlay";
  ctx.globalAlpha = forca * 0.34;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

function p(pt: Ponto, t: Transform): [number, number] {
  const cos = Math.cos(t.rad);
  const sin = Math.sin(t.rad);
  const x = pt[0] * t.sx;
  const y = pt[1] * t.sy;
  return [t.cx + x * cos - y * sin, t.cy + x * sin + y * cos];
}

function trazarPoligono(
  ctx: CanvasRenderingContext2D,
  pontos: readonly Ponto[],
  t: Transform,
): void {
  if (!pontos.length) return;
  ctx.beginPath();
  const [x0, y0] = p(pontos[0], t);
  ctx.moveTo(x0, y0);
  for (let i = 1; i < pontos.length; i++) {
    const [xi, yi] = p(pontos[i], t);
    ctx.lineTo(xi, yi);
  }
  ctx.lineTo(x0, y0);
}

type SegmentoCurva =
  | { tipo: "L"; to: Ponto }
  | { tipo: "Q"; cp: Ponto; to: Ponto };

function trazarCurvas(
  ctx: CanvasRenderingContext2D,
  inicio: Ponto,
  segmentos: readonly SegmentoCurva[],
  t: Transform,
  fechar = true,
): void {
  ctx.beginPath();
  const [x0, y0] = p(inicio, t);
  ctx.moveTo(x0, y0);
  for (const seg of segmentos) {
    if (seg.tipo === "L") {
      const [x, y] = p(seg.to, t);
      ctx.lineTo(x, y);
    } else {
      const [cpx, cpy] = p(seg.cp, t);
      const [x, y] = p(seg.to, t);
      ctx.quadraticCurveTo(cpx, cpy, x, y);
    }
  }
  if (fechar) ctx.lineTo(x0, y0);
}

function circulo(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  raio: number,
): void {
  ctx.beginPath();
  ctx.roundRect(cx - raio, cy - raio, raio * 2, raio * 2, raio);
}

/**
 * Desenha números grandes com espaçamento controlado entre dígitos para evitar
 * colisão ou dígitos colados em fontes display.
 */
export function desenharNumeroEditorial(
  ctx: CanvasRenderingContext2D,
  valor: string,
  x: number,
  y: number,
  tamanho: number,
  fonteFamilia: string,
  cor: string,
  opcoes?: {
    peso?: number;
    alinhar?: "left" | "center" | "right";
    trackingEm?: number;
    larguraMax?: number;
  },
): number {
  const peso = opcoes?.peso ?? 600;
  const alinhar = opcoes?.alinhar ?? "left";
  const trackingEm = opcoes?.trackingEm ?? 0.045;
  const chars = Array.from(valor);

  let tam = tamanho;
  const medirTotal = (t: number) => {
    ctx.font = `${peso} ${t}px ${fonteFamilia}`;
    const gap = t * trackingEm;
    const larguras = chars.map((c) => ctx.measureText(c).width);
    const soma =
      larguras.reduce((acc, item) => acc + item, 0) +
      Math.max(0, chars.length - 1) * gap;
    return { larguras, soma, gap };
  };

  let med = medirTotal(tam);
  if (opcoes?.larguraMax && med.soma > opcoes.larguraMax) {
    const fator = opcoes.larguraMax / Math.max(1, med.soma);
    tam = Math.floor(tam * fator);
    med = medirTotal(tam);
  }

  let cursor =
    alinhar === "center"
      ? x - med.soma / 2
      : alinhar === "right"
        ? x - med.soma
        : x;

  ctx.save();
  ctx.font = `${peso} ${tam}px ${fonteFamilia}`;
  ctx.fillStyle = cor;
  ctx.textAlign = "left";
  for (let i = 0; i < chars.length; i++) {
    ctx.fillText(chars[i], cursor, y);
    cursor += med.larguras[i] + med.gap;
  }
  ctx.restore();
  return med.soma;
}

/**
 * Avião de papel autoral (mesma família cromática e geometria dobrada do avião
 * de `arte-encontros.tsx`) com rastro serigrafado em arco.
 */
export function desenharAviaoEditorial(
  ctx: CanvasRenderingContext2D,
  tons: TonsIlustracao,
  opts: { cx: number; cy: number; escala: number; anguloGraus?: number },
): void {
  const t: Transform = {
    cx: opts.cx,
    cy: opts.cy,
    sx: opts.escala,
    sy: opts.escala,
    rad: ((opts.anguloGraus ?? -6) * Math.PI) / 180,
  };

  ctx.save();

  // Rastro serigrafado tracejado saindo da cauda
  const tracos: Array<[Ponto, Ponto, Ponto]> = [
    [[-158, 76], [-134, 61], [-112, 54]],
    [[-98, 51], [-76, 52], [-58, 63]],
    [[-46, 70], [-34, 83], [-48, 92]],
    [[-64, 98], [-82, 84], [-64, 64]],
    [[-48, 52], [-28, 38], [-10, 32]],
  ];
  ctx.strokeStyle = tons.creme;
  ctx.globalAlpha = 0.72;
  ctx.lineCap = "round";
  ctx.lineWidth = Math.max(2, 2.8 * opts.escala);
  for (const [a, cp, b] of tracos) {
    trazarCurvas(ctx, a, [{ tipo: "Q", cp, to: b }], t, false);
    ctx.stroke();
  }

  // Sombra projetada suave de serigrafia sob o avião
  ctx.globalAlpha = 0.22;
  ctx.fillStyle = tons.escuro;
  trazarPoligono(
    ctx,
    [
      [-92, -18],
      [118, -60],
      [70, 92],
      [-5, 82],
      [-16, 18],
    ],
    { ...t, cy: t.cy + 14 * opts.escala, cx: t.cx + 4 * opts.escala },
  );
  ctx.fill();

  ctx.globalAlpha = 1;
  // Facetas do avião (coordenadas centradas em torno de (115, 95) do viewBox 240x210)
  // 1. Dobra interna esquerda (verde acinzentado)
  ctx.fillStyle = tons.verdeSombra;
  trazarPoligono(ctx, [[-27, -1], [-14, 66], [114, -82]], t);
  ctx.fill();

  // 2. Dobra interna inferior (verde folha)
  ctx.fillStyle = tons.verdeFolha;
  trazarPoligono(ctx, [[-14, 66], [48, 29], [114, -82]], t);
  ctx.fill();

  // 3. Asa superior creme (luz principal)
  ctx.fillStyle = tons.creme;
  trazarPoligono(ctx, [[-103, -35], [114, -82], [-27, -1]], t);
  ctx.fill();

  // 4. Asa inferior lima
  ctx.fillStyle = tons.lima;
  trazarPoligono(ctx, [[-8, 16], [114, -82], [64, 74]], t);
  ctx.fill();

  // 5. Vinco interno amarelo vivo
  ctx.fillStyle = tons.amarelo;
  trazarPoligono(ctx, [[-8, 16], [114, -82], [-14, 66]], t);
  ctx.fill();

  // 6. Realce superior da asa dobrada (lima claro)
  ctx.fillStyle = tons.limaClaro;
  trazarPoligono(ctx, [[-8, 16], [64, 74], [44, 27], [114, -82]], t);
  ctx.fill();

  // Aresta luminosa da dobra principal
  ctx.strokeStyle = tons.brilho;
  ctx.lineWidth = Math.max(1.8, 2.2 * opts.escala);
  ctx.lineJoin = "round";
  trazarCurvas(
    ctx,
    [-102, -35],
    [
      { tipo: "L", to: [114, -82] },
      { tipo: "L", to: [-8, 16] },
    ],
    t,
    false,
  );
  ctx.stroke();

  // Contorno serigrafado nítido na ponta para contraste contra qualquer fundo
  ctx.strokeStyle = tons.traco;
  ctx.globalAlpha = 0.24;
  ctx.lineWidth = Math.max(1.2, 1.5 * opts.escala);
  trazarPoligono(
    ctx,
    [
      [-103, -35],
      [114, -82],
      [64, 74],
      [44, 27],
      [-14, 66],
      [-27, -1],
    ],
    t,
  );
  ctx.stroke();

  ctx.restore();
}

/**
 * Balões de diálogo em papel dobrado/recortado (compatível com `Conversa` de
 * `arte-encontros.tsx`) + faíscas serigrafadas.
 */
export function desenharBaloesEditorial(
  ctx: CanvasRenderingContext2D,
  tons: TonsIlustracao,
  opts: { cx: number; cy: number; escala: number },
): void {
  const t: Transform = {
    cx: opts.cx,
    cy: opts.cy,
    sx: opts.escala,
    sy: opts.escala,
    rad: (-4 * Math.PI) / 180,
  };

  ctx.save();

  // Balão 1 (amarelo): sombra dobrada
  ctx.fillStyle = tons.amareloSombra;
  trazarCurvas(
    ctx,
    [-106, -32],
    [
      { tipo: "Q", cp: [-108, -98], to: [-24, -100] },
      { tipo: "Q", cp: [44, -98], to: [40, -56] },
      { tipo: "Q", cp: [46, 12], to: [-38, 19] },
      { tipo: "L", to: [-74, 47] },
      { tipo: "L", to: [-70, 13] },
      { tipo: "Q", cp: [-101, 2], to: [-106, -32] },
    ],
    t,
  );
  ctx.fill();

  // Balão 1 (amarelo): frente
  ctx.fillStyle = tons.amarelo;
  trazarCurvas(
    ctx,
    [-107, -41],
    [
      { tipo: "Q", cp: [-108, -106], to: [-24, -106] },
      { tipo: "Q", cp: [44, -104], to: [40, -58] },
      { tipo: "Q", cp: [46, 4], to: [-41, 10] },
      { tipo: "L", to: [-76, 38] },
      { tipo: "L", to: [-72, 4] },
      { tipo: "Q", cp: [-102, -6], to: [-107, -41] },
    ],
    t,
  );
  ctx.fill();

  // Brilho e linhas internas do balão 1
  ctx.strokeStyle = tons.brilho;
  ctx.lineWidth = Math.max(2, 2.8 * opts.escala);
  ctx.lineCap = "round";
  trazarCurvas(
    ctx,
    [-98, -46],
    [{ tipo: "Q", cp: [-72, -94], to: [-6, -88] }],
    t,
    false,
  );
  ctx.stroke();

  ctx.strokeStyle = tons.escuro;
  ctx.lineWidth = Math.max(4.5, 7.2 * opts.escala);
  trazarCurvas(ctx, [-68, -51], [{ tipo: "L", to: [-4, -62] }], t, false);
  ctx.stroke();
  trazarCurvas(ctx, [-63, -30], [{ tipo: "L", to: [-27, -36] }], t, false);
  ctx.stroke();

  // Balão 2 (lima): sombra dobrada
  ctx.fillStyle = tons.verdeFolha;
  trazarCurvas(
    ctx,
    [-28, 16],
    [
      { tipo: "Q", cp: [-22, -38], to: [48, -32] },
      { tipo: "Q", cp: [110, -24], to: [106, 34] },
      { tipo: "Q", cp: [104, 65], to: [75, 74] },
      { tipo: "L", to: [81, 97] },
      { tipo: "L", to: [41, 76] },
      { tipo: "Q", cp: [-33, 68], to: [-28, 16] },
    ],
    t,
  );
  ctx.fill();

  // Balão 2 (lima): frente
  ctx.fillStyle = tons.lima;
  trazarCurvas(
    ctx,
    [-28, 7],
    [
      { tipo: "Q", cp: [-22, -46], to: [48, -40] },
      { tipo: "Q", cp: [110, -32], to: [106, 25] },
      { tipo: "Q", cp: [104, 56], to: [75, 65] },
      { tipo: "L", to: [81, 88] },
      { tipo: "L", to: [41, 67] },
      { tipo: "Q", cp: [-33, 59], to: [-28, 7] },
    ],
    t,
  );
  ctx.fill();

  // Três pontos dentro do balão 2
  ctx.fillStyle = tons.escuro;
  const rPonto = Math.max(3.5, 6.2 * opts.escala);
  for (const pt of [
    [6, 10],
    [37, 16],
    [68, 22],
  ] as const) {
    const [cx, cy] = p(pt, t);
    circulo(ctx, cx, cy, rPonto);
    ctx.fill();
  }

  // Faíscas serigrafadas em torno da conversa
  ctx.strokeStyle = tons.creme;
  ctx.lineWidth = Math.max(2.5, 4.2 * opts.escala);
  const faiscas: Array<[Ponto, Ponto]> = [
    [[64, -52], [80, -76]],
    [[78, -41], [103, -50]],
    [[-52, 56], [-58, 78]],
    [[-70, 55], [-91, 68]],
  ];
  for (const [a, b] of faiscas) {
    trazarCurvas(ctx, a, [{ tipo: "L", to: b }], t, false);
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Lâminas de papel dobrado em perspectiva + pontos de registro serigrafado
 * para a composição monumental de `travessia`.
 */
export function desenharLaminasTravessia(
  ctx: CanvasRenderingContext2D,
  tons: TonsIlustracao,
  w: number,
  h: number,
  quadrado: boolean,
): void {
  const idT: Transform = { cx: 0, cy: 0, sx: 1, sy: 1, rad: 0 };
  ctx.save();

  // Fita dobrada superior direita
  ctx.fillStyle = tons.verdeSombra;
  ctx.globalAlpha = 0.55;
  trazarPoligono(
    ctx,
    [
      [w * 0.62, 0],
      [w, 0],
      [w, h * (quadrado ? 0.24 : 0.2)],
      [w * 0.74, h * (quadrado ? 0.1 : 0.08)],
    ],
    idT,
  );
  ctx.fill();

  ctx.globalAlpha = 0.94;
  ctx.fillStyle = tons.lima;
  trazarPoligono(
    ctx,
    [
      [w * 0.66, 0],
      [w, 0],
      [w, h * (quadrado ? 0.17 : 0.145)],
      [w * 0.78, h * (quadrado ? 0.06 : 0.05)],
    ],
    idT,
  );
  ctx.fill();

  // Dobra amarela na quina inferior esquerda
  ctx.fillStyle = tons.verdeFolha;
  ctx.globalAlpha = 0.45;
  trazarPoligono(
    ctx,
    [
      [0, h * (quadrado ? 0.72 : 0.76)],
      [w * 0.34, h * (quadrado ? 0.92 : 0.92)],
      [0, h],
    ],
    idT,
  );
  ctx.fill();

  ctx.globalAlpha = 0.95;
  ctx.fillStyle = tons.amarelo;
  trazarPoligono(
    ctx,
    [
      [0, h * (quadrado ? 0.76 : 0.79)],
      [w * 0.26, h * (quadrado ? 0.918 : 0.918)],
      [0, h * (quadrado ? 0.918 : 0.918)],
    ],
    idT,
  );
  ctx.fill();

  // Pontos de meio-tom / registro serigrafado nas extremidades opostas
  ctx.fillStyle = tons.creme;
  ctx.globalAlpha = 0.48;
  for (let i = 0; i < 4; i++) {
    circulo(ctx, w - 44 - i * 16, h * (quadrado ? 0.26 : 0.215), 2.5);
    ctx.fill();
  }

  ctx.restore();
}

/**
 * Folha dobrada de papel editorial + visto de serigrafia vigoroso para `combinados`.
 */
export function desenharFolhaDobradaCombinados(
  ctx: CanvasRenderingContext2D,
  tons: TonsIlustracao,
  opts: { x: number; y: number; largura: number; altura: number; escala: number },
): void {
  const { x, y, largura: bw, altura: bh, escala } = opts;
  const dobra = Math.round(Math.min(bw, bh) * 0.23);
  const idT: Transform = { cx: 0, cy: 0, sx: 1, sy: 1, rad: 0 };

  ctx.save();

  // Folha de trás ligeiramente rotacionada (pilha de papel)
  const centroX = x + bw * 0.5;
  const centroY = y + bh * 0.5;
  const trasT: Transform = {
    cx: centroX - 8 * escala,
    cy: centroY + 10 * escala,
    sx: 1,
    sy: 1,
    rad: (-4.5 * Math.PI) / 180,
  };
  ctx.fillStyle = tons.verdeSombra;
  ctx.globalAlpha = 0.65;
  trazarPoligono(
    ctx,
    [
      [-bw * 0.5, -bh * 0.5],
      [bw * 0.5, -bh * 0.5],
      [bw * 0.5, bh * 0.5],
      [-bw * 0.5, bh * 0.5],
    ],
    trasT,
  );
  ctx.fill();

  // Sombra da folha da frente
  ctx.globalAlpha = 0.25;
  ctx.fillStyle = tons.escuro;
  trazarPoligono(
    ctx,
    [
      [x + 6, y + 8],
      [x + bw + 6, y + 8],
      [x + bw + 6, y + bh - dobra + 8],
      [x + bw - dobra + 6, y + bh + 8],
      [x + 6, y + bh + 8],
    ],
    idT,
  );
  ctx.fill();

  // Folha principal em papel creme com canto cortado para dobra
  ctx.globalAlpha = 1;
  ctx.fillStyle = tons.creme;
  trazarPoligono(
    ctx,
    [
      [x, y],
      [x + bw, y],
      [x + bw, y + bh - dobra],
      [x + bw - dobra, y + bh],
      [x, y + bh],
    ],
    idT,
  );
  ctx.fill();

  // Faixa lima sutil no topo da folha (como cabecalho impresso)
  ctx.fillStyle = tons.lima;
  ctx.fillRect(x, y, bw, Math.max(10, Math.round(bh * 0.08)));

  // Canto dobrado (triângulo iluminado + verso amarelo/lima)
  ctx.fillStyle = tons.amarelo;
  trazarPoligono(
    ctx,
    [
      [x + bw - dobra, y + bh - dobra],
      [x + bw, y + bh - dobra],
      [x + bw - dobra, y + bh],
    ],
    idT,
  );
  ctx.fill();

  ctx.strokeStyle = tons.escuro;
  ctx.globalAlpha = 0.22;
  ctx.lineWidth = 1.5;
  trazarPoligono(
    ctx,
    [
      [x + bw - dobra, y + bh - dobra],
      [x + bw, y + bh - dobra],
      [x + bw - dobra, y + bh],
    ],
    idT,
  );
  ctx.stroke();

  // Visto de serigrafia em duas passadas para parecer tinta de carimbo/impressão
  ctx.globalAlpha = 0.95;
  ctx.strokeStyle = tons.verdeFolha;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.lineWidth = Math.max(11, 16 * escala);
  ctx.beginPath();
  ctx.moveTo(x + bw * 0.24, y + bh * 0.54);
  ctx.quadraticCurveTo(
    x + bw * 0.36,
    y + bh * 0.62,
    x + bw * 0.44,
    y + bh * 0.69,
  );
  ctx.quadraticCurveTo(
    x + bw * 0.58,
    y + bh * 0.48,
    x + bw * 0.78,
    y + bh * 0.31,
  );
  ctx.stroke();

  ctx.globalAlpha = 0.45;
  ctx.strokeStyle = tons.escuro;
  ctx.lineWidth = Math.max(4, 5 * escala);
  ctx.beginPath();
  ctx.moveTo(x + bw * 0.25, y + bh * 0.55);
  ctx.quadraticCurveTo(
    x + bw * 0.36,
    y + bh * 0.62,
    x + bw * 0.44,
    y + bh * 0.69,
  );
  ctx.quadraticCurveTo(
    x + bw * 0.58,
    y + bh * 0.48,
    x + bw * 0.77,
    y + bh * 0.32,
  );
  ctx.stroke();

  ctx.restore();
}
