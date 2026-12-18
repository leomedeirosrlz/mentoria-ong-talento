// @vitest-environment jsdom

import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CARTAZ_AGREGADO_INICIAL,
  imprimirCartazAgregado,
  modelosDoCartazAgregado,
  tintaDoCartazAgregado,
  type ModeloCartazAgregado,
  type PreferenciasCartazAgregado,
} from "@/components/retrospectiva/cartaz-agregado";
import { CenaCardFinalAgregado } from "@/components/retrospectiva/cena-card-final-agregado";
import type {
  CartaoEdicao,
  CartaoEdicaoJovem,
  CartaoEdicaoMentor,
} from "@/lib/retrospectiva-edicao-cenas";
import type { DestaquesCartaoAgregado } from "@/lib/retrospectiva-agregada-telas";
import type { InstanciaRetroShader } from "@/lib/retrospectiva-shader/engine";
import { PALETAS_CARTAZ } from "@/components/retrospectiva/cartaz-impresso";
import { montar } from "./dom";

const shaderMock = {
  atualizarPonteiro: vi.fn(),
  atualizarDeslocamento: vi.fn(),
  dispararRipple: vi.fn(),
  atualizarCena: vi.fn(),
  atualizarProgressoCena: vi.fn(),
  definirAtivo: vi.fn(),
  definirTempoFixo: vi.fn(),
  capturarFrame: vi.fn(async () => null),
  lerEstado: vi.fn(() => ({
    backend: "webgl2" as const,
    nivel: "T2" as const,
    fpsEstimado: 60,
    p95Ms: 8,
  })),
  dispose: vi.fn(),
};

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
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

function cartaoJovem(
  overrides: Partial<CartaoEdicaoJovem> = {},
): CartaoEdicaoJovem {
  return {
    papel: "jovem",
    nome: "Bia",
    realizados: 14,
    encontrosDpp: 14,
    sessoesEspecialista: 0,
    periodo: { inicio: "2026-02-12", fim: "2026-11-19" },
    fase: "completa",
    rotuloFase: null,
    jornadas: 1,
    ...overrides,
  };
}

function cartaoMentor(
  overrides: Partial<CartaoEdicaoMentor> = {},
): CartaoEdicaoMentor {
  return {
    papel: "mentor",
    nome: null,
    realizados: 14,
    encontrosDpp: 14,
    sessoesEspecialista: 0,
    periodo: { inicio: "2026-02-12", fim: "2026-11-19" },
    fase: "completa",
    rotuloFase: null,
    ...overrides,
  };
}

function destaques(
  overrides: Partial<DestaquesCartaoAgregado> = {},
): DestaquesCartaoAgregado {
  return {
    horas: null,
    combinadosFeitos: 0,
    temasDestaque: [],
    primeiraDataIso: "2026-02-12",
    metasAtingidas: 0,
    metasTotal: 0,
    ...overrides,
  };
}

