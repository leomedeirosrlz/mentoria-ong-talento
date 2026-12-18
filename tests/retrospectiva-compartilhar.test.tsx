// @vitest-environment jsdom

import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CenaCardFinal } from "@/components/retrospectiva/cena-card-final";
import { CARTAZ_INICIAL } from "@/components/retrospectiva/cartaz-impresso";
import { obterDadosRetroDemo } from "@/components/retrospectiva/fixtures-demo";
import { clicar, montar } from "./dom";

const toastMocks = vi.hoisted(() => ({
  info: vi.fn(),
  error: vi.fn(),
}));

const cartazMocks = vi.hoisted(() => ({
  imprimirCartaz: vi.fn(() => true),
  moldura: {
    complete: true,
    naturalWidth: 120,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    decode: vi.fn(async () => {}),
  },
}));

vi.mock("sonner", () => ({
  toast: toastMocks,
}));

vi.mock("@/components/retrospectiva/cartaz-impresso", async () => {
  const real = await vi.importActual<
    typeof import("@/components/retrospectiva/cartaz-impresso")
  >("@/components/retrospectiva/cartaz-impresso");
  return {
    ...real,
    imprimirCartaz: cartazMocks.imprimirCartaz,
    prismaDoCartaz: () => cartazMocks.moldura as unknown as HTMLImageElement,
  };
});

let desmontar: (() => void) | undefined;
const descritorCanShare = Object.getOwnPropertyDescriptor(
  navigator,
  "canShare",
);
const descritorShare = Object.getOwnPropertyDescriptor(navigator, "share");
const createObjectUrlOriginal = URL.createObjectURL;
const revokeObjectUrlOriginal = URL.revokeObjectURL;

function definirNavigatorShare(
  canShare: ((data?: ShareData) => boolean) | undefined,
  share: ((data?: ShareData) => Promise<void>) | undefined,
) {
  Object.defineProperty(navigator, "canShare", {
    configurable: true,
    writable: true,
    value: canShare,
  });
  Object.defineProperty(navigator, "share", {
    configurable: true,
    writable: true,
    value: share,
  });
}

beforeEach(() => {
  toastMocks.info.mockReset();
  toastMocks.error.mockReset();
  cartazMocks.imprimirCartaz.mockClear();
  cartazMocks.moldura.complete = true;
  cartazMocks.moldura.decode.mockClear();
  URL.createObjectURL = vi.fn(() => "blob:cartaz-teste");
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
});

afterEach(() => {
  desmontar?.();
  desmontar = undefined;
  if (descritorCanShare) {
    Object.defineProperty(navigator, "canShare", descritorCanShare);
  } else {
    delete (navigator as { canShare?: unknown }).canShare;
  }
  if (descritorShare) {
    Object.defineProperty(navigator, "share", descritorShare);
  } else {
    delete (navigator as { share?: unknown }).share;
  }
  URL.createObjectURL = createObjectUrlOriginal;
  URL.revokeObjectURL = revokeObjectUrlOriginal;
  vi.restoreAllMocks();
});

