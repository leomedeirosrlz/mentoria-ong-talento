import { describe, expect, it } from "vitest";
import type { DadosRetrospectiva } from "./retrospectiva";
import { conversasDaDupla, fraseDoApelido } from "./retrospectiva-conversas";
import type { RetroMomento } from "./retrospectiva-momentos";
import {
  destaquesDoCapitulo,
  horasDaEdicao,
  fatosCobertosPorDestaques,
} from "./retrospectiva-destaques";

const TEMAS = [
  "Currículo",
  "Vagas de estágio",
  "Rotina de estudos",
  "Simulação de entrevista",
  "Projeto de vida",
  "Primeiro emprego",
  "Portfólio",
  "Estudos para o Enem",
  "Entrevista de emprego",
  "Carreira em tecnologia",
  "Família e escolhas",
  "Currículo revisado",
  "Vagas abertas",
  "Próximos passos",
];

function dados(
  n: number,
  opts: { trilha?: "dpp" | "especialista"; inicioTurma?: string | null } = {},
): DadosRetrospectiva {
  const encontros = Array.from({ length: n }, (_, i) => ({
    numero: i + 1,
    data: `2026-0${3 + Math.floor(i / 4)}-${String(2 + (i % 4) * 7).padStart(2, "0")}`,
    tema: TEMAS[i] ?? null,
    avaliacao: null,
    trechos: [],
  }));
  return {
    fase: "completa",
    encontros,
    desbloqueada: true,
    inicioTurma: opts.inicioTurma ?? null,
    conversas: conversasDaDupla(encontros),
    resumo: {
      mentorNome: "Rafael",
      mentoradoNome: "Bia",
      trilha: opts.trilha ?? "dpp",
      status: "concluida",
      inicio: encontros[0]?.data ?? null,
      fim: encontros.at(-1)?.data ?? null,
      realizados: n,
      total: 16,
      esperados: n,
      mediaAvaliacao: null,
      ultimosRegistros: [],
      combinadosFeitos: 0,
      combinadosTotal: 0,
      pdm: null,
      avaliacaoJovem: null,
    },
    combinados: [],
    roda: null,
    checklist: null,
    pdm: null,
    starSeries: null,
  } as DadosRetrospectiva;
}

const tipos = (d: ReturnType<typeof destaquesDoCapitulo>) =>
  d.momentos.map((m) => m.tipo);

describe("motor de destaques: cada destaque nasce quando os dados sustentam", () => {
  it("um encontro: só as horas, sem assunto nem apelido", () => {
    const d = destaquesDoCapitulo({ dados: dados(1), minutosEmDupla: 60 });
    expect(tipos(d)).toEqual(["horas"]);
  });

  it("três encontros: assuntos aparecem quando há dois temas ou um repetido", () => {
    const d = destaquesDoCapitulo({ dados: dados(3), minutosEmDupla: 180 });
    expect(tipos(d)).toEqual(["horas", "assuntos", "persona"]);
    const assuntos = d.momentos.find((m) => m.tipo === "assuntos");
    expect(assuntos?.tipo === "assuntos" && assuntos.lista[0]).toMatchObject({
      id: "carreira",
      encontros: 2,
      numeros: [1, 2],
    });
  });

  it("catorze encontros: lista completa, todos os realizados como denominador e apelido de regra", () => {
    const d = destaquesDoCapitulo({ dados: dados(14), minutosEmDupla: 840 });
    const assuntos = d.momentos.find((m) => m.tipo === "assuntos");
    if (assuntos?.tipo !== "assuntos") throw new Error("sem assuntos");
    expect(assuntos.lista.map((a) => a.id)).toContain("estudos");
    // O mapa precisa de todos os encontros realizados, mesmo os sem match.
    const numeros = assuntos.encontros.map((e) => e.numero);
    expect(numeros).toEqual(Array.from({ length: 14 }, (_, i) => i + 1));
    const citados = new Set(assuntos.lista.flatMap((a) => a.numeros));
    for (const numero of citados) expect(numeros).toContain(numero);
    expect(d.momentos.find((m) => m.tipo === "persona")).toMatchObject({
      nome: "Abre-caminhos",
      origem: "regra",
    });
  });

  it("assuntos guardam todos os encontros realizados como denominador e só citam as categorias com match", () => {
    const base = dados(12);
    const encontros = base.encontros.map((e) =>
      e.numero === 4
        ? { ...e, tema: "Currículo" }
        : e.numero === 6
          ? { ...e, tema: "Vagas de estágio" }
          : { ...e, tema: "Bate-papo" },
    );
    const d = destaquesDoCapitulo({
      dados: { ...base, encontros, conversas: conversasDaDupla(encontros) },
    });
    const assuntos = d.momentos.find((m) => m.tipo === "assuntos");
    if (assuntos?.tipo !== "assuntos") throw new Error("sem assuntos");
    expect(assuntos.encontros.map((e) => e.numero)).toEqual(
      Array.from({ length: 12 }, (_, i) => i + 1),
    );
    expect(assuntos.lista).toHaveLength(1);
    expect(assuntos.lista[0]).toMatchObject({
      id: "carreira",
      encontros: 2,
      numeros: [4, 6],
    });
  });

  it("as horas dizem de quantas conversas vêm quando a sessão combinada junta encontros", () => {
    const d = destaquesDoCapitulo({ dados: dados(14), minutosEmDupla: 435, conversasEmDupla: 10 });
    expect(d.momentos.find((m) => m.tipo === "horas")).toMatchObject({
      minutos: 435,
      encontros: 14,
      conversas: 10,
    });
    const sem = destaquesDoCapitulo({ dados: dados(4), minutosEmDupla: 200 });
    expect(sem.momentos.find((m) => m.tipo === "horas")).not.toHaveProperty("conversas");
  });

  it("sem duração registrada, não há horas: nunca estimamos", () => {
    const d = destaquesDoCapitulo({ dados: dados(6), minutosEmDupla: null });
    expect(tipos(d)).not.toContain("horas");
  });

  it("trilha especialista: horas sim; assuntos, apelido e turma não", () => {
    const d = destaquesDoCapitulo({
      dados: dados(4, { trilha: "especialista", inicioTurma: "2026-02-02" }),
      minutosEmDupla: 200,
    });
    expect(tipos(d)).toEqual(["horas"]);
    expect(d.momentos[0]).toMatchObject({ sessao: true });
    expect(d.inicioTurma).toBeNull();
  });

  it("o início da turma conta antes do primeiro encontro, no mesmo dia ou até um mês depois", () => {
    expect(
      destaquesDoCapitulo({ dados: dados(3, { inicioTurma: "2026-02-20" }) })
        .inicioTurma,
    ).toBe("2026-02-20");
    // Mesmo dia do primeiro encontro: "começaram junto com a turma".
    expect(
      destaquesDoCapitulo({ dados: dados(3, { inicioTurma: "2026-03-02" }) })
        .inicioTurma,
    ).toBe("2026-03-02");
    // A dupla conversou antes da turma abrir: "começaram antes mesmo da turma".
    expect(
      destaquesDoCapitulo({ dados: dados(3, { inicioTurma: "2026-03-03" }) })
        .inicioTurma,
    ).toBe("2026-03-03");
    // Mais de um mês depois, a turma é de outra edição.
    expect(
      destaquesDoCapitulo({ dados: dados(3, { inicioTurma: "2026-05-02" }) })
        .inicioTurma,
    ).toBeNull();
    expect(
      destaquesDoCapitulo({ dados: dados(3, { inicioTurma: "não é data" }) })
        .inicioTurma,
    ).toBeNull();
  });

  it("cada fato alimenta uma tela: horas e tema cobertos saem da fala", () => {
    const d = destaquesDoCapitulo({ dados: dados(3), minutosEmDupla: 180 });
    expect(fatosCobertosPorDestaques(d.momentos)).toEqual({
      horas: true,
      tema: true,
    });
    expect(fatosCobertosPorDestaques([])).toEqual({ horas: false, tema: false });
  });
});

