import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { AgendaCalendario } from "@/components/agenda-calendario";
import { getDemoData } from "@/lib/demo/data";
import {
  dataExtenso,
  mesIndice,
  semanaDe,
  semanasDoMes,
  somarDias,
  tituloMes,
} from "@/lib/calendario/datas";
import {
  acaoPrincipal,
  atrasados,
  itensDasDuplas,
  limitesDeMes,
  livresNoDia,
  oficiais,
  oficiaisPorDia,
  proximoItem,
  remarcados,
  rotuloNumeros,
  rotuloOficial,
} from "@/lib/calendario/modelo";
import { alvoAgendamento } from "@/lib/ciclo";
import type { CicloEvento, Cronograma, Dupla, Encontro } from "@/lib/types";
import { CICLO_16, encRealizado, mkDupla } from "./helpers";

vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  useRouter: () => ({}),
}));

const AGORA = Date.parse("2026-12-26T12:00:00-03:00");

const enc = (numero: number, data: string, extra: Partial<Encontro> = {}) =>
  ({
    id: `e${numero}`,
    numero,
    data_hora: `${data}T19:00:00-03:00`,
    status: "agendado",
    sessao_id: null,
    registro: null,
    remarcacoes: [],
    ...extra,
  }) as unknown as Encontro;

const dupla = (encontros: Encontro[], extra: Partial<Dupla> = {}) =>
  ({ id: "d1", status: "ativa", encontros, ...extra }) as unknown as Dupla;

const evento = (extra: Partial<CicloEvento>) =>
  ({
    id: "ev",
    cronograma_id: "c1",
    tipo: "encontro",
    numero: 5,
    titulo: "Submetas",
    data: "2026-12-22",
    data_fim: null,
    ordem: 1,
    ...extra,
  }) as unknown as CicloEvento;

const crono = (id: string, turma: string) => ({ id, turma }) as unknown as Cronograma;

describe("datas do calendário", () => {
  it("mês só traz semana que tem dia dele", () => {
    const dezembro = semanasDoMes(mesIndice("2026-12-26"));
    expect(dezembro).toHaveLength(5);
    expect(dezembro[0][0]).toBe("2026-11-29");
    expect(dezembro[4][6]).toBe("2027-01-02");
    expect(semanasDoMes(mesIndice("2027-01-01"))).toHaveLength(6);
    expect(semanasDoMes(mesIndice("2026-02-01"))).toHaveLength(4);
  });

  it("semana, soma e rótulos", () => {
    expect(semanaDe("2026-12-26")[0]).toBe("2026-12-20");
    expect(somarDias("2026-12-31", 1)).toBe("2027-01-01");
    expect(dataExtenso("2026-12-26")).toBe("Sábado, 26 de dezembro");
    expect(tituloMes(mesIndice("2026-12-01"), "2026-12-26")).toBe("Dezembro");
    expect(tituloMes(mesIndice("2027-01-01"), "2026-12-26")).toBe("Janeiro 2027");
  });
});

describe("encontros no calendário", () => {
  it("vencido sem registro fica atrasado; o próximo é o primeiro agendado", () => {
    const itens = itensDasDuplas(
      [dupla([enc(3, "2026-12-21"), enc(4, "2026-12-28"), enc(5, "2026-12-31")])],
      AGORA
    );
    expect(atrasados(itens).map((i) => i.numeros[0])).toEqual([3]);
    expect(proximoItem(itens, AGORA)?.dia).toBe("2026-12-28");
  });

  it("registro vazio não fecha o encontro", () => {
    const [item] = itensDasDuplas(
      [dupla([enc(2, "2026-12-14", { status: "realizado", registro: {} as never })])],
      AGORA
    );
    expect(item.estado).toBe("pendente");
  });

  it("sessão combinada vira um item com os dois números", () => {
    const itens = itensDasDuplas(
      [dupla([enc(4, "2026-12-28", { sessao_id: "s" }), enc(5, "2026-12-28", { sessao_id: "s" })])],
      AGORA
    );
    expect(itens).toHaveLength(1);
    expect(rotuloNumeros(itens[0].numeros)).toBe("4º e 5º encontro");
  });

  it("dupla pausada não entra", () => {
    expect(
      itensDasDuplas([dupla([enc(1, "2026-12-28")], { status: "pausada" })], AGORA)
    ).toEqual([]);
  });

  it("remarcação deixa rastro no dia antigo e avisa data inválida", () => {
    const rem = (data_anterior: string) =>
      ({ data_anterior, data_nova: "x", created_at: "2026-12-01" }) as never;
    const { lista, dataInvalida } = remarcados([
      dupla([
        enc(5, "2026-12-31", {
          remarcacoes: [rem("2026-12-22T19:00:00-03:00"), rem("2026-12-31T10:00:00-03:00"), rem("ruim")],
        }),
      ]),
    ]);
    expect(lista.map((r) => r.dia)).toEqual(["2026-12-22"]);
    expect(dataInvalida).toBe(true);
  });
});