describe("modelosDoCartazAgregado", () => {
  it("jovem começa na jornada e não oferece modelo de visão", () => {
    const modelos = modelosDoCartazAgregado(cartaoJovem(), destaques());

    expect(modelos.map((m) => m.id)).toEqual(["jornada", "travessia"]);
  });

  it("mentor chama a jornada de Minha prática", () => {
    const modelos = modelosDoCartazAgregado(cartaoMentor(), destaques());

    expect(modelos.find((m) => m.id === "jornada")?.nome).toBe("Minha prática");
  });

  it("troca o cartaz Do papel pelo de metas quando metas atingidas superam combinados", () => {
    const modelos = modelosDoCartazAgregado(
      cartaoJovem(),
      destaques({
        combinadosFeitos: 1,
        metasAtingidas: 2,
        metasTotal: 5,
        temasDestaque: ["Carreira"],
        horas: { minutos: 1160, encontros: 14, escopo: "programa" },
      }),
    );
    expect(modelos.map((m) => m.id)).toEqual([
      "jornada",
      "travessia",
      "metas",
      "temas",
      "horas",
    ]);
    expect(modelos.find((m) => m.id === "metas")?.nome).toBe("Do plano");
  });

  it("mantém combinados quando combinados empatam ou superam as metas, e nenhum com ambos zerados", () => {
    const empate = modelosDoCartazAgregado(
      cartaoMentor(),
      destaques({ combinadosFeitos: 2, metasAtingidas: 2, metasTotal: 5 }),
    );
    expect(empate.map((m) => m.id)).toContain("combinados");
    expect(empate.map((m) => m.id)).not.toContain("metas");

    const supera = modelosDoCartazAgregado(
      cartaoMentor(),
      destaques({ combinadosFeitos: 3, metasAtingidas: 2, metasTotal: 5 }),
    );
    expect(supera.map((m) => m.id)).toContain("combinados");
    expect(supera.map((m) => m.id)).not.toContain("metas");

    const zerados = modelosDoCartazAgregado(cartaoJovem(), destaques());
    expect(zerados.map((m) => m.id)).toEqual(["jornada", "travessia"]);

    const semTotal = modelosDoCartazAgregado(
      cartaoJovem(),
      destaques({ combinadosFeitos: 0, metasAtingidas: 2, metasTotal: 0 }),
    );
    expect(semTotal.map((m) => m.id)).not.toContain("metas");
    expect(semTotal.map((m) => m.id)).not.toContain("combinados");

    const mentorMetas = modelosDoCartazAgregado(
      cartaoMentor(),
      destaques({ combinadosFeitos: 0, metasAtingidas: 2, metasTotal: 5 }),
    );
    expect(mentorMetas.find((m) => m.id === "metas")?.nome).toBe("Metas da prática");
  });
});

describe("cartaz de metas e rótulos dos temas", () => {
  it.each(["9:16", "1:1"] as const)(
    "em %s mostra a contagem de metas, estrelas e frase sem combinados",
    (formato) => {
      const textos = imprimirComColeta(
        cartaoJovem(),
        destaques({ combinadosFeitos: 1, metasAtingidas: 2, metasTotal: 5 }),
        { ...CARTAZ_AGREGADO_INICIAL, modelo: "metas", formato },
      );
      const tudo = textos.join(" | ");
      expect(tudo).toContain("Metas do");
      expect(tudo).toContain("plano");
      expect(tudo).toContain("2 de 5");
      expect(tudo).toContain("metas do plano alcançadas");
      expect(tudo).not.toContain("combinado");
    },
  );

  it("traduz chaves técnicas dos temas no cartaz O que moveu", () => {
    const textos = imprimirComColeta(
      cartaoJovem(),
      destaques({ temasDestaque: ["pdm", "bem_estar", "carreira"] }),
      { ...CARTAZ_AGREGADO_INICIAL, modelo: "temas", formato: "9:16" },
    );
    const tudo = textos.join(" ");
    expect(tudo).toContain("Projeto de vida");
    expect(tudo).toContain("Saúde e bem-estar");
    expect(tudo).toContain("Carreira e futuro");
    expect(tudo).not.toContain("bem_estar");
    expect(textos.some((t) => t.includes("pdm"))).toBe(false);
  });
});

