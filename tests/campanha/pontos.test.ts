import { describe, expect, it } from "vitest";
import {
  creditosRegularizacao,
  derivarCreditosHabito,
  planejarConsolidacao,
  planejarCreditosNovos,
  semanaBoundsCampanha,
  totalPontos,
  unirDerivadoLedger,
} from "@/lib/campanha";
import { JANELA, dth, habito } from "./helpers";

describe("marcos normalizados de regularização", () => {
  it("S0=0 recebe 60 no D0", () => {
    const creditos = creditosRegularizacao({ s0: 0, resolvidosAtual: 0, maiorResolvidos: 0 });
    expect(totalPontos(creditos)).toBe(60);
    expect(creditos[0]?.chave).toBe("regularizacao:d0");
  });

  it.each([
    [1, 1, 60],
    [2, 1, 25],
    [2, 2, 60],
    [3, 1, 15],
    [3, 2, 25],
    [3, 3, 60],
    [12, 3, 15],
    [12, 12, 60],
  ])("S0=%i com %i resolvidos totaliza %i", (s0, resolvidos, esperado) => {
    expect(
      totalPontos(
        creditosRegularizacao({ s0, resolvidosAtual: resolvidos, maiorResolvidos: resolvidos })
      )
    ).toBe(esperado);
  });

  it("marca alta mantém pontos quando o estado operacional atual regride", () => {
    const creditos = creditosRegularizacao({ s0: 2, resolvidosAtual: 1, maiorResolvidos: 2 });
    expect(totalPontos(creditos)).toBe(60);
  });
});

describe("hábito repetível", () => {
  it("exige agendamento 24h antes e registro até 24h depois dentro da janela", () => {
    const base = habito("ok", "d1", "2026-12-02");
    const tardeAgenda = habito("agenda-tarde", "d1", "2026-12-03", {
      agendadoEm: dth("2026-12-03", "10:00"),
    });
    const tardeRegistro = habito("registro-tarde", "d1", "2026-12-04", {
      registradoEm: dth("2026-12-05", "19:01"),
    });
    const fora = habito("fora", "d1", "2026-11-30");
    const r = derivarCreditosHabito([tardeRegistro, fora, tardeAgenda, base], JANELA);
    expect(r.creditos.map((c) => c.chave)).toEqual(["habito:ok"]);
    expect(Object.fromEntries(r.decisoes.map((d) => [d.encontroId, d.motivo]))).toMatchObject({
      "agenda-tarde": "agendamento_tardio",
      "registro-tarde": "registro_tardio",
      fora: "fora_da_janela",
    });
  });

  it("aplica cap de 1 por dupla por dia e 2 por semana por pessoa", () => {
    const eventos = [
      habito("e1", "d1", "2026-12-01"),
      habito("e2", "d1", "2026-12-01", { realizadoEm: dth("2026-12-01", "21:00") }),
      habito("e3", "d1", "2026-12-02"),
      habito("e4", "d1", "2026-12-03"),
    ];
    const r = derivarCreditosHabito(eventos, JANELA);
    expect(r.creditos.map((c) => c.chave)).toEqual(["habito:e1", "habito:e3"]);
    expect(r.decisoes.find((d) => d.encontroId === "e2")?.motivo).toBe("cap_dupla_dia");
    expect(r.decisoes.find((d) => d.encontroId === "e4")?.motivo).toBe("cap_semana");
  });

  it("aplica cap de 4 por campanha", () => {
    const eventos = [
      habito("e1", "d1", "2026-12-01"),
      habito("e2", "d1", "2026-12-02"),
      habito("e3", "d1", "2026-12-08"),
      habito("e4", "d1", "2026-12-09"),
      habito("e5", "d1", "2026-12-15"),
    ];
    const r = derivarCreditosHabito(eventos, JANELA);
    expect(r.creditos).toHaveLength(4);
    expect(r.decisoes.find((d) => d.encontroId === "e5")?.motivo).toBe("cap_campanha");
  });

  it("aceita as bordas exatas de 24h antes e 24h depois", () => {
    const realizadoEm = dth("2026-12-02", "19:00");
    const exato = habito("exato", "d1", "2026-12-02", {
      realizadoEm,
      agendadoEm: new Date(realizadoEm.getTime() - 24 * 3_600_000),
      registradoEm: new Date(realizadoEm.getTime() + 24 * 3_600_000),
    });
    const r = derivarCreditosHabito([exato], JANELA);
    expect(r.creditos.map((c) => c.chave)).toEqual(["habito:exato"]);
  });

  it("duas duplas distintas no mesmo dia não compartilham o cap diário, mas contam no cap semanal da pessoa", () => {
    const r = derivarCreditosHabito(
      [
        habito("e1", "d1", "2026-12-01"),
        habito("e2", "d2", "2026-12-01"),
        habito("e3", "d1", "2026-12-02"),
      ],
      JANELA
    );
    expect(r.creditos.map((c) => c.chave)).toEqual(["habito:e1", "habito:e2"]);
    expect(r.decisoes.find((d) => d.encontroId === "e3")?.motivo).toBe("cap_semana");
  });

  it("recusa evento não realizado, sem registro próprio ou coberto por regularização", () => {
    const eventos = [
      habito("nao-realizado", "d1", "2026-12-01", { encontroRealizado: false }),
      habito("sem-registro", "d1", "2026-12-02", { registroProprioElegivel: false }),
      habito("anistiado", "d1", "2026-12-03", { deRegularizacao: true }),
    ];
    const r = derivarCreditosHabito(eventos, JANELA);
    expect(r.creditos).toEqual([]);
    expect(r.decisoes.map((d) => d.motivo)).toEqual([
      "encontro_nao_realizado",
      "sem_registro_proprio",
      "regularizacao",
    ]);
  });

  it("semana civil segue seg–dom em America/Sao_Paulo", () => {
    expect(semanaBoundsCampanha(dth("2026-12-06", "23:30"))).toEqual({
      seg: "2026-11-30",
      dom: "2026-12-06",
    });
    expect(semanaBoundsCampanha(dth("2026-12-07", "00:30")).seg).toBe("2026-12-07");
  });
});

