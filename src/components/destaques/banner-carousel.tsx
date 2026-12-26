"use client";

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { CaretLeft, CaretRight } from "@phosphor-icons/react";
import {
  animate,
  motion,
  useReducedMotion,
  useScroll,
  useTransform,
  type MotionValue,
} from "motion/react";
import { CartaoDestaque } from "@/components/destaques/cartao-destaque";
import { Button } from "@/components/ui/button";
import { BannerRetrospectiva } from "./banner-retrospectiva";
import type {
  DestaqueAcaoId,
  DestaqueCardItem,
  DestaqueItem,
  SuperficieDestaques,
} from "@/lib/destaques";
import { eixoDaFolha, useFolhear } from "@/lib/use-folhear";
import { cn } from "@/lib/utils";

/* O card de campanha vem pronto de outro módulo e, alto, esticaria a fileira
 * inteira: no carrossel ele fica na mesma altura dos demais. */
const CAMPANHA_BAIXA =
  "h-full w-full [&_article]:min-h-24 [&_article]:py-2.5 sm:[&_article]:min-h-[120px] [&_[data-destaque-corpo]]:sr-only [&_h3]:mt-1 [&_h3]:line-clamp-1 sm:[&_h3]:mt-1 sm:[&_h3]:text-lg [&_[data-destaque-corpo]+div]:pt-1.5 [&_[data-destaque-corpo]+div>span]:min-h-9 [&_article>div>div+div]:hidden";

const NUDGE_STORAGE_KEY = "realiza:destaques-nudge-v1";
const NUDGE_ATRASO_MS = 1200;
const DRAG_ATIVAR_PX = 4;
const DRAG_SUPRIMIR_CLIQUE_PX = 8;

function PilulaProgresso({
  index,
  total,
  scrollXProgress,
  ativo,
  titulo,
  compacta,
  substantivo,
  onSelect,
}: {
  index: number;
  total: number;
  scrollXProgress: MotionValue<number>;
  ativo: boolean;
  titulo: string;
  compacta: boolean;
  substantivo: string;
  onSelect: () => void;
}) {
  const step = 1 / Math.max(1, total - 1);
  const center = index * step;

  const inputRange =
    index === 0
      ? [0, step]
      : index === total - 1
        ? [1 - step, 1]
        : [Math.max(0, center - step), center, Math.min(1, center + step)];
  // Descanso visual zero nas pílulas inativas (sem ponto residual à esquerda)
  const outputRange =
    index === 0 ? [1, 0] : index === total - 1 ? [0, 1] : [0, 1, 0];

  const scaleX = useTransform(scrollXProgress, inputRange, outputRange);

  return (
    <Button
      type="button"
      variant="ghost"
      onClick={onSelect}
      aria-label={`Ir para ${substantivo} ${index + 1} de ${total}: ${titulo}`}
      aria-current={ativo ? "true" : undefined}
      className={cn(
        "flex h-11 min-h-11 min-w-8 items-center justify-center rounded-full p-0 hover:bg-transparent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
        compacta && !ativo && "scale-[0.75]"
      )}
    >
      <span
        aria-hidden
        className="relative block h-1.5 w-6 overflow-hidden rounded-full bg-border"
      >
        <motion.span
          aria-hidden
          className="block h-full w-full origin-left rounded-full bg-foreground"
          style={{ scaleX }}
        />
      </span>
    </Button>
  );
}

function tituloDoItem(item: DestaqueItem): string {
  return item.kind === "campanha_slot" ? item.tituloAcessivel : item.titulo;
}

type DesenharSlide<T> = (
  item: T,
  ativo: boolean,
  selecionar: () => void
) => ReactNode;

function destinoDoBanner(trilho: HTMLElement, primeiro: HTMLElement, slide: HTMLElement) {
  if (slide === primeiro) return 0;
  const css = getComputedStyle(trilho);
  return slide.offsetLeft - primeiro.offsetLeft + (parseFloat(css.paddingLeft) || 0)
    - (parseFloat(css.scrollPaddingLeft) || 0);
}

function ConteudoDoSlide<T>({
  item,
  ativo,
  selecionar,
  desenhar,
}: {
  item: T;
  ativo: boolean;
  selecionar: () => void;
  desenhar: DesenharSlide<T>;
}) {
  return desenhar(item, ativo, selecionar);
}

