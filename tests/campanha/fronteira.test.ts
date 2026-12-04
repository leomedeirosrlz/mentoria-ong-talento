import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

describe("fronteira do domínio puro", () => {
  it("src/lib/campanha não importa Next nem Supabase", () => {
    const dir = join(process.cwd(), "src/lib/campanha");
    const arquivos = readdirSync(dir).filter((nome) => nome.endsWith(".ts"));
    expect(arquivos.length).toBeGreaterThan(0);
    for (const nome of arquivos) {
      const texto = readFileSync(join(dir, nome), "utf8");
      expect(texto).not.toMatch(/from ["'](?:next\/|@supabase\/)/);
      expect(nome).not.toBe("tiering.ts");
    }
  });
});
