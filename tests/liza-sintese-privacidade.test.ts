// Síntese dos encontros: texto que alguém escreveu não entra na resposta.
// Cada campo livre leva uma marca; ela não pode aparecer no retorno da
// ferramenta, nem no cartão. O fake devolve a linha inteira, ignorando o
// select, então o que passa aqui passou pela projeção; o que a consulta
// pede ao banco é conferido à parte.

import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  executarTool,
  limparDedupTools,
  projetarFicha,
  projetarSintese,
} from "@/lib/ia/tools";
import type { DuplaIa, RegistroIa } from "@/lib/ia/queries";
import { uiDaTool } from "@/lib/ia/ui";
import { ATIVIDADES_ENCONTRO } from "@/lib/ciclo";

const MARCA = "MARCA-TEXTO-LIVRE";
const UUID = "11111111-2222-4333-8444-555555555555";

const LIVRES = {
  tema: MARCA,
  ferramenta: MARCA,
  reflexao: MARCA,
  reflexoes: MARCA,
  observacao: MARCA,
  observacoes: MARCA,
  resumo: MARCA,
  notas: MARCA,
  motivo: MARCA,
  dificuldade_detalhe: MARCA,
  proximo_passo_detalhe: MARCA,
};

const registro = {
  ...LIVRES,
  // uma da lista e uma fora dela
  atividades: [ATIVIDADES_ENCONTRO[0], MARCA],
  avaliacao: "boa",
  dificuldade: "participacao",
  precisa_apoio: true,
  proximo_passo: "continuar",
  cobertura: null,
  created_at: "2026-11-02T12:00:00Z",
  encontro: {
    ...LIVRES,
    numero: 1,
    data_hora: "2026-11-01T22:00:00Z",
    realizado_em: "2026-11-01T22:00:00Z",
  },
};

const combinado = {
  ...LIVRES,
  id: "c1",
  descricao: MARCA,
  responsavel: "mentorado",
  status: "pendente",
  prazo: "2020-01-01",
  numero: 1,
};

const dupla = {
  ...LIVRES,
  id: UUID,
  turma: "T1",
  trilha: "dpp",
  status: "ativa",
  desfecho: null,
  cronograma_id: null,
  iniciada_em: "2026-10-01",
  demanda: MARCA,
  mentor: { nome: "Ana", nome_social: null },
  mentorado: { nome: "Bia", nome_social: null },
  supervisor: null,
  encontros: [
    {
      ...LIVRES,
      id: "e1",
      numero: 1,
      status: "realizado",
      data_hora: "2026-11-01T22:00:00Z",
      realizado_em: "2026-11-01T22:00:00Z",
      sessao_id: null,
      registro,
      avaliacao_jovem: null,
    },
  ],
  encaminhamentos: [combinado],
  recessos: [],
  planos: [],
} as unknown as DuplaIa;

function fake() {
  const selects: { tabela: string; sel: string }[] = [];
  const linhas: Record<string, unknown[]> = {
    duplas: [dupla],
    registros: [registro],
    encaminhamentos: [combinado],
    ciclo_eventos: [],
  };
  const from = (tabela: string) => {
    const data = () => linhas[tabela] ?? [];
    const b: Record<string, unknown> = {
      select: (sel: string) => {
        selects.push({ tabela, sel });
        return b;
      },
      maybeSingle: () =>
        Promise.resolve({ data: data()[0] ?? null, error: null }),
      then: (res: (v: unknown) => unknown, rej?: (e: unknown) => unknown) =>
        Promise.resolve({ data: data(), error: null }).then(res, rej),
    };
    for (const m of ["eq", "in", "order", "limit"]) b[m] = () => b;
    return b;
  };
  const supabase = {
    from,
    rpc: () => Promise.resolve({ data: null, error: null }),
  } as unknown as SupabaseClient;
  return { supabase, selects };
}

const rodar = async (nome: string) => {
  const { supabase, selects } = fake();
  const r = await executarTool(
    nome,
    { dupla_id: UUID },
    supabase,
    "chat",
    ["mentor_dpp"],
    undefined,
    undefined,
    { coletarEvento: vi.fn() }
  );
  if (!r.ok) throw new Error(r.erro);
  return { dados: r.dados, selects };
};

beforeEach(() => limparDedupTools());

describe("síntese dos encontros sem texto livre", () => {
  it("projetarSintese e o cartão não levam a marca", () => {
    const dados = projetarSintese(
      projetarFicha(dupla, []),
      [registro as unknown as RegistroIa],
      [combinado as unknown as { status: "pendente"; prazo: string }],
      "2026-12-26"
    );
    expect(JSON.stringify(dados)).not.toContain(MARCA);
    // a fixture de fato atravessou a projeção
    expect(dados.linha_do_tempo[0].atividades).toEqual([ATIVIDADES_ENCONTRO[0]]);
    expect(dados.combinados).toEqual({ feitos: 0, pendentes: 1, vencidos: 1 });
    const card = uiDaTool("sintese_encontros", dados);
    expect(card?.kind).toBe("sintese");
    expect(JSON.stringify(card)).not.toContain(MARCA);
  });

  it("a ferramenta de ponta a ponta não devolve a marca", async () => {
    const { dados } = await rodar("sintese_encontros");
    expect(JSON.stringify(dados)).not.toContain(MARCA);
    expect(
      (dados as { linha_do_tempo: unknown[] }).linha_do_tempo
    ).toHaveLength(1);
    expect(
      JSON.stringify(uiDaTool("sintese_encontros", dados))
    ).not.toContain(MARCA);
  });

  it("registros_da_dupla também só devolve atividade da lista", async () => {
    const { dados } = await rodar("registros_da_dupla");
    expect(JSON.stringify(dados)).not.toContain(MARCA);
    expect(JSON.stringify(dados)).toContain(ATIVIDADES_ENCONTRO[0]);
  });

  it("a consulta de registros e a de combinados não pedem texto livre", async () => {
    const { selects } = await rodar("sintese_encontros");
    const de = (tabela: string) =>
      selects.filter((s) => s.tabela === tabela).map((s) => s.sel);
    const livre = /tema|ferramenta|reflex|observ|detalhe|resumo|notas|motivo|descricao|\*/;
    expect(de("registros")).toHaveLength(1);
    expect(de("registros")[0]).not.toMatch(livre);
    expect(de("encaminhamentos")).toEqual(["status, prazo"]);
  });
});
