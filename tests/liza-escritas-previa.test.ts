// A prévia diz o que vai ser gravado, e a confirmação só roda o que a pessoa
// leu. Banco falso: só a fronteira.

import { afterEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { MSG_DATA_HORA, montarPrevia } from "@/lib/ia/previa";
import { executarTool, IA_TOOLS, type IaToolNome } from "@/lib/ia/tools";
import type { AppRole } from "@/lib/types";

const ID = "11111111-2222-4333-8444-555555555555";
const CID = "99999999-8888-4777-8666-555555555555";
const DATA = "2099-01-12T19:00:00-03:00";
const ANTES = "2099-01-05T19:00:00-03:00";
const LINK = "https://meet.example/atual";

type Linha = Record<string, unknown>;
type Erro = { message: string; code?: string };

function banco({
  tabelas = {},
  rpc = {},
  erros = {},
}: {
  tabelas?: Record<string, Linha[]>;
  rpc?: Record<string, unknown>;
  erros?: Record<string, Erro>;
} = {}) {
  const rpcs: { nome: string; params: Linha }[] = [];
  const escritas: { op: string; tabela: string; payload: Linha }[] = [];
  const filtros: { tabela: string; coluna: string; valor: unknown }[] = [];
  let gravado: string | null = null;
  const supabase = {
    from(tabela: string) {
      let escrita = false;
      const resposta = (data: unknown) =>
        erros[tabela] ? { data: null, error: erros[tabela] } : { data, error: null };
      const linhas = () => tabelas[tabela] ?? [];
      const q: Record<string, unknown> = {
        maybeSingle: async () => resposta(linhas()[0] ?? null),
        single: async () => resposta(linhas()[0] ?? null),
        then: (ok: (v: unknown) => unknown, nao?: (e: unknown) => unknown) =>
          Promise.resolve(resposta(escrita ? [{ id: ID }] : linhas())).then(ok, nao),
        eq: (coluna: string, valor: unknown) => {
          filtros.push({ tabela, coluna, valor });
          return q;
        },
      };
      for (const f of ["select", "neq", "in", "or", "is", "not", "gt", "gte", "lt", "lte", "order", "limit"])
        q[f] = () => q;
      for (const op of ["insert", "update"])
        q[op] = (payload: Linha) => {
          escrita = true;
          escritas.push({ op, tabela, payload });
          return q;
        };
      return q;
    },
    async rpc(nome: string, params: Linha = {}) {
      rpcs.push({ nome, params });
      if (erros[nome]) return { data: null, error: erros[nome] };
      if (nome === "ia_confirmacao_criar") {
        gravado = params.p_resumo as string;
        return { data: CID, error: null };
      }
      if (nome === "ia_confirmacao_consumir") return { data: gravado, error: null };
      return { data: rpc[nome] ?? null, error: null };
    },
  } as unknown as SupabaseClient;
  return { supabase, rpcs, escritas, filtros, tabelas, erros };
}

type Previa = { resumo: string; textos?: { rotulo: string; texto: string }[] };

async function prever(
  b: ReturnType<typeof banco>,
  tool: string,
  args: Linha,
  papel: AppRole
): Promise<Previa> {
  const r = await executarTool(tool, args, b.supabase, "chat", [papel]);
  if (!r.ok) throw new Error(r.erro);
  return (r.dados as { pendente_confirmacao: Previa }).pendente_confirmacao;
}

const confirmar = (
  b: ReturnType<typeof banco>,
  tool: string,
  args: Linha,
  papel: AppRole,
  canal: "chat" | "mcp" = "chat"
) => executarTool(tool, { ...args, confirmacao_id: CID }, b.supabase, canal, [papel]);

const DUPLA = {
  id: ID,
  status: "ativa",
  trilha: "dpp",
  cronograma_id: "c1",
  mentor_id: "m1",
  mentorado_id: "j1",
  mentor: { nome: "Ricardo", nome_social: null },
  mentorado: { nome: "Ana", nome_social: null },
};
const marcado = () => ({
  duplas: [DUPLA],
  ciclo_eventos: [{ numero: 16 }],
  encontros: [{ id: ID, numero: 5, data_hora: ANTES, link: LINK, status: "agendado" }],
});
const AGENDAR = { dupla_id: ID, numero: 5, data_hora: DATA, motivo: "imprevisto" };

afterEach(() => vi.restoreAllMocks());

describe("link da chamada não informado", () => {
  it("mentor: a gravação não mexe no link, e a prévia diz que ele continua", async () => {
    const b = banco({ tabelas: marcado(), rpc: { my_profile_id: "m1", my_role: "mentor_dpp" } });
    const p = await prever(b, "agendar_encontro", AGENDAR, "mentor_dpp");
    expect(p.resumo).toContain(`continua o mesmo (${LINK})`);
    // o banco falso devolve a mesma linha pra checagem de "um por dia"
    b.tabelas.encontros = [{ ...marcado().encontros[0] }];
    expect((await confirmar(b, "agendar_encontro", AGENDAR, "mentor_dpp")).ok).toBe(true);
    expect(b.escritas[0].payload).not.toHaveProperty("link");
  });

  it("mentor: link vazio tira, e a prévia avisa", async () => {
    const b = banco({ tabelas: marcado(), rpc: { my_profile_id: "m1", my_role: "mentor_dpp" } });
    const args = { ...AGENDAR, link: "" };
    expect((await prever(b, "agendar_encontro", args, "mentor_dpp")).resumo).toContain("será retirado");
    await confirmar(b, "agendar_encontro", args, "mentor_dpp");
    expect(b.escritas[0].payload.link).toBeNull();
  });

  it.each([
    ["jovem_agendar_encontro", AGENDAR],
    ["plano_aplicar_passo", { plano_id: ID, numero: 5, data_hora: DATA }],
  ])("%s: manda o link atual pra RPC", async (tool, args) => {
    const b = banco({ tabelas: { ...marcado(), dupla_planos: [{ dupla_id: ID }] } });
    // o passo do plano recusa choque com outro encontro da dupla
    await prever(b, tool, args, "mentorado");
    expect((await confirmar(b, tool, args, "mentorado")).ok).toBe(true);
    const rpc = tool === "jovem_agendar_encontro" ? "agendar_encontro_mentorado" : tool;
    expect(b.rpcs.find((r) => r.nome === rpc)?.params.p_link).toBe(LINK);
  });
});

describe("passo do plano pelo jovem, que não lê dupla_planos", () => {
  it("acha a dupla pela visão dele e mantém o link", async () => {
    const b = banco({
      tabelas: { ...marcado(), jovem_duplas: [{ id: ID }] },
      rpc: { jovem_plano: { id: ID } },
    });
    const args = { plano_id: ID, numero: 5, data_hora: DATA };
    const p = await prever(b, "plano_aplicar_passo", args, "mentorado");
    expect(p.resumo).toContain(`continua o mesmo (${LINK})`);
    expect((await confirmar(b, "plano_aplicar_passo", args, "mentorado")).ok).toBe(true);
    expect(b.rpcs.find((r) => r.nome === "plano_aplicar_passo")?.params.p_link).toBe(LINK);
  });
});

describe("data e hora com fuso", () => {
  const CAMPOS: [IaToolNome, string][] = [
    ["agendar_encontro", "data_hora"],
    ["jovem_agendar_encontro", "data_hora"],
    ["jovem_registrar_retroativo", "data_hora"],
    ["plano_aplicar_passo", "data_hora"],
    ["jovem_pedir_especialista", "slot"],
    ["aceitar_solicitacao", "slot"],
    ["contra_propor_solicitacao", "slot"],
  ];
  it.each(CAMPOS)("%s.%s", (tool, campo) => {
    const forma = (IA_TOOLS[tool].schema as unknown as {
      shape: Record<string, { safeParse: (v: unknown) => { success: boolean; error?: { issues: { message: string }[] } } }>;
    }).shape[campo];
    for (const ruim of ["2099-01-12T19:00:00", "amanhã às 19h", "2099-02-30T19:00:00-03:00"]) {
      const r = forma.safeParse(ruim);
      expect(r.success, ruim).toBe(false);
      expect(r.error?.issues[0].message).toBe(MSG_DATA_HORA);
    }
    for (const boa of [DATA, "2099-01-12T19:00-03:00", "2099-01-12T22:00:00Z"]) {
      expect(forma.safeParse(boa).success, boa).toBe(true);
    }
  });
});

describe("o que a prévia mostra", () => {
  it("remarcação: de qual data para qual, motivo e conflito, sem bloquear", async () => {
    const b = banco({
      tabelas: marcado(),
      rpc: { conflito_encontro: [{ numero: 2, data_hora: DATA, trilha: "especialista" }] },
    });
    const p = await prever(b, "agendar_encontro", AGENDAR, "mentor_dpp");
    expect(p.resumo).toContain("Remarcar o 5º encontro de Ana e Ricardo, de 05/01 às 19:00 para 12/01 às 19:00.");
    expect(p.resumo).toContain("Atenção: já há outro encontro");
    expect(p.textos).toEqual([{ rotulo: "Motivo da remarcação", texto: expect.any(String) }]);
  });

  it("texto longo vai inteiro, fora do resumo", async () => {
    const mensagem = "m".repeat(4000);
    const p = await prever(
      banco(),
      "abrir_chamado",
      { categoria: "agenda", assunto: "Horário", mensagem },
      "mentorado"
    );
    expect(p.textos).toContainEqual({ rotulo: "Mensagem", texto: mensagem });
    expect(p.resumo.length).toBeLessThan(2000);
  });

  it("aceite: a primeira sessão, mesmo quando o horário vem do pedido", async () => {
    const b = banco({
      tabelas: { solicitacoes_mural: [{ mentorado_nome: "Caio", slot_proposto: DATA }] },
    });
    const p = await prever(b, "aceitar_solicitacao", { solicitacao_id: ID }, "mentor_especialista");
    expect(p.resumo).toContain("Primeira sessão: 12/01 às 19:00.");
  });

  it("pedido de especialista: quem, quando, o que e por quê", async () => {
    const b = banco({ tabelas: { jovem_especialistas: [{ nome: "Sara", nome_social: null }] } });
    const p = await prever(
      b,
      "jovem_pedir_especialista",
      { especialista_id: ID, slot: DATA, demanda: "currículo", motivo: "primeiro emprego" },
      "mentorado"
    );
    expect(p.resumo).toContain("Especialista: Sara.");
    expect(p.resumo).toContain("12/01 às 19:00");
    expect(p.textos?.map((t) => t.texto)).toEqual(["currículo", "primeiro emprego"]);
  });

  it("resumo acima do teto do banco não é cortado em silêncio", () => {
    const enorme = "r".repeat(2500);
    const p = montarPrevia(enorme);
    expect([...p.resumo].length).toBeLessThanOrEqual(2000);
    expect(p.resumo).toContain("prévia completa abaixo");
    expect(p.textos[0].texto).toBe(enorme);
  });
});

describe("prévia conferida na confirmação", () => {
  it("o que mudou não roda e volta com a prévia nova", async () => {
    const b = banco({ tabelas: marcado() });
    const args = { encontro_id: ID };
    await prever(b, "desmarcar_encontro", args, "mentor_dpp");
    b.tabelas.encontros = [{ id: ID, numero: 5, data_hora: DATA, status: "agendado" }];
    b.tabelas.encontros[0].dupla = DUPLA;
    const r = await confirmar(b, "desmarcar_encontro", args, "mentor_dpp");
    expect(r).toMatchObject({
      ok: false,
      erro: "Isso mudou desde que você pediu. Confira de novo.",
      previa: { confirmacao_id: CID, resumo: expect.stringContaining("12/01") },
    });
    expect(b.rpcs.map((x) => x.nome)).not.toContain("desmarcar_encontro");
  });

  it("leitura do encontro fora do ar na prévia e no sim: não vira escrita", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const b = banco({ erros: { encontros: { message: "fora do ar" } } });
    const r = await executarTool("desmarcar_encontro", { encontro_id: ID }, b.supabase, "chat", ["mentor_dpp"]);
    expect(r.ok).toBe(false);
    expect((await confirmar(b, "desmarcar_encontro", { encontro_id: ID }, "mentor_dpp")).ok).toBe(false);
    expect(b.rpcs.map((x) => x.nome)).not.toContain("desmarcar_encontro");
  });

  it("sem conseguir conferir, nada é gravado", async () => {
    const b = banco({ tabelas: marcado() });
    await prever(b, "agendar_encontro", AGENDAR, "mentor_dpp");
    b.erros.encontros = { message: "fora do ar" };
    const r = await confirmar(b, "agendar_encontro", AGENDAR, "mentor_dpp");
    expect(r.ok).toBe(false);
    expect(b.escritas).toEqual([]);
  });
});

