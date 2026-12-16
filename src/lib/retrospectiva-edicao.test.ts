import { describe, expect, it } from "vitest";
import {
  dadosRetrospectiva,
  dadosRetrospectivaJovem,
  faseRetrospectiva,
} from "./retrospectiva";
import { retroLiberadaParaPessoa } from "./retrospectiva-gate";
import {
  CORTE_SIGNIFICANCIA_ENCONTROS,
  comporEdicaoRetrospectiva,
  rotuloFaseRetro,
} from "./retrospectiva-edicao";
import { momentosRetrospectiva } from "./retrospectiva-momentos";
import type { PassoGuia } from "./ciclo";
import type { DuplaStatus, Trilha } from "./types";

const HOJE = new Date("2026-07-01T12:00:00-03:00");

const PASSOS_DPP: PassoGuia[] = Array.from({ length: 16 }, (_, i) => ({
  id: `p-${i + 1}`,
  numero: i + 1,
  titulo: `Encontro ${i + 1}`,
  data: `2026-03-${String(i + 1).padStart(2, "0")}`,
  fase: null,
  instrumentos: [],
}));

const PASSOS_ESP: PassoGuia[] = Array.from({ length: 5 }, (_, i) => ({
  id: `esp-${i + 1}`,
  numero: i + 1,
  titulo: `Passo ${i + 1}`,
  data: null,
  fase: null,
  instrumentos: [],
  foco: `Foco ${i + 1}`,
}));

const enc = (
  numero: number,
  data = `2026-04-${String(numero).padStart(2, "0")}`,
) => ({
  numero,
  status: "realizado" as const,
  data_hora: `${data}T19:00:00-03:00`,
  realizado_em: `${data}T19:00:00-03:00`,
  registro: {
    tema: `Tema ${numero}`,
    avaliacao: "boa" as const,
  },
});

function criaDados(opts: {
  trilha?: Trilha;
  status?: DuplaStatus;
  iniciada_em?: string | null;
  encerrada_em?: string | null;
  fim?: string | null;
  mentorNome?: string;
  realizados?: number[];
  dataBaseMes?: string;
  agendados?: number[];
  combinadosFeitos?: number;
  combinadosTotal?: number;
  comPdm?: boolean;
}) {
  const trilha = opts.trilha ?? "dpp";
  const realizados = opts.realizados ?? [];
  const dataBaseMes = opts.dataBaseMes ?? "2026-04";
  const agendados = opts.agendados ?? [];
  const combinadosTotal = opts.combinadosTotal ?? 0;
  const combinadosFeitos = opts.combinadosFeitos ?? 0;

  return dadosRetrospectiva({
    dupla: {
      trilha,
      status: opts.status ?? "ativa",
      iniciada_em: opts.iniciada_em ?? "2026-03-03",
      encerrada_em: opts.encerrada_em ?? null,
      mentor: { nome: opts.mentorNome ?? "Mentor Teste" },
      mentorado: { nome: "Ana Lima" },
      encontros: [
        ...realizados.map((n) =>
          enc(n, `${dataBaseMes}-${String(n).padStart(2, "0")}`),
        ),
        ...agendados.map((n) => ({
          numero: n,
          status: "agendado" as const,
          data_hora: "2026-07-15T19:00:00-03:00",
          realizado_em: null,
          registro: null,
        })),
      ],
      encaminhamentos: Array.from({ length: combinadosTotal }, (_, i) => ({
        descricao: `Combinado ${i + 1}`,
        responsavel: "mentorado" as const,
        numero: 1,
        prazo: null,
        status: (i < combinadosFeitos ? "feito" : "pendente") as
          "feito" | "pendente",
        feito_em: i < combinadosFeitos ? "2026-04-10" : null,
        created_at: "2026-04-01T10:00:00-03:00",
      })),
    },
    passos: trilha === "especialista" ? PASSOS_ESP : PASSOS_DPP,
    eventos:
      trilha === "especialista"
        ? []
        : PASSOS_DPP.map((p) => ({ tipo: "encontro" as const, data: p.data })),
    fim: opts.fim ?? opts.encerrada_em ?? null,
    hoje: HOJE,
    pdm:
      trilha === "dpp" && opts.comPdm
        ? {
            total: 3,
            atingidas: 2,
            atingidasLista: [
              { titulo: "Meta 1", atingidaEm: "2026-05-01" },
              { titulo: "Meta 2", atingidaEm: "2026-06-01" },
            ],
          }
        : null,
    comNotasInternas: false,
  });
}

