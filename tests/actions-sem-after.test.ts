import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";

function misturaRender(codigo: string) {
  const s = codigo.replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, "");
  if (!/["']use server["']/.test(s) || !/\b(?:after|depoisDe|enviaEmailChamadoDepois)\s*\(/.test(s)) return false;
  if (/\b(?:revalidatePath|revalidateTag|updateTag|refresh)\s*\(/.test(s)) return true;
  const escrita = "\\s*\\.\\s*(?:set|delete)\\s*\\(";
  if (new RegExp("\\bcookies\\s*\\(\\s*\\)\\s*\\)*" + escrita).test(s)) return true;
  return [...s.matchAll(/\b(\w+)\s*=\s*await\s+cookies\s*\(/g)]
    .some(([, store]) => new RegExp(`\\b${store}${escrita}`).test(s));
}

it.each(["revalidatePath('/')", "revalidateTag('t')", "updateTag('t')", "refresh()",
  "(await cookies()).set('k','v')", "const store = await cookies(); store.delete('k')",
])("rejeita %s junto de after", (efeito) => {
  expect(misturaRender(`'use server';\nafter(tarefa);\n${efeito}`)).toBe(true);
  expect(misturaRender(`'use server';\n${efeito}`)).toBe(false);
});

it("actions que revalidam não registram trabalho no fechamento da resposta", () => {
  const src = fileURLToPath(new URL("../src/", import.meta.url));
  const infracoes = readdirSync(src, { recursive: true, encoding: "utf8" })
    .filter((nome) => /\.[cm]?[jt]sx?$/.test(nome))
    .filter((nome) => misturaRender(readFileSync(join(src, nome), "utf8")));
  expect(infracoes).toEqual([]);
});
