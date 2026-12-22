import { describe, expect, it } from "vitest";
import {
  baselineMonotonica,
  contarChegadasDepois,
  contagemBadge,
} from "@/lib/notificacoes-core";

describe("baseline de abertura do painel de avisos", () => {
  it("sem vistoAteEm é no-op: painel vazio não cria baseline", () => {
    expect(
      baselineMonotonica({
        atual: null,
        vistoAteEm: null,
        agora: "2026-12-01T12:00:00.000Z",
      })
    ).toBeNull();
  });

  it("primeira abertura grava o item mais novo carregado, não now()", () => {
    expect(
      baselineMonotonica({
        atual: null,
        vistoAteEm: "2026-12-01T11:59:00.000Z",
        agora: "2026-12-01T12:00:00.000Z",
      })
    ).toBe("2026-12-01T11:59:00.000Z");
  });

  it("baseline futura faz clamp em now()", () => {
    expect(
      baselineMonotonica({
        atual: null,
        vistoAteEm: "2026-12-01T12:00:01.000Z",
        agora: "2026-12-01T12:00:00.000Z",
      })
    ).toBe("2026-12-01T12:00:00.000Z");
  });

  it("baseline nunca regride", () => {
    expect(
      baselineMonotonica({
        atual: "2026-12-01T12:00:00.000Z",
        vistoAteEm: "2026-12-01T11:00:00.000Z",
        agora: "2026-12-01T13:00:00.000Z",
      })
    ).toBe("2026-12-01T12:00:00.000Z");
  });

  it("corrida: chegada criada depois de vistoAteEm continua contando", () => {
    const baseline = baselineMonotonica({
      atual: null,
      vistoAteEm: "2026-12-01T11:59:00.000Z",
      agora: "2026-12-01T12:00:00.000Z",
    });
    expect(
      contarChegadasDepois(
        ["2026-12-01T11:58:00.000Z", "2026-12-01T11:59:30.000Z"],
        baseline
      )
    ).toBe(1);
  });
});

describe("contagem do badge", () => {
  it("sem baseline preserva o fallback legado de não lidas", () => {
    expect(contagemBadge({ baselineEm: null, naoLidas: 7, createdAts: [] })).toBe(7);
  });

  it("com baseline conta chegadas posteriores, independente de não lidas antigas", () => {
    expect(
      contagemBadge({
        baselineEm: "2026-12-01T12:00:00.000Z",
        naoLidas: 7,
        createdAts: [
          "2026-12-01T11:00:00.000Z",
          "2026-12-01T12:00:00.000Z",
          "2026-12-01T12:00:01.000Z",
        ],
      })
    ).toBe(1);
  });
});