/** Mesma navegação por rolagem, arraste, foco e teclado dos destaques da home. */
export function CarrosselDeSlides<T extends { id: string }>({
  slides,
  tituloDoItem,
  renderSlide,
  cartazes = false,
  indiceInicial = 0,
  onAtivo,
}: {
  slides: readonly T[];
  tituloDoItem: (item: T) => string;
  renderSlide: DesenharSlide<T>;
  superficie?: SuperficieDestaques;
  cartazes?: boolean;
  indiceInicial?: number;
  onAtivo?: (indice: number) => void;
}) {
  const substantivo = cartazes ? "cartaz" : "destaque";
  const scrollportId = useId();
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const ulRef = useRef<HTMLUListElement | null>(null);
  const slideRefs = useRef<(HTMLLIElement | null)[]>([]);
  const prefersReducedMotion = useReducedMotion();

  const escolhido = useRef(indiceInicial);
  const [activeIndex, setActiveIndex] = useState(indiceInicial);
  const onAtivoRef = useRef(onAtivo);
  useEffect(() => {
    onAtivoRef.current = onAtivo;
  }, [onAtivo]);
  useEffect(() => {
    onAtivoRef.current?.(activeIndex);
  }, [activeIndex]);
  useLayoutEffect(() => {
    const el = scrollRef.current;
    const primeiro = slideRefs.current[0];
    if (!cartazes || !el || !primeiro) return;
    const alinhar = () => {
      const slide = slideRefs.current[escolhido.current];
      if (slide)
        el.scrollTo?.({
          left: slide.offsetLeft - primeiro.offsetLeft,
          behavior: "instant",
        });
    };
    alinhar();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(alinhar);
    observer.observe(el);
    observer.observe(primeiro);
    return () => observer.disconnect();
  }, [cartazes]);
  const [isDragging, setIsDragging] = useState(false);
  const [liveTexto, setLiveTexto] = useState("");

  const interactedRef = useRef(false);
  const liveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const suppressClickRef = useRef(false);
  const dragStateRef = useRef<{
    ativo: boolean;
    capturado: boolean;
    pointerId: number;
    startX: number;
    startY: number;
    startScrollLeft: number;
    maxDelta: number;
  }>({
    ativo: false,
    capturado: false,
    pointerId: -1,
    startX: 0,
    startY: 0,
    startScrollLeft: 0,
    maxDelta: 0,
  });

  const { scrollXProgress } = useScroll({ container: scrollRef });

  const anunciarManual = useCallback(
    (idx: number) => {
      if (liveTimerRef.current) clearTimeout(liveTimerRef.current);
      const slide = slides[idx];
      if (!slide) return;
      liveTimerRef.current = setTimeout(() => {
        setLiveTexto(
          `Mostrando ${substantivo} ${idx + 1} de ${slides.length}: ${tituloDoItem(slide)}`
        );
      }, 250);
    },
    [slides, substantivo, tituloDoItem]
  );

  useEffect(() => {
    return () => {
      if (liveTimerRef.current) clearTimeout(liveTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const root = scrollRef.current;
    if (cartazes || !root) return;
    // O índice de um gesto nativo vem da posição final, nunca de um slide
    // que só cruzou o viewport enquanto uma rolagem era substituída.
    const aoAssentar = () => {
      const primeiro = slideRefs.current[0];
      if (!primeiro) return;
      const max = root.scrollWidth - root.clientWidth;
      const distancia = (slide: HTMLElement) =>
        Math.abs(root.scrollLeft - Math.min(max, destinoDoBanner(root, primeiro, slide)));
      let indice = escolhido.current;
      const atual = slideRefs.current[indice];
      let menor = atual ? distancia(atual) : Infinity;
      slideRefs.current.forEach((slide, i) => {
        if (!slide) return;
        const d = distancia(slide);
        if (d + 1 < menor) { menor = d; indice = i; }
      });
      escolhido.current = indice;
      setActiveIndex(indice);
    };
    root.addEventListener("scrollend", aoAssentar);
    return () => root.removeEventListener("scrollend", aoAssentar);
  }, [slides.length, cartazes]);

  // Fallback aprovado do FR-027 — modo "só nudge" 1x por sessão (sem autoplay)
  useEffect(() => {
    interactedRef.current = false;
    if (cartazes || typeof window === "undefined") return;
    const prefereReduzido =
      prefersReducedMotion ||
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (slides.length < 2 || prefereReduzido) return;
    if (document.visibilityState !== "visible") return;
    try {
      if (window.sessionStorage.getItem(NUDGE_STORAGE_KEY) === "1") return;
    } catch {
      return;
    }

    let animIda: ReturnType<typeof animate> | null = null;
    let animVolta: ReturnType<typeof animate> | null = null;

    const timer = window.setTimeout(() => {
      if (interactedRef.current) return;
      if (document.visibilityState !== "visible") return;
      if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches)
        return;
      const ul = ulRef.current;
      if (!ul) return;
      try {
        window.sessionStorage.setItem(NUDGE_STORAGE_KEY, "1");
      } catch {
        // storage indisponível: segue sem persistir
      }
      // motion v13 exige no máximo 2 keyframes por chamada spring
      animIda = animate(
        ul,
        { x: -16 },
        { type: "spring", duration: 0.28, bounce: 0 }
      );
      animIda.then(() => {
        const ulAtual = ulRef.current;
        if (!interactedRef.current && ulAtual) {
          animVolta = animate(
            ulAtual,
            { x: 0 },
            { type: "spring", duration: 0.35, bounce: 0 }
          );
        } else if (ulAtual) {
          // interação no meio da ida: sem a volta, o translateX(-16px)
          // congelava no trilho. Limpa o resto do nudge — a menos que o
          // rubber band esteja no meio do gesto (translate3d é dele; o
          // próprio rubber gerencia e limpa no touchend)
          if (!ulAtual.style.transform.includes("translate3d")) {
            ulAtual.style.transform = "";
            ulAtual.style.willChange = "";
          }
        }
      });
    }, NUDGE_ATRASO_MS);

    return () => {
      window.clearTimeout(timer);
      animIda?.stop();
      animVolta?.stop();
    };
  }, [slides.length, prefersReducedMotion, cartazes]);

  const marcarInteracao = useCallback(() => {
    interactedRef.current = true;
  }, []);

  const irParaCard = useCallback(
    (rawIdx: number, manual: boolean) => {
      const idx = Math.max(0, Math.min(slides.length - 1, rawIdx));
      marcarInteracao();
      const scrollEl = scrollRef.current;
      const slideEl = slideRefs.current[idx];
      escolhido.current = idx;
      if (cartazes && scrollEl && slideEl && slideRefs.current[0]) {
        scrollEl.scrollTo?.({
          left: slideEl.offsetLeft - slideRefs.current[0].offsetLeft,
          behavior: prefersReducedMotion ? "instant" : "smooth",
        });
      } else if (scrollEl && slideEl && slideRefs.current[0]) {
        // Mesmo na posição atual, scrollTo cancela o destino anterior.
        scrollEl.scrollTo?.({ left: destinoDoBanner(scrollEl, slideRefs.current[0], slideEl) });
      }

      setActiveIndex(idx);
      if (manual) anunciarManual(idx);
    },
    [
      anunciarManual,
      marcarInteracao,
      slides.length,
      cartazes,
      prefersReducedMotion,
    ]
  );

  const folhear = useCallback((d: 1 | -1) => {
    irParaCard(escolhido.current + d, true);
  }, [irParaCard]);
  useFolhear(scrollRef, cartazes, folhear);

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    marcarInteracao();
    if ((!cartazes && e.pointerType !== "mouse") || e.button !== 0 || e.isPrimary === false) return;
    suppressClickRef.current = false;
    const scrollEl = scrollRef.current;
    if (!scrollEl) return;
    dragStateRef.current = {
      ativo: true,
      capturado: false,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startScrollLeft: scrollEl.scrollLeft,
      maxDelta: 0,
    };
  };

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = dragStateRef.current;
    if (!d.ativo || e.pointerId !== d.pointerId) return;
    const scrollEl = scrollRef.current;
    if (!scrollEl) return;

    const deltaX = e.clientX - d.startX;
    if (cartazes && !d.capturado) {
      const eixo = eixoDaFolha(deltaX, e.clientY - d.startY);
      if (eixo === "y") { d.ativo = false; return; }
      if (!eixo) return;
    }
    d.maxDelta = Math.max(d.maxDelta, Math.abs(deltaX));

    if (!d.capturado && d.maxDelta > DRAG_ATIVAR_PX) {
      d.capturado = true;
      setIsDragging(true);
      try {
        scrollEl.setPointerCapture(e.pointerId);
      } catch {
        // captura recusada
      }
    }

    if (d.capturado) {
      if (cartazes) e.stopPropagation();
      scrollEl.scrollLeft = d.startScrollLeft - deltaX * (cartazes ? 1.3 : 1);
    }
  };

  const encerrarDrag = (e: PointerEvent<HTMLDivElement>, cancelado = false) => {
    const d = dragStateRef.current;
    if (!d.ativo || e.pointerId !== d.pointerId) return;
    const scrollEl = scrollRef.current;
    if (d.capturado && scrollEl) {
      try {
        if (scrollEl.hasPointerCapture(e.pointerId)) {
          scrollEl.releasePointerCapture(e.pointerId);
        }
      } catch {
        // captura já liberada
      }
    }
    if (d.maxDelta > DRAG_SUPRIMIR_CLIQUE_PX) {
      suppressClickRef.current = true;
    }
    if (cartazes && d.capturado && scrollEl && slideRefs.current.length > 1) {
      const dx = d.startX - e.clientX;
      const passo = slideRefs.current[1]!.offsetLeft - slideRefs.current[0]!.offsetLeft;
      const limiar = Math.min(32, Math.max(18, passo * .12));
      const trocar = !cancelado && Math.abs(dx) >= limiar;
      irParaCard(escolhido.current + (trocar ? Math.sign(dx) : 0), trocar);
    }
    d.ativo = false;
    d.capturado = false;
    setIsDragging(false);
  };

  const onClickCapture = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!suppressClickRef.current) return;
    suppressClickRef.current = false;
    e.preventDefault();
    e.stopPropagation();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    const alvo = e.target as HTMLElement | null;
    if (
      alvo instanceof HTMLInputElement ||
      alvo instanceof HTMLTextAreaElement ||
      alvo instanceof HTMLSelectElement ||
      alvo?.isContentEditable
    ) {
      return;
    }

    if (e.key === "ArrowLeft") {
      e.preventDefault();
      irParaCard(activeIndex - 1, true);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      irParaCard(activeIndex + 1, true);
    } else if (e.key === "Home") {
      e.preventDefault();
      irParaCard(0, true);
    } else if (e.key === "End") {
      e.preventDefault();
      irParaCard(slides.length - 1, true);
    }
  };

  const mostrarContador = !cartazes && slides.length >= 4;
  const slideLargura =
    "w-[calc(100%-52px)] @xl:w-[calc(100%-64px)] @3xl:w-[min(calc(100%-88px),800px)]";

  return (
    <section
      role="region"
      aria-roledescription="carrossel"
      aria-label={cartazes ? "Modelos de cartaz" : "Destaques e avisos"}
      data-cartazes={cartazes || undefined}
      onKeyDown={cartazes ? onKeyDown : undefined}
      className="@container w-full min-w-0"
    >
      {/* Desvio consciente de fade-x.tsx:16-17: [scrollbar-width:none] oculta a
          barra nativa porque as pílulas e as setas cumprem o papel de affordance.
          [touch-action:pan-x_pan-y_pinch-zoom] preserva swipe horizontal nativo
          e passagem do scroll vertical da página sem sequestro em JS. */}
      <div
        id={scrollportId}
        data-trilho-destaques=""
        ref={scrollRef}
        tabIndex={0}
        aria-label={
          cartazes
            ? "Cartazes. Use as setas esquerda e direita para escolher."
            : "Lista de destaques. Use as setas esquerda e direita para navegar."
        }
        onDragStart={(e) => e.preventDefault()}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={encerrarDrag}
        onPointerCancel={e => encerrarDrag(e, true)}
        onClickCapture={onClickCapture}
        onKeyDown={cartazes ? undefined : onKeyDown}
        onScroll={marcarInteracao}
        className={cn(
          "overflow-x-auto overscroll-x-contain scroll-px-6 pl-0.5 py-1 max-sm:-mr-4 max-sm:pr-4 sm:pr-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [touch-action:pan-x_pan-y_pinch-zoom] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
          isDragging
            ? "cursor-grabbing select-none snap-none scroll-auto"
            : "cursor-grab snap-x snap-mandatory scroll-smooth"
        )}
      >
        {/* sem data-rubber-x aqui: o scrollport real é o div pai
            ([data-trilho-destaques]) — marcar o ul fazia o closest() do
            rubber band mirar um elemento com scrollLeft sempre 0, sequestrando
            o swipe no meio do carrossel e aplicando translate nos <li> (onde
            .destaque-slide-depth sobrescreve transform via animation-timeline) */}
        <ul
          ref={ulRef}
          className="flex items-stretch gap-2.5 @xl:gap-3.5 @3xl:gap-4"
        >
          {slides.map((item, i) => (
            <li
              key={item.id}
              ref={(el) => {
                slideRefs.current[i] = el;
              }}
              data-slide-index={i}
              onFocusCapture={marcarInteracao}
              className={cn(
                "destaque-slide-depth shrink-0 snap-start [scroll-snap-stop:always]",
                cartazes ? "w-[var(--largura-cartaz)]" : slideLargura
              )}
            >
              <ConteudoDoSlide
                item={item}
                ativo={i === activeIndex}
                selecionar={() => irParaCard(i, true)}
                desenhar={renderSlide}
              />
            </li>
          ))}
        </ul>
      </div>

      <div className={cn("flex items-center justify-between gap-2", cartazes && "mt-2")}>
        <div
          className="flex items-center gap-0.5"
          role="group"
          aria-label={`Selecionar ${substantivo}`}
        >
          {slides.map((item, i) => (
            <PilulaProgresso
              key={item.id}
              index={i}
              total={slides.length}
              scrollXProgress={scrollXProgress}
              ativo={i === activeIndex}
              titulo={tituloDoItem(item)}
              substantivo={substantivo}
              compacta={mostrarContador}
              onSelect={() => irParaCard(i, true)}
            />
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          {mostrarContador && (
            <span className="px-1 font-mono text-[11px] tabular-nums text-muted-foreground">
              {activeIndex + 1} / {slides.length}
            </span>
          )}
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            disabled={activeIndex === 0}
            aria-controls={scrollportId}
            aria-label={cartazes ? "Cartaz anterior" : "Destaque anterior"}
            onClick={() => irParaCard(activeIndex - 1, true)}
            className="sr-only size-px focus-visible:not-sr-only focus-visible:inline-flex focus-visible:size-11 [@media(hover:hover)_and_(pointer:fine)]:not-sr-only [@media(hover:hover)_and_(pointer:fine)]:inline-flex [@media(hover:hover)_and_(pointer:fine)]:size-11"
          >
            <CaretLeft size={16} aria-hidden />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            disabled={activeIndex === slides.length - 1}
            aria-controls={scrollportId}
            aria-label={cartazes ? "Próximo cartaz" : "Próximo destaque"}
            onClick={() => irParaCard(activeIndex + 1, true)}
            className="sr-only size-px focus-visible:not-sr-only focus-visible:inline-flex focus-visible:size-11 [@media(hover:hover)_and_(pointer:fine)]:not-sr-only [@media(hover:hover)_and_(pointer:fine)]:inline-flex [@media(hover:hover)_and_(pointer:fine)]:size-11"
          >
            <CaretRight size={16} aria-hidden />
          </Button>
        </div>
      </div>

      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {liveTexto}
      </div>
    </section>
  );
}

/** Primitiva de carrossel dos destaques da home (T017).
 *  0 itens -> null; 1 item -> card/faixa sem controles nem nudge; 2–5 ->
 *  scroll-snap nativo + modo "só nudge" + teclado APG e slot `campanha`. */
export function BannerCarousel({
  itens,
  campanha,
  superficie = "equipe",
  onAcaoCard,
}: {
  itens: DestaqueItem[];
  campanha?: ReactNode;
  superficie?: SuperficieDestaques;
  onAcaoCard?: (acaoId: DestaqueAcaoId, item: DestaqueCardItem) => void;
}) {
  const visiveis = itens.filter(
    (item) => item.kind !== "campanha_slot" || Boolean(campanha)
  );

  if (visiveis.length === 0) return null;

  if (visiveis.length === 1) {
    const unico = visiveis[0];
    if (unico.kind === "campanha_slot") {
      return (
        <section aria-label="Destaque" className="@container w-full min-w-0">
          <div className={CAMPANHA_BAIXA}>{campanha}</div>
        </section>
      );
    }
    return (
      <section aria-label="Destaque" className="@container w-full min-w-0">
        {unico.kind === "retrospectiva" ? (
          <BannerRetrospectiva href={unico.acaoPrincipal.href} />
        ) : (
          <CartaoDestaque
            item={unico}
            modo={unico.permiteFaixaUnica ? "faixa" : "cheio"}
            ativo
            onAcaoCard={onAcaoCard}
          />
        )}
      </section>
    );
  }

  return (
    <CarrosselDeSlides
      slides={visiveis.slice(0, 5)}
      tituloDoItem={tituloDoItem}
      superficie={superficie}
      renderSlide={(item, ativo, selecionar) =>
        item.kind === "campanha_slot" ? (
          <div className={cn("relative", CAMPANHA_BAIXA)}>
            {campanha}
            {!ativo && (
              <Button
                type="button"
                variant="ghost"
                onClick={selecionar}
                aria-label={`Ver destaque: ${item.tituloAcessivel}`}
                className="absolute inset-0 z-20 h-full w-full rounded-2xl md:h-full bg-transparent p-0 hover:bg-transparent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
              />
            )}
          </div>
        ) : item.kind === "retrospectiva" ? (
          <BannerRetrospectiva href={item.acaoPrincipal.href} ativo={ativo} onFocar={selecionar} />
        ) : (
          <CartaoDestaque
            item={item}
            modo="carrossel"
            ativo={ativo}
            onFocarCard={selecionar}
            onAcaoCard={onAcaoCard}
          />
        )
      }
    />
  );
}
