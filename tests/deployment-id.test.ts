import fs from "node:fs";
import { PHASE_PRODUCTION_BUILD, PHASE_PRODUCTION_SERVER } from "next/constants";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const ler = fs.readFileSync.bind(fs);

/** Cada carga imita um processo novo do Next avaliando o next.config. */
async function idNaFase(fase: string, gravado?: string) {
  vi.resetModules();
  vi.spyOn(fs, "readFileSync").mockImplementation(((
    arquivo: fs.PathOrFileDescriptor,
    opcoes?: BufferEncoding,
  ) => {
    if (!String(arquivo).endsWith("required-server-files.json")) {
      return ler(arquivo, opcoes);
    }
    if (!gravado) throw new Error("sem build");
    return JSON.stringify({ config: { deploymentId: gravado } });
  }) as typeof fs.readFileSync);
  const { default: config } = await import("../next.config");
  return (config(fase) as { deploymentId?: string }).deploymentId;
}

// a primeira carga do next.config traz o Sentry inteiro: com a máquina cheia
// passa dos 5 s padrão
describe("deploymentId sem variável explícita", { timeout: 30_000 }, () => {
  beforeEach(() => {
    for (const nome of ["DEPLOYMENT_VERSION", "GIT_SHA", "NEXT_DEPLOYMENT_ID"]) {
      vi.stubEnv(nome, "");
    }
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it("start usa o id que o build gravou", async () => {
    const doBuild = await idNaFase(PHASE_PRODUCTION_BUILD);
    expect(await idNaFase(PHASE_PRODUCTION_SERVER, doBuild)).toBe(doBuild);
  });

  it("um build novo não herda o id do anterior", async () => {
    expect(await idNaFase(PHASE_PRODUCTION_BUILD, "antigo")).not.toBe("antigo");
  });
});