function cap(duplaId: string, dados: ReturnType<typeof criaDados>) {
  return {
    origem: {
      duplaId,
      trilha: dados.resumo.trilha,
      status: dados.resumo.status,
      iniciadaEm: dados.resumo.inicio,
      encerradaEm: dados.resumo.fim,
    },
    dados,
  };
}

function compor(
  jornadas: Parameters<typeof comporEdicaoRetrospectiva>[0],
  papel: "jovem" | "mentor" | "staff" = "jovem",
) {
  return comporEdicaoRetrospectiva(jornadas, {
    leitorId: "leitor-teste",
    papel,
  });
}

describe("faseRetrospectiva", () => {
  it("classifica zerada, inicial, parcial e completa em DPP e especialista", () => {
    expect(
      faseRetrospectiva(
        {
          trilha: "dpp",
          status: "ativa",
          iniciada_em: "2026-03-03",
          encontros: [{ numero: 1, status: "agendado" }],
        },
        HOJE,
      ),
    ).toBe("zerada");

    expect(
      faseRetrospectiva(
        {
          trilha: "dpp",
          status: "ativa",
          iniciada_em: "2026-03-03",
          encontros: [{ numero: 1, status: "realizado" }],
        },
        HOJE,
      ),
    ).toBe("inicial");

    expect(
      faseRetrospectiva(
        {
          trilha: "dpp",
          status: "ativa",
          iniciada_em: "2026-03-03",
          encontros: [
            { numero: 1, status: "realizado" },
            { numero: 2, status: "realizado" },
          ],
        },
        HOJE,
      ),
    ).toBe("parcial");

    expect(
      faseRetrospectiva(
        {
          trilha: "dpp",
          status: "ativa",
          iniciada_em: "2026-03-03",
          encontros: [{ numero: 16, status: "realizado" }],
        },
        HOJE,
      ),
    ).toBe("completa");

    expect(
      faseRetrospectiva(
        {
          trilha: "especialista",
          status: "ativa",
          iniciada_em: "2026-06-01",
          encontros: [
            { numero: 1, status: "realizado" },
            { numero: 2, status: "realizado" },
            { numero: 3, status: "realizado" },
          ],
        },
        HOJE,
      ),
    ).toBe("parcial");

    expect(
      faseRetrospectiva(
        {
          trilha: "especialista",
          status: "ativa",
          iniciada_em: "2026-01-10",
          encontros: [{ numero: 2, status: "realizado" }],
        },
        HOJE,
      ),
    ).toBe("completa");
  });

  it("dupla ativa no 13º é elegível e fica parcial; no 16º vira completa", () => {
    const noDecimoTerceiro = criaDados({ realizados: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13] });
    expect(noDecimoTerceiro.fase).toBe("parcial");
    expect(noDecimoTerceiro.desbloqueada).toBe(true);

    const noDecimoSexto = criaDados({
      realizados: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16],
    });
    expect(noDecimoSexto.fase).toBe("completa");
    expect(noDecimoSexto.desbloqueada).toBe(true);

    const semConteudo = criaDados({ realizados: [], status: "encerrada" });
    expect(semConteudo.fase).toBe("zerada");
    expect(semConteudo.desbloqueada).toBe(false);
  });

  it("dadosRetrospectiva e dadosRetrospectivaJovem expõem fase honesta e disponibilidade por conteúdo", () => {
    const parcial = criaDados({ realizados: [1, 2, 3] });
    expect(parcial.fase).toBe("parcial");
    expect(parcial.desbloqueada).toBe(true);

    const jovemParcial = dadosRetrospectivaJovem({
      dupla: {
        trilha: "dpp",
        status: "ativa",
        iniciada_em: "2026-03-03",
        encerrada_em: null,
        mentorNome: "Mentor",
      },
      mentoradoNome: "Ana",
      cronograma: PASSOS_DPP.map((p) => ({
        numero: p.numero,
        data: p.data,
        tipo: "encontro",
        fase: null,
        instrumentos: [],
      })),
      encontros: [
        {
          numero: 1,
          status: "realizado",
          data_hora: "2026-03-03",
          realizado_em: "2026-03-03",
        },
      ],
      temas: [{ numero: 1, tema: "Boas-vindas" }],
      combinados: [],
      hoje: HOJE,
    });
    expect(jovemParcial.fase).toBe("inicial");
    expect(jovemParcial.desbloqueada).toBe(true);
  });
});

