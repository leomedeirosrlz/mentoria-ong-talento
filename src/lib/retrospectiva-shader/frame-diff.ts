// Comparador puro de pixels RGBA por canal entre dois quadros (WebGPU vs WebGL 2).
// Zero dependência de DOM para rodar em Vitest e no browser.

export interface FrameRGBA {
  width: number;
  height: number;
  data: Uint8ClampedArray | Uint8Array;
}

export interface ResultadoFrameDiff {
  totalPixels: number;
  maePorCanal: [number, number, number, number];
  maeGeral: number;
  maeRgb: number;
  maxDiff: number;
  tolerancia: number;
  pctDentroTolerancia: number;
  dimensoesIguais: boolean;
}

export function compararFramesRGBA(
  a: FrameRGBA,
  b: FrameRGBA,
  tolerancia = 8
): ResultadoFrameDiff {
  const tol = Math.max(0, tolerancia);
  const dimensoesIguais =
    a.width === b.width &&
    a.height === b.height &&
    a.width > 0 &&
    a.height > 0;

  if (!dimensoesIguais) {
    return {
      totalPixels: 0,
      maePorCanal: [255, 255, 255, 255],
      maeGeral: 255,
      maeRgb: 255,
      maxDiff: 255,
      tolerancia: tol,
      pctDentroTolerancia: 0,
      dimensoesIguais: false,
    };
  }

  const totalPixels = a.width * a.height;
  const esperado = totalPixels * 4;
  if (a.data.length < esperado || b.data.length < esperado) {
    throw new Error(
      `Buffer RGBA menor que o esperado (${esperado} bytes para ${a.width}x${a.height}).`
    );
  }

  let somaR = 0;
  let somaG = 0;
  let somaB = 0;
  let somaA = 0;
  let maxDiff = 0;
  let dentroTolerancia = 0;

  for (let i = 0; i < esperado; i += 4) {
    const dr = Math.abs(a.data[i] - b.data[i]);
    const dg = Math.abs(a.data[i + 1] - b.data[i + 1]);
    const db = Math.abs(a.data[i + 2] - b.data[i + 2]);
    const da = Math.abs(a.data[i + 3] - b.data[i + 3]);

    somaR += dr;
    somaG += dg;
    somaB += db;
    somaA += da;

    const maxPixel = Math.max(dr, dg, db, da);
    if (maxPixel > maxDiff) {
      maxDiff = maxPixel;
    }
    if (maxPixel <= tol) {
      dentroTolerancia += 1;
    }
  }

  const maeR = somaR / totalPixels;
  const maeG = somaG / totalPixels;
  const maeB = somaB / totalPixels;
  const maeA = somaA / totalPixels;

  return {
    totalPixels,
    maePorCanal: [maeR, maeG, maeB, maeA],
    maeGeral: (maeR + maeG + maeB + maeA) / 4,
    maeRgb: (maeR + maeG + maeB) / 3,
    maxDiff,
    tolerancia: tol,
    pctDentroTolerancia: (dentroTolerancia / totalPixels) * 100,
    dimensoesIguais: true,
  };
}