describe("erro da RPC", () => {
  it.each([
    [{ code: "P0001", message: "Essa demanda não está mais aberta" }, "Essa demanda não está mais aberta"],
    [{ code: "22007", message: 'invalid input syntax for type timestamp: "x"' }, "Não foi possível concluir. Tente de novo."],
  ])("%o", async (erro, esperado) => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const b = banco({ erros: { assumir_chamado: erro } });
    await prever(b, "assumir_chamado", { chamado_id: ID }, "coordenacao");
    expect(await confirmar(b, "assumir_chamado", { chamado_id: ID }, "coordenacao")).toEqual({
      ok: false,
      erro: esperado,
    });
  });
});

describe("link de instrumento", () => {
  it.each([
    ["mcp", false],
    ["chat", true],
  ] as const)("canal %s: contato só quando há card", async (canal, temContato) => {
    const b = banco({
      tabelas: {
        duplas: [{ ...DUPLA, mentorado: { nome: "Ana", nome_social: null, whatsapp: "11999990000" } }],
      },
      rpc: { emitir_link_instrumento: { token: "tok" } },
    });
    const args = { dupla_id: ID, sistema: "visao" };
    await prever(b, "emitir_link_instrumento", args, "mentor_dpp");
    const r = await confirmar(b, "emitir_link_instrumento", args, "mentor_dpp", canal);
    if (!r.ok) throw new Error(r.erro);
    expect(r.dados).toMatchObject({ url: "/f/tok" });
    expect(JSON.stringify(r.dados).includes("11999990000")).toBe(temContato);
    expect("jovem" in (r.dados as object)).toBe(temContato);
  });
});

describe("horários em comum", () => {
  it("lê só a agenda do mentor da dupla consultada", async () => {
    const b = banco({ tabelas: { duplas: [DUPLA] } });
    const r = await executarTool("horarios_em_comum", { dupla_id: ID }, b.supabase, "chat", ["mentor_dpp"]);
    expect(r.ok).toBe(true);
    expect(b.filtros).toContainEqual({ tabela: "encontros", coluna: "dupla.mentor_id", valor: "m1" });
  });
});
