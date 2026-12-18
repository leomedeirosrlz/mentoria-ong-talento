import { beforeEach, describe, expect, it, vi } from "vitest";

const admin = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn() }));

vi.mock("./supabase/admin", () => ({
  createAdminClient: () => ({ rpc: admin.rpc, from: admin.from }),
}));

import {
  MOTIVO_REGENERACAO,
  registrarGeracaoBatch,
} from "./retrospectiva-geracoes";

// Regressão do registrar: service_role não lê a tabela base
// retrospectiva_geracoes (42501 por desenho da 0255). O caminho sem forcar
// chama só a RPC com p_forcar false — a exceção do motivo padronizado de
// "Regenerar" (tecla G) mora dentro da RPC security definer (0257). Com
// forcar (botão "Regenerar todas"), a RPC recebe p_forcar true.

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
  admin.from.mockReset();
});

describe("registrarGeracaoBatch", () => {
  it("constante do motivo padronizado preserva o texto exato já gravado", () => {
    expect(MOTIVO_REGENERACAO).toBe(
      "Regeneração solicitada na revisão — a próxima montagem refaz esta edição.",
    );
  });

  it("sem forcar chama só a RPC com p_forcar false e devolve o id criado", async () => {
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
    expect(admin.from).not.toHaveBeenCalled();
  });

  it("no-op da RPC (null) devolve id null sem forçar nem consultar a tabela", async () => {
    admin.rpc.mockResolvedValue({ data: null, error: null });

    const resultado = await registrarGeracaoBatch()(ENTRADA);

    expect(resultado).toEqual({ id: null });
    expect(admin.rpc).toHaveBeenCalledTimes(1);
    expect(admin.from).not.toHaveBeenCalled();
  });

  it("forcar (Regenerar todas) chama a RPC com p_forcar true e não consulta a tabela", async () => {
    admin.rpc.mockResolvedValue({ data: "versao-forcada", error: null });

    const resultado = await registrarGeracaoBatch({ forcar: true })(ENTRADA);

    expect(resultado).toEqual({ id: "versao-forcada" });
    expect(admin.rpc).toHaveBeenCalledTimes(1);
    expect(admin.rpc.mock.calls[0]?.[1]?.p_forcar).toBe(true);
    expect(admin.from).not.toHaveBeenCalled();
  });

  it("propaga erro da RPC como { erro } sem segunda tentativa", async () => {
    admin.rpc.mockResolvedValue({
      data: null,
      error: { message: "permission denied for function" },
    });

    const resultado = await registrarGeracaoBatch()(ENTRADA);

    expect(resultado).toEqual({ erro: "permission denied for function" });
    expect(admin.rpc).toHaveBeenCalledTimes(1);
    expect(admin.from).not.toHaveBeenCalled();
  });
});
