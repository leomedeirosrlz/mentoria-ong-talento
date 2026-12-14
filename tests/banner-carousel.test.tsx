// @vitest-environment jsdom

import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { montar, esperar } from "./dom";
import { BannerCarousel, HomeDestaques } from "@/components/destaques";
import { CarrosselDeSlides } from "@/components/destaques/banner-carousel";
import { AvisosSection } from "@/components/avisos-section";
import { montarDestaques } from "@/lib/destaques";
import type { Comunicado } from "@/lib/types";

vi.mock("@/lib/toast", () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
}));
vi.mock("@/lib/actions", () => ({
  excluirComunicado: vi.fn(async () => ({ ok: true })),
}));
vi.mock("@/lib/actions-email", () => ({
  reenviarComunicadoEmail: vi.fn(async () => ({ ok: true })),
}));

const AVISOS_FIXTURE: Comunicado[] = [
  {
    id: "av-urg-1",
    titulo: "Registro fecha na sexta",
    corpo: "Envie o registro da semana.",
    audiencia: "dpp",
    prioridade: "urgente",
    created_by: "coord-1",
    created_at: "2026-12-03T10:00:00Z",
    autor: { nome: "Marina" },
  },
  {
    id: "av-imp-1",
    titulo: "Reunião de supervisão",
    corpo: "Quinta às 19h.",
    audiencia: "equipe",
    prioridade: "importante",
    created_by: "coord-1",
    created_at: "2026-12-02T10:00:00Z",
    autor: { nome: "Marina" },
  },
];

let desmontarAtual: (() => void) | null = null;

afterEach(() => {
  desmontarAtual?.();
  desmontarAtual = null;
  window.location.hash = "";
  window.sessionStorage.clear();
});

