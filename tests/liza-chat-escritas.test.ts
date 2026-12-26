// O que a Liza oferece no chat e como uma escrita passa por ele: o payload
// sai pelo chamarModelo de verdade (fetch simulado), e cada escrita roda
// pelo executarTool com um banco vazio.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { chamarModelo } from "@/lib/ia/provider";
import {
  ESCRITAS_CHAT,
  executarTool,
  IA_TOOL_CATALOGO,
  IA_TOOLS,
  type IaToolNome,
} from "@/lib/ia/tools";
import { STATUS_TOOL } from "@/lib/ia/ui";
import type { AppRole } from "@/lib/types";

const UUID = "11111111-2222-4333-8444-555555555555";
const DATA = "2030-11-10T19:00:00-03:00";

const PAPEIS: AppRole[] = [
  "coordenacao",
  "supervisor",
  "mentor_dpp",
  "mentor_especialista",
  "mentorado",
];

const FORA_DO_CHAT = [
  "plano_propor",
  "plano_responder",
  "plano_aplicar_passo",
  "declarar_recesso",
  "guia_ajustar",
  "guia_limpar",
  "intervencao_sugerir",
];

const escreve = (nome: string) =>
  (IA_TOOLS[nome as IaToolNome] as { escreve?: boolean }).escreve === true;

/** Args mínimos de cada escrita do chat: escrita nova na lista sem entrada
 *  aqui derruba o teste. */
const ARGS: Record<string, Record<string, unknown>> = {
  registrar_interacao: { dupla_id: UUID, tipo: "contato" },
  marcar_situacao_mentorado: { mentorado_id: UUID, situacao: "concluido" },
  emitir_link_instrumento: { dupla_id: UUID, sistema: "visao" },
  agendar_encontro: { dupla_id: UUID, numero: 6, data_hora: DATA },
  editar_campo_pessoa: { pessoa_id: UUID, campo: "whatsapp", valor: "11987654321" },
  marcar_nao_aconteceu: { encontro_id: UUID },
  salvar_link_encontro: { encontro_id: UUID, link: "" },
  criar_combinado: { dupla_id: UUID, numero: 5, descricao: "Refazer o currículo", responsavel: "mentorado" },
  marcar_combinado: { combinado_id: UUID, feito: true },
  abrir_chamado: { categoria: "agenda", assunto: "Remarcar", mensagem: "Preciso trocar o horário." },
  comentar_chamado: { chamado_id: UUID, texto: "Atualização" },
  acrescentar_info_chamado: { chamado_id: UUID, texto: "Detalhe" },
  pedir_reabertura_chamado: { chamado_id: UUID },
  assumir_chamado: { chamado_id: UUID },
  atribuir_chamado: { chamado_id: UUID, para: UUID },
  devolver_chamado_fila: { chamado_id: UUID },
  resolver_chamado: { chamado_id: UUID, resumo: "Resolvido" },
  reabrir_chamado: { chamado_id: UUID },
  publicar_atualizacao_chamado: { chamado_id: UUID, texto: "Atualização" },
  desmarcar_encontro: { encontro_id: UUID },
  disponibilidade_semana: { celulas: [{ dia: "seg", periodo: "noite" }] },
  jovem_marcar_combinado: { combinado_id: UUID, feito: true },
  jovem_agendar_encontro: { dupla_id: UUID, numero: 8, data_hora: DATA },
  jovem_marcar_aconteceu: { encontro_id: UUID },
  jovem_marcar_nao_aconteceu: { encontro_id: UUID },
  jovem_registrar_retroativo: { dupla_id: UUID, numero: 6, data_hora: "2026-11-10T19:00:00-03:00" },
  jovem_desfazer_retroativo: { encontro_id: UUID },
  jovem_pedir_especialista: {},
  confirmar_sugestao_especialista: { solicitacao_id: UUID },
  aceitar_solicitacao: { solicitacao_id: UUID },
  contra_propor_solicitacao: { solicitacao_id: UUID, slot: DATA },
  recusar_solicitacao: { solicitacao_id: UUID, justificativa: "Sem agenda" },
};

function fake() {
  const rpcs: { nome: string; params: Record<string, unknown> }[] = [];
  const escritas: string[] = [];
  const from = (tabela: string) => {
    const b: Record<string, unknown> = {
      maybeSingle: () => Promise.resolve({ data: null, error: null }),
      single: () => Promise.resolve({ data: null, error: null }),
      then: (res: (v: unknown) => unknown, rej?: (e: unknown) => unknown) =>
        Promise.resolve({ data: [], error: null }).then(res, rej),
    };
    for (const m of ["select", "eq", "neq", "in", "or", "is", "not", "gt", "gte", "lt", "lte", "order", "limit"])
      b[m] = () => b;
    for (const m of ["insert", "update", "upsert", "delete"])
      b[m] = () => {
        escritas.push(`${m} ${tabela}`);
        return b;
      };
    return b;
  };
  const supabase = {
    from,
    rpc: (nome: string, params: Record<string, unknown>) => {
      rpcs.push({ nome, params });
      const data =
        nome === "ia_confirmacao_criar"
          ? "99999999-8888-4777-8666-555555555555"
          : nome === "ia_confirmacao_consumir"
            ? false
            : null;
      return Promise.resolve({ data, error: null });
    },
  } as unknown as SupabaseClient;
  return { supabase, rpcs, escritas };
}

