import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getMe: vi.fn(),
  createClient: vi.fn(async () => ({})),
  lerConfigEmailRetrospectiva: vi.fn(
    async (): Promise<{ ok: true; enviarEmails: boolean } | { ok: false }> => ({
      ok: true,
      enviarEmails: true,
    }),
  ),
}));

vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT:${url}`);
  },
}));
vi.mock("@/lib/queries", () => ({ getMe: mocks.getMe }));
vi.mock("@/lib/supabase/server", () => ({ createClient: mocks.createClient }));
vi.mock("@/lib/retrospectiva-email-config", () => ({
  lerConfigEmailRetrospectiva: mocks.lerConfigEmailRetrospectiva,
}));
vi.mock("@/lib/retrospectiva-geracoes", () => ({
  lerFilaRetrospectivas: vi.fn(async () => []),
  lerVersaoPublicadaDaEdicao: vi.fn(async () => null),
}));
vi.mock("@/components/retrospectiva/email-toggle", () => ({
  EmailRetrospectivaToggle: () => null,
}));
vi.mock("@/components/retrospectiva/fila-revisao", () => ({
  FilaRevisaoRetrospectivas: () => null,
}));
vi.mock("@/components/retrospectiva/lote-disparo", () => ({
  LoteDisparoRetrospectiva: () => null,
}));

import PaginaRetrospectivas from "@/app/(app)/retrospectivas/page";
import { EmailRetrospectivaToggle } from "@/components/retrospectiva/email-toggle";
import { LoteDisparoRetrospectiva } from "@/components/retrospectiva/lote-disparo";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.lerConfigEmailRetrospectiva.mockResolvedValue({ ok: true, enviarEmails: true });
});

describe("página /retrospectivas", () => {
  it("sem sessão vai para o login", async () => {
    mocks.getMe.mockResolvedValue(null);
    await expect(PaginaRetrospectivas()).rejects.toThrow("REDIRECT:/login");
  });

  it("papel não-coordenacao é barrado antes de ler a fila", async () => {
    mocks.getMe.mockResolvedValue({ id: "mentor-1", role: "mentor_dpp" });
    await expect(PaginaRetrospectivas()).rejects.toThrow("REDIRECT:/");
    mocks.getMe.mockResolvedValue({ id: "jovem-1", role: "mentorado" });
    await expect(PaginaRetrospectivas()).rejects.toThrow("REDIRECT:/");
  });

  it("coordenação vê a chave de e-mail e os controles do lote acima da fila", async () => {
    mocks.getMe.mockResolvedValue({ id: "coord-1", role: "coordenacao" });
    const elemento = await PaginaRetrospectivas();
    const filhos = (elemento.props as { children: Array<{ type: unknown; props?: Record<string, unknown> }> }).children;
    expect(filhos[0].type).toBe(EmailRetrospectivaToggle);
    expect(filhos[0].props?.ligadoInicial).toBe(true);
    expect(filhos[1].type).toBe(LoteDisparoRetrospectiva);
  });

  it("config desligada ou ausente no servidor vira o valor inicial da chave", async () => {
    mocks.getMe.mockResolvedValue({ id: "coord-1", role: "coordenacao" });
    mocks.lerConfigEmailRetrospectiva.mockResolvedValue({ ok: true, enviarEmails: false });
    const desligada = await PaginaRetrospectivas();
    const filhos = (desligada.props as { children: Array<{ props?: Record<string, unknown> }> }).children;
    expect(filhos[0].props?.ligadoInicial).toBe(false);

    mocks.lerConfigEmailRetrospectiva.mockResolvedValue({ ok: false });
    const erro = vi.spyOn(console, "error").mockImplementation(() => {});
    const fallback = await PaginaRetrospectivas();
    expect((fallback.props as { children: Array<{ props?: Record<string, unknown> }> }).children[0].props?.ligadoInicial).toBe(true);
    erro.mockRestore();
  });
});
