import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  anteriorCompleta,
  projetaPapeis,
  projetaResumo,
  projetaSuperficies,
  retencaoSemana1,
} from "@/lib/adocao";
import {
  contaSemCopia,
  dadosFunilInstrumentos,
  dadosTarefas,
  origemDasDuplas,
  taxaResposta,
} from "@/lib/relatorios/adocao";
import { resumoAderencia } from "@/lib/relatorios/operacional";
import { agregarTentativas } from "@/lib/metricas-registro";
import type { Dupla } from "@/lib/types";

const AGORA = new Date("2026-06-01T12:00:00Z");
const atras = (dias: number) =>
  new Date(AGORA.getTime() - dias * 86400_000);
const iso = (dias: number) => atras(dias).toISOString();

describe("período anterior", () => {
  it("coleta que começou no meio não compara", () => {
    expect(anteriorCompleta(iso(40), atras(30), AGORA)).toBe(false);
    expect(anteriorCompleta(iso(70), atras(30), AGORA)).toBe(true);
    expect(anteriorCompleta(null, atras(30), AGORA)).toBe(false);
  });

  it("90 dias nunca compara: o cru dos 90 anteriores já foi apagado", () => {
    expect(anteriorCompleta(iso(400), atras(90), AGORA)).toBe(false);
  });

  it("segunda semana em curso fica fora da retenção", () => {
    const linha = { semana: 1, ativas: 1, total: 4 };
    expect(
      retencaoSemana1([{ ...linha, coorte: "2026-05-25" }], AGORA)
    ).toBeNull();
    expect(
      retencaoSemana1([{ ...linha, coorte: "2026-05-04" }], AGORA)?.media
    ).toBe(0.25);
  });
});

describe("poucas pessoas", () => {
  it("o total de um recorte pequeno também sai sem número", () => {
    const resumo = {
      ativas: 2,
      ativas_prev: 9,
      gestos: 40,
      gestos_prev: 30,
      sups_vivas: 1,
    };
    expect(projetaResumo(resumo)).toMatchObject({
      ativas: null,
      ativas_prev: null,
      gestos: 40,
    });
  });

  it("com um papel só escondido, esconde o segundo menor junto", () => {
    const linhas = projetaPapeis([
      { papel: "a", pessoas: 1 },
      { papel: "b", pessoas: 5 },
      { papel: "c", pessoas: 9 },
    ]);
    expect(linhas.map((l) => l.pessoas)).toEqual([null, null, 9]);
  });

  it("menos de 3 sai sem o número", () => {
    const base = { gestos: 9, papeis: [], ultimo: "" };
    const [dois, tres] = projetaSuperficies([
      { ...base, superficie: "a", pessoas: 2 },
      { ...base, superficie: "b", pessoas: 3 },
    ]);
    expect(dois).toMatchObject({ pessoas: null, poucas_pessoas: true });
    expect(tres).toMatchObject({ pessoas: 3, poucas_pessoas: false });
  });
});

function supaTabelas(linhas: Record<string, unknown[]>): SupabaseClient {
  return {
    from: (t: string) => {
      let multi: boolean | null = null;
      const cadeia: object = new Proxy(
        {},
        {
          get: (_o, k) => {
            if (k === "then")
              return (ok: (v: unknown) => unknown) =>
                Promise.resolve({
                  data: multi ? [] : (linhas[t] ?? []),
                  error: null,
                }).then(ok);
            return (col?: unknown, v?: unknown) => {
              if (k === "eq" && col === "multi_uso") multi = v === true;
              return cadeia;
            };
          },
        }
      );
      return cadeia;
    },
  } as unknown as SupabaseClient;
}

describe("resposta por instrumento e por quem responde", () => {
  const dia = 86400_000;
  const ha = (d: number) => new Date(Date.now() - d * dia).toISOString();
  const link = (
    dest: { jovem?: string; adulto?: string },
    criadoHa: number,
    respondidoHa: number | null = null
  ) => ({
    created_at: ha(criadoHa),
    usado_em: respondidoHa == null ? null : ha(respondidoHa),
    expira_em: null,
    dest_mentorado_id: dest.jovem ?? null,
    dest_profile_id: dest.adulto ?? null,
    destinatario: dest.adulto ? { role: "mentor_dpp" } : null,
    formularios: { titulo: "Pulso" },
  });

  it("separa no prazo, tardia, sem resposta e ainda no prazo", async () => {
    const [f] = await dadosFunilInstrumentos(
      supaTabelas({
        formulario_links: [
          link({ jovem: "a" }, 30, 29),
          link({ jovem: "b" }, 30, 2),
          link({ jovem: "c" }, 30),
          link({ jovem: "d" }, 1),
        ],
      }),
      new Date(Date.now() - 60 * dia)
    );
    expect(f).toMatchObject({
      publico: "Jovem",
      emitidos: 4,
      respondidos: 1,
      tardios: 1,
      expirados: 1,
      pendentes: 1,
      maduros: 3,
      maduros_no_prazo: 1,
    });
    expect(taxaResposta([f!]).pct).toBe(33);
  });

  it("link vencido antes do prazo entra na base, respondido ou não", async () => {
    const curto = (respondidoHa: number | null) => ({
      ...link({ jovem: "a" }, 5, respondidoHa),
      expira_em: ha(1),
    });
    const linhas = await dadosFunilInstrumentos(
      supaTabelas({ formulario_links: [curto(4), curto(null)] }),
      new Date(Date.now() - 60 * dia)
    );
    expect(taxaResposta(linhas)).toEqual({ base: 2, no_prazo: 1, pct: 50 });
  });

  it("não separa quando um dos grupos tem menos de 3 pessoas", async () => {
    const linhas = await dadosFunilInstrumentos(
      supaTabelas({
        formulario_links: [
          link({ jovem: "a" }, 30),
          link({ jovem: "b" }, 30),
          link({ jovem: "c" }, 30),
          link({ adulto: "m" }, 30, 29),
        ],
      }),
      new Date(Date.now() - 60 * dia)
    );
    expect(linhas).toHaveLength(1);
    expect(linhas[0]).toMatchObject({
      publico: null,
      poucas_pessoas: true,
      emitidos: 4,
    });
  });
});

