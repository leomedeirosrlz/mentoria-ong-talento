// Card "Regularizar pendências" da Liza (Deixa em dia, Wave B). Prova o
// contrato inteiro sem DOM nem banco:
//   · gate: o card só nasce quando a tool provou, no mesmo gate do wizard
//     (campanha ativa, mentor da dupla ou coordenação primária, prévia
//     autorizada), que há passo SELECIONÁVEL (nem realizado nem coberto);
//   · projetor: recorta id/nome/turma/números, derruba id que não cabe no
//     segmento da rota e nunca carrega texto livre;
//   · tool: papel fora da allowlist nunca roda (erro nunca vira card);
//   · card: anatomia da direção v2 §2.3, um botão preenchido no caso de
//     uma dupla, href pelo builder tipado, zero "anistia" visível.

import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { UiCard } from "@/components/assistente-cards";
import { regularizacoesDisponiveis } from "@/lib/ia/regularizacao";
import {
  COPY_REGULARIZACAO,
  contagemLinha,
  linhaPassos,
  metaRegularizacao,
  ordinaisTexto,
} from "@/lib/ia/regularizacao-copy";
import { rotaCampanha, rotaRegularizacao } from "@/lib/ia/rotas";
import { projetarRegularizacao, uiDaTool, type UiRegularizacao } from "@/lib/ia/ui";
import { executarTool, IA_TOOLS } from "@/lib/ia/tools";
import { systemPromptIa } from "@/lib/ia/prompts";

const D1 = "11111111-2222-4333-8444-555555555551";
const D2 = "11111111-2222-4333-8444-555555555552";
const D3 = "11111111-2222-4333-8444-555555555553";
const EU = "aaaaaaaa-2222-4333-8444-555555555555";
const OUTRO = "bbbbbbbb-2222-4333-8444-555555555555";

// ---------- fake do client da sessão ----------

type LinhaDupla = {
  id: string;
  mentor_id: string;
  turma: string | null;
  mentorado: { nome: string; nome_social: string | null } | null;
};

type LinhaAnistia = {
  campanha_id: string;
  dupla_id: string;
  participante_id: string;
  anulada: boolean;
};

type Cenario = {
  campanha?: { ativa: boolean; inicio?: string; fim?: string } | null;
  anistias?: LinhaAnistia[];
  /** falha forçada da RPC de prova (0253) */
  existe?: "erro" | "nao_booleano";
  role?: string;
  papeis?: string[];
  duplas?: LinhaDupla[];
  previas?: Record<string, number[] | "erro">;
  realizados?: Record<string, number[]>;
  cobertura?: Record<string, number[]>;
};