describe("CenaCardFinal — compartilhamento de cartaz", () => {
  it("chama navigator.share de forma síncrona usando o PNG pré-gerado em cache", async () => {
    const toBlobSpy = vi
      .spyOn(HTMLCanvasElement.prototype, "toBlob")
      .mockImplementation((cb) => cb(new Blob(["png"], { type: "image/png" })));

    const share = vi.fn<(data?: ShareData) => Promise<void>>(async () => {});
    const canShare = vi.fn<(data?: ShareData) => boolean>(() => true);
    definirNavigatorShare(canShare, share);

    const m = montar(
      <CenaCardFinal
        parado
        dados={obterDadosRetroDemo("completo")}
        lembrancaEscolhida={null}
        onMudarLembranca={() => {}}
        preferencias={CARTAZ_INICIAL}
        onAjustar={() => {}}
      />,
    );
    desmontar = m.desmontar;
    await act(async () => {});

    expect(toBlobSpy).toHaveBeenCalledTimes(1);
    toBlobSpy.mockClear();

    const btn = m.alvo.querySelector<HTMLButtonElement>(
      '[aria-label="Compartilhar cartaz"]',
    )!;

    act(() => {
      clicar(btn);
      // Ainda dentro do mesmo turno síncrono do clique (sem await antes do share)
      expect(canShare).toHaveBeenCalledTimes(1);
      expect(share).toHaveBeenCalledTimes(1);
    });
    await act(async () => {});

    expect(toBlobSpy).not.toHaveBeenCalled();
    const dadosShare = share.mock.calls[0]?.[0];
    expect(dadosShare?.title).toBe("Minha jornada em dupla");
    expect(dadosShare?.files).toHaveLength(1);
    expect(dadosShare?.files?.[0]?.name).toBe("realiza-resumo-9x16.png");
    expect(dadosShare?.files?.[0]?.type).toBe("image/png");
    expect(toastMocks.info).not.toHaveBeenCalled();
    expect(toastMocks.error).not.toHaveBeenCalled();
  });

  it("invalida o cache quando formato ou lembrança mudam e gera novo arquivo", async () => {
    const toBlobSpy = vi
      .spyOn(HTMLCanvasElement.prototype, "toBlob")
      .mockImplementation((cb) => cb(new Blob(["png"], { type: "image/png" })));

    const share = vi.fn<(data?: ShareData) => Promise<void>>(async () => {});
    definirNavigatorShare(() => true, share);
    const dados = obterDadosRetroDemo("completo");

    const m = montar(
      <CenaCardFinal
        parado
        dados={dados}
        lembrancaEscolhida={null}
        onMudarLembranca={() => {}}
        preferencias={CARTAZ_INICIAL}
        onAjustar={() => {}}
      />,
    );
    desmontar = m.desmontar;
    await act(async () => {});

    toBlobSpy.mockClear();
    m.atualizar(
      <CenaCardFinal
        parado
        dados={dados}
        lembrancaEscolhida={dados.encontros[1] ?? null}
        onMudarLembranca={() => {}}
        preferencias={{ ...CARTAZ_INICIAL, formato: "1:1" }}
        onAjustar={() => {}}
      />,
    );
    await act(async () => {});

    expect(toBlobSpy).toHaveBeenCalledTimes(1);
    toBlobSpy.mockClear();

    const btn = m.alvo.querySelector<HTMLButtonElement>(
      '[aria-label="Compartilhar cartaz"]',
    )!;
    act(() => {
      clicar(btn);
      expect(share).toHaveBeenCalledTimes(1);
    });
    await act(async () => {});

    expect(toBlobSpy).not.toHaveBeenCalled();
    const dadosShare = share.mock.calls[0]?.[0];
    expect(dadosShare?.files?.[0]?.name).toBe("realiza-resumo-1x1.png");
  });

  it("usa geração sob demanda quando o cache ainda não ficou pronto", async () => {
    let pronto = false;
    const toBlobSpy = vi
      .spyOn(HTMLCanvasElement.prototype, "toBlob")
      .mockImplementation((cb) => {
        cb(pronto ? new Blob(["png"], { type: "image/png" }) : null);
      });

    const share = vi.fn(async () => {});
    definirNavigatorShare(() => true, share);

    const m = montar(
      <CenaCardFinal
        parado
        dados={obterDadosRetroDemo("completo")}
        lembrancaEscolhida={null}
        onMudarLembranca={() => {}}
        preferencias={CARTAZ_INICIAL}
        onAjustar={() => {}}
      />,
    );
    desmontar = m.desmontar;
    await act(async () => {});

    // Cache não pôde ser preenchido antes do clique
    expect(toBlobSpy).toHaveBeenCalledTimes(1);
    pronto = true;
    toBlobSpy.mockClear();

    const btn = m.alvo.querySelector<HTMLButtonElement>(
      '[aria-label="Compartilhar cartaz"]',
    )!;
    await act(async () => {
      clicar(btn);
    });

    expect(toBlobSpy).toHaveBeenCalledTimes(1);
    expect(share).toHaveBeenCalledTimes(1);
  });

  it("baixa o PNG e exibe toast informativo quando canShare é falso", async () => {
    vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((cb) =>
      cb(new Blob(["png"], { type: "image/png" })),
    );
    definirNavigatorShare(() => false, vi.fn(async () => {}));

    const m = montar(
      <CenaCardFinal
        parado
        dados={obterDadosRetroDemo("completo")}
        lembrancaEscolhida={null}
        onMudarLembranca={() => {}}
        preferencias={CARTAZ_INICIAL}
        onAjustar={() => {}}
      />,
    );
    desmontar = m.desmontar;
    await act(async () => {});

    const btn = m.alvo.querySelector<HTMLButtonElement>(
      '[aria-label="Compartilhar cartaz"]',
    )!;
    await act(async () => {
      clicar(btn);
    });

    expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
    expect(toastMocks.info).toHaveBeenCalledWith(
      "Compartilhamento não disponível aqui — imagem baixada.",
    );
    expect(toastMocks.error).not.toHaveBeenCalled();
    expect(m.alvo.textContent).toContain("PNG salvo");
  });

  it("baixa o PNG e exibe toast informativo quando Web Share não existe (contexto não seguro)", async () => {
    vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((cb) =>
      cb(new Blob(["png"], { type: "image/png" })),
    );
    definirNavigatorShare(undefined, undefined);

    const m = montar(
      <CenaCardFinal
        parado
        dados={obterDadosRetroDemo("completo")}
        lembrancaEscolhida={null}
        onMudarLembranca={() => {}}
        preferencias={CARTAZ_INICIAL}
        onAjustar={() => {}}
      />,
    );
    desmontar = m.desmontar;
    await act(async () => {});

    const btn = m.alvo.querySelector<HTMLButtonElement>(
      '[aria-label="Compartilhar cartaz"]',
    )!;
    await act(async () => {
      clicar(btn);
    });

    expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
    expect(toastMocks.info).toHaveBeenCalledWith(
      "Compartilhamento não disponível aqui — imagem baixada.",
    );
    expect(toastMocks.error).not.toHaveBeenCalled();
  });

  it("ignora AbortError em silêncio quando o usuário cancela o compartilhamento", async () => {
    vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((cb) =>
      cb(new Blob(["png"], { type: "image/png" })),
    );
    const share = vi.fn(async () => {
      throw new DOMException("Cancelado", "AbortError");
    });
    definirNavigatorShare(() => true, share);

    const m = montar(
      <CenaCardFinal
        parado
        dados={obterDadosRetroDemo("completo")}
        lembrancaEscolhida={null}
        onMudarLembranca={() => {}}
        preferencias={CARTAZ_INICIAL}
        onAjustar={() => {}}
      />,
    );
    desmontar = m.desmontar;
    await act(async () => {});

    const btn = m.alvo.querySelector<HTMLButtonElement>(
      '[aria-label="Compartilhar cartaz"]',
    )!;
    await act(async () => {
      clicar(btn);
    });

    expect(share).toHaveBeenCalledTimes(1);
    expect(toastMocks.error).not.toHaveBeenCalled();
    expect(toastMocks.info).not.toHaveBeenCalled();
    expect(URL.createObjectURL).not.toHaveBeenCalled();
  });

  it("exibe toast de erro quando navigator.share falha com erro real", async () => {
    vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((cb) =>
      cb(new Blob(["png"], { type: "image/png" })),
    );
    const share = vi.fn(async () => {
      throw new Error("Falha ao compartilhar");
    });
    definirNavigatorShare(() => true, share);

    const m = montar(
      <CenaCardFinal
        parado
        dados={obterDadosRetroDemo("completo")}
        lembrancaEscolhida={null}
        onMudarLembranca={() => {}}
        preferencias={CARTAZ_INICIAL}
        onAjustar={() => {}}
      />,
    );
    desmontar = m.desmontar;
    await act(async () => {});

    const btn = m.alvo.querySelector<HTMLButtonElement>(
      '[aria-label="Compartilhar cartaz"]',
    )!;
    await act(async () => {
      clicar(btn);
    });

    expect(toastMocks.error).toHaveBeenCalledWith(
      "Não foi possível salvar o cartaz. Tente de novo.",
    );
  });

  it("mantém Salvar PNG baixando o arquivo sem acionar share ou toast informativo", async () => {
    vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((cb) =>
      cb(new Blob(["png"], { type: "image/png" })),
    );
    const share = vi.fn(async () => {});
    definirNavigatorShare(() => true, share);

    const m = montar(
      <CenaCardFinal
        parado
        dados={obterDadosRetroDemo("completo")}
        lembrancaEscolhida={null}
        onMudarLembranca={() => {}}
        preferencias={CARTAZ_INICIAL}
        onAjustar={() => {}}
      />,
    );
    desmontar = m.desmontar;
    await act(async () => {});

    const btnSalvar = m.alvo.querySelector<HTMLButtonElement>(
      '[aria-label^="Salvar PNG"]',
    )!;
    await act(async () => {
      clicar(btnSalvar);
    });

    expect(share).not.toHaveBeenCalled();
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
    expect(toastMocks.info).not.toHaveBeenCalled();
    expect(m.alvo.textContent).toContain("PNG salvo");
  });

  it("layout das ações: Compartilhar primário com texto, Salvar PNG ícone no meio e Ajustes por último", async () => {
    const m = montar(
      <CenaCardFinal
        parado
        dados={obterDadosRetroDemo("completo")}
        lembrancaEscolhida={null}
        onMudarLembranca={() => {}}
        preferencias={CARTAZ_INICIAL}
        onAjustar={() => {}}
      />,
    );
    desmontar = m.desmontar;
    await act(async () => {});

    const botoes = [...m.alvo.querySelectorAll<HTMLButtonElement>("footer button")].filter(
      (b) => b.getAttribute("aria-label"),
    );
    const rotulos = botoes.map((b) => b.getAttribute("aria-label"));
    const iCompartilhar = rotulos.indexOf("Compartilhar cartaz");
    const iSalvar = rotulos.findIndex((r) => r?.startsWith("Salvar PNG"));
    const iAjustar = rotulos.indexOf("Ajustar cartaz");
    expect(iCompartilhar).toBeGreaterThanOrEqual(0);
    expect(iSalvar).toBe(iCompartilhar + 1);
    expect(iAjustar).toBe(iSalvar + 1);

    const compartilhar = botoes[iCompartilhar];
    expect(compartilhar.textContent).toContain("Compartilhar");
    const salvar = botoes[iSalvar];
    expect(salvar.getAttribute("aria-label")).toBe(`Salvar PNG ${CARTAZ_INICIAL.formato}`);
    expect(salvar.getAttribute("title")).toBe("Salvar PNG");
    expect(salvar.textContent?.trim()).toBe("");
    expect(salvar.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
  });

  it("ícone Salvar PNG troca para o estado salvo (Check, aria-label PNG salvo) e anuncia no status", async () => {
    vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((cb) =>
      cb(new Blob(["png"], { type: "image/png" })),
    );
    definirNavigatorShare(() => true, vi.fn(async () => {}));
    const m = montar(
      <CenaCardFinal
        parado
        dados={obterDadosRetroDemo("completo")}
        lembrancaEscolhida={null}
        onMudarLembranca={() => {}}
        preferencias={CARTAZ_INICIAL}
        onAjustar={() => {}}
      />,
    );
    desmontar = m.desmontar;
    await act(async () => {});

    const antes = m.alvo.querySelector<HTMLButtonElement>('[aria-label^="Salvar PNG"]')!;
    const iconeAntes = antes.innerHTML;
    await act(async () => {
      clicar(antes);
    });

    expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
    const depois = m.alvo.querySelector<HTMLButtonElement>('[aria-label^="PNG salvo"]')!;
    expect(depois).toBe(antes);
    expect(depois.getAttribute("aria-label")).toBe(`PNG salvo ${CARTAZ_INICIAL.formato}`);
    expect(depois.getAttribute("title")).toBe("PNG salvo");
    expect(depois.innerHTML).not.toBe(iconeAntes);
    expect(m.alvo.querySelector('[role="status"]')?.textContent).toBe("PNG salvo");
  });

  it("Ajustes continua abrindo e fechando no mesmo lugar", async () => {
    const m = montar(
      <CenaCardFinal
        parado
        dados={obterDadosRetroDemo("completo")}
        lembrancaEscolhida={null}
        onMudarLembranca={() => {}}
        preferencias={CARTAZ_INICIAL}
        onAjustar={() => {}}
      />,
    );
    desmontar = m.desmontar;
    await act(async () => {});

    const ajustar = m.alvo.querySelector<HTMLButtonElement>('[aria-label="Ajustar cartaz"]')!;
    expect(ajustar.getAttribute("aria-expanded")).toBe("false");
    await act(async () => {
      clicar(ajustar);
    });
    expect(ajustar.getAttribute("aria-expanded")).toBe("true");
    expect(ajustar.getAttribute("aria-label")).toBe("Fechar ajustes");
    expect(m.alvo.querySelector("#ajustes-cartaz")).not.toBeNull();
  });
});
