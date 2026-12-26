import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  criarCombinadoCore,
  desfazerNaoAconteceuCore,
  marcarCombinadoCore,
  marcarNaoAconteceuCore,
  salvarLinkEncontroCore,
} from "@/lib/escritas-dupla";

// Os gestos da dupla são chamados pela tela, pelo chat e pelo MCP. O que se
// prova aqui é a regra que a RLS NÃO cobre: papel do gesto, dupla ativa,
// data vencida, e que nada é escrito quando a regra recusa.

type Linha = Record<string, unknown> | null;

/** Supabase mínimo: `linhas` responde às leituras por tabela, `afetadas` às
 *  escritas; toda escrita fica registrada pra provar que NÃO houve. */
function fake(linhas: Record<string, Linha>, afetadas: unknown[] = [{ id: "x" }]) {
  const escritas: { tabela: string; tipo: string; valor: unknown }[] = [];
  const rpcs: { fn: string; args: unknown }[] = [];
  const supabase = {
    from(tabela: string) {
      let escreveu = false;
      const q: Record<string, unknown> = {};
      for (const f of ["select", "eq", "in", "order", "limit"]) q[f] = () => q;
      for (const tipo of ["update", "insert"]) {
        q[tipo] = (valor: unknown) => {
          escreveu = true;
          escritas.push({ tabela, tipo, valor });
          return q;
        };
      }
      const ler = async () => ({ data: linhas[tabela] ?? null, error: null });
      q.single = ler;
      q.maybeSingle = ler;
      q.then = (ok: (v: unknown) => unknown) =>
        Promise.resolve({ data: escreveu ? afetadas : [], error: null }).then(ok);
      return q;
    },
    rpc: async (fn: string, args: unknown) => {
      rpcs.push({ fn, args });
      return { data: { ok: true }, error: null };
    },
  } as unknown as SupabaseClient;
  return { supabase, escritas, rpcs };
}

const ONTEM = new Date(Date.now() - 86_400_000).toISOString();
const AMANHA = new Date(Date.now() + 86_400_000).toISOString();
const mentor = { id: "m1", role: "mentor_dpp" as const };
const coord = { id: "c1", role: "coordenacao" as const };
const jovem = { id: "j1", role: "mentorado" as const };

describe("não aconteceu", () => {
  it("marca o encontro vencido e devolve a dupla dele", async () => {
    const { supabase, escritas } = fake({
      encontros: { data_hora: ONTEM, dupla_id: "d1", duplas: { status: "ativa" } },
    });
    expect(await marcarNaoAconteceuCore(supabase, "e1")).toEqual({ ok: true, duplaId: "d1" });
    expect(escritas).toEqual([
      { tabela: "encontros", tipo: "update", valor: { status: "nao_aconteceu" } },
    ]);
  });

  it("recusa encontro futuro e dupla fechada sem escrever", async () => {
    for (const encontros of [
      { data_hora: AMANHA, dupla_id: "d1", duplas: { status: "ativa" } },
      { data_hora: ONTEM, dupla_id: "d1", duplas: [{ status: "encerrada" }] },
    ]) {
      const { supabase, escritas } = fake({ encontros });
      expect(await marcarNaoAconteceuCore(supabase, "e1")).toHaveProperty("error");
      expect(escritas).toEqual([]);
    }
  });

  it("escrita que não pega linha vira erro, não sucesso mudo", async () => {
    const linha = { encontros: { data_hora: ONTEM, dupla_id: "d1", duplas: { status: "ativa" } } };
    expect(await marcarNaoAconteceuCore(fake(linha, []).supabase, "e1")).toHaveProperty("error");
    expect(await desfazerNaoAconteceuCore(fake(linha, []).supabase, "e1")).toHaveProperty("error");
  });
});

describe("link da chamada", () => {
  const encontros = {
    id: "e1", numero: 3, status: "agendado", data_hora: AMANHA, dupla_id: "d1",
    duplas: { status: "ativa", trilha: "dpp" },
  };

  it("coordenação não edita; quem também é mentor edita pelo papel secundário", async () => {
    const so = fake({ encontros });
    expect(
      await salvarLinkEncontroCore(so.supabase, coord, { encontroId: "e1", link: "https://meet.google.com/a" })
    ).toHaveProperty("error");
    expect(so.escritas).toEqual([]);

    const dupla = fake({ encontros });
    expect(
      await salvarLinkEncontroCore(
        dupla.supabase,
        { ...coord, papeis: ["coordenacao", "mentor_dpp"] },
        { encontroId: "e1", link: "https://meet.google.com/a" }
      )
    ).toEqual({ ok: true, duplaId: "d1" });
  });

  it("javascript: não entra e vazio remove", async () => {
    const ruim = fake({ encontros });
    expect(
      await salvarLinkEncontroCore(ruim.supabase, mentor, { encontroId: "e1", link: "javascript:alert(1)" })
    ).toHaveProperty("error");
    expect(ruim.escritas).toEqual([]);
    const tira = fake({ encontros });
    await salvarLinkEncontroCore(tira.supabase, mentor, { encontroId: "e1", link: "  " });
    expect(tira.escritas[0].valor).toEqual({ link: null });
  });

  it("o jovem passa pela RPC dele, nunca pelo update direto", async () => {
    const { supabase, escritas, rpcs } = fake({ encontros });
    await salvarLinkEncontroCore(supabase, jovem, { encontroId: "e1", link: "https://meet.google.com/a" });
    expect(escritas).toEqual([]);
    expect(rpcs.map((r) => r.fn)).toEqual(["salvar_link_encontro_mentorado"]);
  });
});

describe("combinados", () => {
  const base = { duplaId: "d1", numero: 5, descricao: "Refazer o currículo", responsavel: "mentorado" as const };
  const tabelas = {
    duplas: { status: "ativa", trilha: "dpp", cronograma_id: "c" },
    ciclo_eventos: { numero: 16 },
  };

  it("cria com autoria e texto limpo", async () => {
    const { supabase, escritas } = fake(tabelas);
    expect(
      await criarCombinadoCore(supabase, mentor, { ...base, descricao: "  Refazer o currículo ", prazo: "2027-01-10" })
    ).toEqual({ ok: true, duplaId: "d1" });
    expect(escritas[0]).toMatchObject({
      tabela: "encaminhamentos",
      tipo: "insert",
      valor: { descricao: "Refazer o currículo", prazo: "2027-01-10", created_by: "m1" },
    });
  });

  it("recusa coordenação, número fora do cronograma e prazo torto", async () => {
    for (const [eu, extra] of [
      [coord, {}],
      [mentor, { numero: 17 }],
      [mentor, { prazo: "10/01" }],
    ] as const) {
      const { supabase, escritas } = fake(tabelas);
      expect(await criarCombinadoCore(supabase, eu, { ...base, ...extra })).toHaveProperty("error");
      expect(escritas).toEqual([]);
    }
  });

  it("marcar feito confere a dupla da PRÓPRIA linha", async () => {
    const fechada = fake({ encaminhamentos: { dupla_id: "d9", duplas: { status: "encerrada" } } });
    expect(await marcarCombinadoCore(fechada.supabase, { id: "k", feito: true })).toHaveProperty("error");
    expect(fechada.escritas).toEqual([]);
    const pausada = fake({ encaminhamentos: { dupla_id: "d9", duplas: { status: "pausada" } } });
    expect(await marcarCombinadoCore(pausada.supabase, { id: "k", feito: true })).toEqual({ ok: true, duplaId: "d9" });
  });
});