function fake(c: Cenario) {
  const selects: string[] = [];
  const rpcs: string[] = [];
  const tabelas: string[] = [];
  const builder = (tabela: string) => {
    tabelas.push(tabela);
    const filtros: Record<string, unknown> = {};
    const listas: Record<string, unknown[]> = {};
    const b = {
      select(s: string) {
        selects.push(`${tabela}:${s}`);
        return b;
      },
      eq(campo: string, valor: unknown) {
        filtros[campo] = valor;
        return b;
      },
      in(campo: string, valores: unknown[]) {
        listas[campo] = valores;
        return b;
      },
      order: () => b,
      limit: () => b,
      then(res: (v: unknown) => unknown, rej?: (e: unknown) => unknown) {
        let data: unknown[] = [];
        if (tabela === "campanhas")
          data = c.campanha
            ? [{ id: "c1", inicio: "2000-01-01", fim: "2999-12-31", ...c.campanha }]
            : [];
        if (tabela === "duplas")
          data = (c.duplas ?? []).filter(
            (d) =>
              (filtros.id === undefined || d.id === filtros.id) &&
              (filtros.mentor_id === undefined || d.mentor_id === filtros.mentor_id)
          );
        if (tabela === "encontros")
          data = (c.realizados?.[String(filtros.dupla_id)] ?? []).map((numero) => ({ numero }));
        return Promise.resolve({ data, error: null }).then(res, rej);
      },
    };
    return b;
  };
  const supabase = {
    from: (t: string) => builder(t),
    rpc: (nome: string, args?: Record<string, unknown>) => {
      rpcs.push(nome);
      if (nome === "my_profile_id") return { data: EU, error: null };
      if (nome === "my_role") return { data: c.role ?? "mentor_dpp", error: null };
      if (nome === "my_papeis") return { data: c.papeis ?? [c.role ?? "mentor_dpp"], error: null };
      if (nome === "registrar_ia_evento") return { data: null, error: null };
      if (nome === "campanha_anistia_previa") {
        const p = c.previas?.[String(args?.p_dupla)];
        if (p === "erro") return { data: null, error: { message: "fora da janela" } };
        return { data: p ? [{ numeros: p, quantidade: p.length, s0: 9 }] : [], error: null };
      }
      // espelho da 0253: campanha de envio "c1" resolvida no servidor;
      // coordenação ou mentor ATUAL da dupla (duplas.mentor_id), seja quem
      // for o participante gravado na linha; outra dupla/papel → erro;
      // qualquer linha (viva ou anulada) da campanha → true
      if (nome === "campanha_anistia_existe") {
        if (c.existe === "erro") return { data: null, error: { message: "falhou" } };
        if (c.existe === "nao_booleano") return { data: [{ existe: true }], error: null };
        const d = (c.duplas ?? []).find((x) => x.id === args?.p_dupla);
        if (!d) return { data: null, error: { message: "Dupla não encontrada." } };
        if ((c.role ?? "mentor_dpp") !== "coordenacao" && d.mentor_id !== EU)
          return { data: null, error: { message: "Somente o mentor da dupla DPP ou a coordenação" } };
        return {
          data: (c.anistias ?? []).some((a) => a.campanha_id === "c1" && a.dupla_id === d.id),
          error: null,
        };
      }
      if (nome === "anistia_cobertura")
        return {
          data: Object.entries(c.cobertura ?? {}).map(([dupla_id, numeros]) => ({
            dupla_id,
            numeros,
            d0_em: null,
          })),
          error: null,
        };
      return { data: null, error: null };
    },
  };
  return { supabase: supabase as unknown as SupabaseClient, selects, rpcs, tabelas };
}

const dupla = (id: string, nome: string, mentor = EU, turma: string | null = "T1 · 2026/2027"): LinhaDupla => ({
  id,
  mentor_id: mentor,
  turma,
  mentorado: { nome, nome_social: null },
});

// ---------- gate da tool ----------

