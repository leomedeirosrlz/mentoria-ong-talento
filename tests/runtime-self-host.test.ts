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

  it("configura deploymentId com env explícita e fallback único por build", () => {
    const config = read("next.config.ts");
    expect(config).toContain('import { randomUUID } from "node:crypto"');
    expect(config).toMatch(
      /process\.env\.DEPLOYMENT_VERSION\s*\|\|\s*process\.env\.GIT_SHA\s*\|\|\s*process\.env\.NEXT_DEPLOYMENT_ID\s*\|\|\s*randomUUID\(\)/,
    );
    expect(config).toMatch(/^ {2}deploymentId,$/m);
  });

  it.each(["DEPLOYMENT_VERSION", "NEXT_SERVER_ACTIONS_ENCRYPTION_KEY"])(
    "fixa %s apenas no estágio de build da imagem",
    (name) => {
      const dockerfile = read("Dockerfile");
      const build = dockerfile.indexOf("FROM base AS build");
      const runner = dockerfile.indexOf("FROM node:24-slim AS runner");
      const arg = dockerfile.indexOf(`ARG ${name}`);
      const env = dockerfile.indexOf(`${name}=$${name}`);
      expect(build).toBeGreaterThan(-1);
      expect(runner).toBeGreaterThan(build);
      expect(arg).toBeGreaterThan(build);
      expect(arg).toBeLessThan(runner);
      expect(env).toBeGreaterThan(arg);
      expect(env).toBeLessThan(runner);
      expect(dockerfile.slice(runner)).not.toContain(name);
    },
  );

  it.each(["DEPLOYMENT_VERSION", "NEXT_SERVER_ACTIONS_ENCRYPTION_KEY"])(
    "repassa %s como build arg opcional no compose",
    (name) => {
      const compose = read("docker-compose.yml");
      expect(compose).toContain(`${name}: \${${name}:-}`);
    },
  );

  it("documenta o formato da chave estável de Server Actions sem versionar valor", () => {
    const compose = read("docker-compose.yml");
    expect(compose).toContain("base64 de chave AES de 16, 24 ou 32 bytes");
    expect(compose).toContain("nunca no repo");
  });
});