describe("datas oficiais", () => {
  const turmas = [crono("c1", "T1 · 2026/2027"), crono("c2", "T2 · 2026/2027")];

  it("compromisso igual de duas turmas vira um, com as turmas no rótulo", () => {
    const recesso = { tipo: "recesso" as const, numero: null, titulo: "Fim de ano", data_fim: "2026-12-24" };
    const lista = oficiais(
      [evento({ ...recesso }), evento({ ...recesso, id: "b", cronograma_id: "c2" }), evento({ id: "c" })],
      turmas
    );
    expect(lista).toHaveLength(2);
    expect(rotuloOficial(lista[0], true)).toBe("Recesso");
    expect(rotuloOficial(lista[1], true)).toBe("5º encontro · Turma 1");
    expect(rotuloOficial(lista[1], false)).toBe("5º encontro da turma");
    expect([...oficiaisPorDia(lista).keys()]).toEqual(["2026-12-22", "2026-12-23", "2026-12-24"]);
  });

  it("sem data não entra, e turma fora do recorte também não", () => {
    expect(oficiais([evento({ data: null }), evento({ cronograma_id: "outra" })], turmas)).toEqual([]);
  });

  it("a navegação sempre alcança hoje", () => {
    expect(limitesDeMes(["2027-03-01"], "2026-12-26")).toEqual([
      mesIndice("2026-12-01"),
      mesIndice("2027-03-01"),
    ]);
  });
});

describe("uma ação por encontro", () => {
  const ctx = { ehMentor: true, hoje: "2026-12-26", temLink: true };
  it("segue o estado", () => {
    expect(acaoPrincipal({ estado: "pendente", dia: "2026-12-21" }, ctx)).toBe("registrar");
    expect(acaoPrincipal({ estado: "agendado", dia: "2026-12-26" }, ctx)).toBe("entrar");
    expect(acaoPrincipal({ estado: "agendado", dia: "2026-12-31" }, ctx)).toBe("remarcar");
    expect(acaoPrincipal({ estado: "regularizado", dia: "2026-12-14" }, ctx)).toBe("ver");
    expect(acaoPrincipal({ estado: "pendente", dia: "2026-12-21" }, { ...ctx, ehMentor: false })).toBe("chamar");
  });
});

describe("horários livres", () => {
  const noite = { dias: ["sab"], periodos: ["noite"] } as never;
  it("diz quem cruza numa frase", () => {
    const r = livresNoDia(noite, [{ nome: "Bia", disp: noite }], "2026-12-26");
    expect(r).toEqual({ ambos: true, frase: "Você e Bia livres à noite" });
  });
  it("sem ninguém livre não rende frase", () => {
    expect(livresNoDia(noite, [{ nome: "Bia", disp: noite }], "2026-12-27")).toBeNull();
  });
});

describe("remarcação dupla", () => {
  it("o dia antigo aponta a data atual, não o salto do meio", () => {
    const demo = getDemoData();
    const base = demo.duplas.find((d) => d.status === "ativa" && d.encontros.length)!;
    const salto = (id: string, de: string, para: string) => ({
      id,
      encontro_id: "x",
      data_anterior: `${de}T19:00:00-03:00`,
      data_nova: `${para}T19:00:00-03:00`,
      motivo: null,
      dupla_id: base.id,
      numero: 5,
      created_by: "x",
      created_at: `${de}T10:00:00-03:00`,
    });
    const cinco = enc(5, "2026-12-31", {
      dupla_id: base.id,
      remarcacoes: [salto("r1", "2026-12-15", "2026-12-22"), salto("r2", "2026-12-22", "2026-12-31")],
    });
    const html = renderToStaticMarkup(
      createElement(AgendaCalendario, {
        eventos: [evento({ numero: 6, data: "2026-12-29", cronograma_id: base.cronograma_id!, instrumentos: [] })],
        hoje: "2026-12-26",
        diaInicial: "2026-12-15",
        duplas: [{ ...base, encontros: [cinco] }],
        role: "mentor_dpp",
      })
    );
    expect(html).toContain("saiu deste dia e agora é qui 31 dez, 19:00");
    expect(html).not.toContain("agora é ter 22 dez");
  });
});

describe("a semana lista por data", () => {
  it("encontro de outro número marcado na semana aparece", () => {
    const demo = getDemoData();
    const base = demo.duplas.find((d) => d.status === "ativa" && d.encontros.length)!;
    const cinco = enc(5, "2026-12-31", { dupla_id: base.id });
    const html = renderToStaticMarkup(
      createElement(AgendaCalendario, {
        // o oficial da semana de 28/12 é o 6º; o marcado nela é o 5º
        eventos: [evento({ numero: 6, data: "2026-12-29", cronograma_id: base.cronograma_id!, instrumentos: [] })],
        hoje: "2026-12-26",
        diaInicial: "2026-12-29",
        janelaInicial: "semana",
        duplas: [{ ...base, encontros: [cinco] }],
        role: "coordenacao",
      })
    );
    const nome = (base.mentorado.nome_social || base.mentorado.nome).split(" ")[0];
    expect(html).toContain(`e ${nome}`);
    expect(html).toContain("Quinta, 31 de dezembro");
  });
});

// defeito visto em produção: a dupla pulou a semana do 8º, sem criar o
// encontro, e o calendário só oferecia o 9º
describe("marcar pelo dia", () => {
  it("oferece o encontro que ficou para trás, não o da semana", () => {
    const feitos = Array.from({ length: 7 }, (_, i) => ({
      ...encRealizado(i + 1, "2025-08-05"),
      registro: { id: `r${i + 1}`, tema: "Escuta ativa" } as never,
    }));
    const alvo = alvoAgendamento(
      mkDupla({ id: "d-ana", encontros: feitos }),
      CICLO_16,
      new Date("2025-12-02T12:00:00-03:00")
    );
    expect(alvo.proximoNumero).toBe(8);
    expect(alvo.encontroAlvo).toBeNull();
    expect(alvo.faltantes.map((f) => f.numero)).toContain(8);
  });
});
