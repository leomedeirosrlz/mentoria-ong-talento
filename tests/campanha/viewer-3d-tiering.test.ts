import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  FOCOS_KIT_3D,
  MODELO_3D_URLS,
  avaliarSondaQuadros,
  calcularP95,
  decidirTier3D,
  focosParaKit,
  formatarTamanhoKb,
  imagemStaticaDoFoco,
  normalizarFocoParaKit,
  presetDoFoco,
  resolverAlvo3D,
} from "@/lib/campanha/viewer-3d/tiering";

const RAIZ = fileURLToPath(new URL("../..", import.meta.url));
const ler = (p: string) => readFileSync(resolve(RAIZ, p), "utf8");

describe("viewer-3d tiering e estratégia T0/T1/T2 (Campanha 031)", () => {
  it("cai para T0 sem erro quando WebGL2 está indisponível, ignorando override 3d", () => {
    const r = decidirTier3D({
      webgl2Disponivel: false,
      override: "3d",
      deviceMemoryGb: 16,
    });
    expect(r.nivel).toBe("T0");
    expect(r.carregaAutomatico).toBe(false);
    expect(r.motivo).toBe("sem_webgl2");
  });

  it("respeita saveData e rede 2g/slow-2g em T0 sem carregamento automático", () => {
    expect(
      decidirTier3D({ webgl2Disponivel: true, saveData: true })
    ).toMatchObject({
      nivel: "T0",
      carregaAutomatico: false,
      motivo: "save_data",
    });

    expect(
      decidirTier3D({ webgl2Disponivel: true, effectiveType: "2g" })
    ).toMatchObject({
      nivel: "T0",
      carregaAutomatico: false,
      motivo: "rede_lenta",
    });

    expect(
      decidirTier3D({ webgl2Disponivel: true, effectiveType: "slow-2g" })
    ).toMatchObject({
      nivel: "T0",
      carregaAutomatico: false,
      motivo: "rede_lenta",
    });
  });

  it("escolhe T1 para deviceMemory < 4 GB e T2 para aparelho capaz", () => {
    expect(
      decidirTier3D({ webgl2Disponivel: true, deviceMemoryGb: 2 })
    ).toMatchObject({
      nivel: "T1",
      carregaAutomatico: true,
      motivo: "memoria_baixa",
    });

    expect(
      decidirTier3D({ webgl2Disponivel: true, deviceMemoryGb: 8 })
    ).toMatchObject({
      nivel: "T2",
      carregaAutomatico: true,
      motivo: "completo",
    });
  });

  it("permite override manual entre imagem (T0) e 3d quando há WebGL2", () => {
    expect(
      decidirTier3D({ webgl2Disponivel: true, override: "imagem" })
    ).toMatchObject({
      nivel: "T0",
      carregaAutomatico: false,
      motivo: "override_imagem",
    });

    expect(
      decidirTier3D({
        webgl2Disponivel: true,
        saveData: true,
        override: "3d",
      })
    ).toMatchObject({
      nivel: "T2",
      carregaAutomatico: true,
      motivo: "override_3d",
    });

    expect(
      decidirTier3D({
        webgl2Disponivel: true,
        deviceMemoryGb: 3,
        override: "3d",
      })
    ).toMatchObject({
      nivel: "T1",
      carregaAutomatico: true,
      motivo: "override_3d",
    });
  });

  it("rebaixa T2 para T1 quando p95 > 20 ms e sugere imagem em T1 quando p95 > 33 ms", () => {
    expect(avaliarSondaQuadros("T2", 24)).toEqual({
      nivelRecomendado: "T1",
      sugerirImagem: false,
      reduzirDpr: true,
    });
    expect(avaliarSondaQuadros("T1", 36)).toEqual({
      nivelRecomendado: "T1",
      sugerirImagem: true,
      reduzirDpr: true,
    });
    expect(calcularP95([10, 12, 14, 15, 16, 17, 18, 19, 20, 45])).toBe(45);
    expect(formatarTamanhoKb(428000)).toBe("418 KB");
  });

  it("em T1 exibe foto WebP no Conjunto e carrega apenas 1 GLB por foco individual; em T2 carrega conjunto", () => {
    expect(resolverAlvo3D("T0", "completo", "copo")).toEqual({ modo: "imagem" });

    expect(resolverAlvo3D("T1", "completo", "conjunto")).toEqual({
      modo: "imagem",
    });
    expect(resolverAlvo3D("T1", "padrao", "caderneta")).toEqual({
      modo: "unico",
      modelo: "caderneta",
      url: MODELO_3D_URLS.caderneta,
    });
    expect(resolverAlvo3D("T1", "padrao", "estojo")).toEqual({
      modo: "unico",
      modelo: "estojo",
      url: MODELO_3D_URLS.estojo,
    });
    expect(resolverAlvo3D("T1", "completo", "copo")).toEqual({
      modo: "unico",
      modelo: "copo",
      url: MODELO_3D_URLS.copo,
    });
    // Copo fora do kit padrão volta para conjunto -> imagem em T1
    expect(resolverAlvo3D("T1", "padrao", "copo")).toEqual({
      modo: "imagem",
    });

    expect(resolverAlvo3D("T2", "padrao", "conjunto")).toEqual({
      modo: "conjunto",
      kit: "padrao",
    });
    expect(resolverAlvo3D("T2", "completo", "copo")).toEqual({
      modo: "conjunto",
      kit: "completo",
    });
  });

  it("mantém paridade de fotos WebP por foco/kit e minDistance seguro no estojo", () => {
    expect(focosParaKit("padrao").map((f) => f.id)).toEqual([
      "conjunto",
      "caderneta",
      "estojo",
    ]);
    expect(focosParaKit("completo").map((f) => f.id)).toEqual([
      "conjunto",
      "caderneta",
      "estojo",
      "copo",
    ]);
    expect(normalizarFocoParaKit("padrao", "copo")).toBe("conjunto");

    expect(imagemStaticaDoFoco("padrao", "conjunto")).toBe(
      "/campanha-031/kits/kit-padrao-hero.webp"
    );
    expect(imagemStaticaDoFoco("completo", "conjunto")).toBe(
      "/campanha-031/kits/kit-completo-hero.webp"
    );
    expect(imagemStaticaDoFoco("completo", "copo")).toBe(
      "/campanha-031/kits/item-copo.webp"
    );
    expect(presetDoFoco("completo", "estojo").minDistance).toBeGreaterThanOrEqual(
      0.24
    );

    for (const foco of FOCOS_KIT_3D) {
      expect(foco.imagemPadrao).toMatch(/^\/campanha-031\/kits\/.*\.webp$/);
      expect(foco.imagemCompleto).toMatch(/^\/campanha-031\/kits\/.*\.webp$/);
      expect(foco.rotulo).not.toMatch(/[—–]/);
      expect(foco.descricaoAcessivel).not.toMatch(/[—–]/);
    }
  });

  it("isola Three.js de tiering.ts e mantém vitrine-kit-3d.tsx sem imports estáticos de 3D", () => {
    const tieringSrc = ler("src/lib/campanha/viewer-3d/tiering.ts");
    expect(tieringSrc).not.toMatch(/from\s+["']three["']/);
    expect(tieringSrc).not.toMatch(/camera-controls|meshoptimizer/);
    expect(tieringSrc).not.toMatch(/\b(window|document)\b/);

    const vitrineSrc = ler("src/components/campanha/shared/vitrine-kit-3d.tsx");
    expect(vitrineSrc).not.toMatch(/^import\s+(?!type\b).*from\s+["'](three|camera-controls|meshoptimizer|@\/lib\/campanha\/viewer-3d\/viewer-engine)["']/m);
    expect(vitrineSrc).toContain(
      'import("@/lib/campanha/viewer-3d/viewer-engine")'
    );
    expect(vitrineSrc).not.toMatch(/\/demo\/lab\/3d|cpo86-lab\.glb/);

    const engineSrc = ler("src/lib/campanha/viewer-3d/viewer-engine.ts");
    expect(engineSrc).toContain("CSP_SAFE_DIRECT_BITMAP");
    expect(engineSrc).toContain("Tripo");
    expect(engineSrc).not.toMatch(/\/demo\/lab\/3d|cpo86-lab\.glb/);
  });
});