type ToolPayload = { function: { name: string; description: string } };

async function payload(papel: AppRole): Promise<ToolPayload["function"][]> {
  let corpo: { tools?: ToolPayload[] } = {};
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_u: unknown, init?: { body?: string }) => {
      corpo = JSON.parse(init?.body ?? "{}");
      return new Response(
        JSON.stringify({
          choices: [{ message: { role: "assistant", content: "oi" }, finish_reason: "stop" }],
        }),
        { status: 200 }
      );
    })
  );
  const r = await chamarModelo([{ role: "user", content: "oi" }], undefined, {
    papeis: [papel],
  });
  expect(r.ok).toBe(true);
  return (corpo.tools ?? []).map((t) => t.function);
}

beforeEach(() => {
  vi.stubEnv("IA_API_BASE", "https://provider.test/v1");
  vi.stubEnv("IA_API_KEY", "k");
  vi.stubEnv("IA_MODEL", "m");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("payload de ferramentas do chat", () => {
  it.each(PAPEIS)("%s: recebe as escritas do chat do seu papel, sem o protocolo do MCP", async (papel) => {
    const tools = await payload(papel);
    const esperadas = IA_TOOL_CATALOGO.filter(
      (t) => ESCRITAS_CHAT.has(t.nome) && (t.roles as readonly AppRole[]).includes(papel)
    ).map((t) => t.nome);
    const nomes = tools.map((t) => t.name);
    expect(nomes.filter(escreve).sort()).toEqual([...esperadas].sort());
    expect(esperadas.length).toBeGreaterThan(0);
    for (const t of tools.filter((x) => escreve(x.name))) {
      expect(t.description, t.name).not.toMatch(
        /2 PASSOS|confirmacao_id|pendente_confirmacao|MESMOS argumentos|chame de novo/i
      );
      expect(t.description, t.name).toContain("card pra pessoa confirmar");
    }
    for (const fora of FORA_DO_CHAT) expect(nomes).not.toContain(fora);
  });

  it("jovem não recebe nem consegue chamar horários e síntese", async () => {
    const nomes = (await payload("mentorado")).map((t) => t.name);
    for (const nome of ["horarios_em_comum", "sintese_encontros"]) {
      expect(nomes).not.toContain(nome);
      const r = await executarTool(nome, { dupla_id: UUID }, fake().supabase, "chat", ["mentorado"]);
      expect(r).toEqual({ ok: false, erro: expect.stringContaining("papel") });
    }
    expect((await payload("mentor_dpp")).map((t) => t.name)).toEqual(
      expect.arrayContaining(["horarios_em_comum", "sintese_encontros"])
    );
  });

  it("toda ferramenta do catálogo tem frase de status", () => {
    expect(IA_TOOL_CATALOGO.filter((t) => !STATUS_TOOL[t.nome]).map((t) => t.nome)).toEqual([]);
  });
});

describe("escritas do chat", () => {
  const nomes = [...ESCRITAS_CHAT] as IaToolNome[];

  it.each(nomes)("%s: prévia com resumo próprio e nada roda sem confirmação", async (nome) => {
    const tool = IA_TOOLS[nome];
    expect(ARGS[nome], "falta ARGS").toBeDefined();
    const run = vi.spyOn(tool as unknown as { run: () => Promise<unknown> }, "run");
    const papel = tool.roles[0] as AppRole;
    const { supabase, rpcs, escritas } = fake();

    const previa = await executarTool(nome, ARGS[nome], supabase, "chat", [papel]);
    if (!previa.ok) throw new Error(previa.erro);
    const { pendente_confirmacao } = previa.dados as {
      pendente_confirmacao: { resumo: string };
    };
    const generico = tool.descricao.split(/[.;]/)[0].slice(0, 300);
    expect(pendente_confirmacao.resumo).toBeTruthy();
    expect(pendente_confirmacao.resumo).not.toBe(generico);
    expect(pendente_confirmacao.resumo).not.toContain(UUID);

    const falsa = await executarTool(
      nome,
      { ...ARGS[nome], confirmacao_id: UUID },
      supabase,
      "chat",
      [papel]
    );
    expect(falsa.ok).toBe(false);
    expect(run).not.toHaveBeenCalled();
    expect(escritas).toEqual([]);
    expect(
      rpcs.map((r) => r.nome).filter((n) => !["ia_confirmacao_criar", "ia_confirmacao_consumir", "registrar_ia_evento", "conflito_encontro"].includes(n))
    ).toEqual([]);
  });

  it("toda escrita fora da lista do chat é uma exclusão decidida", () => {
    for (const t of IA_TOOL_CATALOGO.filter((x) => escreve(x.nome) && !ESCRITAS_CHAT.has(x.nome))) {
      expect(FORA_DO_CHAT, `${t.nome} ficou fora do chat sem decisão`).toContain(t.nome);
    }
  });
});
