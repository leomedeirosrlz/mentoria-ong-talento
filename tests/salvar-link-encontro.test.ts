import { beforeEach, describe, expect, it, vi } from "vitest";
import { salvarLinkEncontro } from "@/lib/actions";

// 0256: o ramo mentorado do salvarLinkEncontro virou uma RPC própria e
// uniforme pras duas trilhas — estes testes travam o contrato da action:
// sempre salvar_link_encontro_mentorado (nunca mais agendar_encontro_mentorado,
// que trava dpp), com validação de link antes de chamar o banco.

const m = vi.hoisted(() => ({
  from: vi.fn(),
  rpc: vi.fn(),
  papel: "mentorado" as string | null,
}));

vi.mock("@/lib/sessao-action", () => ({
  me: async () => ({
    me: { id: "jovem-1", nome: "Jovem", role: m.papel },
    supabase: { from: m.from, rpc: m.rpc },
  }),
}));
vi.mock("@/lib/demo/mode", () => ({ demoAtivo: async () => false }));
vi.mock(import("next/cache"), async (original) => ({ ...await original(), revalidatePath: vi.fn() }));

const FUTURO = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString();

function encontroDe(trilha: "dpp" | "especialista", status = "agendado") {
  return {
    id: "enc-1",
    numero: 3,
    status,
    data_hora: FUTURO,
    dupla_id: "dupla-1",
    duplas: { status: "ativa", trilha },
  };
}

function mockLeitura(encontro: ReturnType<typeof encontroDe>) {
  m.from.mockImplementation(() => {
    const q = {
      select: () => q,
      eq: () => q,
      maybeSingle: async () => ({ data: encontro, error: null }),
    };
    return q;
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  m.papel = "mentorado";
  m.rpc.mockResolvedValue({ data: { ok: true }, error: null });
});

describe("salvarLinkEncontro como mentorado (0256)", () => {
  it("dupla DPP: chama salvar_link_encontro_mentorado com o encontro e o link limpo", async () => {
    mockLeitura(encontroDe("dpp"));
    const res = await salvarLinkEncontro("enc-1", "  https://meet.google.com/abc  ");
    expect(res).toEqual({ ok: true });
    expect(m.rpc).toHaveBeenCalledWith("salvar_link_encontro_mentorado", {
      p_encontro: "enc-1",
      p_link: "https://meet.google.com/abc",
    });
    expect(m.rpc).not.toHaveBeenCalledWith(
      "agendar_encontro_mentorado",
      expect.anything(),
    );
  });

  it("dupla especialista: mesma RPC uniforme — sem trava de trilha", async () => {
    mockLeitura(encontroDe("especialista"));
    const res = await salvarLinkEncontro("enc-1", "https://zoom.us/j/123");
    expect(res).toEqual({ ok: true });
    expect(m.rpc).toHaveBeenCalledWith("salvar_link_encontro_mentorado", {
      p_encontro: "enc-1",
      p_link: "https://zoom.us/j/123",
    });
  });

  it("status remarcado segue editável — a row velha ainda é agendável", async () => {
    mockLeitura(encontroDe("especialista", "remarcado"));
    const res = await salvarLinkEncontro("enc-1", "https://zoom.us/j/123");
    expect(res).toEqual({ ok: true });
    expect(m.rpc).toHaveBeenCalledTimes(1);
  });

  it("link inválido reprova na action sem nem chamar a RPC", async () => {
    mockLeitura(encontroDe("dpp"));
    const res = await salvarLinkEncontro("enc-1", "meet.google.com/sem-protocolo");
    expect(res.error).toContain("endereço completo");
    expect(m.rpc).not.toHaveBeenCalled();
  });

  it("link vazio vira remoção legítima — null chega à RPC", async () => {
    mockLeitura(encontroDe("dpp"));
    const res = await salvarLinkEncontro("enc-1", "   ");
    expect(res).toEqual({ ok: true });
    expect(m.rpc).toHaveBeenCalledWith("salvar_link_encontro_mentorado", {
      p_encontro: "enc-1",
      p_link: null,
    });
  });

  it("erro devolvido pela RPC chega na tela — sessão fora da dupla, passado, status", async () => {
    mockLeitura(encontroDe("especialista"));
    m.rpc.mockResolvedValue({
      data: { error: "Encontro não encontrado ou a dupla não está ativa." },
      error: null,
    });
    const res = await salvarLinkEncontro("enc-1", "https://zoom.us/j/123");
    expect(res.error).toBe("Encontro não encontrado ou a dupla não está ativa.");
  });

  it("encontro realizado reprova antes da RPC — status errado não passa", async () => {
    mockLeitura(encontroDe("dpp", "realizado"));
    const res = await salvarLinkEncontro("enc-1", "https://meet.google.com/a");
    expect(res.error).toContain("encontro agendado");
    expect(m.rpc).not.toHaveBeenCalled();
  });
});