describe("comporEdicaoRetrospectiva", () => {
  it("corte de significância vale 2 encontros", () => {
    expect(CORTE_SIGNIFICANCIA_ENCONTROS).toBe(2);
  });

  it("0 encontros em todas as jornadas resulta em fase zerada e não exibe", () => {
    const edicao = compor([
      cap("d1", criaDados({ realizados: [] })),
      cap("e1", criaDados({ trilha: "especialista", realizados: [] })),
    ]);
    expect(edicao.fase).toBe("zerada");
    expect(edicao.exibir).toBe(false);
    expect(edicao.multiJornada).toBe(false);
    expect(edicao.jornadas).toEqual([]);
    expect(edicao.stories).toEqual([]);
    expect(edicao.totais.realizados).toBe(0);
  });

  it("única jornada com 1 encontro informa fase inicial ('começando')", () => {
    const edicao = compor([cap("d1", criaDados({ realizados: [1] }))]);
    expect(edicao.fase).toBe("inicial");
    expect(edicao.exibir).toBe(true);
    expect(edicao.subtituloFase).toBe("começando");
    expect(edicao.multiJornada).toBe(false);
    expect(edicao.totais.realizados).toBe(1);
    expect(edicao.jornadas).toHaveLength(1);
    expect(edicao.jornadas[0].rotuloFase).toBe("começando");
    expect(edicao.stories.length).toBeGreaterThan(0);
    expect(edicao.stories[0].momento).toMatchObject({
      tipo: "capa",
      fase: "inicial",
      emAndamento: true,
    });
  });

  it("filtra jornadas com 0 ou 1 encontro da soma quando há jornada significativa", () => {
    const edicao = compor([
      cap(
        "dpp-1",
        criaDados({
          trilha: "dpp",
          status: "concluida",
          iniciada_em: "2026-03-03",
          fim: "2026-06-23",
          realizados: [1, 2, 16],
        }),
      ),
      cap(
        "esp-ruido-1",
        criaDados({
          trilha: "especialista",
          iniciada_em: "2026-06-15",
          realizados: [1],
        }),
      ),
      cap(
        "esp-ruido-0",
        criaDados({
          trilha: "especialista",
          iniciada_em: "2026-06-20",
          realizados: [],
        }),
      ),
    ]);

    expect(edicao.fase).toBe("completa");
    expect(edicao.multiJornada).toBe(false);
    expect(edicao.jornadas).toHaveLength(1);
    expect(edicao.jornadas[0].duplaId).toBe("dpp-1");
    expect(edicao.jornadasFiltradas).toBe(2);
    expect(edicao.totais.realizados).toBe(3);
    expect(edicao.totais.sessoesEspecialista).toBe(0);
    expect(edicao.periodo).toEqual({
      inicio: "2026-03-03",
      fim: "2026-06-23",
    });
  });

  it("multi-jornada DPP + especialista preserva blocos separados, soma totais e calcula período", () => {
    const edicao = compor([
      cap(
        "dpp-1",
        criaDados({
          trilha: "dpp",
          status: "concluida",
          iniciada_em: "2026-03-03",
          fim: "2026-06-23",
          mentorNome: "Carlos",
          realizados: [1, 2, 3, 16],
          combinadosFeitos: 2,
          combinadosTotal: 3,
          comPdm: true,
        }),
      ),
      cap(
        "esp-1",
        criaDados({
          trilha: "especialista",
          status: "ativa",
          iniciada_em: "2026-06-01",
          mentorNome: "Marina",
          realizados: [1, 2, 3],
          combinadosFeitos: 1,
          combinadosTotal: 1,
        }),
      ),
    ]);

    expect(edicao.multiJornada).toBe(true);
    expect(edicao.exibir).toBe(true);
    expect(edicao.fase).toBe("parcial");
    expect(edicao.subtituloFase).toContain("até aqui");
    expect(edicao.totais).toEqual({
      realizados: 7,
      encontrosDpp: 4,
      sessoesEspecialista: 3,
      jornadas: 2,
      combinadosFeitos: 3,
      combinadosTotal: 4,
      metasAtingidas: 2,
      metasTotal: 3,
    });
    expect(edicao.periodo).toEqual({
      inicio: "2026-03-03",
      fim: "2026-06-23",
    });

    // blocos separados preservados sem espremer em um único bloco
    expect(edicao.jornadas).toHaveLength(2);
    expect(edicao.jornadas[0]).toMatchObject({
      duplaId: "dpp-1",
      trilha: "dpp",
      fase: "completa",
      emAndamento: false,
      mentorNome: "Carlos",
    });
    expect(edicao.jornadas[1]).toMatchObject({
      duplaId: "esp-1",
      trilha: "especialista",
      fase: "parcial",
      emAndamento: true,
      mentorNome: "Marina",
      rotuloFase: "sessões até aqui",
    });

    // stories distribuídos por jornada com sua própria capa e final
    const storiesDpp = edicao.stories.filter((s) => s.duplaId === "dpp-1");
    const storiesEsp = edicao.stories.filter((s) => s.duplaId === "esp-1");
    expect(storiesDpp.length).toBeGreaterThan(2);
    expect(storiesEsp.length).toBeGreaterThan(2);
    expect(storiesDpp[0].momento.tipo).toBe("capa");
    expect(storiesDpp.at(-1)?.momento.tipo).toBe("final");
    expect(storiesEsp[0].momento.tipo).toBe("capa");
    expect(storiesEsp.at(-1)?.momento.tipo).toBe("final");
    // especialista não inventa PDM nem Roda
    expect(storiesEsp.some((s) => s.momento.tipo === "plano")).toBe(false);
    expect(storiesEsp.some((s) => s.momento.tipo === "roda")).toBe(false);
  });

  it("trilha especialista parcial única traz copy honesta 'até aqui' e sem travessão", () => {
    const edicao = compor([
      cap(
        "esp-1",
        criaDados({
          trilha: "especialista",
          status: "ativa",
          iniciada_em: "2026-06-01",
          dataBaseMes: "2026-06",
          realizados: [1, 2],
        }),
      ),
    ]);

    expect(edicao.fase).toBe("parcial");
    expect(edicao.multiJornada).toBe(false);
    expect(edicao.subtituloFase).toContain("até aqui");
    expect(edicao.jornadas[0].rotuloFase).toContain("até aqui");
    expect(edicao.periodo.inicio).toBe("2026-06-01");
    expect(edicao.periodo.fim).toBe("2026-06-02T19:00:00-03:00");

    for (const fase of ["zerada", "inicial", "parcial", "completa"] as const) {
      for (const trilha of ["dpp", "especialista"] as const) {
        const rotulo = rotuloFaseRetro(fase, trilha);
        if (rotulo) expect(rotulo).not.toContain("—");
      }
    }
    expect(edicao.subtituloFase).not.toContain("—");
  });
});

