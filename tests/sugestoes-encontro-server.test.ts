// O "agendar" e as linhas do combinado falam do mesmo plano: não podem
// oferecer datas diferentes pro mesmo encontro, nem o mesmo horário pra
// dois. E o jovem, que não lê as grades pela RLS, recebe as mesmas.
import { describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  disponibilidades: vi.fn(),
  gradesDoJovem: vi.fn(),
}));
vi.mock("@/lib/actions", () => ({
  disponibilidadesDaDupla: m.disponibilidades,
}));
vi.mock("@/lib/demo/mode", () => ({ demoAtivo: async () => false }));
vi.mock("@/lib/plano-servico", () => ({ gradesParaOJovem: m.gradesDoJovem }));

import { sugestoesDosPassos } from "@/lib/plano-combinado";
import { sugestoesEncontroDaDupla } from "@/lib/sugestoes-encontro-server";
import type { Disponibilidade } from "@/lib/types";

const agora = new Date("2026-11-21T12:00:00-03:00");
const janela = { inicio: "2026-11-21", fim: "2026-12-19" };
const passos = [
  { numero: 6, data: "2026-12-01" },
  { numero: 7, data: "2026-12-01" },
];
const plano = { status: "ativo", janela, passos, passos_aplicados: [] };
const semGrade = { mentor: null, jovem: null, jovemNome: "Bia" };

const linhasDoCard = (marcados: number[] = []) =>
  sugestoesDosPassos({
    passos,
    marcados: new Set(marcados),
    hoje: "2026-11-21",
    janela,
    duracaoMin: 60,
  });

describe("agendar e combinado na mesma régua", () => {
  it("o encontro que está no plano sai com a data e a hora do card", async () => {
    m.disponibilidades.mockResolvedValue(semGrade);
    // 5º feito e 6º já com row: o número a agendar é o 7º, que no card é 20:00
    const r = await sugestoesEncontroDaDupla({
      encontros: [
        { numero: 5, data_hora: null, status: "realizado" },
        { numero: 6, data_hora: null, status: "nao_aconteceu" },
      ],
      plano,
      duplaId: "d",
      agora,
    });
    const card = linhasDoCard().get(7)!;
    expect(card.hora).toBe("20:00");
    expect(r?.principal).toMatchObject({ data: card.data, hora: card.hora });
  });

  it("número de fora do plano não toma horário de passo nenhum", async () => {
    m.disponibilidades.mockResolvedValue(semGrade);
    const r = await sugestoesEncontroDaDupla({
      encontros: [
        { numero: 6, data_hora: null, status: "nao_aconteceu" },
        { numero: 7, data_hora: null, status: "nao_aconteceu" },
      ],
      plano,
      duplaId: "d",
      agora,
    });
    const doPlano = [...linhasDoCard().values()].map(
      (s) => `${s!.data} ${s!.hora}`
    );
    expect(doPlano).not.toContain(
      `${r!.principal!.data} ${r!.principal!.hora}`
    );
    // o pacote do card não herda essa reserva: o passo desviaria de si
    expect(r?.ocupados).toEqual([]);
  });

  it("o número a agendar vem depois do último realizado, não do 1º passo sem row", async () => {
    m.disponibilidades.mockResolvedValue(semGrade);
    // 6º sem row, mas o 8º já aconteceu: a tela agenda o 9º
    const r = await sugestoesEncontroDaDupla({
      encontros: [{ numero: 8, data_hora: null, status: "realizado" }],
      plano,
      duplaId: "d",
      agora,
    });
    expect(r?.principal?.origem).not.toBe("passo_do_plano");
    const doPlano = [...linhasDoCard().values()].map(
      (s) => `${s!.data} ${s!.hora}`
    );
    expect(doPlano).not.toContain(
      `${r!.principal!.data} ${r!.principal!.hora}`
    );
  });

  it("o número passado pela tela manda", async () => {
    m.disponibilidades.mockResolvedValue(semGrade);
    const r = await sugestoesEncontroDaDupla({
      encontros: [],
      plano,
      duplaId: "d",
      numero: 7,
      agora,
    });
    expect(r?.principal?.hora).toBe(linhasDoCard().get(7)!.hora);
  });

  it("a tela do jovem recebe só as sugestões prontas, na conta das grades", async () => {
    m.disponibilidades.mockResolvedValue({
      mentor: null,
      jovem: null,
      jovemNome: null,
    });
    const grade = { celulas: [{ dia: "qua", periodo: "manha" }] };
    m.gradesDoJovem.mockResolvedValue({ mentor: grade, jovem: null });
    const r = await sugestoesEncontroDaDupla({
      encontros: [],
      plano,
      duplaId: "d",
      agora,
    });
    const esperado = sugestoesDosPassos({
      passos,
      marcados: new Set(),
      hoje: "2026-11-21",
      janela,
      duracaoMin: 60,
      disponibilidade: grade as Disponibilidade,
    });
    expect(r?.prontas?.passos).toEqual(Object.fromEntries(esperado));
    expect(r?.prontas?.datas[6].length).toBeGreaterThan(0);
    expect(r?.disponibilidade).toBeNull();
    expect(JSON.stringify(r)).not.toMatch(/celulas|manha/);
  });
});