describe("demora do registro", () => {
  it("usa a mediana e deixa o retroativo à parte", () => {
    const encontro = (atraso: number, origem: string, numero: number) => ({
      numero,
      status: "realizado",
      origem,
      data_hora: iso(100),
      realizado_em: iso(100),
      registro: { created_at: iso(100 - atraso), tema: "x" },
    });
    const dupla = {
      id: "d",
      status: "ativa",
      trilha: "dpp",
      turma: null,
      cronograma_id: null,
      mentor: null,
      mentorado: null,
      encaminhamentos: [],
      encontros: [
        encontro(1, "plataforma", 1),
        encontro(2, "plataforma", 2),
        encontro(30, "plataforma", 3),
        encontro(60, "externo", 4),
      ],
    } as unknown as Dupla;
    expect(resumoAderencia([dupla], [], [], AGORA).demoraRegistro).toEqual({
      mediana: 2,
      registros: 3,
      retroativos: 1,
      medianaRetroativos: 60,
      separaRetroativos: true,
    });
    // a dupla do remanejo traz os mesmos registros, com a data original
    const nova = { ...dupla, id: "nova", remanejada_de: dupla.id } as Dupla;
    expect(
      resumoAderencia([dupla, nova], [], [], AGORA).demoraRegistro.registros
    ).toBe(3);
  });
});

describe("onde param no registro", () => {
  const t = (
    profile_id: string,
    passo: number,
    extra: Record<string, unknown> = {}
  ) => ({
    origem: "novo",
    dispositivo: null,
    duracao_ms: null,
    concluido: false,
    profile_id,
    dupla_id: profile_id,
    encontro_id: `e-${profile_id}`,
    etapas: Object.fromEntries(
      Array.from({ length: passo }, (_, i) => [String(i + 1), 10])
    ),
    ...extra,
  });

  it("aponta o passo quando há pelo menos 3 pessoas nele", () => {
    expect(
      agregarTentativas([t("a", 2), t("b", 2), t("c", 2), t("d", 1)])
        .passoOndeParam
    ).toBe(2);
  });

  it("cala com poucas pessoas, mesmo com muitas sessões", () => {
    expect(
      agregarTentativas([t("a", 2), t("a", 2), t("a", 2), t("b", 2)])
        .passoOndeParam
    ).toBeNull();
  });

  it("quem mexeu há menos de um dia ainda não parou", () => {
    const agoraMesmo = { ultima_atividade: new Date().toISOString() };
    expect(
      agregarTentativas([
        t("a", 2),
        t("b", 2),
        t("c", 2, agoraMesmo),
      ]).passoOndeParam
    ).toBeNull();
  });

  it("não conta quem salvou depois", () => {
    expect(
      agregarTentativas([
        t("a", 2),
        t("b", 2),
        t("c", 2),
        t("c", 3, { concluido: true }),
      ]).passoOndeParam
    ).toBeNull();
  });
});

describe("o que foi feito", () => {
  const duplas = [
    { id: "a", remanejada_de: null },
    { id: "b", remanejada_de: "a" },
    { id: "c", remanejada_de: "b" },
    { id: "z", remanejada_de: null },
  ];

  it("a cópia do remanejo conta uma vez, mesmo depois de dois remanejos", () => {
    const fato = { numero: 1, quando: "2026-05-20T22:00:00Z" };
    expect(
      contaSemCopia(
        [
          { ...fato, duplaId: "a" },
          // o PostgREST pode devolver o mesmo instante escrito de outro jeito
          { ...fato, duplaId: "b", quando: "2026-05-20T22:00:00+00:00" },
          { ...fato, duplaId: "c" },
          { ...fato, duplaId: "z" },
          { ...fato, duplaId: "c", numero: 2 },
        ],
        origemDasDuplas(duplas)
      )
    ).toBe(3);
  });

  it("vínculo em círculo não trava a conta", () => {
    const origem = origemDasDuplas([
      { id: "x", remanejada_de: "y" },
      { id: "y", remanejada_de: "x" },
    ]);
    expect(origem("x")).toBe("y");
  });

  it("lê todas as páginas: mais de mil registros não param em mil", async () => {
    const registros = Array.from({ length: 1500 }, (_, i) => ({
      tema: "conversa",
      reflexoes: null,
      observacoes: null,
      atividades: [],
      created_at: new Date(AGORA.getTime() - i * 60_000).toISOString(),
      encontro: { dupla_id: "z", numero: 1 },
    }));
    const tabelas: Record<string, unknown[]> = { duplas, registros };
    const cliente = {
      from(tabela: string) {
        const linhas = tabelas[tabela] ?? [];
        const q = {
          select: () => q,
          eq: () => q,
          gte: () => q,
          order: () => q,
          range: async (de: number, ate: number) => ({
            data: linhas.slice(de, ate + 1),
            error: null,
          }),
          then: (ok: (r: unknown) => unknown) => ok({ count: 4, error: null }),
        };
        return q;
      },
    } as unknown as SupabaseClient;
    expect(await dadosTarefas(cliente, atras(30))).toEqual({
      encontros_realizados: 0,
      registros_entregues: 1500,
      avaliacoes_respondidas: 0,
      combinados_concluidos: 4,
    });
  });
});
