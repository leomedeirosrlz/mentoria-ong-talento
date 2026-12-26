import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const SRC = path.join(process.cwd(), "src");

function resolver(de: string, alvo: string): string | null {
  const base = alvo.startsWith("@/")
    ? path.join(SRC, alvo.slice(2))
    : alvo.startsWith(".")
      ? path.resolve(path.dirname(de), alvo)
      : null;
  if (!base) return null;
  return (
    ["", ".ts", ".tsx", "/index.ts", "/index.tsx"]
      .map((sufixo) => base + sufixo)
      .find((p) => existsSync(p) && statSync(p).isFile()) ?? null
  );
}

/** Módulos que vão pro navegador junto com a entrada: só import estático,
 *  a partir do primeiro "use client" do caminho. */
function noNavegador(entrada: string): string[] {
  const visitados = new Set<string>();
  const cliente = new Set<string>();
  const fila: [string, boolean][] = [[path.join(SRC, entrada), false]];
  for (const [arquivo, herdado] of fila) {
    const fonte = readFileSync(arquivo, "utf8");
    const inicio = fonte.replace(/^(\s|\/\/.*\n|\/\*[\s\S]*?\*\/)*/, "");
    if (herdado && /^["']use server/.test(inicio)) continue;
    const noCliente = herdado || /^["']use client/.test(inicio);
    const chave = `${arquivo}|${noCliente}`;
    if (visitados.has(chave)) continue;
    visitados.add(chave);
    if (noCliente) cliente.add(path.relative(SRC, arquivo));
    const imports =
      /^(?:import|export)\s+(?!type\s)[\s\S]*?\sfrom\s+["']([^"']+)["']|^import\s+["']([^"']+)["']/gm;
    for (const m of fonte.matchAll(imports)) {
      const dep = resolver(arquivo, m[1] ?? m[2]);
      if (dep) fila.push([dep, noCliente]);
    }
  }
  return [...cliente];
}

describe("peso da ficha no navegador", () => {
  it.each([
    "app/(app)/duplas/[id]/page.tsx",
    "components/registro-form.tsx",
  ])("%s não traz o cliente do Supabase nem o dataset da demo", (entrada) => {
    const modulos = noNavegador(entrada);
    expect(modulos.length).toBeGreaterThan(5);
    expect(modulos).not.toContain("lib/supabase/client.ts");
    expect(modulos).not.toContain("lib/demo/data.ts");
  });
});
