// Cada chapa contém duas silhuetas fechadas em uma prancheta de 100 × 100.
// A mesma gravura alimenta o atlas da GPU, o pôster acessível e o PNG impresso.
export const MATRIZES = {
  capa: {
    // O ponto da marca, ampliado até sair do papel. A segunda lente morde sua borda.
    banho: "M132 105a49 49 0 1 1-98 0a49 49 0 1 1 98 0Z M21 -12a28 28 0 1 1-56 0a28 28 0 1 1 56 0Z",
    luz: "M37 100C39 73 60 53 86 54C65 57 51 75 50 97C50 109 53 120 61 131H39Z M-20 17Q2 22 17 3Q12 24-9 26Z",
    pivo: [0.83, 1.0], movimento: [0.016, 0.022, 0.075, 0.055],
  },
  panorama: {
    // Três folhas do calendário em leque, vistas pelos cantos.
    banho: "M24 -15L121 -15L117 34Z M51 -12L124 2L112 25Z M-17 68L53 114H-17Z",
    luz: "M22 -8L119 23L118 31Z M45 -11L123 12L122 16Z M-10 78L44 112L-12 86Z",
    pivo: [0.95, 0.05], movimento: [0.068, 0.021, 0.065, 0.0],
  },
  afinidade: {
    // Balões de lados opostos, com o bico no vão entre as duas falas.
    banho: "M-18 -17H42Q58 -17 58 -2V8Q58 19 44 19H31L19 29L21 19H-18Z M51 87Q51 76 66 76H115V119H65Q51 119 51 105Z",
    luz: "M-14 5H41Q54 5 58 0V7Q58 18 44 18H31L19 28L21 18H-14Z M71 79L87 65L85 76H115V84H70Q60 84 54 92Q57 80 71 79Z",
    pivo: [0.42, 0.50], movimento: [0.048, 0.008, 0.0, 0.035],
  },
  arte_final: {
    // Régua de tempo: colunas de comprimentos diferentes brotam da margem.
    banho: "M-6 73H2V115H-6Z M5 80H13V115H5Z M16 85H24V115H16Z M27 88H35V115H27Z M38 91H46V115H38Z M49 89H57V115H49Z M60 84H68V115H60Z M71 76H79V115H71Z M82 66H90V115H82Z M93 54H101V115H93Z M104 45H112V115H104Z",
    luz: "M-6 72H2V77H-6Z M5 79H13V84H5Z M16 84H24V89H16Z M27 87H35V92H27Z M38 90H46V95H38Z M49 88H57V93H49Z M60 83H68V88H60Z M71 75H79V80H71Z M82 65H90V70H82Z M93 53H101V58H93Z M104 44H112V49H104Z",
    pivo: [0.55, 1.0], movimento: [0.0, 0.018, 0.0, 0.12],
  },
  intervalo: {
    // Um vinco quase horizontal num papel muito claro; a história toma fôlego.
    banho: "M-18 85C20 81 64 99 121 73V125H-18Z",
    luz: "M-18 92Q34 73 78 86Q23 82 -18 102Z",
    pivo: [0.50, 0.88], movimento: [0.028, 0.018, 0.028, 0.0],
  },
  perfil: {
    // Roseta recortada em doze pétalas, como um selo impresso.
    banho: "M9 65Q15 77 20 63Q23 58 25 65Q25 77 33 67Q39 63 36 72Q31 81 42 78Q51 77 44 83Q35 90 46 92Q55 96 46 98Q34 98 42 107Q44 112 36 110Q27 103 28 115Q27 122 22 115Q16 106 12 118Q8 124 6 115Q5 105 -3 112Q-9 115 -6 108Q-1 99 -13 101V72Q-2 82 1 69Q3 61 7 72Z",
    luz: "M70 -13L76 -7L72 2L82 -1L88 8L90 -3L102 -4L93 -10L95 -20L86 -14L78 -22L79 -13Z M10 91a6 6 0 1 0 12 0a6 6 0 1 0-12 0Z",
    pivo: [0.17, 0.92], movimento: [0.003, 0.008, 0.35, 0.012],
  },
  dobras: {
    banho: "M-16 -15L25 7L10 27L-16 11Z M113 66L79 87L105 113H127Z",
    luz: "M25 7L10 27L15 12L-16 -7Z M79 87L112 66L92 88L109 113Z",
    pivo: [0.5, 0.5], movimento: [0.022, 0.035, -0.055, 0.022],
  },
  arcos: {
    // Marcas e dentes de um mostrador. O centro fica livre para a Roda da Vida.
    banho: "M-15 53A52 52 0 0 1 40 115H32A45 45 0 0 0 -15 61Z M-15 68A36 36 0 0 1 25 115H21A32 32 0 0 0 -15 72Z",
    luz: "M-3 46L-1 51L2 52L1 46Z M9 48L8 54L11 55L13 49Z M21 54L18 59L21 61L25 56Z M31 61L27 66L30 68L35 64Z M40 71L35 74L37 77L43 74Z M47 83L40 85L41 89L48 87Z M50 96L43 97V100H50Z",
    pivo: [0.0, 1.0], movimento: [0.0, 0.0, 0.22, 0.018],
  },
  fotograma: {
    // Borda perfurada de uma folha de contatos. Os furos são espaço negativo.
    banho: "M-18 -9L7 -18L30 125L7 130Z M-2 6L4 5L5 12L-1 13Z M1 24L7 23L8 30L2 31Z M4 42L10 41L11 48L5 49Z M7 60L13 59L14 66L8 67Z M10 78L16 77L17 84L11 85Z M13 96L19 95L20 102L14 103Z",
    luz: "M6 -17L8 -18L32 124L30 125Z M82 100L118 95L118 101L81 106Z",
    pivo: [0.12, 0.50], movimento: [0.013, 0.065, 0.016, 0.0],
  },
  moldura: {
    banho: "M-13 12H13V15H-8V40H-13Z M79 88H102V65H106V92H79Z M-12 96H39V99H-12Z",
    luz: "M-12 8H18V10H-10V32H-12Z M75 93H107V64H109V95H75Z",
    pivo: [0.50, 0.50], movimento: [0.008, 0.008, 0.0, 0.05],
  },
  selo_postal: {
    // Bordas serrilhadas do selo e três linhas de carimbo na margem da carta.
    banho: "M63 -14H116V19L110 16L106 21L102 17L98 22L94 18L90 23L86 19L82 24L78 20L74 25L70 21L66 26Z M-12 79Q6 69 23 79T56 80L56 85Q40 91 22 83T-12 84Z",
    luz: "M-12 87Q5 78 23 86T56 87L56 90Q39 96 22 89T-12 90Z M-12 94Q5 85 23 93T56 94L56 96Q39 103 22 96T-12 97Z M73 -7L110 -12L114 10L78 16Z",
    pivo: [0.85, 0.12], movimento: [0.034, 0.014, 0.035, 0.015],
  },
} as const;