describe("regularizacoesDisponiveis — mesmo gate do wizard", () => {
  it("campanha inativa ou ausente: sem card, sem chamar a prévia", async () => {
    for (const campanha of [{ ativa: false }, null]) {
      const f = fake({ campanha, duplas: [dupla(D1, "Ana")], previas: { [D1]: [2] } });
      const r = await regularizacoesDisponiveis(f.supabase);
      expect(r).toMatchObject({ disponivel: false, motivo: "campanha_inativa" });
      expect(f.rpcs).not.toContain("campanha_anistia_previa");
    }
  });

  it("devolve só passos selecionáveis: tira realizado e já coberto", async () => {
    const f = fake({
      campanha: { ativa: true },
      duplas: [dupla(D1, "Ana Beatriz")],
      previas: { [D1]: [5, 2, 3, 4] },
      realizados: { [D1]: [3] },
      cobertura: { [D1]: [5] },
    });
    const r = await regularizacoesDisponiveis(f.supabase);
    expect(r).toEqual({
      disponivel: true,
      total_duplas: 1,
      total_passos: 2,
      duplas: [{ dupla_id: D1, mentorado: "Ana Beatriz", turma: "T1 · 2026/2027", passos: [2, 4] }],
    });
  });

  it("prévia com erro ou vazia e passos todos cobertos: sem card", async () => {
    const f = fake({
      campanha: { ativa: true },
      duplas: [dupla(D1, "Ana"), dupla(D2, "Bia"), dupla(D3, "Caio")],
      previas: { [D1]: "erro", [D2]: [], [D3]: [6] },
      cobertura: { [D3]: [6] },
    });
    const r = await regularizacoesDisponiveis(f.supabase);
    expect(r).toMatchObject({ disponivel: false, motivo: "sem_elegiveis" });
  });

  it("várias duplas: mais passos primeiro e totais do escopo", async () => {
    const f = fake({
      campanha: { ativa: true },
      duplas: [dupla(D1, "Ana"), dupla(D2, "Bia")],
      previas: { [D1]: [6], [D2]: [5, 6] },
    });
    const r = await regularizacoesDisponiveis(f.supabase);
    expect(r.disponivel).toBe(true);
    expect(r.duplas.map((d) => d.dupla_id)).toEqual([D2, D1]);
    expect(r).toMatchObject({ total_duplas: 2, total_passos: 3 });
  });

  it("dupla nomeada de outro mentor: só coordenação passa", async () => {
    const base = {
      campanha: { ativa: true },
      duplas: [dupla(D1, "Ana", OUTRO)],
      previas: { [D1]: [2] },
    };
    const mentor = await regularizacoesDisponiveis(fake(base).supabase, { duplaId: D1 });
    expect(mentor).toMatchObject({ disponivel: false, motivo: "sem_elegiveis" });
    const coord = await regularizacoesDisponiveis(
      fake({ ...base, role: "coordenacao" }).supabase,
      { duplaId: D1 }
    );
    expect(coord.disponivel).toBe(true);
  });

  it("coordenação sem dupla nomeada: pede a dupla, sem fan-out", async () => {
    const f = fake({ campanha: { ativa: true }, role: "coordenacao", duplas: [dupla(D1, "Ana")] });
    const r = await regularizacoesDisponiveis(f.supabase);
    expect(r).toMatchObject({ disponivel: false, motivo: "informe_dupla" });
    expect(f.rpcs).not.toContain("campanha_anistia_previa");
  });

  it("regressão: regularização ANULADA nesta campanha bloqueia o card (a prévia ainda devolve os números)", async () => {
    const f = fake({
      campanha: { ativa: true },
      duplas: [dupla(D1, "Ana")],
      // a prévia ignora anuladas e volta a oferecer os números
      previas: { [D1]: [2, 3] },
      anistias: [{ campanha_id: "c1", dupla_id: D1, participante_id: EU, anulada: true }],
    });
    const r = await regularizacoesDisponiveis(f.supabase);
    expect(r).toMatchObject({ disponivel: false, motivo: "ja_enviada" });
    expect(uiDaTool("regularizacao_periodo", r)).toBeNull();
    expect(f.rpcs).toContain("campanha_anistia_existe");
    expect(f.rpcs).not.toContain("campanha_anistia_previa");
  });

  it("regressão: anulada bloqueia também pela coordenação", async () => {
    const f = fake({
      campanha: { ativa: true },
      role: "coordenacao",
      duplas: [dupla(D1, "Ana", OUTRO)],
      previas: { [D1]: [2] },
      anistias: [{ campanha_id: "c1", dupla_id: D1, participante_id: OUTRO, anulada: true }],
    });
    const r = await regularizacoesDisponiveis(f.supabase, { duplaId: D1 });
    expect(r).toMatchObject({ disponivel: false, motivo: "ja_enviada" });
    expect(f.rpcs).toContain("campanha_anistia_existe");
  });

  it("regressão: troca de mentor, anulada gravada com o mentor ANTERIOR ainda bloqueia o card do mentor atual", async () => {
    const f = fake({
      campanha: { ativa: true },
      // dupla hoje é do EU; a linha foi gravada quando OUTRO era o mentor
      duplas: [dupla(D1, "Ana", EU)],
      previas: { [D1]: [2, 3] },
      anistias: [{ campanha_id: "c1", dupla_id: D1, participante_id: OUTRO, anulada: true }],
    });
    const r = await regularizacoesDisponiveis(f.supabase);
    expect(r).toMatchObject({ disponivel: false, motivo: "ja_enviada" });
    expect(uiDaTool("regularizacao_periodo", r)).toBeNull();
    expect(f.tabelas).not.toContain("campanha_anistias_participante");
    expect(f.rpcs).not.toContain("campanha_anistia_previa");
  });

  it("ausência de linha não bloqueia; erro ou resposta não booleana da prova fecha sem card", async () => {
    const base = { campanha: { ativa: true }, duplas: [dupla(D1, "Ana")], previas: { [D1]: [2] } };
    expect((await regularizacoesDisponiveis(fake(base).supabase)).disponivel).toBe(true);
    for (const existe of ["erro", "nao_booleano"] as const) {
      await expect(regularizacoesDisponiveis(fake({ ...base, existe }).supabase)).rejects.toBeTruthy();
      const r = await executarTool("regularizacao_periodo", {}, fake({ ...base, existe }).supabase, "chat");
      expect(r.ok, existe).toBe(false);
    }
  });

  it("viva nesta campanha também bloqueia (o envio devolveria a mesma, sem efeito); outra edição não", async () => {
    const f = fake({
      campanha: { ativa: true },
      duplas: [dupla(D1, "Ana"), dupla(D2, "Bia")],
      previas: { [D1]: [2], [D2]: [4] },
      anistias: [
        { campanha_id: "c1", dupla_id: D1, participante_id: EU, anulada: false },
        { campanha_id: "c0", dupla_id: D2, participante_id: EU, anulada: true },
      ],
    });
    const r = await regularizacoesDisponiveis(f.supabase);
    expect(r.disponivel).toBe(true);
    expect(r.duplas.map((d) => d.dupla_id)).toEqual([D2]);
    const b = uiDaTool("regularizacao_periodo", r);
    expect(b?.kind === "regularizacao" && b.duplas.map((d) => d.dupla_id)).toEqual([D2]);
  });

  it("campanha ativa fora da janela de envio: sem card", async () => {
    const f = fake({
      campanha: { ativa: true, inicio: "2026-12-01", fim: "2026-12-20" },
      duplas: [dupla(D1, "Ana")],
      previas: { [D1]: [2] },
    });
    const fora = await regularizacoesDisponiveis(f.supabase, { agora: new Date("2026-12-21T12:00:00-03:00") });
    expect(fora).toMatchObject({ disponivel: false, motivo: "campanha_inativa" });
    const dentro = await regularizacoesDisponiveis(f.supabase, { agora: new Date("2026-12-20T23:00:00-03:00") });
    expect(dentro.disponivel).toBe(true);
  });

  it("nunca seleciona texto livre de regularização", async () => {
    const f = fake({ campanha: { ativa: true }, duplas: [dupla(D1, "Ana")], previas: { [D1]: [2] } });
    await regularizacoesDisponiveis(f.supabase);
    await regularizacoesDisponiveis(fake({ campanha: { ativa: true }, role: "coordenacao", duplas: [dupla(D1, "Ana")], previas: { [D1]: [2] } }).supabase, { duplaId: D1 });
    expect(f.selects.join(" ")).not.toMatch(/resumo|combinado|motivo|justificativa|anulada/);
    // a prova é a RPC booleana, nunca leitura de tabela/view de regularização
    expect(f.tabelas.some((t) => t.startsWith("campanha_anistias"))).toBe(false);
  });
});

