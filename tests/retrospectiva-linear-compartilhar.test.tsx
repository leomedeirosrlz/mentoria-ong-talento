// @vitest-environment jsdom

import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ModoLinearAgregado } from "@/components/retrospectiva/modo-linear-agregado";
import { tituloCartaz } from "@/components/retrospectiva/cartaz-agregado";
import { obterCenasAgregadasDemo } from "@/components/retrospectiva/fixtures-demo";
import type { CenaSpec } from "@/lib/retrospectiva-edicao-cenas";
import { botao, clicar, montar } from "./dom";

const toastMocks = vi.hoisted(() => ({ info: vi.fn(), error: vi.fn() }));
const cartazMocks = vi.hoisted(() => ({
  imprimir: vi.fn(() => true),
  moldura: {
    complete: true,
    naturalWidth: 120,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    decode: vi.fn(async () => {}),
  },
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => {} }) }));
vi.mock("sonner", () => ({ toast: toastMocks }));
vi.mock("@/components/retrospectiva/cartaz-impresso", async () => {
  const real = await vi.importActual<
    typeof import("@/components/retrospectiva/cartaz-impresso")
  >("@/components/retrospectiva/cartaz-impresso");
  return {
    ...real,
    prismaDoCartaz: () => cartazMocks.moldura as unknown as HTMLImageElement,
  };
});
vi.mock("@/components/retrospectiva/cartaz-agregado", async () => {
  const real = await vi.importActual<
    typeof import("@/components/retrospectiva/cartaz-agregado")
  >("@/components/retrospectiva/cartaz-agregado");
  return { ...real, imprimirCartazAgregado: cartazMocks.imprimir };
});

let desmontar: (() => void) | undefined;
const descritorCanShare = Object.getOwnPropertyDescriptor(navigator, "canShare");
const descritorShare = Object.getOwnPropertyDescriptor(navigator, "share");
const createObjectUrlOriginal = URL.createObjectURL;
const revokeObjectUrlOriginal = URL.revokeObjectURL;

function definirShare(canShare: (() => boolean) | undefined, share: (() => Promise<void>) | undefined) {
  Object.defineProperty(navigator, "canShare", { configurable: true, writable: true, value: canShare });
  Object.defineProperty(navigator, "share", { configurable: true, writable: true, value: share });
}

function cenasMentor(): CenaSpec[] {
  return obterCenasAgregadasDemo("agregado-mentor");
}
function payloadDoCard(): CenaSpec {
  const card = cenasMentor().find((c) => c.tipo === "card");
  if (!card || card.tipo !== "card") throw new Error("card ausente");
  return card;
}

beforeEach(() => {
  toastMocks.info.mockReset();
  toastMocks.error.mockReset();
  cartazMocks.imprimir.mockClear();
  cartazMocks.imprimir.mockReturnValue(true);
  cartazMocks.moldura.complete = true;
  cartazMocks.moldura.decode.mockClear();
  URL.createObjectURL = vi.fn(() => "blob:cartaz-linear");
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((cb) =>
    cb(new Blob(["png"], { type: "image/png" })),
  );
});

afterEach(() => {
  desmontar?.();
  desmontar = undefined;
  if (descritorCanShare) Object.defineProperty(navigator, "canShare", descritorCanShare);
  else delete (navigator as { canShare?: unknown }).canShare;
  if (descritorShare) Object.defineProperty(navigator, "share", descritorShare);
  else delete (navigator as { share?: unknown }).share;
  URL.createObjectURL = createObjectUrlOriginal;
  URL.revokeObjectURL = revokeObjectUrlOriginal;
  vi.restoreAllMocks();
});

describe("ModoLinearAgregado — Compartilhar no card final", () => {
  it("monta na fila de revisão (sem onVerCartazes) com o botão Compartilhar com texto", async () => {
    const m = montar(
      <ModoLinearAgregado cenas={cenasMentor()} sairPara="/" ocultarFechar />,
    );
    desmontar = m.desmontar;
    await act(async () => {});
    const btn = m.alvo.querySelector<HTMLButtonElement>('[aria-label="Compartilhar cartaz"]');
    expect(btn).toBeTruthy();
    expect(btn?.textContent).toContain("Compartilhar");
    expect(btn?.querySelector("svg")).toBeTruthy();
    expect(m.alvo.textContent).not.toContain("Abrir cartazes para salvar PNG");
  });

  it("clicar gera o PNG pela impressão do cartaz e chama navigator.share", async () => {
    const share = vi.fn<(data?: ShareData) => Promise<void>>(async () => {});
    const canShare = vi.fn(() => true);
    definirShare(canShare, share);
    const m = montar(
      <ModoLinearAgregado cenas={cenasMentor()} sairPara="/" ocultarFechar />,
    );
    desmontar = m.desmontar;
    await act(async () => {});

    await act(async () => {
      clicar(botao(m.alvo, "Compartilhar"));
    });

    expect(cartazMocks.imprimir).toHaveBeenCalledTimes(1);
    expect(share).toHaveBeenCalledTimes(1);
    const dados = share.mock.calls[0]?.[0];
    const card = payloadDoCard();
    if (card.tipo !== "card") throw new Error("card ausente");
    expect(dados?.title).toBe(tituloCartaz(card.payload));
    expect(dados?.files).toHaveLength(1);
    expect(dados?.files?.[0]?.name).toMatch(/^realiza-.+-9x16\.png$/);
    expect(dados?.files?.[0]?.type).toBe("image/png");
    expect(toastMocks.info).not.toHaveBeenCalled();
    expect(toastMocks.error).not.toHaveBeenCalled();
  });

  it("sem suporte a share, baixa o PNG com o toast informativo da cena", async () => {
    const share = vi.fn(async () => {});
    definirShare(() => false, share);
    const m = montar(
      <ModoLinearAgregado cenas={cenasMentor()} sairPara="/" ocultarFechar />,
    );
    desmontar = m.desmontar;
    await act(async () => {});

    await act(async () => {
      clicar(botao(m.alvo, "Compartilhar"));
    });

    expect(share).not.toHaveBeenCalled();
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
    expect(toastMocks.info).toHaveBeenCalledWith(
      "Compartilhamento não disponível aqui — imagem baixada.",
    );
    expect(toastMocks.error).not.toHaveBeenCalled();
  });

  it("falha ao gerar o PNG vira toast de erro e nada é compartilhado", async () => {
    cartazMocks.imprimir.mockReturnValueOnce(false);
    const share = vi.fn(async () => {});
    definirShare(() => true, share);
    const m = montar(
      <ModoLinearAgregado cenas={cenasMentor()} sairPara="/" ocultarFechar />,
    );
    desmontar = m.desmontar;
    await act(async () => {});

    await act(async () => {
      clicar(botao(m.alvo, "Compartilhar"));
    });

    expect(share).not.toHaveBeenCalled();
    expect(toastMocks.error).toHaveBeenCalledWith(
      "Não foi possível salvar o cartaz. Tente de novo.",
    );
  });

  it("com onVerCartazes, mantém 'Abrir cartazes para salvar PNG' ao lado do Compartilhar", async () => {
    const aoAbrir = vi.fn();
    const m = montar(
      <ModoLinearAgregado
        cenas={cenasMentor()}
        sairPara="/"
        ocultarFechar
        onVerCartazes={aoAbrir}
      />,
    );
    desmontar = m.desmontar;
    await act(async () => {});
    expect(botao(m.alvo, "Compartilhar")).toBeTruthy();
    act(() => clicar(botao(m.alvo, "Abrir cartazes para salvar PNG")));
    expect(aoAbrir).toHaveBeenCalledTimes(1);
  });
});