describe("contrato pessoa-agregada", () => {
  it("rematch: duas DPP viram capítulos com transição e sem duplicar encontro na timeline", () => {
    const edicao = compor([
      cap(
        "dpp-antiga",
        criaDados({
          status: "encerrada",
          iniciada_em: "2026-01-06",
          fim: "2026-03-01",
          dataBaseMes: "2026-01",
          realizados: [1, 2, 3],
        }),
      ),
      cap(
        "dpp-atual",
        criaDados({
          status: "ativa",
          iniciada_em: "2026-03-10",
          dataBaseMes: "2026-03",
          realizados: [1, 2],
        }),
      ),
    ]);

    expect(edicao.multiJornada).toBe(true);
    expect(edicao.totais.realizados).toBe(5);
    expect(edicao.jornadas.map((j) => j.duplaId)).toEqual([
      "dpp-antiga",
      "dpp-atual",
    ]);
    // números 1 e 2 se repetem entre as duplas do rematch: são fatos
    // distintos, com origem estável própria — nada é somado 2x nem fundido
    const encontrosTimeline = edicao.timeline.filter(
      (e) => e.tipo === "encontro",
    );
    expect(encontrosTimeline).toHaveLength(5);
    expect(new Set(encontrosTimeline.map((e) => e.chave)).size).toBe(5);
    expect(
      edicao.timeline.filter((e) => e.tipo === "inicio_jornada"),
    ).toHaveLength(2);
    const transicao = edicao.timeline.find((e) => e.tipo === "transicao_dupla");
    expect(transicao).toMatchObject({
      deDuplaId: "dpp-antiga",
      paraDuplaId: "dpp-atual",
    });
    // cada capítulo carrega origem estável
    expect(edicao.jornadas[0].origem).toMatchObject({
      duplaId: "dpp-antiga",
      trilha: "dpp",
      status: "encerrada",
    });
    expect(edicao.leitorId).toBe("leitor-teste");
  });

  it("recorte mentor: bloco e capa/final saem sem nome da jovem", () => {
    const edicao = compor(
      [cap("dpp-1", criaDados({ realizados: [1, 2, 3] }))],
      "mentor",
    );
    expect(edicao.papel).toBe("mentor");
    expect(edicao.jornadas[0].mentoradoNome).toBeNull();
    expect(edicao.jornadas[0].papel).toBe("mentor");
    const capa = edicao.stories.find((s) => s.momento.tipo === "capa");
    const fin = edicao.stories.find((s) => s.momento.tipo === "final");
    expect(capa?.momento).toMatchObject({ jovem: null });
    expect(fin?.momento).toMatchObject({ jovem: null });
  });

  it("poda defensiva: momentos prontos com notas internas não atravessam no recorte mentor", () => {
    const base = criaDados({ realizados: [1, 2, 3] });
    const comNotas = {
      ...base,
      encontros: base.encontros.map((e) => ({
        ...e,
        trechos: [
          { rotulo: "Observações", texto: "nota interna" },
          { rotulo: "Atividades", texto: "compartilhável" },
        ],
      })),
    };
    // momentos pré-derivados no recorte errado (staff) simulam um caller
    // descuidado: a composição no recorte mentor ainda precisa podar
    const input = {
      ...cap("dpp-1", comNotas),
      momentos: momentosRetrospectiva(comNotas, { papel: "staff" }),
    };
    const edicao = compor([input], "mentor");
    const registros = edicao.stories.filter(
      (s) => s.momento.tipo === "registros",
    );
    const texto = JSON.stringify(registros);
    expect(texto).not.toContain("nota interna");
    // capa/final derivados nesta composição já saem pelo recorte mentor
    expect(JSON.stringify(edicao.stories)).not.toContain('"jovem":"Ana Lima"');
  });
});

