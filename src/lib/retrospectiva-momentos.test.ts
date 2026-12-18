import { describe, expect, it } from "vitest";
import {
  deltasRoda,
  duracaoJornada,
  duracaoTexto,
  momentosRetrospectiva,
  primeiroNome,
  type RetroMomento,
} from "./retrospectiva-momentos";
import { retrospectivaDesbloqueada, type DadosRetrospectiva } from "./retrospectiva";
import type { FormularioCampo, RodaDaVida } from "./forms/schema";

// REALIZA-379 — a sequência de momentos: ordem, omissão sem dado e o
// recorte por papel (jovem sem registros/competências; mentor sem chips).

const roda = (notas: [number | null, number | null, number | null]): RodaDaVida => ({
  quadrantes: [
    {
      nome: "Pessoal",
      areas: [
        { id: "saude", label: "Saúde", nota: notas[0] },
        { id: "familia", label: "Família", nota: notas[1] },
      ],
    },
    { nome: "Profissional", areas: [{ id: "carreira", label: "Carreira", nota: notas[2] }] },
  ],
  media: null,
  respondidas: 3,
  total: 3,
});

const CAMPOS_RODA: FormularioCampo[] = [
  { id: "s1", tipo: "secao", label: "Pessoal", obrigatorio: false },
  { id: "saude", tipo: "escala_1_10", label: "Saúde", obrigatorio: true },
  { id: "familia", tipo: "escala_1_10", label: "Família", obrigatorio: true },
];

const dados = (over: Partial<DadosRetrospectiva> = {}): DadosRetrospectiva => ({
  fase: "completa",
  desbloqueada: true,
  resumo: {
    mentorNome: "Carla Souza",
    mentoradoNome: "Ana Lima",
    trilha: "dpp",
    status: "concluida",
    inicio: "2026-03-03",
    fim: "2026-10-27T12:00:00-03:00",
    realizados: 15,
    total: 16,
    esperados: 16,
    mediaAvaliacao: 3.4,
    ultimosRegistros: [],
    combinadosFeitos: 2,
    combinadosTotal: 3,
    pdm: null,
    avaliacaoJovem: {
      n: 10,
      media: 4.3,
      trajetoria: { primeiro: 3, ultimo: 5 },
      temasTop: ["carreira", "estudos"],
    },
  },
  encontros: [
    {
      numero: 1,
      data: "2026-03-03",
      tema: "Vínculo",
      avaliacao: "boa",
      trechos: [{ rotulo: "Observações", texto: "nota interna" }],
    },
    { numero: 2, data: "2026-03-10", tema: null, avaliacao: null, trechos: [] },
  ],
  combinados: [
    { descricao: "Ler o edital", responsavel: null, numero: 1, prazo: null, status: "feito", feitoEm: null },
    { descricao: "Pesquisar cursos", responsavel: null, numero: 2, prazo: null, status: "pendente", feitoEm: null },
  ],
  roda: {
    campos: CAMPOS_RODA,
    inicial: { respostas: { saude: 4, familia: 5 }, respondidoEm: null },
    formal: { respostas: { saude: 7, familia: 5 }, respondidoEm: null },
  },
  checklist: {
    campos: [],
    inicio: { respostas: { c1: "Já faço bem", c2: "Preciso desenvolver" }, respondidoEm: null },
    final: { respostas: { c1: "Já faço bem", c2: "Já faço bem" }, respondidoEm: null },
  },
  pdm: { total: 3, atingidas: 2, atingidasLista: [{ titulo: "ENEM", atingidaEm: "2026-09-01" }] },
  starSeries: null,
  ...over,
});

const tipos = (ms: RetroMomento[]) => ms.map((m) => m.tipo);
const pega = <T extends RetroMomento["tipo"]>(ms: RetroMomento[], t: T) =>
  ms.find((m) => m.tipo === t) as Extract<RetroMomento, { tipo: T }> | undefined;

