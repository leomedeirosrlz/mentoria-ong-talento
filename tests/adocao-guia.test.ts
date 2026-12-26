import { describe, expect, it } from "vitest";
import { matrizParaGrade, type EventoCru } from "@/lib/adocao";
import { ROTULO_GUIA, ROTULO_PASSO, resumoGuias } from "@/lib/adocao-guia";
import {
  GUIAS,
  GUIA_IDS,
  criarRastroGuia,
  type MetaGuia,
} from "@/lib/guia-liza";
import {
  dadosAdocaoMatriz,
  dadosAdocaoRecentes,
  dadosAdocaoResumo,
  dadosAdocaoSerieDia,
  dadosAdocaoSuperficies,
  dadosEventosGuia,
  dadosEventosGuiaDemo,
  dadosEventosRicos,
} from "@/lib/relatorios/adocao";
import { getDemoData } from "@/lib/demo/data";

let seq = 0;
const ev = (
  pessoa: string,
  e: string,
  passo: string,
  extra: Record<string, unknown> = {},
  guia = "dupla"
): EventoCru => ({
  profile_id: pessoa,
  papel: "mentor_dpp",
  superficie: "guia_liza",
  acao: "dialog",
  meta: { guia, ev: e, passo, origem: "auto", ...extra },
  created_at: `2026-12-20T12:00:00.${String(seq++).padStart(3, "0")}Z`,
});
const doGuia = (eventos: EventoCru[], id = "dupla") =>
  resumoGuias(eventos).find((g) => g.guia === id)!;

describe("resumoGuias", () => {
  it("conta pessoas, não eventos, e separa sozinho de pedido", () => {
    const g = doGuia([
      ev("a", "abriu", "acao"),
      ev("a", "pulou", "acao"),
      ev("a", "abriu", "acao", { origem: "pedido" }),
      ev("a", "passo", "apoio"),
      ev("a", "concluiu", "apoio"),
      ev("b", "abriu", "acao"),
    ]);
    expect(g).toMatchObject({ abriram: 2, sozinho: 2, pedido: 1, terminaram: 1 });
    expect(g.saida).toEqual([
      { passo: "acao", rotulo: "o botão do próximo passo", pessoas: 1 },
    ]);
  });

  it("a parada de saída é a última vista, com ou sem pular", () => {
    const g = doGuia([
      ev("a", "abriu", "acao"),
      ev("a", "passo", "apoio"),
      ev("b", "abriu", "acao"),
      ev("b", "passo", "apoio"),
      ev("b", "pulou", "apoio"),
    ]);
    expect(g.saida).toEqual([
      { passo: "apoio", rotulo: "o pedido de apoio", pessoas: 2 },
    ]);
  });

  it("concluir sem ter aberto na janela não conta; meta estranho é ignorado", () => {
    const g = doGuia([
      ev("a", "concluiu", "abas"),
      ev("b", "abriu", "acao", { guia: "inexistente" }),
      ev("c", "outra", "acao"),
    ]);
    expect(g).toMatchObject({ abriram: 0, terminaram: 0 });
  });

  it("lê o que o rastro real do guia emite; tocar na porta não é terminar", () => {
    const eventos: EventoCru[] = [];
    const abrir = (pessoa: string, passos: string[]) =>
      criarRastroGuia({
        guia: "registrar",
        passos,
        origem: "pedido",
        emitir: (meta: MetaGuia) =>
          eventos.push(ev(pessoa, meta.ev, meta.passo, meta, meta.guia)),
      });
    const porta = abrir("a", ["porta"]);
    porta.chegar("porta");
    porta.concluir();
    const fala = abrir("b", ["1", "2", "3"]);
    fala.chegar("1");
    fala.chegar("2");
    fala.chegar("3");
    fala.concluir();
    const g = doGuia(eventos, "registrar");
    expect(g).toMatchObject({ abriram: 2, pedido: 2, terminaram: 1 });
    expect(g.saida.map((s) => s.passo)).toEqual(["porta"]);
  });

  it("guia de um passo não diz onde parou", () => {
    const g = doGuia([ev("a", "abriu", "1", {}, "horarios")], "horarios");
    expect(g.abriram).toBe(1);
    expect(g.saida).toEqual([]);
  });

  it("todo guia e toda parada têm nome de gente", () => {
    for (const id of GUIA_IDS) {
      expect(ROTULO_GUIA[id], id).toBeTruthy();
      const { paradas, porta } = GUIAS[id];
      for (const p of [...paradas, ...(porta ? [porta.parada] : [])])
        expect(ROTULO_PASSO[id]?.[p.chave], `${id}:${p.chave}`).toBeTruthy();
    }
  });

  it("o exemplo da demo passa pelo mesmo agregador", () => {
    const g = resumoGuias(dadosEventosGuiaDemo(getDemoData(), 30, null).eventos);
    expect(g.some((x) => x.abriram > 0 && x.terminaram <= x.abriram)).toBe(true);
  });
});

