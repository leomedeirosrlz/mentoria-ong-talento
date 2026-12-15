import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ getMe: vi.fn() }));

vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT:${url}`);
  },
}));
vi.mock("@/lib/queries", () => ({ getMe: mocks.getMe }));
vi.mock("@/lib/retrospectiva-geracoes", () => ({
  lerFilaRetrospectivas: vi.fn(async () => []),
  lerVersaoPublicadaDaEdicao: vi.fn(async () => null),
}));
vi.mock("@/components/retrospectiva/fila-revisao", () => ({
  FilaRevisaoRetrospectivas: () => null,
}));
vi.mock("@/components/retrospectiva/lote-disparo", () => ({
  LoteDisparoRetrospectiva: () => null,
}));

import PaginaRetrospectivas from "@/app/(app)/retrospectivas/page";
import { LoteDisparoRetrospectiva } from "@/components/retrospectiva/lote-disparo";

beforeEach(() => {
  vi.clearAllMocks();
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

  it("coordenação vê os controles do lote acima da fila", async () => {
    mocks.getMe.mockResolvedValue({ id: "coord-1", role: "coordenacao" });
    const elemento = await PaginaRetrospectivas();
    const filhos = (elemento.props as { children: Array<{ type: unknown }> }).children;
    expect(filhos[0].type).toBe(LoteDisparoRetrospectiva);
  });
});
