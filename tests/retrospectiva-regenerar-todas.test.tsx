// @vitest-environment jsdom
import { act } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { clicar, montar } from "./dom";

const mocks = vi.hoisted(() => ({
  rodar: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: mocks.refresh }),
}));
vi.mock("@/lib/actions-retrospectiva-fila", () => ({
  rodarChunkLoteRetrospectiva: mocks.rodar,
}));

import { RegenerarTodasRetrospectivas } from "@/components/retrospectiva/regenerar-todas";

function contadores(processados: number, versaoCriada: number) {
  return {
    elegiveis: 3,
    processados,
    comCarga: processados,
    semCarga: 0,
    falhasMint: 0,
    falhasCarga: 0,
    versaoCriada,
    semAlteracao: 0,
  };
}

function botao(texto: string) {
  return [...document.querySelectorAll("button")].find(
    (b) => b.textContent?.trim() === texto,
  );
}

async function esperar() {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  document.body.innerHTML = "";
});

describe("Regenerar todas", () => {
  it("só dispara depois da confirmação e encadeia os trechos até o fim", async () => {
    mocks.rodar
      .mockResolvedValueOnce({
        ok: true,
        resultado: { modo: "persistir", contadores: contadores(2, 2), cursorToken: "t1" },
      })
      .mockResolvedValueOnce({
        ok: true,
        resultado: { modo: "persistir", contadores: contadores(1, 1), cursorToken: null },
      });
    const { desmontar } = montar(<RegenerarTodasRetrospectivas />);

    act(() => clicar(botao("Regenerar todas")!));
    await esperar();
    expect(document.body.textContent).toContain("Regenerar todas as retrospectivas?");
    expect(document.body.textContent).toContain("ninguém recebe e-mail de novo");
    expect(mocks.rodar).not.toHaveBeenCalled();

    const confirmar = [...document.querySelectorAll("[role=dialog] button")].find(
      (b) => b.textContent?.trim() === "Regenerar todas",
    )!;
    act(() => clicar(confirmar));
    await esperar();
    await esperar();

    expect(mocks.rodar).toHaveBeenCalledTimes(2);
    expect(mocks.rodar).toHaveBeenNthCalledWith(1, {
      modo: "persistir",
      confirmado: true,
      forcar: true,
      cursorToken: null,
      limite: 1,
    });
    expect(mocks.rodar.mock.calls[1][0].cursorToken).toBe("t1");
    expect(document.body.textContent).toContain("Retrospectivas regeneradas");
    expect(document.body.textContent).toContain("3 de 3 leitores");
    expect(document.body.textContent).toContain("3 versões novas");
    expect(mocks.refresh).toHaveBeenCalled();
    desmontar();
  });

  it("rejeição da conexão sai do carregando, mostra erro e permite continuar", async () => {
    mocks.rodar
      .mockRejectedValueOnce(new Error("network timeout"))
      .mockResolvedValueOnce({
        ok: true,
        resultado: { modo: "persistir", contadores: contadores(3, 3), cursorToken: null },
      });
    const { desmontar } = montar(<RegenerarTodasRetrospectivas />);
    act(() => clicar(botao("Regenerar todas")!));
    await esperar();
    const confirmar = [...document.querySelectorAll("[role=dialog] button")].find(
      (b) => b.textContent?.trim() === "Regenerar todas",
    )!;
    act(() => clicar(confirmar));
    await esperar();
    await esperar();

    expect(mocks.rodar).toHaveBeenCalledTimes(1);
    expect(document.querySelector("[role=alert]")?.textContent).toContain(
      "conexão com o servidor caiu",
    );
    // Não ficou preso em "rodando": sem botão Parar, com Fechar/Continuar.
    expect(botao("Parar")).toBeUndefined();
    expect(botao("Continuar")).toBeTruthy();
    expect(botao("Fechar")).toBeTruthy();

    act(() => clicar(botao("Continuar")!));
    await esperar();
    await esperar();
    expect(mocks.rodar).toHaveBeenCalledTimes(2);
    expect(mocks.rodar.mock.calls[1][0]).toMatchObject({
      cursorToken: null,
      limite: 1,
      forcar: true,
    });
    expect(document.body.textContent).toContain("Retrospectivas regeneradas");
    desmontar();
  });

  it("rejeição depois de um trecho guarda o cursor e continua dele", async () => {
    mocks.rodar
      .mockResolvedValueOnce({
        ok: true,
        resultado: { modo: "persistir", contadores: contadores(1, 1), cursorToken: "t1" },
      })
      .mockRejectedValueOnce(new Error("aborted"))
      .mockResolvedValueOnce({
        ok: true,
        resultado: { modo: "persistir", contadores: contadores(2, 2), cursorToken: null },
      });
    const { desmontar } = montar(<RegenerarTodasRetrospectivas />);
    act(() => clicar(botao("Regenerar todas")!));
    await esperar();
    const confirmar = [...document.querySelectorAll("[role=dialog] button")].find(
      (b) => b.textContent?.trim() === "Regenerar todas",
    )!;
    act(() => clicar(confirmar));
    await esperar();
    await esperar();
    await esperar();

    expect(mocks.rodar).toHaveBeenCalledTimes(2);
    expect(document.querySelector("[role=alert]")?.textContent).toContain(
      "conexão com o servidor caiu",
    );
    expect(botao("Continuar")).toBeTruthy();

    act(() => clicar(botao("Continuar")!));
    await esperar();
    await esperar();
    expect(mocks.rodar.mock.calls[2][0]).toMatchObject({
      cursorToken: "t1",
      limite: 1,
    });
    expect(document.body.textContent).toContain("3 de 3 leitores");
    expect(document.body.textContent).toContain("Retrospectivas regeneradas");
    desmontar();
  });

  it("cursor que não avança para com erro visível em vez de repetir o trecho", async () => {
    mocks.rodar
      .mockResolvedValueOnce({
        ok: true,
        resultado: { modo: "persistir", contadores: contadores(1, 1), cursorToken: "t1" },
      })
      .mockResolvedValue({
        ok: true,
        resultado: { modo: "persistir", contadores: contadores(1, 1), cursorToken: "t1" },
      });
    const { desmontar } = montar(<RegenerarTodasRetrospectivas />);
    act(() => clicar(botao("Regenerar todas")!));
    await esperar();
    const confirmar = [...document.querySelectorAll("[role=dialog] button")].find(
      (b) => b.textContent?.trim() === "Regenerar todas",
    )!;
    act(() => clicar(confirmar));
    await esperar();
    await esperar();
    await esperar();

    expect(mocks.rodar).toHaveBeenCalledTimes(2);
    expect(document.querySelector("[role=alert]")?.textContent).toContain(
      "não avançou neste trecho",
    );
    expect(botao("Parar")).toBeUndefined();
    desmontar();
  });

  it("trecho com zero processados e cursor novo também para com erro", async () => {
    mocks.rodar.mockResolvedValueOnce({
      ok: true,
      resultado: { modo: "persistir", contadores: contadores(0, 0), cursorToken: "t1" },
    });
    const { desmontar } = montar(<RegenerarTodasRetrospectivas />);
    act(() => clicar(botao("Regenerar todas")!));
    await esperar();
    const confirmar = [...document.querySelectorAll("[role=dialog] button")].find(
      (b) => b.textContent?.trim() === "Regenerar todas",
    )!;
    act(() => clicar(confirmar));
    await esperar();
    await esperar();

    expect(mocks.rodar).toHaveBeenCalledTimes(1);
    expect(document.querySelector("[role=alert]")?.textContent).toContain(
      "não avançou neste trecho",
    );
    expect(botao("Parar")).toBeUndefined();
    desmontar();
  });

  it("erro no primeiro trecho aparece e não segue adiante", async () => {
    mocks.rodar.mockResolvedValueOnce({
      error: "persistir recusado: exige confirm=1 e RETROSPECTIVA_LOTE_PERSISTIR=1 no deploy",
    });
    const { desmontar } = montar(<RegenerarTodasRetrospectivas />);
    act(() => clicar(botao("Regenerar todas")!));
    await esperar();
    const confirmar = [...document.querySelectorAll("[role=dialog] button")].find(
      (b) => b.textContent?.trim() === "Regenerar todas",
    )!;
    act(() => clicar(confirmar));
    await esperar();
    expect(mocks.rodar).toHaveBeenCalledTimes(1);
    expect(document.querySelector("[role=alert]")?.textContent).toContain(
      "RETROSPECTIVA_LOTE_PERSISTIR",
    );
    desmontar();
  });
});