// PostgREST de mentira: aplica os filtros e corta em 1000 como o real
type Linha = Record<string, unknown>;
function supa(tabela: Linha[], rpc: Record<string, unknown> = {}) {
  const consulta = () => {
    let linhas = [...tabela];
    let contar = false;
    let faixa: [number, number] = [0, 999];
    const q = {
      select: (_: string, o?: { head?: boolean }) => {
        contar = !!o?.head;
        return q;
      },
      eq: (c: string, v: unknown) => ((linhas = linhas.filter((l) => l[c] === v)), q),
      neq: (c: string, v: unknown) => ((linhas = linhas.filter((l) => l[c] !== v)), q),
      gte: (c: string, v: string) => (
        (linhas = linhas.filter((l) => String(l[c]) >= v)), q
      ),
      lt: (c: string, v: string) => (
        (linhas = linhas.filter((l) => String(l[c]) < v)), q
      ),
      order: () => q,
      range: (a: number, b: number) => ((faixa = [a, b]), q),
      then: (ok: (r: unknown) => unknown) =>
        ok(
          contar
            ? { count: linhas.length, error: null }
            : {
                data: linhas.slice(faixa[0], Math.min(faixa[1] + 1, faixa[0] + 1000)),
                error: null,
              }
        ),
    };
    return q;
  };
  return {
    from: consulta,
    rpc: async (nome: string) => ({ data: rpc[nome], error: null }),
  } as never;
}

describe("o guia não conta como uso das telas", () => {
  const agora = new Date().toISOString();
  const linha = (superficie: string): Linha => ({
    profile_id: "a",
    papel: "mentor_dpp",
    superficie,
    acao: "dialog",
    meta: {},
    created_at: agora,
  });
  const tabela = [linha("guia_liza"), linha("guia_liza"), linha("home")];
  const desde = new Date(Date.now() - 30 * 86400000);
  const dia = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
  }).format(new Date(agora));
  const cel = (superficie: string) => ({
    superficie,
    papel: "mentor_dpp",
    pessoas: 1,
    gestos: 2,
  });
  const cliente = supa(tabela, {
    adocao_resumo: { ativas: 1, ativas_prev: 0, gestos: 3, gestos_prev: 0, sups_vivas: 1 },
    adocao_matriz: [cel("home"), cel("guia_liza")],
    adocao_superficies: [cel("home"), cel("guia_liza")],
    adocao_serie_dia: [{ dia, papel: "mentor_dpp", gestos: 3, pessoas: 1 }],
    adocao_recentes: [linha("guia_liza"), linha("home")],
  });

  it("resumo, matriz, superfícies, série e recentes descontam o guia", async () => {
    expect((await dadosAdocaoResumo(cliente, desde)).gestos).toBe(1);
    expect(await dadosAdocaoMatriz(cliente, desde, null)).toEqual([cel("home")]);
    expect(await dadosAdocaoSuperficies(cliente, desde, null)).toEqual([cel("home")]);
    expect((await dadosAdocaoSerieDia(cliente, desde, null))[0]!.gestos).toBe(1);
    expect((await dadosAdocaoRecentes(cliente, 12)).map((e) => e.superficie)).toEqual(["home"]);
  });

  it("a grade não soma o guia nem na coluna", () => {
    const grade = matrizParaGrade([cel("home"), cel("guia_liza")], "gestos");
    expect(grade.colunas[0]!.total).toBe(2);
    expect(grade.linhas.some((l) => l.id === "guia_liza")).toBe(false);
  });

  it("cru geral sem o guia; cru do guia pagina além de 1000", async () => {
    const muitas = [
      ...Array.from({ length: 1500 }, () => linha("guia_liza")),
      linha("home"),
    ];
    expect((await dadosEventosGuia(supa(muitas), desde, null)).eventos).toHaveLength(1500);
    expect((await dadosEventosRicos(supa(muitas), desde, null)).eventos).toHaveLength(1);
  });
});