describe("retroLiberadaParaPessoa", () => {
  const dpp = (over: Record<string, unknown> = {}) => ({
    trilha: "dpp" as const,
    status: "ativa" as const,
    iniciada_em: "2026-03-03",
    encontros: [] as { numero: number; status: string }[],
    ...over,
  });
  const realizados = (ns: number[]) =>
    ns.map((numero) => ({ numero, status: "realizado" }));

  it("libera qualquer jornada com ao menos um encontro realizado, inclusive no 13º", () => {
    expect(
      retroLiberadaParaPessoa([
        dpp({ encontros: realizados([1, 2, 3, 4, 5]) }),
      ]),
    ).toBe(true);
    expect(
      retroLiberadaParaPessoa([
        dpp({
          status: "ativa",
          encontros: realizados([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]),
        }),
      ]),
    ).toBe(true);
  });

  it("não libera jornada com 0 realizados, mesmo fechada, nem lista vazia", () => {
    expect(
      retroLiberadaParaPessoa([dpp({ status: "encerrada", encontros: [] })]),
    ).toBe(false);
    expect(retroLiberadaParaPessoa([])).toBe(false);
  });

  it("libera pela existência de conteúdo em qualquer jornada, sem exigir fechamento", () => {
    const anterior = dpp({
      status: "encerrada",
      encerrada_em: "2026-04-01",
      encontros: realizados([1, 2, 3]),
    });
    const corrente = dpp({ encontros: realizados([1, 2]) });
    expect(retroLiberadaParaPessoa([corrente])).toBe(true);
    expect(retroLiberadaParaPessoa([anterior, corrente])).toBe(true);
  });

  it("especialista com 1 sessão realizada já libera, sem prazo de 3 meses; vazia fica fora", () => {
    const esp = {
      trilha: "especialista" as const,
      status: "ativa" as const,
      iniciada_em: "2026-06-01",
      encontros: realizados([1]),
    };
    expect(retroLiberadaParaPessoa([esp])).toBe(true);
    expect(retroLiberadaParaPessoa([{ ...esp, encontros: [] }])).toBe(false);
  });
});
