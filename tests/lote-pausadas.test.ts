import { describe, expect, it } from "vitest";
import { preMarcadas } from "@/components/enviar-instrumento-lote";

const linha = (duplaId: string, detalhe?: string) => ({
  duplaId,
  jovemNome: duplaId,
  mentorNome: "Mentor",
  jovemTemEmail: true,
  mentorTemEmail: true,
  detalhe,
});

describe("envio em lote", () => {
  it("dupla pausada entra na lista desmarcada", () => {
    const marcadas = preMarcadas([linha("a"), linha("b", "pausada"), linha("c")]);
    expect([...marcadas]).toEqual(["a", "c"]);
  });
});