describe("momentosRetrospectiva", () => {
  it("staff: sequência completa na ordem da spec", () => {
    const ms = momentosRetrospectiva(dados(), {
      papel: "staff",
      avaliacoes: [
        { sentimento: "bem", avancei: "sim" },
        { sentimento: "bem", avancei: "nao" },
        { sentimento: "muito_bem", avancei: null },
      ],
    });
    expect(tipos(ms)).toEqual([
      "capa",
      "numeros",
      "trilha",
      "sentimentos",
      "roda",
      "plano",
      "combinados",
      "registros",
      "competencias",
      "final",
    ]);
    const s = pega(ms, "sentimentos")!;
    expect(s.sentimentoTop).toBe("bem");
    expect(s.pctAvanceiSim).toBe(50);
    expect(pega(ms, "competencias")).toMatchObject({
      jaFacoBemInicio: 1,
      jaFacoBemFim: 2,
      total: 2,
    });
  });

  it("mentor: competências trazem cada item do checklist com começo e fim", () => {
    const campos = ["comp_1", "comp_2", "comp_3"].map(
      (id) => ({ id, label: id, tipo: "select" }) as unknown as FormularioCampo,
    );
    const ms = momentosRetrospectiva(
      dados({
        checklist: {
          campos,
          inicio: { respostas: { comp_1: "Preciso desenvolver", comp_2: "Já faço bem" }, respondidoEm: null },
          final: { respostas: { comp_1: "Já faço bem", comp_2: "Já faço bem", comp_3: "Preciso desenvolver" }, respondidoEm: null },
        },
      }),
      { papel: "mentor" },
    );
    const comp = pega(ms, "competencias")!;
    expect(comp).toMatchObject({ jaFacoBemInicio: 1, jaFacoBemFim: 2, total: 3 });
    expect(comp.itens?.map((i) => [i.id, i.curto, i.inicio, i.fim])).toEqual([
      ["comp_1", "Escuta atenta", false, true],
      ["comp_2", "Perguntas abertas", true, true],
      ["comp_3", "Sustentar o silêncio", null, false],
    ]);
  });

  it("jovem: sem registros, sem competências, sem avaliação do mentor; visão entra", () => {
    const ms = momentosRetrospectiva(dados(), {
      papel: "jovem",
      avaliacoes: [{ sentimento: "bem", avancei: "sim" }],
      visao: "  Quero ser engenheira.  ",
    });
    expect(tipos(ms)).not.toContain("registros");
    expect(tipos(ms)).not.toContain("competencias");
    expect(pega(ms, "trilha")!.encontros.every((e) => e.avaliacao == null)).toBe(true);
    expect(pega(ms, "plano")!.visao).toBe("Quero ser engenheira.");
  });

  it("mentor: sentimentos sem chips nem trajetória, mesmo se avaliações vierem", () => {
    const base = dados();
    const ms = momentosRetrospectiva(
      dados({
        resumo: {
          ...base.resumo,
          avaliacaoJovem: { n: 9, media: 4.5, trajetoria: null, temasTop: [] },
        },
      }),
      {
        papel: "mentor",
        avaliacoes: [{ sentimento: "mal", avancei: "nao" }],
        visao: "não deve aparecer",
      }
    );
    const s = pega(ms, "sentimentos")!;
    expect(s.sentimentoTop).toBeNull();
    expect(s.pctAvanceiSim).toBeNull();
    expect(s.trajetoria).toBeNull();
    expect(s.media).toBe(4.5);
    expect(pega(ms, "plano")!.visao).toBeNull();
    expect(tipos(ms)).toContain("registros");
  });

  it("mentor sem média liberada: o momento some", () => {
    const base = dados();
    const ms = momentosRetrospectiva(
      dados({
        resumo: {
          ...base.resumo,
          avaliacaoJovem: { n: 2, media: null, trajetoria: null, temasTop: [] },
        },
      }),
      { papel: "mentor" }
    );
    expect(tipos(ms)).not.toContain("sentimentos");
  });

  it("dados vazios degradam pra capa + final", () => {
    const base = dados();
    const ms = momentosRetrospectiva(
      dados({
        resumo: { ...base.resumo, realizados: 0, avaliacaoJovem: null },
        encontros: [],
        combinados: [],
        roda: null,
        checklist: null,
        pdm: null,
      }),
      { papel: "staff" }
    );
    expect(tipos(ms)).toEqual(["capa", "final"]);
  });

  it("fase inicial/parcial marca capa e final com emAndamento=true", () => {
    const parcial = momentosRetrospectiva(
      dados({ fase: "parcial", desbloqueada: false }),
      { papel: "jovem" }
    );
    expect(pega(parcial, "capa")).toMatchObject({
      fase: "parcial",
      emAndamento: true,
    });
    expect(pega(parcial, "final")).toMatchObject({
      fase: "parcial",
      emAndamento: true,
    });

    const overrideInicial = momentosRetrospectiva(dados(), {
      papel: "mentor",
      fase: "inicial",
    });
    expect(pega(overrideInicial, "capa")).toMatchObject({
      fase: "inicial",
      emAndamento: true,
    });
    expect(pega(overrideInicial, "final")).toMatchObject({
      fase: "inicial",
      emAndamento: true,
    });

    const completa = momentosRetrospectiva(dados(), { papel: "staff" });
    expect(pega(completa, "capa")).toMatchObject({
      fase: "completa",
      emAndamento: false,
    });
    expect(pega(completa, "final")).toMatchObject({
      fase: "completa",
      emAndamento: false,
    });
  });
});

