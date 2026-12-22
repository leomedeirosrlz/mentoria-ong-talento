import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const h = vi.hoisted(() => ({
  contexto: vi.fn(),
  montarUniverso: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/retrospectiva-fila-contexto", () => ({
  contextoFila: h.contexto,
}));
vi.mock("@/lib/jobs-retrospectiva", () => ({
  ERRO_PERSISTIR_RECUSADO:
    "persistir recusado: exige confirm=1 e RETROSPECTIVA_LOTE_PERSISTIR=1 no deploy",
  executarChunkRetrospectiva: vi.fn(),
  DEPS_REAIS_LOTE: {
    montarUniverso: h.montarUniverso,
    carregarCargaPessoa: async () => null,
    carregarNotasPessoa: async () => null,
  },
}));
vi.mock("@/lib/retrospectiva-geracoes", () => ({
  registrarGeracaoBatch:
    () => async () => ({ id: "ger-1" }),
}));

import { POST } from "@/app/api/retrospectivas/regenerar-stream/route";

function reqFake(corpo: unknown = {}) {
  return {
    json: async () => corpo,
    signal: new AbortController().signal,
  } as unknown as Request;
}

const UNIVERSO_FAKE = [
  { pessoaId: "pessoa-secreta-1", papel: "jovem" as const },
  { pessoaId: "pessoa-secreta-2", papel: "mentor" as const },
];

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "chave-de-teste-do-cursor");
  vi.stubEnv("RETROSPECTIVA_LOTE_PERSISTIR", "1");
  h.contexto.mockResolvedValue({
    supabase: {},
    me: { id: "ator-teste", role: "coordenacao", ativo: true },
  });
  h.montarUniverso.mockResolvedValue(UNIVERSO_FAKE);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("POST /api/retrospectivas/regenerar-stream", () => {
  it("sem sessão: 401 JSON e nada processa", async () => {
    h.contexto.mockResolvedValue({
      error: "Sessão expirada. Entre de novo.",
      status: 401,
    });
    const res = await POST(reqFake());
    expect(res.status).toBe(401);
    expect(await res.json()).toMatchObject({
      error: "Sessão expirada. Entre de novo.",
    });
    expect(h.montarUniverso).not.toHaveBeenCalled();
  });

  it("gate de persistência fechado: 403 JSON e nada processa", async () => {
    vi.stubEnv("RETROSPECTIVA_LOTE_PERSISTIR", "");
    const res = await POST(reqFake());
    expect(res.status).toBe(403);
    expect(JSON.stringify(await res.json())).toContain("persistir recusado");
    expect(h.montarUniverso).not.toHaveBeenCalled();
  });

  it("cursor inválido: 400 JSON e nada processa", async () => {
    const res = await POST(reqFake({ cursorToken: "token-adulterado" }));
    expect(res.status).toBe(400);
    expect(h.montarUniverso).not.toHaveBeenCalled();
  });

  it("abre stream SSE, emite progresso/concluído sem id cru de leitor", async () => {
    const res = await POST(reqFake());
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/event-stream");

    const texto = await res.text();
    expect(texto).toContain("data: ");
    expect(texto).toContain('"tipo":"progresso"');
    expect(texto).toContain('"tipo":"concluido"');
    expect(texto).toContain('"processados":2');
    expect(h.montarUniverso).toHaveBeenCalledTimes(1);
    // nenhum id de pessoa aparece cru no corpo do stream
    expect(texto).not.toContain("pessoa-secreta-1");
    expect(texto).not.toContain("pessoa-secreta-2");
  });
});
