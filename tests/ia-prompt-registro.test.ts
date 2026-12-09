import { describe, expect, it } from "vitest";
import { systemPromptIa } from "../src/lib/ia/prompts";

describe("systemPromptIa — descoberta do registro retroativo/cobertura", () => {
  it("mentor recebe a rota dedicada e a explicação da sessão que cobre passos", () => {
    const prompt = systemPromptIa(["mentor_dpp"], "/duplas/11111111-2222-4333-8444-555555555555");
    expect(prompt).toContain("/duplas/<id>/registrar/<encontroId>");
    expect(prompt).toContain("A sessão cobriu outro encontro do guia?");
    expect(prompt).toContain("registro em massa");
    expect(prompt).toContain("nunca prometa gravar esse registro pelo chat");
  });

  it("equipe também recebe a rota dedicada como interna válida", () => {
    const prompt = systemPromptIa(["coordenacao"]);
    expect(prompt).toContain("/duplas/<id>/registrar/<encontroId>");
  });
});
