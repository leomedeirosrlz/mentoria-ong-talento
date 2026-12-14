// @vitest-environment jsdom

import { useRef } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useRubberBand } from "@/lib/use-rubber-band";
import { montar } from "./dom";

/* Rubber band do overscroll: o gesto engata no primeiro touchmove cuja
   âncora é o próprio dedo (raw === 0) — regressão: a checagem de inversão
   com <=/>= desengatava nesse mesmo frame e a borracha nunca aplicava.
   jsdom não tem TouchEvent: os listeners leem só touches/clientX/clientY,
   então um Event comum carregando touches resolve. */

function PaginaCarrossel() {
  const ref = useRef<HTMLElement>(null);
  useRubberBand(ref);
  return (
    <main ref={ref} data-rubber-y>
      <div data-trilho-destaques="" data-testid="scrollport">
        <ul data-testid="trilho-ul">
          <li data-testid="trilho-li">slide</li>
        </ul>
      </div>
    </main>
  );
}

function Pagina({ trilho }: { trilho?: boolean }) {
  const ref = useRef<HTMLElement>(null);
  useRubberBand(ref);
  return (
    <main ref={ref} data-rubber-y>
      {trilho ? (
        <div data-rubber-x data-testid="trilho">
          <div data-testid="filho">cartão</div>
        </div>
      ) : (
        <div data-testid="conteudo">conteúdo</div>
      )}
    </main>
  );
}

type ToqueTipo = "touchstart" | "touchmove" | "touchend";

function toque(
  el: Element,
  tipo: ToqueTipo,
  x: number,
  y: number
): { cancelado: boolean } {
  const ev = new Event(tipo, { bubbles: true, cancelable: true });
  (ev as unknown as { touches: unknown[] }).touches =
    tipo === "touchend" ? [] : [{ clientX: x, clientY: y }];
  const seguiuPadrao = el.dispatchEvent(ev);
  return { cancelado: !seguiuPadrao };
}

function animacaoEspionada(el: HTMLElement) {
  const criadas: { onfinish: (() => void) | null; cancel: ReturnType<typeof vi.fn> }[] = [];
  el.animate = vi.fn(() => {
    const a = { onfinish: null, oncancel: null, cancel: vi.fn() };
    criadas.push(a);
    return a;
  }) as unknown as typeof el.animate;
  return criadas;
}

const limpezas: (() => void)[] = [];

function definirPropriedade(obj: object, prop: string, valor: number) {
  Object.defineProperty(obj, prop, { value: valor, configurable: true });
  limpezas.push(() => {
    delete (obj as Record<string, unknown>)[prop];
  });
}

afterEach(() => {
  while (limpezas.length) limpezas.pop()!();
  document.body.innerHTML = "";
});

