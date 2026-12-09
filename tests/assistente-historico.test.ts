import { describe, expect, it } from "vitest";
import {
  normalizarConversasBrutas,
  tituloDa,
} from "../src/components/assistente-conversa";

const agora = new Date("2026-12-07T12:00:00-03:00").getTime();
const msgs = [
  { role: "user" as const, content: "  Como está a minha dupla?\nHoje", em: agora - 1000 },
  { role: "assistant" as const, content: "Está em dia.", em: agora },
];

describe("histórico local da Liza", () => {
  it("tituloDa usa a primeira pergunta em uma linha", () => {
    expect(tituloDa(msgs)).toBe("Como está a minha dupla? Hoje");
  });

  it("recupera título ausente ou vazio sem descartar a conversa", () => {
    for (const gravada of [
      { id: "c1", em: agora, msgs },
      { id: "c1", titulo: "", em: agora, msgs },
    ]) {
      const [c] = normalizarConversasBrutas([gravada], agora);
      expect(c.titulo).toBe("Como está a minha dupla? Hoje");
      expect(c.msgs[0]).toMatchObject({ role: "user", content: msgs[0].content });
    }
  });

  it("preserva título válido e mantém o TTL de 30 dias", () => {
    const valida = normalizarConversasBrutas(
      [{ id: "c1", titulo: "Pergunta original", em: agora, msgs }],
      agora
    );
    expect(valida[0].titulo).toBe("Pergunta original");

    const antiga = normalizarConversasBrutas(
      [{ id: "c2", em: agora - 31 * 24 * 60 * 60 * 1000, msgs }],
      agora
    );
    expect(antiga).toEqual([]);
  });
});
