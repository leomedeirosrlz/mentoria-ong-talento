import { describe, expect, it } from "vitest";
import { assuntoDelicado } from "@/lib/liza-humor";

describe("assuntoDelicado", () => {
  it.each([
    "O jovem disse que está muito triste e pensa em desistir",
    "ela sofreu violência em casa, o que eu faço?",
    "Meu mentorado está com crise de ANSIEDADE",
    "não aguento mais",
  ])("acolhe: %s", (t) => expect(assuntoDelicado(t)).toBe(true));

  it.each([
    "Resumo da semana",
    "Como a dupla da Bia fica em dia?",
    "Quem tem vaga pra parear?",
    "Escreva um lembrete pra dupla",
    "Preciso remarcar o encontro de terça",
    "",
    undefined,
  ])("segue normal: %s", (t) => expect(assuntoDelicado(t)).toBe(false));
});