describe("BannerCarousel + HomeDestaques (T017)", () => {
  it("0 itens renderiza vazio", () => {
    const m = montar(<BannerCarousel itens={[]} />);
    desmontarAtual = m.desmontar;
    expect(m.alvo.innerHTML).toBe("");
  });

  it("o convite sozinho já abre a edição privada e continua legível com a arte estática", async () => {
    const { itens } = montarDestaques({ superficie: "jovem", retrospectivaLiberada: true });
    const m = montar(<BannerCarousel itens={itens} superficie="jovem" />);
    desmontarAtual = m.desmontar;
    await act(async () => { await vi.dynamicImportSettled(); });
    const card = m.alvo.querySelector('[data-destaque-card="retrospectiva"]');
    expect(card?.querySelector("h3")?.textContent).toBe("Tenho uma coisa pra você");
    expect(card?.querySelector('a[aria-label="Abrir minha retrospectiva"]')?.getAttribute("href")).toBe("/jovem/materiais?retrospectiva=stories");
    expect(card?.querySelector("canvas")).toBeNull();
  });

  it("com outro destaque ativo, a primeira ativação seleciona o convite antes de navegar", async () => {
    const { itens } = montarDestaques({ superficie: "jovem", retrospectivaLiberada: true, avisos: AVISOS_FIXTURE });
    const m = montar(<BannerCarousel itens={itens} superficie="jovem" />);
    desmontarAtual = m.desmontar;
    await act(async () => { await vi.dynamicImportSettled(); });
    const card = m.alvo.querySelector('[data-destaque-card="retrospectiva"]')!;
    const link = card.querySelector("a")!;
    expect(link.getAttribute("aria-label")).toContain("Ver destaque");
    (m.alvo.querySelector('[aria-label^="Lista de destaques"]') as HTMLElement).scrollTo = vi.fn();
    act(() => { link.focus(); link.click(); });
    expect(document.activeElement).toBe(link);
    expect(link.getAttribute("aria-label")).toBe("Abrir minha retrospectiva");
    expect(link.getAttribute("href")).toBe("/jovem/materiais?retrospectiva=stories");
  });

  it("1 item operacional renderiza em modo faixa sem controles de carrossel", () => {
    const { itens } = montarDestaques({
      superficie: "equipe",
      termoPendente: true,
    });
    const m = montar(<BannerCarousel itens={itens} />);
    desmontarAtual = m.desmontar;

    expect(
      m.alvo.querySelector('[aria-roledescription="carrossel"]')
    ).toBeNull();
    expect(
      m.alvo.querySelector('[data-destaque-modo="faixa"]')
    ).not.toBeNull();
    expect(
      m.alvo.querySelector('button[aria-label="Próximo destaque"]')
    ).toBeNull();
  });

  it("1 slot de campanha renderiza o ReactNode injetado sem controles", () => {
    const m = montar(
      <HomeDestaques
        superficie="equipe"
        campanha={<div data-testid="slot-campanha">Slot campanha</div>}
      />
    );
    desmontarAtual = m.desmontar;

    expect(m.alvo.textContent).toContain("Slot campanha");
    expect(
      m.alvo.querySelector('[aria-roledescription="carrossel"]')
    ).toBeNull();
  });

  it("2+ cards exibe região APG, slot de campanha, teclado e aria-live somente manual", async () => {
    const m = montar(
      <HomeDestaques
        superficie="equipe"
        termoPendente
        avisos={AVISOS_FIXTURE}
        campanha={<article data-testid="campanha-card"><h3>Minha campanha</h3></article>}
      />
    );
    desmontarAtual = m.desmontar;

    const regiao = m.alvo.querySelector('[aria-roledescription="carrossel"]');
    expect(regiao).not.toBeNull();
    expect(m.alvo.textContent).toContain("Minha campanha");
    expect(m.alvo.textContent).toContain("1 / 4");

    const live = m.alvo.querySelector('[aria-live="polite"]');
    expect(live?.textContent).toBe("");

    const scrollport = m.alvo.querySelector('[tabindex="0"]') as HTMLElement;
    expect(scrollport).not.toBeNull();
    // Rodada 2: bleed mobile sem mask fade-out; o scrollport carrega
    // [data-trilho-destaques] (é ele quem rola) e o ul interno NÃO pode ter
    // data-rubber-x — senão o closest() do rubber band mira o elemento errado
    // (scrollLeft sempre 0) e sequestra o swipe no meio do carrossel
    expect(scrollport.className).toContain("max-sm:-mr-4");
    expect(scrollport.className).toContain("max-sm:pr-4");
    expect(scrollport.style.maskImage).toBe("");
    expect(scrollport.hasAttribute("data-trilho-destaques")).toBe(true);
    const ul = scrollport.querySelector("ul");
    expect(ul).not.toBeNull();
    expect(ul?.hasAttribute("data-rubber-x")).toBe(false);
    expect(ul?.className).toContain("gap-2.5");
    expect(ul?.querySelector("li")?.className).toContain("w-[calc(100%-52px)]");

    act(() => {
      scrollport.dispatchEvent(
        new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true })
      );
    });
    await esperar(300);
    expect(live?.textContent).toContain("Mostrando destaque 2 de 4");
  });

  it("vira um cartaz com um gesto curto de trackpad, inclusive com inércia", () => {
    const ativos = vi.fn();
    const galeria = montar(<CarrosselDeSlides cartazes slides={[{ id: "ano" }, { id: "tempo" }, { id: "perfil" }]}
      tituloDoItem={m => m.id} onAtivo={ativos} renderSlide={m => <span>{m.id}</span>} />);
    desmontarAtual = galeria.desmontar;
    const el = galeria.alvo.querySelector<HTMLElement>('[aria-label^="Cartazes."]')!;
    el.scrollTo = vi.fn();
    const roda = (deltaX: number, deltaY: number, shiftKey = false) => act(() => {
      el.dispatchEvent(new WheelEvent("wheel", { deltaX, deltaY, shiftKey, bubbles: true, cancelable: true }));
    });
    roda(8, 2);
    roda(9, 3);
    expect(ativos).toHaveBeenLastCalledWith(1);
    roda(23, 6);
    roda(18, 4);
    expect(ativos).toHaveBeenLastCalledWith(1);
    roda(0, -18, true);
    expect(ativos).toHaveBeenLastCalledWith(0);
  });

  it("voltar antes do primeiro frame substitui a rolagem pendente para o segundo destaque", () => {
    const { itens } = montarDestaques({ superficie: "equipe", avisos: AVISOS_FIXTURE });
    const m = montar(<BannerCarousel itens={itens} />);
    desmontarAtual = m.desmontar;
    const trilho = m.alvo.querySelector<HTMLElement>("[data-trilho-destaques]")!;
    const rolar = vi.fn();
    trilho.scrollTo = rolar;
    trilho.scrollBy = vi.fn();
    const slides = trilho.querySelectorAll("li");
    Object.defineProperty(slides[1], "offsetLeft", { value: 400 });
    const avancar = m.alvo.querySelector<HTMLButtonElement>('[aria-label="Próximo destaque"]')!;
    const voltar = m.alvo.querySelector<HTMLButtonElement>('[aria-label="Destaque anterior"]')!;
    for (let i = 0; i < 2; i++) {
      act(() => avancar.click());
      expect(voltar.disabled).toBe(false);
      act(() => voltar.click());
      expect(rolar).toHaveBeenLastCalledWith({ left: 0 });
      expect(avancar.disabled).toBe(false);
    }
  });

  it("mantém o cartaz escolhido ao redimensionar a galeria no meio de uma troca", () => {
    const observadores: Observador[] = [];
    class Observador {
      alvos = new Set<Element>();
      constructor(readonly mudar: () => void) { observadores.push(this); }
      observe(el: Element) { this.alvos.add(el); }
      disconnect() {}
      unobserve(el: Element) { this.alvos.delete(el); }
    }
    vi.stubGlobal("ResizeObserver", Observador);
    const ativos = vi.fn();
    const galeria = montar(
      <CarrosselDeSlides cartazes slides={[{ id: "ano" }, { id: "tempo" }, { id: "perfil" }]}
        tituloDoItem={(m) => m.id} onAtivo={ativos} renderSlide={(m) => <span>{m.id}</span>} />
    );
    try {
      const el = galeria.alvo.querySelector<HTMLElement>('[aria-label^="Cartazes."]')!;
      const slides = [...el.querySelectorAll("li")];
      const rolar = vi.fn();
      el.scrollTo = rolar;
      let passo = 260;
      slides.forEach((slide, i) => Object.defineProperty(slide, "offsetLeft", { get: () => i * passo }));
      const observador = observadores.find((o) => o.alvos.has(slides[0]) && o.alvos.has(el))!;
      act(() => galeria.alvo.querySelector<HTMLButtonElement>('[aria-label^="Ir para cartaz 3"]')!.click());
      expect(ativos).toHaveBeenLastCalledWith(2);
      passo = 155;
      act(() => observador.mudar());
      expect(rolar).toHaveBeenLastCalledWith({ left: 310, behavior: "instant" });
      expect(ativos).toHaveBeenLastCalledWith(2);
    } finally {
      galeria.desmontar();
      vi.unstubAllGlobals();
    }
  });

  it("não dispara nudge automático quando prefers-reduced-motion: reduce", async () => {
    const origMatchMedia = window.matchMedia;
    window.matchMedia = ((q: string) => ({
      matches: q.includes("prefers-reduced-motion: reduce"),
      media: q,
      onchange: null,
      addListener() {},
      removeListener() {},
      addEventListener() {},
      removeEventListener() {},
      dispatchEvent: () => false,
    })) as typeof window.matchMedia;

    try {
      const { itens } = montarDestaques({
        superficie: "equipe",
        termoPendente: true,
        avisos: AVISOS_FIXTURE,
      });
      const m = montar(<BannerCarousel itens={itens} />);
      desmontarAtual = m.desmontar;

      await esperar(1400);
      expect(
        window.sessionStorage.getItem("realiza:destaques-nudge-v1")
      ).toBeNull();
    } finally {
      window.matchMedia = origMatchMedia;
    }
  });

  it("cancela o dragstart nativo sobre <a>/<img> do trilho (mouse drag não vira pointercancel) e preserva o clique sem arraste", async () => {
    const { itens } = montarDestaques({
      superficie: "equipe",
      termoPendente: true,
      avisos: AVISOS_FIXTURE,
    });
    const m = montar(<BannerCarousel itens={itens} />);
    desmontarAtual = m.desmontar;
    await act(async () => { await vi.dynamicImportSettled(); });

    const scrollport = m.alvo.querySelector("[data-trilho-destaques]")!;
    const link = scrollport.querySelector("a")!;
    expect(link).not.toBeNull();

    // o drag nativo de link/imagem (HTML5) é o que disparava pointercancel
    // e travava o scrollLeft no arraste com mouse — agora prevenido no scrollport
    const dragDoLink = new Event("dragstart", { bubbles: true, cancelable: true });
    act(() => {
      link.dispatchEvent(dragDoLink);
    });
    expect(dragDoLink.defaultPrevented).toBe(true);

    const img = scrollport.querySelector("img");
    if (img) {
      const dragDaImg = new Event("dragstart", { bubbles: true, cancelable: true });
      act(() => {
        img.dispatchEvent(dragDaImg);
      });
      expect(dragDaImg.defaultPrevented).toBe(true);
    }

    // clique sem arraste segue navegável: nenhum suppress entra em ação
    // (suppressClickRef só arma após arraste real acima do limiar)
    let clicou = false;
    link.addEventListener("click", () => {
      clicou = true;
    });
    act(() => {
      link.click();
    });
    expect(clicou).toBe(true);
  });
});

describe("AvisosSection navegável (T063)", () => {
  it("abre automaticamente ao navegar para #aviso-<id>", async () => {
    const m = montar(<AvisosSection avisos={AVISOS_FIXTURE} souCoord={false} />);
    desmontarAtual = m.desmontar;

    const details = m.alvo.querySelector("details#avisos") as HTMLDetailsElement;
    expect(details).not.toBeNull();
    expect(details.open).toBe(false);

    act(() => {
      window.location.hash = "#aviso-av-urg-1";
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    });
    await esperar(40);

    expect(details.open).toBe(true);
    expect(m.alvo.querySelector("#aviso-av-urg-1")).not.toBeNull();
  });
});