describe("modelo de horas do cartaz agregado", () => {
  const horas = { minutos: 1160, encontros: 14, escopo: "programa" } as const;

  it("só existe quando há horas, para jovem e mentor", () => {
    expect(
      modelosDoCartazAgregado(cartaoJovem(), destaques()).map((m) => m.id),
    ).not.toContain("horas");
    expect(
      modelosDoCartazAgregado(cartaoMentor(), destaques()).map((m) => m.id),
    ).not.toContain("horas");
    for (const cartao of [cartaoJovem(), cartaoMentor()]) {
      expect(
        modelosDoCartazAgregado(cartao, destaques({ horas })).map((m) => m.id),
      ).toContain("horas");
    }
  });

  it.each(["9:16", "1:1"] as const)(
    "desenha só o número e o rótulo em %s",
    (formato) => {
      const textos = imprimirComColeta(
        cartaoJovem({ nome: "Bia" }),
        destaques({ horas }),
        { ...CARTAZ_AGREGADO_INICIAL, modelo: "horas", formato, nome: false },
      );

      expect(textos).toContain("Horas de conversa");
      expect(textos).toContain("no programa");
      expect(textos).toContain("horas e 20 minutos");
      expect(textos.filter((t) => /^\d$/.test(t))).toEqual(["1", "9"]);
    },
  );

  it("usa o singular e passa para minutos abaixo de uma hora", () => {
    const um = imprimirComColeta(
      cartaoJovem(),
      destaques({ horas: { minutos: 60, encontros: 1, escopo: "mentoria" } }),
      { ...CARTAZ_AGREGADO_INICIAL, modelo: "horas" },
    );
    expect(um).toContain("hora");
    expect(um).toContain("na mentoria");

    const curto = imprimirComColeta(
      cartaoJovem(),
      destaques({ horas: { minutos: 45, encontros: 1, escopo: "programa" } }),
      { ...CARTAZ_AGREGADO_INICIAL, modelo: "horas" },
    );
    expect(curto).toContain("minutos");
    expect(curto.filter((t) => /^\d$/.test(t))).toEqual(["4", "5"]);
  });

  it("mentor não leva nome e diz que deu as sessões como especialista", () => {
    const textos = imprimirComColeta(
      cartaoMentor(),
      destaques({
        horas: { minutos: 1380, encontros: 12, escopo: "especialista" },
      }),
      { ...CARTAZ_AGREGADO_INICIAL, modelo: "horas", nome: true },
    );

    expect(textos).toContain("como especialista");
    expect(textos).toContain("horas");
    expect(textos).not.toContain("Bia");
    expect(textos).not.toContain("com especialistas");
  });

  it("jovem no escopo especialista diz com especialistas", () => {
    const textos = imprimirComColeta(
      cartaoJovem(),
      destaques({
        horas: { minutos: 240, encontros: 3, escopo: "especialista" },
      }),
      { ...CARTAZ_AGREGADO_INICIAL, modelo: "horas" },
    );

    expect(textos).toContain("com especialistas");
  });
});

function mockCanvas2dComColeta() {
  const textos: string[] = [];
  const desenhos: Array<{ texto: string; cor: string; fonte: string }> = [];
  const transformacoes: number[][] = [];
  const estado = { font: "" };
  const ctx = {
    scale: vi.fn(),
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
    createImageData: vi.fn(() => ({
      data: new Uint8ClampedArray(96 * 96 * 4),
    })),
    putImageData: vi.fn(),
    measureText: vi.fn((texto: string) => {
      const encontrado = /(\d+(?:\.\d+)?)px/.exec(estado.font);
      const tam = encontrado ? Number(encontrado[1]) : 10;
      return { width: texto.length * tam * 0.52 };
    }),
    transform: vi.fn((...m: number[]) => {
      transformacoes.push(m);
    }),
    fillText: vi.fn((texto: string) => {
      textos.push(texto);
      desenhos.push({ texto, cor: ctx.fillStyle, fonte: estado.font });
    }),
    get font() {
      return estado.font;
    },
    set font(valor: string) {
      estado.font = valor;
    },
    fillStyle: "",
    strokeStyle: "",
    textAlign: "left",
    globalAlpha: 1,
    globalCompositeOperation: "source-over",
    lineJoin: "round",
    lineCap: "round",
    lineWidth: 1,
  };
  return { ctx, textos, desenhos, transformacoes };
}

function imprimirDetalhado(
  payload: CartaoEdicao,
  destaquesDoCartaz: DestaquesCartaoAgregado,
  escolha: PreferenciasCartazAgregado,
  escala = 1,
): ReturnType<typeof mockCanvas2dComColeta> {
  const coleta = mockCanvas2dComColeta();
  const { ctx } = coleta;
  const Path2DOriginal = globalThis.Path2D;
  (globalThis as unknown as { Path2D: unknown }).Path2D = class {
    constructor() {}
  };
  try {
    const canvas = document.createElement("canvas");
    vi.spyOn(canvas, "getContext").mockReturnValue(
      ctx as unknown as CanvasRenderingContext2D,
    );
    const ok = imprimirCartazAgregado(
      canvas,
      payload,
      destaquesDoCartaz,
      escolha,
      escala,
    );
    expect(ok).toBe(true);
    return coleta;
  } finally {
    (globalThis as unknown as { Path2D: unknown }).Path2D = Path2DOriginal;
  }
}


