import { describe, expect, it } from "vitest";
import { criarCenaRetro, type RetroCenaId } from "./cena";
import { compararFramesRGBA } from "./frame-diff";
import { avaliarSondaRetro, decidirTierRetro } from "./tiering";

describe("criarCenaRetro", () => {
  it("mapeia os quatro IDs de cena para os índices esperados", () => {
    const esperado: Array<[RetroCenaId, number]> = [
      ["capa", 0],
      ["panorama", 1],
      ["afinidade", 2],
      ["arte_final", 3],
    ];

    for (const [id, index] of esperado) {
      const cena = criarCenaRetro({ id, seed: "pessoa-42" });
      expect(cena.id).toBe(id);
      expect(cena.cenaIndex).toBe(index);
    }
  });

  it("é determinístico para a mesma seed e varia entre seeds diferentes", () => {
    const a1 = criarCenaRetro({ id: "capa", seed: "ana-souza-2026" });
    const a2 = criarCenaRetro({ id: "capa", seed: "ana-souza-2026" });
    const b = criarCenaRetro({ id: "capa", seed: "bruno-lima-2026" });

    expect(a1).toEqual(a2);
    expect(a1.seedNumerica).not.toBe(b.seedNumerica);
    expect(a1.ancora).not.toEqual(b.ancora);
    expect(a1.rotacao).not.toBe(b.rotacao);
  });

  it("mantém mesma seedNumerica entre capítulos da mesma pessoa, variando composição", () => {
    const capa = criarCenaRetro({ id: "capa", seed: "mentor-01" });
    const arte = criarCenaRetro({ id: "arte_final", seed: "mentor-01" });

    expect(capa.seedNumerica).toBe(arte.seedNumerica);
    expect(capa.cenaIndex).toBe(0);
    expect(arte.cenaIndex).toBe(3);
    expect(capa.ancora).not.toEqual(arte.ancora);
  });

  it("atenua luz e grão quando comecando=true e mantém canais normalizados", () => {
    const normal = criarCenaRetro({ id: "panorama", seed: "jovem-17" });
    const calmo = criarCenaRetro({
      id: "panorama",
      seed: "jovem-17",
      comecando: true,
    });

    expect(calmo.comecando).toBe(true);
    expect(calmo.intensidadeLuz).toBeLessThan(normal.intensidadeLuz);
    expect(calmo.graoPapel).toBeLessThan(normal.graoPapel);

    for (const canal of [
      ...normal.corLima,
      ...normal.corAmarelo,
      ...normal.corProfundidade,
      ...normal.ancora,
    ]) {
      expect(canal).toBeGreaterThanOrEqual(0);
      expect(canal).toBeLessThanOrEqual(1);
    }
  });
});

