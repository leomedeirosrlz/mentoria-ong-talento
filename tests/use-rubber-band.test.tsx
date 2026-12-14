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

function PaginaComRefresh({
  aoAtualizar,
  comInput,
}: {
  aoAtualizar: () => void;
  comInput?: boolean;
}) {
  const ref = useRef<HTMLElement>(null);
  const ptrRef = useRef<HTMLDivElement>(null);
  useRubberBand(ref, { aoAtualizar, indicador: ptrRef });
  return (
    <div>
      <div ref={ptrRef} data-testid="ptr" style={{ opacity: 0 }}>
        <span data-ptr-icon="">ícone</span>
        <span data-ptr-text="">Puxe para atualizar</span>
      </div>
      <main ref={ref} data-rubber-y>
        {comInput ? (
          <input data-testid="campo" aria-label="campo" />
        ) : (
          <div data-testid="conteudo">conteúdo</div>
        )}
      </main>
    </div>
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
  // restaura o descriptor original em vez de deletar: scrollY é own
  // property no jsdom — delete a remove de vez e window.scrollY vira
  // undefined, matando o engate de topo (undefined <= 1 é false) nos
  // testes seguintes do arquivo
  const original = Object.getOwnPropertyDescriptor(obj, prop);
  Object.defineProperty(obj, prop, { value: valor, configurable: true });
  limpezas.push(() => {
    if (original) Object.defineProperty(obj, prop, original);
    else delete (obj as Record<string, unknown>)[prop];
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

describe("useRubberBand — pull-to-refresh no topo da página", () => {
  function montarRefresh(opts?: { comInput?: boolean }) {
    const aoAtualizar = vi.fn();
    const m = montar(
      <PaginaComRefresh aoAtualizar={aoAtualizar} comInput={opts?.comInput} />
    );
    const ptr = m.alvo.querySelector("[data-testid='ptr']") as HTMLElement;
    const texto = () =>
      m.alvo.querySelector("[data-ptr-text]")?.textContent ?? "";
    return { ...m, aoAtualizar, ptr, texto };
  }

  it("puxão curto (< 140px) faz elástico e solta SEM chamar aoAtualizar", () => {
    const { alvo, aoAtualizar, ptr, desmontar } = montarRefresh();
    const conteudo = alvo.querySelector("main > div")!;
    const main = alvo.querySelector("main")!;

    toque(conteudo, "touchstart", 100, 100);
    toque(conteudo, "touchmove", 100, 110); // engate
    toque(conteudo, "touchmove", 100, 150); // raw = 40 < 140
    expect(main.style.transform).not.toBe("");
    expect(ptr.textContent).toContain("Puxe para atualizar");

    toque(conteudo, "touchend", 100, 150);
    expect(aoAtualizar).not.toHaveBeenCalled();
    expect(ptr.dataset.atualizando).toBeUndefined();
    desmontar();
  });

  it("cruza o limiar e volta abaixo antes de soltar: desarma e NÃO chama", () => {
    const { alvo, aoAtualizar, ptr, texto, desmontar } = montarRefresh();
    const conteudo = alvo.querySelector("main > div")!;

    toque(conteudo, "touchstart", 100, 100);
    toque(conteudo, "touchmove", 100, 110); // engate, âncora 110
    toque(conteudo, "touchmove", 100, 260); // raw = 150 >= 140 → armado
    expect(texto()).toBe("Solte para atualizar");
    expect(ptr.dataset.armado).toBeDefined();

    toque(conteudo, "touchmove", 100, 200); // raw = 90 < 140 → desarmou
    expect(texto()).toBe("Puxe para atualizar");
    expect(ptr.dataset.armado).toBeUndefined();

    toque(conteudo, "touchend", 100, 200);
    expect(aoAtualizar).not.toHaveBeenCalled();
    desmontar();
  });

  it("puxão além do limiar e soltura chama aoAtualizar exatamente 1 vez e segura 'Atualizando...'", () => {
    const { alvo, aoAtualizar, ptr, texto, desmontar } = montarRefresh();
    const conteudo = alvo.querySelector("main > div")!;

    toque(conteudo, "touchstart", 100, 100);
    toque(conteudo, "touchmove", 100, 110);
    toque(conteudo, "touchmove", 100, 260); // raw = 150 → armado
    expect(texto()).toBe("Solte para atualizar");

    toque(conteudo, "touchend", 100, 260);
    expect(aoAtualizar).toHaveBeenCalledTimes(1);
    expect(texto()).toBe("Atualizando...");
    expect(ptr.dataset.atualizando).toBeDefined();
    expect(ptr.style.opacity).toBe("1");
    desmontar();
  });

  it("com input focado o puxão no topo nunca dispara aoAtualizar", () => {
    const { alvo, aoAtualizar, desmontar } = montarRefresh({ comInput: true });
    const campo = alvo.querySelector("[data-testid='campo']") as HTMLInputElement;
    campo.focus();
    expect(document.activeElement).toBe(campo);

    toque(campo, "touchstart", 100, 100);
    toque(campo, "touchmove", 100, 110);
    toque(campo, "touchmove", 100, 270); // raw = 160 — seria armado sem o foco
    toque(campo, "touchend", 100, 270);

    expect(aoAtualizar).not.toHaveBeenCalled();
    desmontar();
  });

  it("puxão no FUNDO da página nunca dispara aoAtualizar", () => {
    const doc = document.scrollingElement ?? document.documentElement;
    definirPropriedade(doc, "scrollHeight", 2000);
    definirPropriedade(window, "scrollY", 1232);

    const { alvo, aoAtualizar, desmontar } = montarRefresh();
    const conteudo = alvo.querySelector("main > div")!;

    toque(conteudo, "touchstart", 100, 300);
    toque(conteudo, "touchmove", 100, 290); // engate no fundo
    toque(conteudo, "touchmove", 100, 130); // raw = -160 — elástico forte
    toque(conteudo, "touchend", 100, 130);

    expect(aoAtualizar).not.toHaveBeenCalled();
    desmontar();
  });

  it("gesto horizontal no trilho nunca dispara aoAtualizar", () => {
    const aoAtualizar = vi.fn();
    function TrilhoComRefresh() {
      const ref = useRef<HTMLElement>(null);
      const ptrRef = useRef<HTMLDivElement>(null);
      useRubberBand(ref, { aoAtualizar, indicador: ptrRef });
      return (
        <main ref={ref} data-rubber-y>
          <div ref={ptrRef} style={{ opacity: 0 }}>
            <span data-ptr-text="">Puxe para atualizar</span>
          </div>
          <div data-trilho-destaques="" data-testid="scrollport">
            <ul data-testid="trilho-ul">
              <li data-testid="trilho-li">slide</li>
            </ul>
          </div>
        </main>
      );
    }
    const m = montar(<TrilhoComRefresh />);
    const scrollport = m.alvo.querySelector("[data-testid='scrollport']") as HTMLElement;
    const li = m.alvo.querySelector("[data-testid='trilho-li']") as HTMLElement;
    definirPropriedade(scrollport, "scrollWidth", 1000);
    definirPropriedade(scrollport, "clientWidth", 200);
    definirPropriedade(scrollport, "scrollLeft", 0);

    toque(li, "touchstart", 100, 100);
    toque(li, "touchmove", 112, 100);
    toque(li, "touchmove", 260, 100); // raw horizontal enorme
    toque(li, "touchend", 260, 100);

    expect(aoAtualizar).not.toHaveBeenCalled();
    m.desmontar();
  });
});
