// @vitest-environment jsdom

import { readFileSync } from "node:fs";
import path from "node:path";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { obterCenasAgregadasDemo } from "@/components/retrospectiva/fixtures-demo";
import { FilaRevisaoRetrospectivas } from "@/components/retrospectiva/fila-revisao";
import {
  consolidarUltimaVersaoPorEdicao,
  indiceInicialDaFila,
  indiceProximaPendente,
  resumoProgressoFila,
  type ItemFilaRevisao,
  type VersaoCoordenacaoBruta,
} from "@/lib/retrospectiva-fila-progresso";
import type { Json } from "@/lib/database.types";
import type { InstanciaRetroShader } from "@/lib/retrospectiva-shader/engine";
import { assentar, clicar, digitar, montar, submeter } from "./dom";

const mocks = vi.hoisted(() => ({
  refresh: vi.fn(),
  push: vi.fn(),
  aprovar: vi.fn(async () => ({ ok: true as const })),
  publicar: vi.fn(async () => ({ ok: true as const })),
  rejeitar: vi.fn(async () => ({ ok: true as const })),
  omitir: vi.fn(async () => ({ ok: true as const })),
  regenerar: vi.fn(async () => ({ ok: true as const })),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    refresh: mocks.refresh,
    push: mocks.push,
  }),
}));

vi.mock("@/lib/actions-retrospectiva-fila", () => ({
  aprovarRetrospectiva: mocks.aprovar,
  publicarRetrospectiva: mocks.publicar,
  rejeitarRetrospectiva: mocks.rejeitar,
  omitirConectorRetrospectiva: mocks.omitir,
  regenerarRetrospectiva: mocks.regenerar,
}));

const shaderMock: InstanciaRetroShader = {
  atualizarPonteiro: vi.fn(),
  atualizarDeslocamento: vi.fn(),
  dispararRipple: vi.fn(),
  atualizarCena: vi.fn(),
  atualizarProgressoCena: vi.fn(),
  definirAtivo: vi.fn(),
  definirTempoFixo: vi.fn(),
  capturarFrame: vi.fn(async () => null),
  lerEstado: vi.fn(() => ({
    backend: "poster" as const,
    nivel: "T0" as const,
    fpsEstimado: 60,
    p95Ms: 4,
  })),
  dispose: vi.fn(),
};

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

function montarJsonDeCenas(modo: "agregado-jovem" | "agregado-mentor"): Json {
  const sequencia = obterCenasAgregadasDemo(modo);
  return {
    sequencia,
    conectores: [],
    omissoesConectores: [],
    cenasSuprimidas: [],
    omissoesCopy: [],
    copyPorCapitulo: [],
    checklist: [],
    slotsPendentes: [],
  } as unknown as Json;
}

function itemFila(
  parcial: Partial<ItemFilaRevisao> & {
    id: string;
    papel_leitura: "jovem" | "mentor";
  },
): ItemFilaRevisao {
  const modo =
    parcial.papel_leitura === "mentor" ? "agregado-mentor" : "agregado-jovem";
  return {
    versao: 1,
    montagem_cenas: montarJsonDeCenas(modo),
    estado: "rascunho",
    motivo_rejeicao: null,
    conectorOmitido: false,
    gerado_em: "2026-12-15T16:00:00Z",
    criado_em: "2026-12-15T16:00:00Z",
    leitor_nome:
      parcial.papel_leitura === "mentor" ? "Mentor Teste" : "Jovem Teste",
    publicadaAnterior: null,
    ...parcial,
  };
}

let desmontar: (() => void) | undefined;

beforeEach(() => {
  vi.clearAllMocks();
  window.history.replaceState(null, "", "/retrospectivas");
  if (!HTMLDialogElement.prototype.showModal) {
    HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
      this.setAttribute("open", "");
    };
  }
  if (!HTMLDialogElement.prototype.close) {
    HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
      this.removeAttribute("open");
    };
  }
});

afterEach(() => {
  desmontar?.();
  desmontar = undefined;
});