describe("decidirTierRetro e avaliarSondaRetro", () => {
  it("cai para poster T0 em prefers-reduced-motion, saveData, rede 2g e sem GPU", () => {
    expect(
      decidirTierRetro({
        webgpuDisponivel: true,
        webgl2Disponivel: true,
        prefersReducedMotion: true,
      })
    ).toMatchObject({ backend: "poster", nivel: "T0", motivo: "reduced_motion", animar: false });

    expect(
      decidirTierRetro({
        webgpuDisponivel: true,
        webgl2Disponivel: true,
        saveData: true,
      })
    ).toMatchObject({ backend: "poster", nivel: "T0", motivo: "save_data" });

    expect(
      decidirTierRetro({
        webgpuDisponivel: true,
        webgl2Disponivel: true,
        effectiveType: "2g",
      })
    ).toMatchObject({ backend: "poster", nivel: "T0", motivo: "rede_lenta" });

    expect(
      decidirTierRetro({
        webgpuDisponivel: false,
        webgl2Disponivel: false,
      })
    ).toMatchObject({ backend: "poster", nivel: "T0", motivo: "sem_gpu" });
  });

  it("prioriza WebGPU T2 em dispositivo completo e T1 em hardware modesto", () => {
    expect(
      decidirTierRetro({
        webgpuDisponivel: true,
        webgl2Disponivel: true,
        deviceMemoryGb: 8,
        hardwareConcurrency: 8,
      })
    ).toMatchObject({ backend: "webgpu", nivel: "T2", motivo: "webgpu_ativo", animar: true });

    expect(
      decidirTierRetro({
        webgpuDisponivel: true,
        webgl2Disponivel: true,
        deviceMemoryGb: 2,
      })
    ).toMatchObject({ backend: "webgpu", nivel: "T1", motivo: "memoria_baixa" });
  });

  it("usa WebGL 2 quando WebGPU não existe e respeita overrides seguros", () => {
    expect(
      decidirTierRetro({
        webgpuDisponivel: false,
        webgl2Disponivel: true,
      })
    ).toMatchObject({ backend: "webgl2", nivel: "T2", motivo: "webgl2_fallback" });

    expect(
      decidirTierRetro({
        webgpuDisponivel: true,
        webgl2Disponivel: true,
        forcarBackend: "poster",
      })
    ).toMatchObject({ backend: "poster", nivel: "T0", motivo: "override_poster" });

    expect(
      decidirTierRetro({
        webgpuDisponivel: false,
        webgl2Disponivel: true,
        forcarBackend: "webgpu",
      })
    ).toMatchObject({ backend: "webgl2", motivo: "webgl2_fallback" });
  });

  it("faz downgrade progressivo na sonda p95 (T2 -> T1 -> T0)", () => {
    expect(avaliarSondaRetro("T2", 14)).toMatchObject({
      nivelRecomendado: "T2",
      cairParaPoster: false,
    });
    expect(avaliarSondaRetro("T2", 26)).toMatchObject({
      nivelRecomendado: "T1",
      cairParaPoster: false,
    });
    expect(avaliarSondaRetro("T1", 40)).toMatchObject({
      nivelRecomendado: "T0",
      cairParaPoster: true,
    });
  });
});

describe("compararFramesRGBA", () => {
  it("retorna zero diferença para quadros idênticos", () => {
    const data = new Uint8ClampedArray([
      21, 22, 19, 255,
      159, 199, 67, 255,
    ]);
    const res = compararFramesRGBA(
      { width: 2, height: 1, data },
      { width: 2, height: 1, data: new Uint8ClampedArray(data) }
    );

    expect(res.dimensoesIguais).toBe(true);
    expect(res.totalPixels).toBe(2);
    expect(res.maePorCanal).toEqual([0, 0, 0, 0]);
    expect(res.maeGeral).toBe(0);
    expect(res.maeRgb).toBe(0);
    expect(res.maxDiff).toBe(0);
    expect(res.pctDentroTolerancia).toBe(100);
  });

  it("calcula MAE por canal, maxDiff e percentual dentro da tolerância", () => {
    // 2 pixels: pixel 0 difere (2, 4, 6, 0) -> dentro tol=8; pixel 1 difere (20, 0, 0, 0) -> fora tol=8
    const a = new Uint8ClampedArray([
      100, 100, 100, 255,
      50, 50, 50, 255,
    ]);
    const b = new Uint8ClampedArray([
      102, 104, 106, 255,
      70, 50, 50, 255,
    ]);

    const res = compararFramesRGBA(
      { width: 2, height: 1, data: a },
      { width: 2, height: 1, data: b },
      8
    );

    expect(res.dimensoesIguais).toBe(true);
    expect(res.maePorCanal).toEqual([11, 2, 3, 0]);
    expect(res.maeRgb).toBeCloseTo((11 + 2 + 3) / 3, 5);
    expect(res.maeGeral).toBeCloseTo(4, 5);
    expect(res.maxDiff).toBe(20);
    expect(res.pctDentroTolerancia).toBe(50);
  });

  it("sinaliza dimensões divergentes e rejeita buffer truncado", () => {
    const mismatch = compararFramesRGBA(
      { width: 2, height: 2, data: new Uint8ClampedArray(16) },
      { width: 1, height: 4, data: new Uint8ClampedArray(16) }
    );
    expect(mismatch.dimensoesIguais).toBe(false);
    expect(mismatch.pctDentroTolerancia).toBe(0);

    expect(() =>
      compararFramesRGBA(
        { width: 2, height: 2, data: new Uint8ClampedArray(8) },
        { width: 2, height: 2, data: new Uint8ClampedArray(16) }
      )
    ).toThrow();
  });
});
