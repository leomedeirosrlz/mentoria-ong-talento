import { describe, expect, it } from "vitest";
import { funilMentores } from "@/lib/adocao-funil";
import type { Dupla } from "@/lib/types";

const dupla = (
  mentor: string,
  onboarded: boolean,
  encontros: object[] = [],
  extra: object = {}
) =>
  ({
    id: `d-${mentor}`,
    status: "ativa",
    trilha: "dpp",
    mentor: { id: mentor, nome: mentor, onboarded_em: onboarded ? "2026-10-01" : null },
    encontros,
    ...extra,
  }) as unknown as Dupla;

const marcado = { data_hora: "2026-12-01T10:00:00Z", status: "agendado" };
const registrado = (autor: string) => ({
  ...marcado,
  status: "realizado",
  registro: { tema: "currículo", created_by: autor },
});

describe("funilMentores", () => {
  it("cada etapa exige a anterior, então o funil nunca cresce", () => {
    const f = funilMentores([
      // encontro marcado pela coordenação de quem nunca entrou não conta
      dupla("nunca-entrou", false, [marcado]),
      dupla("sem-encontro", true),
      dupla("sem-registro", true, [marcado]),
      dupla("completo", true, [registrado("completo")]),
    ]);
    expect([f.total, f.entraram, f.marcaram, f.registraram]).toEqual([4, 3, 2, 1]);
    expect(f.semEntrar.map((p) => p.id)).toEqual(["nunca-entrou"]);
    expect(f.semEncontro.map((p) => p.id)).toEqual(["sem-encontro"]);
    expect(f.semRegistro.map((p) => p.id)).toEqual(["sem-registro"]);
  });

  it("encontro cancelado ou que não aconteceu não conta como marcado", () => {
    const f = funilMentores([
      dupla("m", true, [
        { ...marcado, status: "cancelado" },
        { ...marcado, status: "nao_aconteceu" },
      ]),
    ]);
    expect([f.marcaram, f.semEncontro.length]).toEqual([0, 1]);
  });

  it("registro da coordenação não vale como registro do mentor", () => {
    const f = funilMentores([dupla("m", true, [registrado("coordenacao")])]);
    expect(f.registraram).toBe(0);
  });

  it("mentor com duas duplas conta uma vez; pausada e especialista ficam fora", () => {
    const f = funilMentores([
      dupla("m", true),
      dupla("m", true, [registrado("m")]),
      dupla("p", true, [], { status: "pausada" }),
      dupla("e", true, [], { trilha: "especialista" }),
    ]);
    expect([f.total, f.registraram]).toEqual([1, 1]);
  });
});
