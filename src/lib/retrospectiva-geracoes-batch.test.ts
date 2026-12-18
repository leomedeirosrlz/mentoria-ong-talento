import { beforeEach, describe, expect, it, vi } from "vitest";

const admin = vi.hoisted(() => ({ rpc: vi.fn() }));

vi.mock("./supabase/admin", () => ({
  createAdminClient: () => ({ rpc: admin.rpc }),
}));

import {
  MOTIVO_REJEICAO_REGENERACAO,
  registrarGeracaoBatch,
} from "./retrospectiva-geracoes";

// Regressão do "Regenerar" (tecla G) na fila: o wiring TS só chama a RPC
// retrospectiva_geracao_registrar com p_forcar false — service_role não lê
// a tabela base. A exceção para o motivo padronizado de regeneração mora
// na RPC security definer (migration 0257), coberta no banco, não aqui.

const ENTRADA = {
  leitor: "profile-leitor",
  papel: "mentor",
  edicaoKey: "edicao:abc",
  fontesHash: "hash-123",
  fatos: { fatos: [] },
  montagem: { sequencia: [] },
  geradoEm: "2026-12-16T12:00:00.000Z",
};

beforeEach(() => {
  admin.rpc.mockReset();
});

describe("registrarGeracaoBatch", () => {
  it("constante do motivo padronizado preserva o texto exato já gravado", () => {
    expect(MOTIVO_REJEICAO_REGENERACAO).toBe(
      "Regeneração solicitada na revisão — a próxima montagem refaz esta edição.",
    );
  });

  it("chama só a RPC com p_forcar false e devolve o id da versão criada", async () => {
    admin.rpc.mockResolvedValue({ data: "versao-nova", error: null });

    const resultado = await registrarGeracaoBatch()(ENTRADA);

    expect(resultado).toEqual({ id: "versao-nova" });
    expect(admin.rpc).toHaveBeenCalledTimes(1);
    expect(admin.rpc).toHaveBeenCalledWith("retrospectiva_geracao_registrar", {
      p_leitor: "profile-leitor",
      p_papel: "mentor",
      p_edicao_key: "edicao:abc",
      p_versao: 1,
      p_fontes_hash: "hash-123",
      p_fatos: { fatos: [] },
      p_montagem: { sequencia: [] },
      p_gerado_em: "2026-12-16T12:00:00.000Z",
      p_forcar: false,
    });
  });

  it("no-op da RPC (null) devolve id null", async () => {
    admin.rpc.mockResolvedValue({ data: null, error: null });

    const resultado = await registrarGeracaoBatch()(ENTRADA);

    expect(resultado).toEqual({ id: null });
  });

  it("propaga erro da RPC como { erro }", async () => {
    admin.rpc.mockResolvedValue({
      data: null,
      error: { message: "permission denied for function" },
    });

    const resultado = await registrarGeracaoBatch()(ENTRADA);

    expect(resultado).toEqual({ erro: "permission denied for function" });
  });
});
