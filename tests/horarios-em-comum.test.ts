import { describe, expect, it } from "vitest";
import { cruzarHorarios, periodoDoInstante } from "@/lib/horarios-em-comum";
import type { Disponibilidade } from "@/lib/types";

const grade = (...c: string[]): Disponibilidade => ({
  celulas: c.map((x) => {
    const [dia, periodo] = x.split(":");
    return { dia, periodo } as Disponibilidade["celulas"][number];
  }),
});
// sábado, 26/12/2026, 15h em São Paulo
const agora = new Date("2026-12-26T18:00:00Z");
const base = { agora, dias: 7, marcados: [] };

describe("cruzarHorarios", () => {
  it("projeta a interseção nas datas da semana, em ordem", () => {
    const r = cruzarHorarios({
      ...base,
      mentor: grade("seg:noite", "qui:noite", "ter:manha"),
      jovem: grade("qui:noite", "seg:noite"),
    });
    expect(r.situacao).toBe("em_comum");
    expect(r.janelas).toEqual([
      { data: "2026-12-28", dia: "seg", periodo: "noite", ocupada: false },
      { data: "2026-12-31", dia: "qui", periodo: "noite", ocupada: false },
    ]);
  });

  it("separa quem não marcou de quem não bate", () => {
    const g = grade("seg:noite");
    const de = (mentor: Disponibilidade | null, jovem: Disponibilidade | null) =>
      cruzarHorarios({ ...base, mentor, jovem }).situacao;
    expect(de(g, null)).toBe("falta_jovem");
    expect(de(null, g)).toBe("falta_mentor");
    expect(de(null, grade())).toBe("faltam_os_dois");
    expect(de(g, grade("ter:noite"))).toBe("sem_intersecao");
  });

  it("período de hoje que já passou não é oferta; o que ainda corre é", () => {
    const g = grade("sab:manha", "sab:tarde", "sab:noite");
    const hoje = cruzarHorarios({ ...base, dias: 1, mentor: g, jovem: g }).janelas;
    expect(hoje.map((j) => j.periodo)).toEqual(["tarde", "noite"]);
  });

  it("marca como ocupada só a janela do encontro que segue de pé", () => {
    const g = grade("seg:noite", "ter:noite");
    const r = cruzarHorarios({
      ...base,
      mentor: g,
      jovem: g,
      marcados: [
        // 22h UTC = 19h em São Paulo
        { data_hora: "2026-12-28T22:00:00Z", status: "agendado" },
        { data_hora: "2026-12-29T22:00:00Z", status: "cancelado" },
      ],
    });
    expect(r.janelas.map((j) => j.ocupada)).toEqual([true, false]);
  });
});

it("com a semana toda ocupada, avança até o primeiro horário livre", () => {
  const g = grade("seg:noite");
  const semanas = (n: number) =>
    Array.from({ length: n }, (_, i) => ({
      data_hora: new Date(
        Date.parse("2026-12-28T22:00:00Z") + i * 7 * 86_400_000
      ).toISOString(),
      status: "agendado",
    }));
  const r = cruzarHorarios({ ...base, mentor: g, jovem: g, marcados: semanas(2) });
  expect(r.dias).toBe(21);
  expect(r.janelas.filter((j) => !j.ocupada)).toEqual([
    { data: "2027-01-11", dia: "seg", periodo: "noite", ocupada: false },
  ]);
  // tudo tomado: para no alcance em vez de procurar pra sempre
  const cheia = cruzarHorarios({ ...base, mentor: g, jovem: g, marcados: semanas(10) });
  expect(cheia.dias).toBe(28);
  expect(cheia.janelas.every((j) => j.ocupada)).toBe(true);
});

it("período do instante usa o fuso de São Paulo", () => {
  // 00:30 UTC do dia seguinte = 21:30 em São Paulo
  expect(periodoDoInstante("2026-12-29T00:30:00Z")).toBe("noite");
  expect(periodoDoInstante("2026-12-28T12:00:00Z")).toBe("manha");
  expect(periodoDoInstante("2026-12-28T15:00:00Z")).toBe("tarde");
});

describe("cruzarHorarios — encontro em andamento", () => {
  // sábado, 15h: o encontro começou às 11h30 e dura quatro horas
  const emCurso = {
    data_hora: "2026-12-26T11:30:00-03:00",
    duracao_min: 240,
    sessao_id: "s1",
  };
  it.each(["agendado", "realizado"])("%s ocupa também o período de agora", (status) => {
    const r = cruzarHorarios({
      ...base,
      mentor: grade("sab:tarde"),
      jovem: grade("sab:tarde"),
      marcados: [{ ...emCurso, status }],
    });
    expect(r.janelas[0]).toMatchObject({ data: "2026-12-26", periodo: "tarde", ocupada: true });
  });

  it("encontro que já terminou não ocupa o período de agora", () => {
    const r = cruzarHorarios({
      ...base,
      mentor: grade("sab:tarde"),
      jovem: grade("sab:tarde"),
      marcados: [{ data_hora: "2026-12-26T10:00:00-03:00", status: "realizado" }],
    });
    expect(r.janelas[0]).toMatchObject({ periodo: "tarde", ocupada: false });
  });
});