describe("progresso persistido da fila de revisão", () => {
  it("consolida última versão por edição e mantém ordem determinística após decisão", () => {
    const base: Omit<VersaoCoordenacaoBruta, "id" | "versao" | "estado" | "criado_em"> = {
      leitor_profile_id: "prof-1",
      papel_leitura: "mentor",
      edicao_key: "ed-1",
      fontes_hash: "h1",
      fatos_snapshot: {} as Json,
      montagem_cenas: { checklist: [{ id: "c1", ok: true }] } as unknown as Json,
      motivo_rejeicao: null,
      gerado_em: "2026-12-15T16:00:00Z",
    };
    const lista = consolidarUltimaVersaoPorEdicao([
      { ...base, id: "g-1-v1", versao: 1, estado: "rejeitada", criado_em: "2026-12-15T16:00:00Z" },
      { ...base, id: "g-1-v2", versao: 2, estado: "revisada", criado_em: "2026-12-15T16:10:00Z" },
      {
        ...base,
        id: "g-2-v1",
        leitor_profile_id: "prof-2",
        papel_leitura: "jovem",
        edicao_key: "ed-2",
        versao: 1,
        estado: "rascunho",
        criado_em: "2026-12-15T16:05:00Z",
        montagem_cenas: { checklist: [{ id: "c1", ok: false }] } as unknown as Json,
      },
    ]);

    expect(lista.map((x) => x.id)).toEqual(["g-2-v1", "g-1-v2"]);
    expect(lista[1].estado).toBe("revisada");
  });

  it("calcula resumo, próxima pendente pulando decididos e posição inicial", () => {
    const itens = [
      itemFila({ id: "a", papel_leitura: "mentor", estado: "revisada" }),
      itemFila({ id: "b", papel_leitura: "jovem", estado: "rejeitada" }),
      itemFila({ id: "c", papel_leitura: "jovem", estado: "rascunho", conectorOmitido: true }),
      itemFila({ id: "d", papel_leitura: "mentor", estado: "publicada" }),
    ];

    expect(resumoProgressoFila(itens, 0)).toEqual({
      total: 4,
      posicao: 1,
      pendentes: 1,
      aprovadas: 1,
      publicadas: 1,
      rejeitadas: 1,
      decididas: 3,
      comConectorOmitido: 1,
    });
    expect(indiceProximaPendente(itens, 0)).toBe(2);
    expect(indiceProximaPendente(itens, 2)).toBeNull();
    expect(indiceInicialDaFila(itens, "b")).toBe(1);
    expect(indiceInicialDaFila(itens, null)).toBe(2);
  });
});

