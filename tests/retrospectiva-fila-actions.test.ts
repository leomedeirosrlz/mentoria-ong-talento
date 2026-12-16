import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  me: vi.fn(),
  executarDisparoFila: vi.fn(),
  rpc: vi.fn(),
  avisar: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/sessao-action", () => ({ me: mocks.me }));
vi.mock("@/lib/demo/mode", () => ({ demoAtivo: vi.fn(async () => false) }));
vi.mock("@/lib/retrospectiva-geracoes", () => ({
  MOTIVO_REGENERACAO:
    "Regeneração solicitada na revisão — a próxima montagem refaz esta edição.",
  omitirConectorNaMontagem: vi.fn(() => null),
  registrarGeracaoBatch: vi.fn(() => async () => ({ id: "ger-1" })),
}));
vi.mock("@/lib/retrospectiva-aviso-email", () => ({
  avisarRetrospectivaPublicada: mocks.avisar,
}));
vi.mock("@/lib/jobs-retrospectiva", () => ({
  DEPS_REAIS_LOTE: {
    montarUniverso: vi.fn(),
    carregarCargaPessoa: vi.fn(),
  },
}));
vi.mock("@/lib/retrospectiva-lote-fila", () => ({
  ERRO_SOMENTE_COORDENACAO:
    "Somente a coordenação pode acessar a fila de retrospectivas.",
  ERRO_CURSOR_INVALIDO: "Cursor do lote inválido ou expirado — recomece o lote.",
  codificarCursor: (c: string) => `token-${c}`,
  lerCursor: (t?: string | null) =>
    t == null || t === ""
      ? { ok: true, cursor: null }
      : t.startsWith("token-")
        ? { ok: true, cursor: t.slice("token-".length) }
        : { ok: false },
  executarDisparoFila: mocks.executarDisparoFila,
}));

import { registrarGeracaoBatch } from "@/lib/retrospectiva-geracoes";
import {
  aprovarRetrospectiva,
  publicarRetrospectiva,
  regenerarRetrospectiva,
  rejeitarRetrospectiva,
  rodarChunkLoteRetrospectiva,
} from "@/lib/actions-retrospectiva-fila";

const ID = "123e4567-e89b-42d3-a456-426614174000";

function sessaoComo(eu: unknown) {
  mocks.me.mockResolvedValue({ supabase: { rpc: mocks.rpc }, me: eu });
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.rpc.mockResolvedValue({ error: null });
  mocks.avisar.mockResolvedValue({ status: "enviado" });
  mocks.executarDisparoFila.mockResolvedValue({
    ok: true,
    resultado: {
      ok: true,
      modo: "dry-run",
      contadores: {
        elegiveis: 3,
        processados: 1,
        comCarga: 1,
        semCarga: 0,
        falhasMint: 0,
        falhasCarga: 0,
        rascunhosOk: 1,
        versaoCriada: 0,
        semAlteracao: 0,
        falhasEscrita: 0,
      },
      proximoCursor: "p2-jovem",
    },
  });
});

