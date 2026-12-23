// @vitest-environment jsdom

import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  agruparCenasEmTelas,
  momentoRodaParaAreas,
} from "@/lib/retrospectiva-agregada-telas";
import {
  CARTAZ_AGREGADO_INICIAL,
  imprimirCartazAgregado,
  modelosDoCartazAgregado,
} from "@/components/retrospectiva/cartaz-agregado";
import { CenaCardFinalAgregado } from "@/components/retrospectiva/cena-card-final-agregado";
import { EdicaoAgregada } from "@/components/retrospectiva/edicao-agregada";
import { obterCenasAgregadasDemo } from "@/components/retrospectiva/fixtures-demo";
import { StoriesPlayerAgregado } from "@/components/retrospectiva/stories-player-agregado";
import type { InstanciaRetroShader } from "@/lib/retrospectiva-shader/engine";
import { clicar, montar } from "./dom";

const routerPush = vi.fn();
const shaderMock = {
  atualizarPonteiro: vi.fn(),
  atualizarDeslocamento: vi.fn(),
  dispararRipple: vi.fn(),
  atualizarCena: vi.fn(),
  atualizarProgressoCena: vi.fn(),
  definirAtivo: vi.fn(),
  definirTempoFixo: vi.fn(),
  capturarFrame: vi.fn(async () => null),
  lerEstado: vi.fn(() => ({ backend: "webgl2" as const, nivel: "T2" as const, fpsEstimado: 60, p95Ms: 8 })),
  dispose: vi.fn(),
};

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: routerPush }),
}));

vi.mock("@/components/retrospectiva/shader-canvas", () => ({
  RetroShaderCanvas: ({
    onInstancia,
  }: {
    onInstancia?: (i: InstanciaRetroShader | null) => void;
  }) => {
    onInstancia?.(shaderMock);
    return null;
  },
}));

const toastMocks = vi.hoisted(() => ({
  info: vi.fn(),
  error: vi.fn(),
}));

const molduraMock = vi.hoisted(() => ({
  complete: true,
  naturalWidth: 120,
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  decode: vi.fn(async () => {}),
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
    prismaDoCartaz: () => molduraMock as unknown as HTMLImageElement,
  };
});

let desmontar: (() => void) | undefined;
const descritorCanShare = Object.getOwnPropertyDescriptor(navigator, "canShare");
const descritorShare = Object.getOwnPropertyDescriptor(navigator, "share");
const createObjectUrlOriginal = URL.createObjectURL;
const revokeObjectUrlOriginal = URL.revokeObjectURL;

function mockCanvas2dComColeta() {
  const textos: string[] = [];
  const ctx = {
    scale: vi.fn(),
    transform: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    beginPath: vi.fn(),
    roundRect: vi.fn(),
    clip: vi.fn(),
    fillRect: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    quadraticCurveTo: vi.fn(),
    drawImage: vi.fn(),
    createLinearGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
    createPattern: vi.fn(() => null),
    createImageData: vi.fn(() => ({ data: new Uint8ClampedArray(96 * 96 * 4) })),
    putImageData: vi.fn(),
    measureText: vi.fn((s: string) => ({ width: s.length * 10 })),
    fillText: vi.fn((texto: string) => {
      textos.push(texto);
    }),
    font: "",
    fillStyle: "",
    strokeStyle: "",
    textAlign: "left",
    globalAlpha: 1,
    globalCompositeOperation: "source-over",
    lineJoin: "round",
    lineCap: "round",
    lineWidth: 1,
  };
  return { ctx, textos };
}