// ---------- registry / allowlist ----------

describe("tool regularizacao_periodo", () => {
  it("só mentor DPP e coordenação; leitura, sem escrita", () => {
    const t = IA_TOOLS.regularizacao_periodo;
    expect([...t.roles].sort()).toEqual(["coordenacao", "mentor_dpp"]);
    expect((t as { escreve?: boolean }).escreve).toBeUndefined();
    expect(t.schema.safeParse({}).success).toBe(true);
    expect(t.schema.safeParse({ dupla_id: "x" }).success).toBe(false);
  });

  it("papel fora da allowlist nunca roda: erro, e erro nunca vira card", async () => {
    for (const papel of ["supervisor", "mentor_especialista", "mentorado"]) {
      const f = fake({ campanha: { ativa: true }, role: papel, duplas: [dupla(D1, "Ana")], previas: { [D1]: [2] } });
      const r = await executarTool("regularizacao_periodo", {}, f.supabase, "chat");
      expect(r.ok, papel).toBe(false);
      expect(f.rpcs).not.toContain("campanha_anistia_previa");
    }
  });

  it("mentor DPP: o dado da tool vira o card pelo projetor da rota", async () => {
    const f = fake({ campanha: { ativa: true }, duplas: [dupla(D1, "Ana")], previas: { [D1]: [6] } });
    const r = await executarTool("regularizacao_periodo", {}, f.supabase, "chat");
    expect(r.ok).toBe(true);
    const bloco = r.ok ? uiDaTool("regularizacao_periodo", r.dados) : null;
    expect(bloco?.kind).toBe("regularizacao");
  });
});

