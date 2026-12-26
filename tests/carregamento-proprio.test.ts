import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/** Telas inteiras: ali o esqueleto da rota é a espera certa. */
const TELA_INTEIRA = ["onboarding-flow-lazy.tsx", "onboarding-jovem-lazy.tsx"];

function arquivos(pasta: string): string[] {
  return readdirSync(pasta).flatMap((nome) => {
    const caminho = join(pasta, nome);
    if (statSync(caminho).isDirectory()) return arquivos(caminho);
    return nome.endsWith(".tsx") && !nome.includes(".test.") ? [caminho] : [];
  });
}

describe("peças carregadas depois", () => {
  it("cada dynamic() tem a própria espera, sem derrubar a página para o esqueleto", () => {
    const semEspera = arquivos("src")
      .filter((a) => !TELA_INTEIRA.some((t) => a.endsWith(t)))
      .flatMap((a) => {
        const texto = readFileSync(a, "utf8");
        if (!texto.includes('from "next/dynamic"')) return [];
        return [...texto.matchAll(/= dynamic\(([\s\S]*?)\n\s*\);|= dynamic\(([\s\S]*?)\}\s*\);/g)]
          .map((m) => m[0])
          .filter((t) => !/loading:|ssr: false/.test(t))
          .map((t) => `${a}: ${t.slice(0, 60)}`);
      });
    expect(semEspera).toEqual([]);
  });
});