describe("guarda da fila nas server actions", () => {
  it("mentor é barrado nas actions existentes e na nova, sem tocar o banco", async () => {
    sessaoComo({ id: "mentor-1", role: "mentor_dpp", ativo: true });

    const aprovacao = await aprovarRetrospectiva(ID);
    expect(aprovacao).toEqual({
      error: "Somente a coordenação pode acessar a fila de retrospectivas.",
    });

    const disparo = await rodarChunkLoteRetrospectiva({ modo: "dry-run" });
    expect(disparo).toEqual({
      error: "Somente a coordenação pode acessar a fila de retrospectivas.",
    });

    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(mocks.executarDisparoFila).not.toHaveBeenCalled();
  });

  it("jovem e coordenação inativa também são barrados", async () => {
    sessaoComo({ id: "jovem-1", role: "mentorado", ativo: true });
    expect(await aprovarRetrospectiva(ID)).toMatchObject({ error: expect.stringContaining("coordenação") });

    sessaoComo({ id: "coord-off", role: "coordenacao", ativo: false });
    expect(await aprovarRetrospectiva(ID)).toMatchObject({ error: expect.stringContaining("coordenação") });
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("sem sessão: erro de sessão expirada, nada executa", async () => {
    sessaoComo(null);
    const r = await rodarChunkLoteRetrospectiva({ modo: "dry-run" });
    expect(r).toEqual({ error: "Sessão expirada. Entre de novo." });
    expect(mocks.executarDisparoFila).not.toHaveBeenCalled();
  });

  it("coordenação ativa aprova pela RPC e dispara o chunk com o ator", async () => {
    sessaoComo({ id: "coord-1", role: "coordenacao", ativo: true });

    await expect(aprovarRetrospectiva(ID)).resolves.toEqual({ ok: true });
    expect(mocks.rpc).toHaveBeenCalledWith("retrospectiva_geracao_transicao", {
      p_id: ID,
      p_acao: "aprovar",
    });

    const disparo = await rodarChunkLoteRetrospectiva({
      modo: "dry-run",
      cursorToken: null,
    });
    expect(disparo.ok).toBe(true);
    if (!disparo.ok) throw new Error("esperado ok");
    // o cursor volta opaco: o id cru do próximo leitor não está no payload
    expect(disparo.resultado.cursorToken).toBe("token-p2-jovem");
    expect(JSON.stringify(disparo.resultado.contadores)).not.toContain("p2-jovem");
    expect(mocks.executarDisparoFila).toHaveBeenCalledWith(
      expect.objectContaining({ modo: "dry-run", confirmado: false, cursor: null }),
      expect.objectContaining({ id: "coord-1" }),
      expect.anything(),
    );
  });

  it("cursor token inválido é recusado antes da sessão", async () => {
    sessaoComo({ id: "coord-1", role: "coordenacao", ativo: true });
    const r = await rodarChunkLoteRetrospectiva({
      modo: "dry-run",
      cursorToken: "adulterado",
    });
    expect(r).toEqual({
      error: "Cursor do lote inválido ou expirado — recomece o lote.",
    });
    expect(mocks.executarDisparoFila).not.toHaveBeenCalled();
  });
});

describe("e-mail de retrospectiva pronta na publicação", () => {
  it("publicar aceito pelo banco avisa a pessoa, depois da RPC", async () => {
    sessaoComo({ id: "coord-1", role: "coordenacao", ativo: true });
    await expect(publicarRetrospectiva(ID)).resolves.toEqual({ ok: true });
    expect(mocks.rpc).toHaveBeenCalledWith("retrospectiva_geracao_transicao", {
      p_id: ID,
      p_acao: "publicar",
    });
    expect(mocks.avisar).toHaveBeenCalledTimes(1);
    expect(mocks.avisar).toHaveBeenCalledWith(expect.objectContaining({ rpc: mocks.rpc }), ID);
    expect(mocks.rpc.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.avisar.mock.invocationCallOrder[0],
    );
  });

  it("publicação recusada pelo banco não manda e-mail", async () => {
    sessaoComo({ id: "coord-1", role: "coordenacao", ativo: true });
    mocks.rpc.mockResolvedValue({
      error: { code: "P0001", message: "Só se publica uma edição revisada." },
    });
    await expect(publicarRetrospectiva(ID)).resolves.toEqual({
      error: "Só se publica uma edição revisada.",
    });
    expect(mocks.avisar).not.toHaveBeenCalled();
  });

  it("falha do e-mail não desfaz a publicação", async () => {
    sessaoComo({ id: "coord-1", role: "coordenacao", ativo: true });
    mocks.avisar.mockResolvedValue({ status: "falhou", motivo: "E-mail não configurado no servidor." });
    const erro = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(publicarRetrospectiva(ID)).resolves.toEqual({ ok: true });
    erro.mockRestore();
  });

  it("aprovar e rejeitar nunca mandam e-mail; demo e outro papel nem chegam à RPC", async () => {
    sessaoComo({ id: "coord-1", role: "coordenacao", ativo: true });
    await aprovarRetrospectiva(ID);
    await rejeitarRetrospectiva(ID, "motivo válido");
    expect(mocks.avisar).not.toHaveBeenCalled();

    sessaoComo({ id: "mentor-1", role: "mentor_dpp", ativo: true });
    await publicarRetrospectiva(ID);
    expect(mocks.avisar).not.toHaveBeenCalled();
  });

  it("regenerar todas força a versão nova só ao persistir", async () => {
    sessaoComo({ id: "coord-1", role: "coordenacao", ativo: true });

    await rodarChunkLoteRetrospectiva({
      modo: "persistir",
      confirmado: true,
      forcar: true,
    });
    expect(registrarGeracaoBatch).toHaveBeenLastCalledWith({ forcar: true });
    expect(mocks.executarDisparoFila).toHaveBeenLastCalledWith(
      expect.objectContaining({ modo: "persistir", confirmado: true }),
      expect.anything(),
      expect.anything(),
    );

    await rodarChunkLoteRetrospectiva({ modo: "dry-run", forcar: true });
    expect(registrarGeracaoBatch).toHaveBeenLastCalledWith({ forcar: false });

    await rodarChunkLoteRetrospectiva({ modo: "persistir", confirmado: true });
    expect(registrarGeracaoBatch).toHaveBeenLastCalledWith({ forcar: false });
  });

  it("regenerar uma edição rejeita com o motivo que o lote reconhece", async () => {
    sessaoComo({ id: "coord-1", role: "coordenacao", ativo: true });
    await expect(regenerarRetrospectiva(ID)).resolves.toEqual({ ok: true });
    expect(mocks.rpc).toHaveBeenCalledWith("retrospectiva_geracao_transicao", {
      p_id: ID,
      p_acao: "rejeitar",
      p_motivo:
        "Regeneração solicitada na revisão — a próxima montagem refaz esta edição.",
    });
  });
});