// ---------- projetor ----------

describe("projetarRegularizacao", () => {
  const item = (id: string, passos: unknown[], extra: Record<string, unknown> = {}) => ({
    dupla_id: id,
    mentorado: "Ana",
    turma: "T1",
    passos,
    ...extra,
  });

  it("zero card sem prova, sem passo ou com bloqueio", () => {
    expect(projetarRegularizacao(null)).toBeNull();
    expect(projetarRegularizacao({ disponivel: false, duplas: [item(D1, [2])] })).toBeNull();
    expect(projetarRegularizacao({ disponivel: true, duplas: [item(D1, [])] })).toBeNull();
    expect(
      projetarRegularizacao({ disponivel: true, bloqueado_por_anulacao: true, duplas: [item(D1, [2])] })
    ).toBeNull();
    expect(
      projetarRegularizacao({ disponivel: true, duplas: [item(D1, [2], { bloqueado_por_anulacao: true })] })
    ).toBeNull();
  });

  it("derruba id fora do segmento da rota e número inválido", () => {
    const b = projetarRegularizacao({
      disponivel: true,
      duplas: [item("../../admin", [2]), item("a/b", [3]), item(D1, [4, 4, 0, -1, 2.5, "7", 3])],
    });
    expect(b?.duplas).toEqual([{ dupla_id: D1, mentorado: "Ana", turma: "T1", passos: [3, 4] }]);
  });

  it("recorta o payload: texto livre nunca passa", () => {
    const b = projetarRegularizacao({
      disponivel: true,
      total_duplas: 1,
      total_passos: 1,
      resumo: "texto livre do mentor",
      duplas: [item(D1, [2], { combinado: "segredo", resumo: "relato", href: "https://evil" })],
    });
    expect(JSON.stringify(b)).not.toMatch(/texto livre|segredo|relato|evil|href/);
  });

  it("até 4 linhas, totais honestos do escopo", () => {
    const ids = [D1, D2, D3, "dupla-exemplo-1", "dupla-exemplo-2"];
    const b = projetarRegularizacao({
      disponivel: true,
      total_duplas: 5,
      total_passos: 9,
      duplas: ids.map((id) => item(id, [2])),
    });
    expect(b?.duplas).toHaveLength(4);
    expect(b).toMatchObject({ total_duplas: 5, total_passos: 9 });
  });
});

// ---------- rotas e copy ----------