function imprimirComColeta(
  payload: CartaoEdicao,
  destaquesDoCartaz: DestaquesCartaoAgregado,
  escolha: PreferenciasCartazAgregado,
  escala = 1,
): string[] {
  return imprimirDetalhado(payload, destaquesDoCartaz, escolha, escala).textos;
}

describe("imprimirCartazAgregado", () => {
  it.each(["9:16", "1:1"] as const)(
    "jovem misto em %s desenha as duas medidas rotuladas e nunca um +",
    (formato) => {
      const textos = imprimirComColeta(
        cartaoJovem({
          encontrosDpp: 14,
          sessoesEspecialista: 4,
          realizados: 18,
        }),
        destaques(),
        { ...CARTAZ_AGREGADO_INICIAL, modelo: "jornada", formato },
      );

      expect(textos).toContain("encontros");
      expect(textos).toContain("de mentoria");
      expect(textos).toContain("sessões");
      expect(textos).toContain("com especialista");
      expect(textos.some((texto) => texto.trim() === "+")).toBe(false);
    },
  );

  it("singular desenha encontro e sessão quando há uma de cada", () => {
    const textos = imprimirComColeta(
      cartaoJovem({
        encontrosDpp: 1,
        sessoesEspecialista: 1,
        realizados: 1,
      }),
      destaques(),
      { ...CARTAZ_AGREGADO_INICIAL, modelo: "jornada", formato: "9:16" },
    );

    expect(textos).toContain("encontro");
    expect(textos).toContain("sessão");
    expect(textos).toContain("de mentoria");
    expect(textos).toContain("com especialista");
    expect(textos).not.toContain("encontros");
    expect(textos).not.toContain("sessões");
  });

  it("mentor misto rotula as sessões que deu como especialista", () => {
    const textos = imprimirComColeta(
      cartaoMentor({
        encontrosDpp: 14,
        sessoesEspecialista: 4,
        realizados: 18,
      }),
      destaques(),
      { ...CARTAZ_AGREGADO_INICIAL, modelo: "jornada", formato: "9:16" },
    );

    expect(textos).toContain("como especialista");
    expect(textos).not.toContain("com especialista");
  });
});

const MODELOS_PARA_MARCA: ModeloCartazAgregado[] = [
  "jornada",
  "travessia",
  "combinados",
  "metas",
  "temas",
  "horas",
];