describe("deltasRoda", () => {
  it("pareia por id, só crescimento, maior salto primeiro", () => {
    expect(deltasRoda(roda([4, 5, 2]), roda([7, 5, 8]))).toEqual([
      { id: "carreira", label: "Carreira", de: 2, para: 8 },
      { id: "saude", label: "Saúde", de: 4, para: 7 },
    ]);
  });
  it("área sem nota numa ponta fica fora; sem par → vazio", () => {
    expect(deltasRoda(roda([null, 5, 2]), roda([9, 6, 2]))).toEqual([
      { id: "familia", label: "Família", de: 5, para: 6 },
    ]);
    expect(deltasRoda(null, roda([1, 2, 3]))).toEqual([]);
  });
});

describe("duracaoJornada", () => {
  it("meses e semanas do intervalo", () => {
    const d = duracaoJornada("2026-03-03", "2026-10-27T12:00:00-03:00")!;
    expect(d.meses).toBe(8);
    expect(duracaoTexto(d)).toBe("8 meses");
    expect(duracaoTexto(duracaoJornada("2026-03-03", "2026-04-07")!)).toBe(
      "5 semanas"
    );
  });
  it("sem ponta ou invertido → null", () => {
    expect(duracaoJornada(null, "2026-01-01")).toBeNull();
    expect(duracaoJornada("2026-05-01", "2026-01-01")).toBeNull();
  });
});

describe("retrospectivaDesbloqueada", () => {
  const base = {
    encontros: [{ numero: 1, status: "realizado" }],
  };
  it("qualquer encontro realizado disponibiliza, inclusive antes do 16º", () => {
    expect(retrospectivaDesbloqueada(base)).toBe(true);
    expect(retrospectivaDesbloqueada({ ...base, encontros: [{ numero: 8, status: "realizado" }] })).toBe(true);
    expect(retrospectivaDesbloqueada({ ...base, encontros: [{ numero: 13, status: "realizado" }] })).toBe(true);
    expect(retrospectivaDesbloqueada({ ...base, encontros: [{ numero: 16, status: "realizado" }] })).toBe(true);
  });
  it("16º agendado ou jornada sem realizado não disponibiliza", () => {
    expect(
      retrospectivaDesbloqueada({
        ...base,
        encontros: [{ numero: 16, status: "agendado" }],
      })
    ).toBe(false);
    expect(retrospectivaDesbloqueada({ encontros: [] })).toBe(false);
  });
});

describe("primeiroNome", () => {
  it("corta no primeiro espaço", () => {
    expect(primeiroNome("  Ana Clara Lima ")).toBe("Ana");
  });
});