describe("ledger monotônico e planejador de créditos", () => {
  it("edição/remoção posterior não remove crédito já consolidado", () => {
    const ledger = [{ chave: "habito:e1", pontos: 10, origem: "derivado" as const }];
    const uniao = unirDerivadoLedger([], ledger);
    expect(uniao.total).toBe(10);
    expect(uniao.creditos[0]?.estadoConsolidacao).toBe("consolidado");
  });

  it("planeja só chaves ausentes, sem duplicar repetição", () => {
    const derivados = [
      { chave: "base:termo", pontos: 30, origem: "derivado" as const },
      { chave: "base:termo", pontos: 30, origem: "derivado" as const },
      { chave: "base:perfil", pontos: 15, origem: "derivado" as const },
    ];
    const ledger = [{ chave: "base:termo", pontos: 30, origem: "derivado" as const }];
    expect(planejarCreditosNovos(derivados, ledger)).toEqual([
      { chave: "base:perfil", pontos: 15, origem: "derivado" },
    ]);
  });

  it("depois do fim não planeja pontos novos, mas ainda pode planejar trava", () => {
    const r = planejarConsolidacao({
      agora: dth("2026-12-21", "09:00"),
      janela: JANELA,
      creditosDerivados: [{ chave: "base:termo", pontos: 30, origem: "derivado" }],
      creditosLedger: [],
      kit: {
        requisitosCumpridos: false,
        requisitosCumpridosNoFim: true,
        temRegularizacaoViva: true,
        pendenteDesde: dth("2026-12-18", "09:00"),
      },
    });
    expect(r.creditacaoAberta).toBe(false);
    expect(r.creditosNovos).toEqual([]);
    expect(r.travaKit.deveTravar).toBe(true);
  });
});