beforeEach(() => {
  routerPush.mockReset();
  shaderMock.atualizarPonteiro.mockReset();
  shaderMock.atualizarDeslocamento.mockReset();
  shaderMock.dispararRipple.mockReset();
  toastMocks.info.mockReset();
  toastMocks.error.mockReset();
  URL.createObjectURL = vi.fn(() => "blob:cartaz-agregado");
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

describe("agruparCenasEmTelas", () => {
  it("agrupa jovem multi-capítulo (DPP + rematch + especialista) com virada travessia e Roda completa", () => {
    const cenas = obterCenasAgregadasDemo("agregado-jovem");
    const telas = agruparCenasEmTelas(cenas);

    expect(telas.length).toBeGreaterThanOrEqual(8);
    // A montagem por etapa ganha horas, assuntos e apelido por capítulo (spec 034).
    expect(telas.length).toBeLessThanOrEqual(21);
    expect(telas[0]?.tipo).toBe("abertura");
    expect(telas.at(-1)?.tipo).toBe("card");

    const viradas = telas.filter(
      (t) => t.tipo === "capa_capitulo" && t.ehVirada,
    );
    expect(viradas).toHaveLength(2);
    for (const virada of viradas) {
      expect(virada.etapa).toBe("virada_capitulo");
    }

    const telaRoda = telas.find((t) => t.tipo === "roda");
    expect(telaRoda).toBeDefined();
    if (telaRoda?.tipo === "roda") {
      expect(momentoRodaParaAreas(telaRoda.roda)).toHaveLength(8);
    }

    const telaEspecialista = telas.find(
      (t) => t.tipo === "capa_capitulo" && t.trilha === "especialista",
    );
    expect(telaEspecialista).toBeDefined();
  });

  it("mantém guarda S1 e inclui competências e registros para mentor multi-dupla", () => {
    const cenas = obterCenasAgregadasDemo("agregado-mentor");
    const telas = agruparCenasEmTelas(cenas);

    const competencias = telas.find((t) => t.tipo === "competencias");
    const registros = telas.find((t) => t.tipo === "registros");
    const card = telas.find((t) => t.tipo === "card");

    expect(competencias).toBeDefined();
    expect(registros).toBeDefined();
    expect(card?.tipo).toBe("card");
    if (card?.tipo === "card") {
      expect(card.payload.papel).toBe("mentor");
      expect(card.payload.nome).toBeNull();
      expect(card.destaques.temasDestaque).toEqual([]);
    }
  });
});

describe("cartaz impresso agregado — guarda S1 no PNG", () => {
  it("nunca desenha 'em dupla', contagem de duplas ou rematch no cartaz da jovem", () => {
    const telas = agruparCenasEmTelas(obterCenasAgregadasDemo("agregado-jovem"));
    const card = telas.find((t) => t.tipo === "card");
    expect(card?.tipo).toBe("card");
    if (card?.tipo !== "card") return;

    const { ctx, textos } = mockCanvas2dComColeta();
    const Path2DOriginal = globalThis.Path2D;
    (globalThis as unknown as { Path2D: unknown }).Path2D = class {
      constructor() {}
    };
    const canvas = document.createElement("canvas");
    vi.spyOn(canvas, "getContext").mockReturnValue(
      ctx as unknown as CanvasRenderingContext2D,
    );

    try {
      const modelos = modelosDoCartazAgregado(card.payload, card.destaques);
      for (const modelo of modelos) {
        imprimirCartazAgregado(
          canvas,
          card.payload,
          card.destaques,
          { ...CARTAZ_AGREGADO_INICIAL, modelo: modelo.id },
          1,
        );
      }

      const tudo = textos.join(" | ").toLowerCase();
      expect(tudo).toContain("minha jornada");
      expect(tudo).not.toContain("em dupla");
      expect(tudo).not.toContain("duplas");
      expect(tudo).not.toContain("rematch");
      expect(tudo).not.toContain("3 jornadas");
      expect(tudo).not.toContain("3 capítulos");
    } finally {
      (globalThis as unknown as { Path2D: unknown }).Path2D = Path2DOriginal;
    }
  });

  it("nunca desenha nome de jovem, 'em dupla' ou temas privados no cartaz do mentor", () => {
    const telas = agruparCenasEmTelas(obterCenasAgregadasDemo("agregado-mentor"));
    const card = telas.find((t) => t.tipo === "card");
    expect(card?.tipo).toBe("card");
    if (card?.tipo !== "card") return;

    const modelos = modelosDoCartazAgregado(card.payload, card.destaques);
    expect(modelos.map((m) => m.id)).not.toContain("temas");

    const { ctx, textos } = mockCanvas2dComColeta();
    const Path2DOriginal = globalThis.Path2D;
    (globalThis as unknown as { Path2D: unknown }).Path2D = class {
      constructor() {}
    };
    const canvas = document.createElement("canvas");
    vi.spyOn(canvas, "getContext").mockReturnValue(
      ctx as unknown as CanvasRenderingContext2D,
    );

    try {
      for (const modelo of modelos) {
        imprimirCartazAgregado(
          canvas,
          card.payload,
          card.destaques,
          { ...CARTAZ_AGREGADO_INICIAL, modelo: modelo.id, nome: true },
          1,
        );
      }

      const tudo = textos.join(" | ").toLowerCase();
      expect(tudo).toContain("minha prática");
      expect(tudo).not.toContain("bia");
      expect(tudo).not.toContain("em dupla");
      expect(tudo).not.toContain("duplas");
      expect(tudo).not.toContain("rematch");
    } finally {
      (globalThis as unknown as { Path2D: unknown }).Path2D = Path2DOriginal;
    }
  });
});

describe("CenaCardFinalAgregado e StoriesPlayerAgregado", () => {
  it("omite toggle 'Meu nome' no mentor, preserva BotaoShader com hover e compartilha PNG em cache sincronamente", async () => {
    const telas = agruparCenasEmTelas(obterCenasAgregadasDemo("agregado-mentor"));
    const card = telas.find((t) => t.tipo === "card");
    if (card?.tipo !== "card") throw new Error("card ausente");

    vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((cb) =>
      cb(new Blob(["png"], { type: "image/png" })),
    );
    const share = vi.fn(async () => {});
    const canShare = vi.fn(() => true);
    Object.defineProperty(navigator, "share", { configurable: true, writable: true, value: share });
    Object.defineProperty(navigator, "canShare", { configurable: true, writable: true, value: canShare });

    const m = montar(
      <CenaCardFinalAgregado
        parado
        payload={card.payload}
        destaques={card.destaques}
      />,
    );
    desmontar = m.desmontar;
    await act(async () => {});

    // Simula canvas pronto para cache
    const canvas = m.alvo.querySelector<HTMLCanvasElement>('canvas[data-arte="jornada"]');
    expect(canvas).not.toBeNull();
    if (canvas) canvas.dataset.pronto = "true";

    // Ordem da dock: Compartilhar proeminente (com texto) · Salvar PNG
    // (círculo só com ícone) · Ajustes por último.
    const botoesAcoes = [...m.alvo.querySelectorAll<HTMLButtonElement>("footer button")].filter(
      (b) => b.getAttribute("aria-label"),
    );
    const rotulosAcoes = botoesAcoes.map((b) => b.getAttribute("aria-label"));
    const iCompartilhar = rotulosAcoes.indexOf("Compartilhar cartaz");
    const iSalvar = rotulosAcoes.findIndex((r) => r?.startsWith("Salvar PNG"));
    const iAjustar = rotulosAcoes.indexOf("Ajustar cartaz");
    expect(iCompartilhar).toBeGreaterThanOrEqual(0);
    expect(iSalvar).toBe(iCompartilhar + 1);
    expect(iAjustar).toBe(iSalvar + 1);

    const btnShare = m.alvo.querySelector<HTMLButtonElement>('[aria-label="Compartilhar cartaz"]')!;
    expect(btnShare.getAttribute("data-sem-hover")).toBeNull();
    expect(btnShare.textContent).toContain("Compartilhar");

    const btnSalvar = m.alvo.querySelector<HTMLButtonElement>('[aria-label^="Salvar PNG"]')!;
    expect(btnSalvar.textContent?.trim()).toBe("");
    expect(btnSalvar.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");

    // Abre ajustes e confirma ausência do toggle "Meu nome" para mentor (S1)
    const btnAjustar = m.alvo.querySelector<HTMLButtonElement>('[aria-label="Ajustar cartaz"]')!;
    act(() => clicar(btnAjustar));
    expect(m.alvo.textContent).not.toContain("Meu nome");
    expect(m.alvo.textContent).toContain("Story 9:16");

    // Salvar PNG baixa arquivo
    await act(async () => {
      clicar(btnSalvar);
    });
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
    expect(m.alvo.textContent).toContain("PNG salvo");

    // Compartilhar cartaz chama navigator.share — é o botão proeminente
    // com texto visível (o download virou o círculo ao lado).
    await act(async () => {
      clicar(btnShare);
    });
    expect(share).toHaveBeenCalledTimes(1);
  });

  it("com navegação lateral externa, swipe horizontal não troca cena; vertical e toque continuam o player", async () => {
    const navegar = vi.fn();
    const m = montar(
      <StoriesPlayerAgregado
        cenas={obterCenasAgregadasDemo("agregado-jovem")}
        telaInicial="numeros_trilha"
        forcarBackend="poster"
        onNavegarLateral={navegar}
      />,
    );
    desmontar = m.desmontar;
    await act(async () => {});
    const palco = m.alvo.querySelector("main")!;
    Object.defineProperties(palco, {
      setPointerCapture: { value: vi.fn(), configurable: true },
      hasPointerCapture: { value: () => false, configurable: true },
    });
    vi.spyOn(palco, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 320, 568));
    const posicao = () =>
      palco.querySelector('[role="progressbar"][aria-label="Progresso da retrospectiva"]')?.getAttribute("aria-valuenow");
    const inicial = Number(posicao());
    const agora = vi.spyOn(performance, "now");
    let ms = 1200;
    const gesto = (x1: number, y1: number, x2: number, y2: number) => {
      for (const [tipo, x, y] of [
        ["pointerdown", x1, y1],
        ["pointermove", x2, y2],
        ["pointerup", x2, y2],
      ] as const) {
        agora.mockReturnValue(ms);
        const evento = new MouseEvent(tipo, {
          bubbles: true,
          cancelable: true,
          clientX: x,
          clientY: y,
          button: 0,
        });
        Object.defineProperties(evento, {
          pointerId: { value: 1 },
          isPrimary: { value: true },
          pointerType: { value: "touch" },
        });
        act(() => palco.dispatchEvent(evento));
      }
      ms += 500;
    };
    try {
      // Horizontal: só avisa a navegação externa; a cena fica onde estava.
      gesto(300, 400, 190, 402);
      expect(navegar).toHaveBeenLastCalledWith(1);
      expect(posicao()).toBe(String(inicial));

      gesto(100, 400, 215, 402);
      expect(navegar).toHaveBeenLastCalledWith(-1);
      expect(posicao()).toBe(String(inicial));

      // Vertical: continua avançando cena no player.
      gesto(160, 420, 160, 300);
      expect(posicao()).toBe(String(inicial + 1));
      expect(navegar).toHaveBeenCalledTimes(2);

      // Toque na metade direita: também avança cena, não troca de edição.
      gesto(290, 400, 290, 400);
      expect(posicao()).toBe(String(inicial + 2));
      expect(navegar).toHaveBeenCalledTimes(2);
    } finally {
      agora.mockRestore();
    }
  });

  it("sem a navegação lateral externa, swipe horizontal continua trocando cena", async () => {
    const m = montar(
      <StoriesPlayerAgregado
        cenas={obterCenasAgregadasDemo("agregado-jovem")}
        telaInicial="numeros_trilha"
        forcarBackend="poster"
      />,
    );
    desmontar = m.desmontar;
    await act(async () => {});
    const palco = m.alvo.querySelector("main")!;
    Object.defineProperties(palco, {
      setPointerCapture: { value: vi.fn(), configurable: true },
      hasPointerCapture: { value: () => false, configurable: true },
    });
    const posicao = () =>
      palco.querySelector('[role="progressbar"][aria-label="Progresso da retrospectiva"]')?.getAttribute("aria-valuenow");
    const inicial = Number(posicao());
    for (const [tipo, x] of [
      ["pointerdown", 300],
      ["pointermove", 190],
      ["pointerup", 190],
    ] as const) {
      const evento = new MouseEvent(tipo, {
        bubbles: true,
        cancelable: true,
        clientX: x,
        clientY: 400,
        button: 0,
      });
      Object.defineProperties(evento, {
        pointerId: { value: 1 },
        isPrimary: { value: true },
        pointerType: { value: "touch" },
      });
      act(() => palco.dispatchEvent(evento));
    }
    expect(posicao()).toBe(String(inicial + 1));
  });

  it("o gesto vertical move o conteúdo sem arrastar a textura de fundo",async()=>{
    const m=montar(<StoriesPlayerAgregado cenas={obterCenasAgregadasDemo("agregado-jovem")} telaInicial="numeros_trilha"/>);
    desmontar=m.desmontar;
    await act(async()=>{});
    const palco=m.alvo.querySelector("main")!;
    Object.defineProperty(palco,"setPointerCapture",{value:vi.fn()});
    Object.defineProperty(palco,"hasPointerCapture",{value:()=>false});
    shaderMock.atualizarDeslocamento.mockClear();
    shaderMock.atualizarPonteiro.mockClear();
    for (const [tipo,y] of [["pointerdown",300],["pointermove",225],["pointercancel",220]] as const) {
      const e=new MouseEvent(tipo,{bubbles:true,clientX:130,clientY:y,buttons:1});
      Object.defineProperties(e,{pointerId:{value:7},pointerType:{value:"touch"},isPrimary:{value:true}});
      act(()=>palco.dispatchEvent(e));
    }
    expect(shaderMock.atualizarDeslocamento).not.toHaveBeenCalled();
    expect(shaderMock.atualizarPonteiro).not.toHaveBeenCalled();
  });

  it("toque revela sem pular e respeita controles, pressão longa e cancelamento", async () => {
    const m = montar(
      <StoriesPlayerAgregado
        cenas={obterCenasAgregadasDemo("breve-mentor")}
        telaInicial="numeros_trilha"
      />,
    );
    desmontar = m.desmontar;
    await act(async () => {});
    const palco = m.alvo.querySelector("main")!;
    Object.defineProperty(palco, "hasPointerCapture", { value: () => false });
    vi.spyOn(palco, "getBoundingClientRect").mockReturnValue(new DOMRect(20, 0, 320, 568));
    const agora = vi.spyOn(performance, "now");
    let ms = 1200;
    const tocar = (x: number, alvo: Element = palco, duracao = 50, fim = "pointerup") => {
      for (const tipo of ["pointerdown", fim]) {
        agora.mockReturnValue(ms);
        const evento = new MouseEvent(tipo, { bubbles: true, clientX: x, clientY: 155 });
        Object.defineProperties(evento, { pointerId: { value: 1 }, isPrimary: { value: true } });
        act(() => alvo.dispatchEvent(evento));
        ms += tipo === "pointerdown" ? duracao : 500;
      }
    };
    try {
      const posicao = () => palco.querySelector('[role="progressbar"]')?.getAttribute("aria-valuenow");
      tocar(290, palco.querySelector('button[aria-label="Modo leitura"]')!);
      tocar(290, palco, 420);
      tocar(290, palco, 50, "pointercancel");
      expect(palco.querySelector("[data-resposta]")).toBeNull();
      tocar(290);
      expect(posicao()).toBe("3");
      expect(palco.querySelector("[data-rede-encontros]")?.getAttribute("data-rede-encontros")).toBe("4");
      tocar(290);
      expect(posicao()).toBe("4");
      tocar(75);
      expect(posicao()).toBe("3");
    } finally {
      agora.mockRestore();
    }
  });

  it("renderiza CenaCompetencias (não nula), dispara ripple B2 no toque e alterna para Modo leitura", async () => {
    const cenas = obterCenasAgregadasDemo("agregado-mentor");
    const m = montar(
      <StoriesPlayerAgregado
        cenas={cenas}
        telaInicial="competencias"
        forcarBackend="auto"
      />,
    );
    desmontar = m.desmontar;
    await act(async () => {});

    expect(m.alvo.querySelector("[data-preludio]")?.textContent).toContain("como se avaliou?");
    expect(m.alvo.querySelector('[data-competencias="true"]')).toBeNull();
    act(() => { window.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight" })); });
    expect(m.alvo.querySelector('[data-competencias="true"]')).not.toBeNull();
    expect(m.alvo.textContent).toContain("Quatro competências viraram “já faço bem”");
    // A roda tem uma fatia tocável por competência; tocar mostra o começo e o agora.
    const fatias = m.alvo.querySelectorAll<SVGPathElement>('[data-competencias="true"] [role="button"]');
    expect(fatias).toHaveLength(10);
    act(() => { fatias[7].dispatchEvent(new MouseEvent("click", { bubbles: true })); });
    expect(fatias[7].getAttribute("aria-pressed")).toBe("true");
    expect(m.alvo.querySelector('[aria-live="polite"]')?.textContent).toBe(
      "Cumprir combinados e avisar com antecedência quando preciso remarcar. No começo: Já faço bem. Agora: Preciso desenvolver.",
    );

    const palco = m.alvo.querySelector("main")!;
    vi.spyOn(palco, "getBoundingClientRect").mockReturnValue({
      left: 0,
      top: 0,
      width: 400,
      height: 800,
      right: 400,
      bottom: 800,
      x: 0,
      y: 0,
      toJSON: () => {},
    });
    act(() => {
      const ev = new MouseEvent("pointerdown", {
        bubbles: true,
        cancelable: true,
        clientX: 200,
        clientY: 400,
        button: 0,
      });
      Object.defineProperties(ev, {
        pointerId: { value: 1 },
        isPrimary: { value: true },
      });
      palco.dispatchEvent(ev);
    });
    expect(shaderMock.dispararRipple).toHaveBeenCalledTimes(1);

    // Alterna para Modo leitura e confirma bloco de competências também no linear
    const btnLeitura = m.alvo.querySelector<HTMLButtonElement>('[aria-label="Modo leitura"]')!;
    act(() => clicar(btnLeitura));
    expect(m.alvo.querySelector('[aria-label="Modo leitura da retrospectiva"]')).not.toBeNull();
    expect(m.alvo.textContent).toContain("5/10");
    expect(m.alvo.textContent).toContain("8/10");
    expect(m.alvo.textContent).toContain("Sustentar o silêncio quando o outro está pensando");
  });

  it("EdicaoAgregada embutida (ocultarFechar) não sequestra ArrowRight/ArrowLeft da fila de revisão", async () => {
    const cenas = obterCenasAgregadasDemo("agregado-mentor");
    const aoTeclarFila = vi.fn();
    window.addEventListener("keydown", aoTeclarFila);

    try {
      const m = montar(
        <EdicaoAgregada cenas={cenas} sairPara="/retrospectivas" ocultarFechar />,
      );
      desmontar = m.desmontar;
      await act(async () => {});

      const ev = new KeyboardEvent("keydown", {
        key: "ArrowRight",
        bubbles: true,
        cancelable: true,
      });
      act(() => {
        window.dispatchEvent(ev);
      });

      expect(ev.defaultPrevented).toBe(false);
      expect(aoTeclarFila).toHaveBeenCalledTimes(1);
    } finally {
      window.removeEventListener("keydown", aoTeclarFila);
    }
  });
});
