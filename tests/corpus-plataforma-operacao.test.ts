import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const texto = readFileSync("docs/rag/plataforma-e-operacao.md", "utf8");

describe("corpus plataforma-e-operacao — fluxo atual de registro", () => {
  it("ensina retroativo com data real, sem justificativa e com avaliação encadeada do jovem", () => {
    expect(texto).toContain("data e hora reais");
    expect(texto).toContain("Atraso não pede motivo nem justificativa");
    expect(texto).toContain("avaliação rápida abre encadeada na hora");
    expect(texto).toContain("mentor(a) continua devendo o próprio registro");
    expect(texto).not.toContain("atrasado não pede justificativa");
  });

  it("ensina a cobertura de vários passos na mesma sessão sem clone de registro", () => {
    expect(texto).toContain("A sessão cobriu outro encontro do guia?");
    expect(texto).toContain("mesma data da sessão");
    expect(texto).toContain("conteúdo fica uma vez só no registro da âncora");
    expect(texto).toContain("trilha de especialista ficam fora");
  });
});
