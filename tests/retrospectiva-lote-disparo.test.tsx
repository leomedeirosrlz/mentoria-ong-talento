// @vitest-environment jsdom

import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { clicar, montar } from "./dom";

const mocks = vi.hoisted(() => ({
  rodarChunkLoteRetrospectiva: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: mocks.refresh }) }));
vi.mock("@/lib/actions-retrospectiva-fila", () => ({
  rodarChunkLoteRetrospectiva: mocks.rodarChunkLoteRetrospectiva,
}));

import { LoteDisparoRetrospectiva } from "@/components/retrospectiva/lote-disparo";

let desmontar: (() => void) | undefined;
afterEach(() => {
  desmontar?.();
  vi.clearAllMocks();
});

const CONTADORES = {
  elegiveis: 10,
  processados: 5,
  comCarga: 4,
  semCarga: 1,
  falhasMint: 0,
  falhasCarga: 0,
  rascunhosOk: 4,
  versaoCriada: 0,
  semAlteracao: 0,
  falhasEscrita: 0,
};

function botoes(alvo: HTMLElement): HTMLButtonElement[] {
  return [...alvo.querySelectorAll("button")] as HTMLButtonElement[];
}

describe("LoteDisparoRetrospectiva", () => {
  it("dry-run chama a action sem confirmado, mostra contadores/faltantes e continuar", async () => {
    mocks.rodarChunkLoteRetrospectiva.mockResolvedValue({
      ok: true,
      resultado: { modo: "dry-run", contadores: CONTADORES, cursorToken: "tok-1" },
    });
    const m = montar(<LoteDisparoRetrospectiva />);
    desmontar = m.desmontar;

    const botaoDry = botoes(m.alvo).find((b) => b.textContent.includes("Rodar lote dry-run"));
    expect(botaoDry).toBeTruthy();
    await act(async () => clicar(botaoDry!));

    expect(mocks.rodarChunkLoteRetrospectiva).toHaveBeenCalledWith(
      expect.objectContaining({ modo: "dry-run", cursorToken: null }),
    );
    const chamada = mocks.rodarChunkLoteRetrospectiva.mock.calls[0][0] as Record<string, unknown>;
    expect(chamada.confirmado).toBeUndefined();
    expect(m.alvo.textContent).toContain("faltam 5 de 10");
    expect(m.alvo.textContent).toContain("Continuar dry-run (5 restantes)");
    // nenhum id de leitor na tela do disparo
    expect(m.alvo.textContent).not.toContain("p1-jovem");
  });

  it("Gerar rascunhos fica desabilitado sem confirmação; marcado, chama persistir", async () => {
    mocks.rodarChunkLoteRetrospectiva.mockResolvedValue({
      ok: true,
      resultado: {
        modo: "persistir",
        contadores: { ...CONTADORES, elegiveis: 5, versaoCriada: 3 },
        cursorToken: null,
      },
    });
    const refresh = mocks.refresh;
    const m = montar(<LoteDisparoRetrospectiva />);
    desmontar = m.desmontar;

    const gerar = () => botoes(m.alvo).find((b) => b.textContent.includes("Gerar rascunhos"))!;
    expect(gerar().disabled).toBe(true);

    const caixa = m.alvo.querySelector('[data-slot="checkbox"]') as HTMLElement;
    expect(caixa).toBeTruthy();
    await act(async () => clicar(caixa));
    expect(gerar().disabled).toBe(false);

    await act(async () => clicar(gerar()));
    expect(mocks.rodarChunkLoteRetrospectiva).toHaveBeenCalledWith(
      expect.objectContaining({ modo: "persistir", confirmado: true }),
    );
    expect(m.alvo.textContent).toContain("3 versão(ões) criada(s)");
    expect(m.alvo.textContent).toContain("lote concluído");
    expect(refresh).toHaveBeenCalled();
    // confirmação consumida: o próximo trecho exige marcar de novo
    expect(gerar().disabled).toBe(true);
  });

  it("erro recusado do servidor aparece sem avançar o cursor", async () => {
    mocks.rodarChunkLoteRetrospectiva.mockResolvedValue({
      error: "persistir recusado: exige confirm=1 e RETROSPECTIVA_LOTE_PERSISTIR=1 no deploy",
    });
    const m = montar(<LoteDisparoRetrospectiva />);
    desmontar = m.desmontar;

    const caixa = m.alvo.querySelector('[data-slot="checkbox"]') as HTMLElement;
    expect(caixa).toBeTruthy();
    await act(async () => clicar(caixa));
    const gerar = botoes(m.alvo).find((b) => b.textContent.includes("Gerar rascunhos"))!;
    await act(async () => clicar(gerar!));

    expect(m.alvo.textContent).toContain("persistir recusado");
    expect(m.alvo.textContent).toContain("Gerar rascunhos");
    expect(m.alvo.textContent).not.toContain("Continuar gerando");
  });
});