describe("modo de revisão imersivo na fila", () => {
  it("abre o StoriesPlayerAgregado, navega cenas sem conflito e alterna itens sem sair do modo", async () => {
    const itens = [
      itemFila({ id: "item-mentor", papel_leitura: "mentor", leitor_nome: "QA Mentor" }),
      itemFila({ id: "item-jovem", papel_leitura: "jovem", leitor_nome: "QA Jovem" }),
    ];
    const m = montar(<FilaRevisaoRetrospectivas itens={itens} />);
    desmontar = m.desmontar;

    const abrirBtn = Array.from(m.alvo.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Modo imersivo"),
    );
    expect(abrirBtn).toBeTruthy();
    await act(async () => {
      clicar(abrirBtn!);
    });
    await assentar();

    const dialogo = m.alvo.querySelector("dialog[open]") as HTMLDialogElement | null;
    expect(dialogo).toBeTruthy();
    expect(dialogo?.textContent).toContain("1 de 2");
    expect(dialogo?.textContent).toContain("QA Mentor");
    expect(window.location.search).toContain("modo=imersivo");
    expect(window.location.search).toContain("item=item-mentor");

    const barraCenaInicial = () =>
      dialogo?.querySelector('[role="progressbar"][aria-label="Progresso da retrospectiva"]');
    expect(barraCenaInicial()?.getAttribute("aria-valuenow")).toBe("1");

    // Durante a formação da abertura, o primeiro ArrowRight entrega o convite
    // em vez de pular a abertura inteira: a cena continua a 1.
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    });
    await assentar();
    expect(barraCenaInicial()?.getAttribute("aria-valuenow")).toBe("1");

    // Com o convite na tela, ArrowRight simples avança a CENA do player e NÃO
    // troca item nem dispara ação (passada a trava anti-duplo-toque).
    await act(async () => {
      await new Promise((r) => setTimeout(r, 400));
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    });
    await assentar();
    expect(barraCenaInicial()?.getAttribute("aria-valuenow")).toBe("2");
    expect(dialogo?.textContent).toContain("1 de 2");
    expect(mocks.aprovar).not.toHaveBeenCalled();
    expect(mocks.rejeitar).not.toHaveBeenCalled();

    // Shift+ArrowRight (ou ']') troca para o PRÓXIMO item e reinicia o player limpo na cena 1
    await act(async () => {
      window.dispatchEvent(
        new KeyboardEvent("keydown", { key: "ArrowRight", shiftKey: true, bubbles: true }),
      );
    });
    await assentar();
    expect(dialogo?.textContent).toContain("2 de 2");
    expect(dialogo?.textContent).toContain("QA Jovem");
    expect(barraCenaInicial()?.getAttribute("aria-valuenow")).toBe("1");

    // Voltar à fila cai exatamente no item selecionado (item-jovem)
    const sairBtn = dialogo?.querySelector('button[aria-label="Voltar à fila"]');
    expect(sairBtn).toBeTruthy();
    await act(async () => {
      clicar(sairBtn!);
    });
    await assentar();
    expect(m.alvo.querySelector("dialog[open]")).toBeNull();
    expect(m.alvo.textContent).toContain("2 de 2");
    expect(m.alvo.textContent).toContain("QA Jovem");
    expect(window.location.search).toBe("?item=item-jovem");
  });

  it("aprovar dentro do modo imersivo avança para a próxima pendente e rejeitar exige motivo", async () => {
    const itens = [
      itemFila({ id: "item-1", papel_leitura: "mentor", leitor_nome: "Mentor Um" }),
      itemFila({ id: "item-2", papel_leitura: "jovem", leitor_nome: "Jovem Dois" }),
    ];
    const m = montar(<FilaRevisaoRetrospectivas itens={itens} modoInicial />);
    desmontar = m.desmontar;
    await assentar();

    const dialogo = m.alvo.querySelector("dialog[open]") as HTMLDialogElement;
    const aprovarBtn = Array.from(dialogo.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Aprovar"),
    );
    await act(async () => {
      clicar(aprovarBtn!);
    });
    await assentar();

    expect(mocks.aprovar).toHaveBeenCalledWith("item-1");
    expect(mocks.refresh).toHaveBeenCalled();
    expect(dialogo.textContent).toContain("2 de 2");
    expect(dialogo.textContent).toContain("Jovem Dois");

    // Rejeitar exige abrir motivo e preencher >= 3 chars
    const rejeitarBtn = Array.from(dialogo.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Rejeitar"),
    );
    await act(async () => {
      clicar(rejeitarBtn!);
    });
    await assentar();
    expect(mocks.rejeitar).not.toHaveBeenCalled();

    const textarea = dialogo.querySelector("#motivo-rejeicao-imersivo") as HTMLTextAreaElement;
    const form = textarea.closest("form")!;
    await act(async () => {
      digitar(textarea, "Ajustar texto de abertura");
    });
    await act(async () => {
      submeter(form);
    });
    await assentar();
    expect(mocks.rejeitar).toHaveBeenCalledWith("item-2", "Ajustar texto de abertura");
  });

  it("ocupa a tela inteira com controles flutuantes que recolhem para mostrar a cena toda", async () => {
    const itens = [
      itemFila({ id: "item-1", papel_leitura: "mentor", leitor_nome: "Mentor Um" }),
      itemFila({ id: "item-2", papel_leitura: "jovem", leitor_nome: "Jovem Dois" }),
    ];
    const m = montar(<FilaRevisaoRetrospectivas itens={itens} modoInicial />);
    desmontar = m.desmontar;
    await assentar();

    const dialogo = m.alvo.querySelector("dialog[open]") as HTMLDialogElement;
    // Sem barra fixa em cima nem embaixo roubando altura do palco.
    expect(dialogo.querySelector(":scope > header, :scope > footer")).toBeNull();
    expect(dialogo.className).toContain("h-dvh");
    const palco = dialogo.querySelector("[data-modo-retro]")!;
    expect(palco.parentElement?.className).toContain("absolute inset-0");

    const controles = dialogo.querySelector("[data-controles-revisao]")!;
    expect(controles.getAttribute("data-controles-revisao")).toBe("abertos");
    expect(controles.className).toContain("absolute");
    expect(controles.className).toContain("safe-area-inset-bottom");
    // Sem box-mãe de vidro em volta de todos os controles: clusters separados.
    expect(controles.className).not.toContain("backdrop-blur");
    expect(controles.className).not.toContain("rounded-[24px]");
    expect(dialogo.querySelectorAll("[data-cluster-revisao]").length).toBeGreaterThanOrEqual(2);

    const recolher = dialogo.querySelector(
      'button[aria-label="Recolher controles da revisão"]',
    )!;
    await act(async () => {
      clicar(recolher);
    });
    await assentar();
    expect(controles.getAttribute("data-controles-revisao")).toBe("recolhidos");
    expect(
      Array.from(dialogo.querySelectorAll("button")).some((b) =>
        b.textContent?.includes("Aprovar"),
      ),
    ).toBe(false);
    // O resumo recolhido ainda diz onde a revisão está, com nome e papel,
    // sem o selo "Pendente" em rascunho.
    const mostrar = dialogo.querySelector(
      'button[aria-label="Mostrar controles da revisão"]',
    )!;
    expect(mostrar.textContent).toContain("1 de 2");
    expect(mostrar.textContent).toContain("Mentor Um");
    expect(mostrar.textContent).toContain("Mentor");
    expect(mostrar.textContent).not.toMatch(/pendente/i);
    // O fundo escuro de CRISTAL precisa vencer bg-white/8 de PILULA no merge.
    expect(mostrar.className).toContain("bg-[rgba(14,22,22,0.78)]");
    expect(mostrar.className).not.toContain("bg-white/8");

    // Rejeitar por atalho com os controles recolhidos ainda mostra o motivo.
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "r", bubbles: true }));
    });
    await assentar();
    expect(dialogo.querySelector("#motivo-rejeicao-imersivo")).toBeTruthy();

    await act(async () => {
      clicar(mostrar);
    });
    await assentar();
    expect(controles.getAttribute("data-controles-revisao")).toBe("abertos");
    expect(
      Array.from(dialogo.querySelectorAll("button")).some((b) =>
        b.textContent?.includes("Aprovar"),
      ),
    ).toBe(true);
  });

  it("dá destaque ao nome e papel Mentor/Mentorado sem selo Pendente em rascunho", async () => {
    const itens = [
      itemFila({ id: "item-mentor", papel_leitura: "mentor", leitor_nome: "Mentor Um" }),
      itemFila({ id: "item-jovem", papel_leitura: "jovem", leitor_nome: "Jovem Dois" }),
    ];
    const m = montar(<FilaRevisaoRetrospectivas itens={itens} modoInicial />);
    desmontar = m.desmontar;
    await assentar();

    const cabecalho = m.alvo.querySelector("[data-fila-cabecalho-item]")!;
    expect(cabecalho.textContent).toContain("Mentor");
    expect(cabecalho.textContent).not.toMatch(/pendente/i);
    const chips = Array.from(m.alvo.querySelectorAll('[role="listitem"]'));
    expect(chips[0].textContent).toContain("Mentor");
    expect(chips[0].textContent).not.toMatch(/pendente/i);
    expect(chips[1].textContent).toContain("Mentorado");
    expect(chips[1].textContent).not.toMatch(/pendente/i);

    const dialogo = m.alvo.querySelector("dialog[open]") as HTMLDialogElement;
    const controles = dialogo.querySelector("[data-controles-revisao]")!;
    expect(controles.textContent).toContain("Mentor Um");
    expect(controles.textContent).toContain("Mentor");
    expect(controles.textContent).not.toContain("Pendente");
    expect(dialogo.querySelector('[data-estado-imersivo="rascunho"]')).toBeNull();

    await act(async () => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "]", bubbles: true }));
    });
    await assentar();
    expect(controles.textContent).toContain("Mentorado");
    expect(controles.textContent).toContain("Jovem Dois");
    expect(controles.textContent).not.toContain("Pendente");
  });

  it("swipe horizontal no palco troca de edição pulando todas as cenas", async () => {
    const itens = [
      itemFila({ id: "item-mentor", papel_leitura: "mentor", leitor_nome: "QA Mentor" }),
      itemFila({ id: "item-jovem", papel_leitura: "jovem", leitor_nome: "QA Jovem" }),
    ];
    const m = montar(<FilaRevisaoRetrospectivas itens={itens} modoInicial />);
    desmontar = m.desmontar;
    await assentar();

    const dialogo = m.alvo.querySelector("dialog[open]") as HTMLDialogElement;
    const palcoAtual = () => {
      const palco = dialogo.querySelector("[data-modo-retro]") as HTMLElement;
      Object.defineProperties(palco, {
        setPointerCapture: { value: vi.fn(), configurable: true },
        hasPointerCapture: { value: () => false, configurable: true },
      });
      return palco;
    };
    const barra = () =>
      palcoAtual().querySelector('[role="progressbar"][aria-label="Progresso da retrospectiva"]')?.getAttribute("aria-valuenow");
    const swipe = (x1: number, x2: number, y = 400) => {
      const palco = palcoAtual();
      for (const [tipo, x] of [
        ["pointerdown", x1],
        ["pointermove", x2],
        ["pointerup", x2],
      ] as const) {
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
    };

    expect(dialogo.textContent).toContain("1 de 2");
    expect(barra()).toBe("1");
    act(() => swipe(300, 190));
    await assentar();
    expect(dialogo.textContent).toContain("2 de 2");
    expect(dialogo.textContent).toContain("QA Jovem");
    expect(barra()).toBe("1");

    // O throttle de 320ms evita troca dupla por um gesto acidental.
    await act(async () => {
      await new Promise((r) => setTimeout(r, 340));
    });
    act(() => swipe(100, 220));
    await assentar();
    expect(dialogo.textContent).toContain("1 de 2");
    expect(dialogo.textContent).toContain("QA Mentor");
  });

  it("mantém hit area mínima de 44px para Modo leitura e indicadores do cartaz em qualquer viewport", () => {
    const dir = path.resolve(process.cwd(), "src/components/retrospectiva");
    const edicaoCss = readFileSync(path.join(dir, "edicao.module.css"), "utf8");
    const cartazCss = readFileSync(path.join(dir, "cartaz.module.css"), "utf8");

    const blocoUtilitario = edicaoCss.match(/\.utilitario\s*\{[^}]*\}/)?.[0] ?? "";
    expect(blocoUtilitario).toContain("width: 44px");
    expect(blocoUtilitario).toContain("height: 44px");
    expect(blocoUtilitario).toContain("min-width: 44px");
    expect(blocoUtilitario).toContain("min-height: 44px");

    const blocoIndicador = cartazCss.match(/\.galeria\s+\[role="group"\]\s+button\s*\{[^}]*\}/)?.[0] ?? "";
    expect(blocoIndicador).toContain("min-width: 44px");
    expect(blocoIndicador).toContain("height: 44px");
    expect(blocoIndicador).toContain("min-height: 44px");
  });
});
