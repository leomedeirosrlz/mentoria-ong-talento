import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = process.cwd();
const read = (file: string) => readFileSync(path.join(ROOT, file), "utf8");

describe("artefato self-host", () => {
  it("cria só .next/cache gravável pelo usuário node antes de USER node", () => {
    const dockerfile = read("Dockerfile");
    const cache = dockerfile.indexOf("mkdir -p /app/.next/cache");
    const user = dockerfile.indexOf("USER node");
    expect(cache).toBeGreaterThan(-1);
    expect(dockerfile).toContain("chown -R node:node /app/.next/cache");
    expect(user).toBeGreaterThan(cache);
  });

  it("instala o sharp real depois do standalone e descarta o temporário", () => {
    const dockerfile = read("Dockerfile");
    const standalone = dockerfile.indexOf(
      "COPY --from=build /app/.next/standalone ./",
    );
    const sharp = dockerfile.indexOf("mkdir -p /opt/sharp-deps");
    const user = dockerfile.indexOf("USER node");
    expect(standalone).toBeGreaterThan(-1);
    expect(sharp).toBeGreaterThan(standalone);
    expect(dockerfile).toContain("rm -rf /opt/sharp-deps");
    expect(user).toBeGreaterThan(sharp);
  });

  it("inclui o corpus de evals no trace standalone da rota /api/ia/evals", () => {
    const config = read("next.config.ts");
    expect(config).toContain('"/api/ia/evals": ["./tests/evals/casos.json"]');
  });
});
