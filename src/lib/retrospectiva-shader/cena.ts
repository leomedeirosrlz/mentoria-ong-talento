import { hashSeed, rand } from "@/lib/banner";

export type RetroCenaId = "capa" | "panorama" | "afinidade" | "arte_final";
export type RetroBackend = "webgpu" | "webgl2" | "poster";
export type RetroNivel = "T0" | "T1" | "T2";

export interface RetroCenaConfig {
  id: RetroCenaId;
  seedTexto: string;
  seedNumerica: number;
  cenaIndex: number; // 0=capa, 1=panorama, 2=afinidade, 3=arte_final
  corLima: [number, number, number];
  corAmarelo: [number, number, number];
  corProfundidade: [number, number, number];
  ancora: [number, number];
  rotacao: number;
  graoPapel: number;
  intensidadeLuz: number;
  comecando: boolean;
}

const CENA_INDEX: Record<RetroCenaId, number> = {
  capa: 0,
  panorama: 1,
  afinidade: 2,
  arte_final: 3,
};

// Cores base da marca em sRGB [0..1] — o shader converte para linear antes da mistura
const BASE_LIMA: [number, number, number] = [0.6235, 0.7804, 0.2627]; // #9FC743
const BASE_AMARELO: [number, number, number] = [1.0, 0.8392, 0.2]; // #FFD633
const BASE_PROFUNDIDADE: [number, number, number] = [0.1059, 0.2431, 0.2588]; // #1B3E42

function clamp01(v: number): number {
  if (v < 0) return 0;
  if (v > 1) return 1;
  return v;
}

function variarCor(
  base: [number, number, number],
  rng: () => number,
  amplitude: number
): [number, number, number] {
  return [
    clamp01(base[0] + (rng() - 0.5) * amplitude),
    clamp01(base[1] + (rng() - 0.5) * amplitude),
    clamp01(base[2] + (rng() - 0.5) * amplitude * 0.7),
  ];
}

/** Gera a configuração determinística de uma cena da retrospectiva a partir da seed da pessoa. */
export function criarCenaRetro(params: {
  id: RetroCenaId;
  seed: string;
  comecando?: boolean;
}): RetroCenaConfig {
  const comecando = Boolean(params.comecando);
  const seedLimpa = params.seed.trim() || "realiza-retrospectiva";
  const seedNumerica = hashSeed(seedLimpa);
  // Mistura id da cena na PRNG para cada capítulo ter variação própria mantendo a mesma seed da pessoa
  const rng = rand(hashSeed(`${seedLimpa}::${params.id}`));

  const cenaIndex = CENA_INDEX[params.id];

  // Âncora base varia por capítulo para evitar repetição visual entre telas sequenciais
  let ancoraX = 0.34 + rng() * 0.34;
  let ancoraY = 0.32 + rng() * 0.36;
  let graoBase = 0.58 + rng() * 0.14;
  let luzBase = 0.86 + rng() * 0.16;

  if (params.id === "capa") {
    ancoraX = 0.54 + (rng() - 0.5) * 0.24;
    ancoraY = 0.38 + (rng() - 0.5) * 0.18;
    graoBase = 0.6 + rng() * 0.12;
    luzBase = 0.9 + rng() * 0.12;
  } else if (params.id === "panorama") {
    ancoraX = 0.48 + (rng() - 0.5) * 0.28;
    ancoraY = 0.56 + (rng() - 0.5) * 0.16;
    graoBase = 0.54 + rng() * 0.12;
    luzBase = 0.88 + rng() * 0.14;
  } else if (params.id === "afinidade") {
    ancoraX = 0.42 + (rng() - 0.5) * 0.22;
    ancoraY = 0.46 + (rng() - 0.5) * 0.2;
    graoBase = 0.62 + rng() * 0.12;
    luzBase = 0.92 + rng() * 0.14;
  } else {
    ancoraX = 0.5 + (rng() - 0.5) * 0.18;
    ancoraY = 0.44 + (rng() - 0.5) * 0.18;
    graoBase = 0.68 + rng() * 0.12;
    luzBase = 0.96 + rng() * 0.14;
  }

  const rotacao = (rng() * 2 - 1) * Math.PI;
  const corLima = variarCor(BASE_LIMA, rng, 0.055);
  const corAmarelo = variarCor(BASE_AMARELO, rng, 0.05);
  const corProfundidade = variarCor(BASE_PROFUNDIDADE, rng, 0.035);

  return {
    id: params.id,
    seedTexto: params.seed,
    seedNumerica,
    cenaIndex,
    corLima,
    corAmarelo,
    corProfundidade,
    ancora: [clamp01(ancoraX), clamp01(ancoraY)],
    rotacao,
    graoPapel: comecando ? graoBase * 0.88 : graoBase,
    intensidadeLuz: comecando ? luzBase * 0.62 : luzBase,
    comecando,
  };
}