describe("marca Realiza.vc no cartaz", () => {
  it.each(MODELOS_PARA_MARCA.flatMap((m) => (["9:16", "1:1"] as const).map((f) => [m, f] as const)))(
    "modelo %s em %s escreve REALIZA, ponto amarelo e VC verde em Mitr 700, inclinados",
    (modelo, formato) => {
      const { desenhos, transformacoes } = imprimirDetalhado(
        cartaoJovem(),
        destaques({
          combinadosFeitos: 3,
          temasDestaque: ["Carreira", "Portfólio"],
          horas: { minutos: 1160, encontros: 14, escopo: "programa" },
        }),
        { ...CARTAZ_AGREGADO_INICIAL, modelo, formato },
      );

      const tinta = tintaDoCartazAgregado(modelo, "jovem");
      const real = desenhos.find((d) => d.texto === "REALIZA");
      const ponto = desenhos.find((d) => d.texto === ".");
      const vc = desenhos.find((d) => d.texto === "VC");

      expect(real).toBeDefined();
      expect(ponto?.cor).toBe("#ffd531");
      expect(vc?.cor).toBe("#a0c644");
      for (const parte of [real, ponto, vc]) {
        expect(parte?.fonte).toMatch(/^700 \d+(\.\d+)?px .*Mitr/);
        expect(parte?.fonte).not.toContain("italic");
      }
      // Sem placa, REALIZA usa a tinta do cartaz; com placa, o papel claro.
      expect([tinta.tinta, "#f3f4ef"]).toContain(real?.cor);
      const inclinacao = transformacoes.find((m) => m[2] < 0);
      expect(inclinacao?.[0]).toBe(1);
      expect(inclinacao?.[2]).toBeCloseTo(-Math.tan((12 * Math.PI) / 180), 5);
      expect(desenhos.some((d) => d.texto === "Realiza.vc")).toBe(false);
    },
  );

  it("em fundo escuro REALIZA usa a tinta clara do cartaz", () => {
    const { desenhos } = imprimirDetalhado(
      cartaoJovem(),
      destaques(),
      {
        ...CARTAZ_AGREGADO_INICIAL,
        modelo: "travessia",
        formato: "9:16",
        cores: { travessia: "petroleo" },
      },
    );

    expect(desenhos.find((d) => d.texto === "REALIZA")?.cor).toBe(
      PALETAS_CARTAZ.petroleo.tinta,
    );
  });

  it("nenhum texto da visão aparece no cartaz", () => {
    const { textos } = imprimirDetalhado(cartaoJovem(), destaques(), {
      ...CARTAZ_AGREGADO_INICIAL,
      modelo: "jornada",
      formato: "9:16",
    });
    const tudo = textos.join(" ");

    expect(tudo).not.toContain("Minha visão");
    expect(tudo).not.toContain("“");
    expect(tudo).not.toContain("”");
  });
});

let desmontar: (() => void) | undefined;

beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
});

afterEach(() => {
  desmontar?.();
  desmontar = undefined;
  vi.restoreAllMocks();
});

describe("CenaCardFinalAgregado", () => {
  it("jovem começa no slide da jornada e não renderiza slide de visão", async () => {
    const m = montar(
      <CenaCardFinalAgregado
        parado
        payload={cartaoJovem()}
        destaques={destaques()}
      />,
    );
    desmontar = m.desmontar;
    await act(async () => {});

    const canvasJornada = m.alvo.querySelector<HTMLCanvasElement>(
      'canvas[data-arte="jornada"]',
    );
    expect(canvasJornada?.closest("button")?.getAttribute("aria-pressed")).toBe(
      "true",
    );
    expect(m.alvo.querySelector('canvas[data-arte="visao"]')).toBeNull();
    expect(m.alvo.querySelector("footer")?.textContent).toContain(
      "Minha jornada",
    );
  });

  it("mentor começa na jornada e vê Minha prática", async () => {
    const m = montar(
      <CenaCardFinalAgregado
        parado
        payload={cartaoMentor()}
        destaques={destaques()}
      />,
    );
    desmontar = m.desmontar;
    await act(async () => {});

    expect(m.alvo.querySelector("footer")?.textContent).toContain(
      "Minha prática",
    );
  });

  it("descrição acessível do cartaz de metas e dos temas usa rótulos legíveis", async () => {
    const m = montar(
      <CenaCardFinalAgregado
        parado
        payload={cartaoJovem()}
        destaques={destaques({
          combinadosFeitos: 1,
          metasAtingidas: 2,
          metasTotal: 5,
          temasDestaque: ["pdm", "bem_estar", "carreira"],
        })}
      />,
    );
    desmontar = m.desmontar;
    await act(async () => {});

    const metas = m.alvo.querySelector<HTMLButtonElement>(
      'canvas[data-arte="metas"]',
    );
    expect(metas?.closest("button")?.getAttribute("aria-label")).toContain(
      "2 de 5 metas do plano alcançadas",
    );
    const temas = m.alvo.querySelector<HTMLButtonElement>(
      'canvas[data-arte="temas"]',
    );
    const ariaTemas = temas?.closest("button")?.getAttribute("aria-label") ?? "";
    expect(ariaTemas).toContain("Projeto de vida (PDM)");
    expect(ariaTemas).toContain("Saúde e bem-estar");
    expect(ariaTemas).toContain("Carreira e futuro");
    expect(ariaTemas).not.toContain("bem_estar");
  });
});
