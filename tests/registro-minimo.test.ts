import { describe, expect, it } from "vitest";
import { faltaConteudoRegistro } from "@/lib/registro-minimo";

const fd = (campos: [string, string][]) => {
  const f = new FormData();
  for (const [k, v] of campos) f.append(k, v);
  return f;
};

describe("faltaConteudoRegistro", () => {
  it("só defaults com tema herdado do roteiro não é entrega", () => {
    expect(
      faltaConteudoRegistro(
        fd([["tema_roteiro", "Metas"], ["tema", "Metas"], ["reflexoes", "  "]])
      )
    ).toMatch(/atividade/);
  });

  it("sem roteiro, a mensagem cita o tema", () => {
    expect(faltaConteudoRegistro(fd([]))).toMatch(/tema/);
  });

  it.each([
    ["atividade", "Conversa"],
    ["atividade_outro", "Visita"],
    ["reflexoes", "Foi bom"],
    ["observacoes", "Atenção ao horário"],
  ])("basta preencher %s", (campo, valor) => {
    expect(
      faltaConteudoRegistro(fd([["tema_roteiro", "Metas"], [campo, valor]]))
    ).toBeNull();
  });

  it("na edição, o tema igual ao roteiro já contava e segue contando", () => {
    expect(
      faltaConteudoRegistro(
        fd([
          ["tema_roteiro", "Metas"],
          ["tema", "Metas"],
          ["combinados_completos", "1"],
        ])
      )
    ).toBeNull();
  });
});
