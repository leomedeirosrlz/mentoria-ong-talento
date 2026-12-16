import type { MatrizVidro } from "./matrizes";

// Uma posição de partida para cada camada do vidro, relativa ao quadro.
// Depois da chegada, a arte conserva a silhueta da edição.
type Pose = readonly [x: number, y: number, graus: number, escala: number];
type Entrada = { ms: number; banho: Pose; luz: Pose };

export const ABERTURA = {
  foco: 1350,
  soltar: 2350,
  revelar: 3450,
  chegar: 3700,
  fim: 4050,
} as const;
export const ENTRADAS = {
  capa: {
    ms: ABERTURA.chegar + 250,
    banho: [-0.19, -0.25, -16, 0.56],
    luz: [0.15, 0.18, 22, 0.66],
  },
  panorama: { ms: 2200, banho: [-0.16, -0.18, -9, 1.23], luz: [0.24, 0.16, 8, 1.12] },
  intervalo: { ms: 2650, banho: [0, 0.24, 2, 1.06], luz: [-0.19, 0.12, -3, 0.95] },
  arte_final: { ms: 2650, banho: [-0.23, -0.04, 3, 1.24], luz: [0.26, 0.09, -5, 1.28] },
  afinidade: { ms: 2100, banho: [-0.22, 0.07, -4, 0.85], luz: [0.24, -0.07, 5, 0.91] },
  perfil: { ms: 2350, banho: [-0.04, 0.15, -39, 0.68], luz: [0.05, -0.1, 48, 0.81] },
  dobras: { ms: 2250, banho: [0.01, -0.24, -16, 0.88], luz: [0.12, 0.17, 19, 0.82] },
  arcos: { ms: 2600, banho: [-0.12, 0.09, -34, 0.89], luz: [0.03, 0.17, -51, 0.84] },
  selo_postal: { ms: 2100, banho: [0.08, -0.23, 10, 1.1], luz: [-0.26, 0.02, -3, 0.97] },
  fotograma: { ms: 2200, banho: [-0.07, -0.28, -3, 1.08], luz: [0.04, 0.25, 5, 1.09] },
  moldura: { ms: 2200, banho: [-0.05, -0.1, -4, 1.19], luz: [0.09, 0.14, 5, 1.22] },
  travessia: { ms: 2200, banho: [-0.18, -0.14, -6, 1.08], luz: [0.20, 0.14, 7, 1.10] },
  constelacao: { ms: 2300, banho: [-0.14, -0.18, -7, 1.12], luz: [0.16, 0.14, 9, 1.08] },
  horizonte: { ms: 2300, banho: [0.12, 0.22, 8, 0.9], luz: [-0.1, 0.2, -10, 1.1] },
} as const satisfies Record<MatrizVidro, Entrada>;

export function suave(t: number) {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
}

/** A luz chega depois da massa de cor. Na capa, o segundo impulso nasce junto com a Liza. */
export function restoDaEntrada(id: MatrizVidro, tempo: number, luz: boolean) {
  const duracao = ENTRADAS[id].ms;
  if (tempo >= duracao) return 0;
  if (id === "capa") {
    const foco = suave(tempo / ABERTURA.foco);
    const abrir = suave(
      (tempo - ABERTURA.soltar - (luz ? 140 : 0)) / (duracao - ABERTURA.soltar - (luz ? 140 : 0)),
    );
    return (1 - 0.4 * foco) * (1 - abrir);
  }
  const inicio = luz ? 160 : 0;
  return 1 - suave((tempo - inicio) / (duracao - inicio));
}

export function transformarPapel(id: MatrizVidro, tempo: number, luz: boolean) {
  const r = restoDaEntrada(id, tempo, luz);
  if (r === 0) return "none";
  const [x, y, angulo, escala] = ENTRADAS[id][luz ? "luz" : "banho"];
  return `translate(${100 * x * r}% , ${100 * y * r}%) rotate(${angulo * r}deg) scale(${1 + (escala - 1) * r})`;
}

/** Inversa da mesma transformação do pôster. Calculada uma vez por quadro, fora do fragment shader. */
export function escreverEntrada(uniforms: Float32Array, id: MatrizVidro, tempo: number) {
  const pronto = tempo >= ENTRADAS[id].ms;
  uniforms[43] = pronto ? 1 : Math.max(0, tempo / ENTRADAS[id].ms);
  if (pronto) return;
  for (let canal = 0; canal < 2; canal++) {
    const r = restoDaEntrada(id, tempo, canal === 1);
    const [x, y, graus, escala] = ENTRADAS[id][canal === 1 ? "luz" : "banho"];
    const a = (graus * r * Math.PI) / 180;
    const inversa = 1 / (1 + (escala - 1) * r);
    const i = 56 + canal * 4;
    uniforms[i] = x * r;
    uniforms[i + 1] = y * r;
    uniforms[i + 2] = Math.cos(a) * inversa;
    uniforms[i + 3] = Math.sin(a) * inversa;
  }
}