describe("rotas e microcopy", () => {
  it("builder tipado: uuid vira deep-link; lixo vira null", () => {
    expect(rotaRegularizacao(D1)).toBe(`/campanha/anistia/${D1}`);
    expect(rotaRegularizacao("dupla-exemplo-1")).toBe("/campanha/anistia/dupla-exemplo-1");
    expect(rotaRegularizacao("../x")).toBeNull();
    expect(rotaRegularizacao("abc")).toBeNull();
    expect(rotaRegularizacao("dupla-exemplo-x")).toBeNull();
    expect(rotaRegularizacao("")).toBeNull();
    expect(rotaCampanha()).toBe("/campanha");
  });

  it("ordinais e plurais da direção v2", () => {
    expect(ordinaisTexto([6])).toBe("6º");
    expect(linhaPassos([6])).toBe("6º encontro");
    expect(linhaPassos([3, 4, 6])).toBe("3º, 4º e 6º encontros");
    expect(contagemLinha([5, 6])).toBe("2 passos · 5º e 6º");
    expect(metaRegularizacao(1, 1)).toBe("1 passo");
    expect(metaRegularizacao(5, 2)).toBe("5 passos em 2 duplas");
  });

  it("copy sem travessão e sem a palavra proibida", () => {
    const tudo = Object.values(COPY_REGULARIZACAO).join(" ");
    expect(tudo).not.toMatch(/[—–]/);
    expect(tudo).not.toMatch(/anistia/i);
  });
});

// ---------- card ----------

const html = (b: UiRegularizacao, jovem?: boolean) =>
  renderToStaticMarkup(createElement(UiCard, { bloco: b, jovem }));
/** texto visível: sem tags nem atributos (o href pode citar o segmento
 *  da rota; o que não pode é o texto) */
const visivel = (h: string) => h.replace(/<[^>]+>/g, " ");

describe("CardRegularizacao", () => {
  const uma: UiRegularizacao = {
    kind: "regularizacao",
    duplas: [{ dupla_id: D1, mentorado: "Ana Beatriz Souza", turma: "T1 · 2026/2027", passos: [6] }],
    total_duplas: 1,
    total_passos: 1,
  };

  it("uma dupla: anatomia §2.3 e um único botão preenchido", () => {
    const h = html(uma);
    const t = visivel(h);
    for (const s of ["Deixa em dia", "Regularizar pendências", "1 passo", "Ana Beatriz Souza · Turma 1", "6º encontro", COPY_REGULARIZACAO.explicacao, "Regularizar agora", "Ver campanha"])
      expect(t, s).toContain(s);
    expect(h).toContain(`href="/campanha/anistia/${D1}"`);
    expect(h).toContain('href="/campanha"');
    expect(h.match(/<a /g)).toHaveLength(2);
    expect(h.match(/bg-primary text-primary-foreground/g)).toHaveLength(1);
    expect(t).not.toMatch(/anistia/i);
    expect(t).not.toMatch(/[—–]/);
  });

  it("várias duplas: lista com CTA outline nomeado por linha", () => {
    const b: UiRegularizacao = {
      kind: "regularizacao",
      duplas: [
        { dupla_id: D2, mentorado: "Bia", turma: null, passos: [5, 6] },
        { dupla_id: D1, mentorado: "Ana", turma: "T2 · 2026/2027", passos: [3] },
      ],
      total_duplas: 3,
      total_passos: 4,
    };
    const h = html(b);
    const t = visivel(h);
    expect(t).toContain("4 passos em 3 duplas");
    expect(t).toContain("2 passos · 5º e 6º");
    expect(t).toContain("Ana · Turma 2");
    expect(t).toContain("Mais 1 dupla na campanha.");
    expect(h).toContain('aria-label="Regularizar pendências de Bia"');
    expect(h).toContain(`href="/campanha/anistia/${D2}"`);
    expect(t).toContain(COPY_REGULARIZACAO.explicacao);
    expect(h).not.toContain("truncate");
    expect(t).not.toContain("Regularizar agora");
    expect(h).not.toMatch(/bg-primary text-primary-foreground/);
  });

  it("jovem nunca recebe o card; id inválido no bloco também derruba", () => {
    expect(html(uma, true)).toBe("");
    expect(
      html({ ...uma, duplas: [{ ...uma.duplas[0], dupla_id: "a/b" }] })
    ).toBe("");
  });
});

describe("prompt", () => {
  it("ensina a tool pro mentor sem expor o link no texto", () => {
    const p = systemPromptIa(["mentor_dpp"]);
    expect(p).toContain("regularizacao_periodo");
    expect(p).toContain("não escreva o link no texto");
  });
});
