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
    // Duas folhas do calendário vistas pela borda, com a luz entrando entre elas.
    banho: "M-18 -20H78Q49 -14 30 2Q13 20 -17 23Z M124 58Q97 64 78 88Q66 103 39 119H124Z",
    luz: "M-16 10Q10 12 25 0Q13 18 -16 19Z M50 117Q70 105 85 85Q98 70 118 67Q98 75 89 90Q76 109 62 117Z",
    pivo: [0.87, 0.2], movimento: [0.019, 0.012, 0.022, 0.008],
  },
  afinidade: {
    // Balões de lados opostos, com o bico no vão entre as duas falas.
    banho: "M-18 -17H42Q58 -17 58 -2V8Q58 19 44 19H31L19 29L21 19H-18Z M51 87Q51 76 66 76H115V119H65Q51 119 51 105Z",
    luz: "M-14 5H41Q54 5 58 0V7Q58 18 44 18H31L19 28L21 18H-14Z M71 79L87 65L85 76H115V84H70Q60 84 54 92Q57 80 71 79Z",
    pivo: [0.42, 0.50], movimento: [0.048, 0.008, 0.0, 0.035],
  },
  arte_final: {
    // As paredes de vidro de uma ampulheta. A cintura deixa o contador respirar.
    banho: "M-22 -16H32C29 4 22 18 9 28C-6 41 -6 51 6 64C18 76 25 91 26 116H-22Z M122 -16H79C78 8 90 24 101 36C111 47 109 57 96 70C82 85 75 100 74 119H124Z",
    luz: "M21 -9H33C30 7 22 18 9 29C0 37 -2 42 -2 46C-4 38 0 30 9 21Q20 7 21 -9Z M111 52C111 61 100 72 93 82C83 96 82 107 83 117H72C72 94 85 77 97 66Q108 56 111 52Z",
    pivo: [0.5, 0.51], movimento: [0.015, 0.008, 0.018, 0.018],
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
  travessia: {
    // Duas lâminas oblíquas afastadas por uma fenda diagonal limpa para virada de capítulo.
    banho: "M-20 -20H46L14 120H-20Z M86 -20H120V120H54Z",
    luz: "M40 -20H48L18 120H10Z M84 -20H92L60 120H52Z",
    pivo: [0.50, 0.50], movimento: [0.024, 0.016, 0.032, 0.012],
  },
  horizonte: {
    // Um arco nascendo na quina inferior, raios leves e uma linha de horizonte. O centro fica livre para o envelope.
    banho: "M44 100A42 42 0 0 1 128 100Z M-18 92Q12 87 34 90V125H-18Z",
    luz: "M109.7 54.8L116.3 41.3L113.6 40.0L107.0 53.5Z M92.8 49.4L94.4 34.5L91.4 34.2L89.8 49.1Z M75.1 50.2L71.5 35.6L68.6 36.3L72.2 50.9Z M58.7 56.9L50.3 44.4L47.8 46.1L56.2 58.6Z M45.6 68.8L33.5 60.0L31.7 62.4L43.9 71.2Z M37.4 84.5L23.0 80.4L22.1 83.2L36.6 87.4Z M-18 95Q12 90 34 93L34 95.5Q12 92.5 -18 97.5Z",
    pivo: [0.86, 1.0], movimento: [0.014, 0.02, 0.09, 0.016],
  },
  constelacao: {
    // Estrelas de cinco pontas nos cantos, ligadas por traços finos. O centro fica livre para a fileira de estrelas da cena.
    banho: "M15.6 7.1L16.7 13.4L22.9 14.7L17.3 17.8L17.9 24.1L13.3 19.7L7.5 22.3L10.3 16.5L6.1 11.8L12.3 12.6Z M77 3.1L79.1 6.7L83.3 6.2L80.5 9.4L82.3 13.2L78.4 11.5L75.4 14.4L75.8 10.2L72.1 8.2L76.2 7.2Z M95.4 54.6L95.5 61.7L102 64.3L95.3 66.6L94.8 73.6L90.6 67.9L83.7 69.6L87.8 63.9L84.1 57.8L90.8 60Z M23.4 81L25.5 85.5L30.4 85.3L26.9 88.7L28.6 93.3L24.3 90.9L20.4 94L21.3 89.1L17.2 86.4L22.1 85.8Z",
    luz: "M14 16.3L78 9.3L78 8.7L14 15.7Z M77.7 9.1L91.7 64.1L92.3 63.9L78.3 8.9Z M91.9 63.7L23.9 87.7L24.1 88.3L92.1 64.3Z M-13.8 40.3L14.2 16.3L13.8 15.7L-14.2 39.7Z M52 88.5L52.9 90.8L55.3 90.9L53.4 92.5L54.1 94.8L52 93.5L49.9 94.8L50.6 92.5L48.7 90.9L51.1 90.8Z M40 -5L40.7 -3L42.9 -2.9L41.2 -1.6L41.8 0.4L40 -0.7L38.2 0.4L38.8 -1.6L37.1 -2.9L39.3 -3Z",
    pivo: [0.5, 0.5], movimento: [0.012, 0.016, 0.05, 0.02],
  },
} as const;

export type MatrizVidro = keyof typeof MATRIZES;
export const ORDEM_MATRIZES = Object.keys(MATRIZES) as MatrizVidro[];

// A margem permite deslocar a chapa sem esticar o último texel no campo visível.
export const GRADE_ATLAS = [7, 2] as const;
export const MARGEM_ATLAS = 0.22;
export const LADO_CHAPA = 320;

// Literais compartilhados entre GLSL e WGSL, na mesma ordem das células.
export function vetoresDaMatriz(campo: "pivo" | "movimento", tipo: string) {
  return ORDEM_MATRIZES.map(id => `${tipo}(${MATRIZES[id][campo].map(n => n.toFixed(3)).join(", ")})`).join(",\n  ");
}
