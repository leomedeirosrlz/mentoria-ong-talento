import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

function arquivos(pasta: string): string[] {
  return readdirSync(pasta).flatMap((nome) => {
    const caminho = join(pasta, nome);
    if (statSync(caminho).isDirectory()) return arquivos(caminho);
    return nome.endsWith(".tsx") ? [caminho] : [];
  });
}

const LIMA = String.raw`\[(?:var\(--brand-lime\)|#a0c644)\]`;
const FAIXA = [
  // borda de um lado só: "border-l-4 border-[lima]" ou "border-t-[lima]"
  new RegExp(String.raw`border-[ltrb]-(?:\d|\[\d+px\])[^"\n]*border-(?:[ltrb]-)?${LIMA}`, "i"),
  new RegExp(String.raw`border-[ltrb]-${LIMA}`, "i"),
  // filete desenhado por sombra interna deslocada
  /shadow-\[inset_0_-?\d+px_0_0_var\(--brand-lime\)\]/,
  // tracinho ou régua fina em degradê, sob o título ou no topo do cartão
  /h-(?:\[\dpx\]|0\.5|1)(?![\d.])[^"\n]*bg-(?:gradient-to-|linear-|\[linear-gradient)/,
];

describe("verde da marca", () => {
  it("não vira faixa decorativa na beira de cartão, título ou rodapé", () => {
    const achados = arquivos("src").flatMap((a) =>
      readFileSync(a, "utf8")
        .split("\n")
        .flatMap((linha, i) => (FAIXA.some((f) => f.test(linha)) ? [`${a}:${i + 1}`] : []))
    );
    expect(achados).toEqual([]);
  });
});