describe("useRubberBand — eixo Y da página no topo", () => {
  it("mantém o engate no frame da âncora (raw === 0), aplica translate no movimento e limpa no fim", () => {
    const { alvo, desmontar } = montar(<Pagina />);
    const main = alvo.querySelector("main")!;
    const conteudo = alvo.querySelector("[data-testid='conteudo']")!;
    const anims = animacaoEspionada(main);

    toque(conteudo, "touchstart", 100, 100);
    // frame do engate: dy cruza o limiar de 5px e a âncora nasce no próprio
    // dedo — preventDefault segura o scroll nativo, mas nenhum transform ainda
    const engate = toque(conteudo, "touchmove", 100, 110);
    expect(engate.cancelado).toBe(true);
    expect(main.style.transform).toBe("");

    // movimento seguinte: raw > 0 aplica a borracha no eixo Y
    toque(conteudo, "touchmove", 100, 125);
    expect(main.style.transform).toMatch(/^translate3d\(0, [1-9]/);
    expect(main.style.transform).toContain("px, 0)");

    // soltou: mola de volta e transform limpo ao final da animação
    toque(conteudo, "touchend", 100, 125);
    expect(anims.length).toBeGreaterThan(0);
    expect(main.style.transform).not.toBe("");
    anims[0]!.onfinish?.();
    expect(main.style.transform).toBe("");
    desmontar();
  });

  it("recolhe o deslocamento se o dedo volta exatamente à âncora", () => {
    const { alvo, desmontar } = montar(<Pagina />);
    const main = alvo.querySelector("main")!;
    const conteudo = alvo.querySelector("[data-testid='conteudo']")!;

    toque(conteudo, "touchstart", 100, 100);
    toque(conteudo, "touchmove", 100, 110);
    toque(conteudo, "touchmove", 100, 125);
    expect(main.style.transform).not.toBe("");

    toque(conteudo, "touchmove", 100, 110);
    expect(main.style.transform).toBe("");
    desmontar();
  });

  it("desengata e limpa quando o gesto inverte além da âncora", () => {
    const { alvo, desmontar } = montar(<Pagina />);
    const main = alvo.querySelector("main")!;
    const conteudo = alvo.querySelector("[data-testid='conteudo']")!;

    toque(conteudo, "touchstart", 100, 100);
    toque(conteudo, "touchmove", 100, 110);
    toque(conteudo, "touchmove", 100, 125);
    expect(main.style.transform).not.toBe("");

    // inversão: dedo sobe abaixo da âncora — devolve o gesto ao nativo
    toque(conteudo, "touchmove", 100, 105);
    expect(main.style.transform).toBe("");

    // e continuar descendo não reaplica: o modo foi pro nativo nesse toque
    toque(conteudo, "touchmove", 100, 130);
    expect(main.style.transform).toBe("");
    desmontar();
  });
});

describe("useRubberBand — eixo Y da página no fundo", () => {
  it("engata puxando pra cima no fim do scroll e limpa no touchend", () => {
    const doc = document.scrollingElement ?? document.documentElement;
    definirPropriedade(doc, "scrollHeight", 2000);
    definirPropriedade(window, "scrollY", 1232);

    const { alvo, desmontar } = montar(<Pagina />);
    const main = alvo.querySelector("main")!;
    const conteudo = alvo.querySelector("[data-testid='conteudo']")!;

    toque(conteudo, "touchstart", 100, 200);
    toque(conteudo, "touchmove", 100, 190); // engate, âncora em 190
    expect(main.style.transform).toBe("");
    toque(conteudo, "touchmove", 100, 175); // raw = -15
    expect(main.style.transform).toMatch(/^translate3d\(0, -[1-9]/);

    toque(conteudo, "touchend", 100, 175);
    // jsdom sem WAAPI no caminho não mockado cai no fallback que já limpa
    expect(main.style.transform).toBe("");
    desmontar();
  });
});

describe("useRubberBand — eixo X delegado no trilho", () => {
  it("aplica translate3d horizontal nos filhos do [data-rubber-x] e limpa no fim", () => {
    const { alvo, desmontar } = montar(<Pagina trilho />);
    const trilho = alvo.querySelector("[data-testid='trilho']") as HTMLElement;
    const filho = alvo.querySelector("[data-testid='filho']") as HTMLElement;
    definirPropriedade(trilho, "scrollWidth", 1000);
    definirPropriedade(trilho, "clientWidth", 200);
    definirPropriedade(trilho, "scrollLeft", 0);

    toque(filho, "touchstart", 100, 100);
    const engate = toque(filho, "touchmove", 112, 100); // dx cruza o limiar
    expect(engate.cancelado).toBe(true);
    expect(filho.style.transform).toBe("");

    toque(filho, "touchmove", 130, 100);
    expect(filho.style.transform).toMatch(/^translate3d\([1-9]/);
    expect(filho.style.transform).toContain("px, 0, 0)");

    toque(filho, "touchend", 130, 100);
    expect(filho.style.transform).toBe("");
    desmontar();
  });
});

describe("useRubberBand — estrutura do BannerCarousel ([data-trilho-destaques] > ul > li)", () => {
  function montarCarrossel(scrollLeft: number) {
    const m = montar(<PaginaCarrossel />);
    const scrollport = m.alvo.querySelector(
      "[data-testid='scrollport']"
    ) as HTMLElement;
    const ul = m.alvo.querySelector("[data-testid='trilho-ul']") as HTMLElement;
    const li = m.alvo.querySelector("[data-testid='trilho-li']") as HTMLElement;
    definirPropriedade(scrollport, "scrollWidth", 1000);
    definirPropriedade(scrollport, "clientWidth", 200);
    definirPropriedade(scrollport, "scrollLeft", scrollLeft);
    return { ...m, scrollport, ul, li };
  }

  it("no início, puxar pra direita aplica translate3d no <ul> inteiro, não no <li>", () => {
    const { ul, li, desmontar } = montarCarrossel(0);

    toque(li, "touchstart", 100, 100);
    toque(li, "touchmove", 112, 100); // engate
    expect(ul.style.transform).toBe("");
    toque(li, "touchmove", 130, 100);

    expect(ul.style.transform).toMatch(/^translate3d\([1-9]/);
    expect(li.style.transform).toBe("");

    toque(li, "touchend", 130, 100);
    expect(ul.style.transform).toBe("");
    desmontar();
  });

  it("no meio do carrossel, puxar pra direita NÃO engata nem dá preventDefault — scroll nativo volta em paz", () => {
    const { ul, li, desmontar } = montarCarrossel(400);

    toque(li, "touchstart", 100, 100);
    const movimento = toque(li, "touchmove", 125, 100);

    expect(movimento.cancelado).toBe(false);
    expect(ul.style.transform).toBe("");
    desmontar();
  });

  it("no fim, puxar pra esquerda aplica translate3d negativo no <ul> e limpa no touchend", () => {
    // fim real: scrollLeft = scrollWidth - clientWidth = 800
    const { ul, li, desmontar } = montarCarrossel(800);

    toque(li, "touchstart", 200, 100);
    toque(li, "touchmove", 188, 100); // engate (dx negativo no fim)
    expect(ul.style.transform).toBe("");
    toque(li, "touchmove", 170, 100);

    expect(ul.style.transform).toMatch(/^translate3d\(-[1-9]/);
    expect(li.style.transform).toBe("");

    toque(li, "touchend", 170, 100);
    expect(ul.style.transform).toBe("");
    desmontar();
  });
});