describe("horas da edição: soma honesta, com escopo", () => {
  const cap = (
    trilha: "dpp" | "especialista",
    minutos: number | null,
    realizados = 4,
  ) => ({
    trilha,
    realizados,
    horas: minutos == null ? null : { minutos, encontros: realizados },
  });

  it("todas as etapas com duração: soma o programa", () => {
    expect(horasDaEdicao([cap("dpp", 540), cap("especialista", 230)])).toEqual({
      minutos: 770,
      encontros: 8,
      escopo: "programa",
    });
  });

  it("uma etapa sem duração tira a trilha inteira da soma", () => {
    expect(
      horasDaEdicao([cap("dpp", 540), cap("dpp", null), cap("especialista", 230)]),
    ).toEqual({ minutos: 230, encontros: 4, escopo: "especialista" });
    expect(horasDaEdicao([cap("dpp", 540), cap("especialista", null)])).toEqual({
      minutos: 540,
      encontros: 4,
      escopo: "mentoria",
    });
  });

  it("etapa sem encontros não bloqueia; nenhuma duração não gera horas", () => {
    expect(horasDaEdicao([cap("dpp", 300), cap("dpp", null, 0)])).toMatchObject({
      escopo: "programa",
    });
    expect(horasDaEdicao([cap("dpp", null)])).toBeNull();
  });
});

describe("casos de borda da revisão", () => {
  it("um encontro com dois assuntos não abre a tela de assuntos", () => {
    const base = dados(1);
    const encontros = [{ ...base.encontros[0], tema: "Currículo e estudos para o Enem" }];
    const d = destaquesDoCapitulo({
      dados: { ...base, encontros, conversas: conversasDaDupla(encontros) },
      minutosEmDupla: 60,
    });
    expect(base.encontros).toHaveLength(1);
    expect(tipos(d)).toEqual(["horas"]);
  });

  it("as horas de uma etapa só saem da fala quando entram na soma da edição", () => {
    const etapa = (minutos: number | null) =>
      [
        { tipo: "numeros", realizados: 4, total: 4, duracao: null, sessao: false },
        ...(minutos == null
          ? []
          : [{ tipo: "horas", minutos, encontros: 4, sessao: false }]),
      ] as RetroMomento[];
    const comHoras = etapa(300);
    const semHoras = etapa(null);
    // Rematch: a segunda dupla sem duração tira a mentoria da soma.
    expect(fatosCobertosPorDestaques(comHoras, [comHoras, semHoras]).horas).toBe(false);
    expect(fatosCobertosPorDestaques(comHoras, [comHoras, etapa(200)]).horas).toBe(true);
    expect(fatosCobertosPorDestaques(comHoras).horas).toBe(true);
  });

  it("no mentor, a frase do apelido fala de quem ele acompanhou", () => {
    const persona = conversasDaDupla([
      { numero: 1, tema: "Projeto de vida" },
      { numero: 2, tema: "Autoconhecimento" },
    ]).persona!;
    expect(persona.id).toBe("pessoal");
    expect(fraseDoApelido(persona, "jovem")).toBe(persona.frase);
    const doMentor = fraseDoApelido(persona, "mentor");
    expect(doMentor).not.toMatch(/pra você|sua vida/);
    expect(doMentor).toContain("quem você acompanhou");
    // Apelido revisado mantém a frase como veio.
    expect(fraseDoApelido({ id: "pessoal", frase: "Outra frase" }, "mentor")).toBe("Outra frase");
  });
});