export type MatrizVidro = keyof typeof MATRIZES;
export const ORDEM_MATRIZES = Object.keys(MATRIZES) as MatrizVidro[];

// A margem permite deslocar a chapa sem esticar o último texel no campo visível.
export const GRADE_ATLAS = [6, 2] as const;
export const MARGEM_ATLAS = 0.22;
export const LADO_CHAPA = 320;

let atlas: HTMLCanvasElement | null = null;
export function atlasDoVidro() {
  if (atlas) return atlas;
  const folha = document.createElement("canvas");
  folha.width = LADO_CHAPA * GRADE_ATLAS[0];
  folha.height = LADO_CHAPA * GRADE_ATLAS[1];
  const ctx = folha.getContext("2d", { alpha: false });
  if (!ctx) throw new Error("Canvas 2D indisponível para as chapas de vidro.");
  const escala = LADO_CHAPA / (100 * (1 + 2 * MARGEM_ATLAS));
  ORDEM_MATRIZES.forEach((id, index) => {
    ctx.save();
    ctx.translate((index % GRADE_ATLAS[0]) * LADO_CHAPA, Math.floor(index / GRADE_ATLAS[0]) * LADO_CHAPA);
    ctx.beginPath();
    ctx.rect(0, 0, LADO_CHAPA, LADO_CHAPA);
    ctx.clip();
    ctx.scale(escala, escala);
    ctx.translate(MARGEM_ATLAS * 100, MARGEM_ATLAS * 100);
    ctx.globalCompositeOperation = "lighter";
    for (const [campo, cor] of [["banho", "#f00"], ["luz", "#0f0"]] as const) {
      const caminho = new Path2D(MATRIZES[id][campo]);
      ctx.fillStyle = cor;
      for (const [raio, peso] of [[12, 0.34], [4, 0.48], [0, 0.18]]) {
        ctx.filter = raio ? `blur(${raio}px)` : "none";
        ctx.globalAlpha = peso;
        ctx.fill(caminho, "evenodd");
      }
    }
    ctx.restore();
  });
  atlas = folha;
  return folha;
}

// Literais compartilhados entre GLSL e WGSL, na mesma ordem das células.
export function vetoresDaMatriz(campo: "pivo" | "movimento", tipo: string) {
  return ORDEM_MATRIZES.map(id => `${tipo}(${MATRIZES[id][campo].map(n => n.toFixed(3)).join(", ")})`).join(",\n  ");
}
