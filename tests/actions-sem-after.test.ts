import { readFileSync, readdirSync } from "node:fs";
import { expect, it } from "vitest";

it("actions que revalidam não registram trabalho no fechamento da resposta", () => {
  const lib = new URL("../src/lib/", import.meta.url);
  const infracoes = readdirSync(lib)
    .filter((nome) => /^actions(?:-.*)?\.ts$/.test(nome))
    .filter((nome) => {
      const codigo = readFileSync(new URL(nome, lib), "utf8")
        .replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, "");
      return /\b(?:revalidatePath|updateTag)\s*\(/.test(codigo) &&
        /\b(?:after|depoisDe|enviaEmailChamadoDepois)\s*\(/.test(codigo);
    });
  expect(infracoes).toEqual([]);
});
