"use client";

import {
  useEffect,
  useRef,
  type PointerEvent as ReactPointerEvent,
} from "react";

// Física compartilhada de bottom-sheet (alça + overscroll do corpo) e rubber
// band: o dedo manda 1:1 no sentido de fechar; no sentido contrário a curva
// hiperbólica resiste (borracha estilo iOS) e a soltura devolve com mola.
// O release decide por distância + velocidade e continua o slide via WAAPI
// a partir do ponto exato onde o dedo soltou (zero "teleporte" de volta).

export const BORRACHA_SHEET_MAX = 72;

export type AmostraArrasto = { t: number; dy: number };

/** Curva hiperbólica de resistência elástica (0 → max assintótico). */
export function borracha(d: number, max = BORRACHA_SHEET_MAX): number {
  const dist = Math.max(0, d);
  return Math.round((1 - 1 / ((dist * 0.6) / max + 1)) * max);
}

/** Velocidade instantânea de release na cauda do gesto (~100ms), em px/ms. */
export function velocidadeDe(amostras: AmostraArrasto[]): number {
  const fim = amostras[amostras.length - 1];
  if (!fim) return 0;
  let ini = amostras[0];
  for (let i = amostras.length - 2; i >= 0; i--) {
    if (fim.t - amostras[i]!.t > 100) break;
    ini = amostras[i];
  }
  const dt = ini ? fim.t - ini.t : 0;
  return dt > 0 ? (fim.dy - ini.dy) / dt : 0;
}

export function overlayDaSheet(popup: HTMLElement): HTMLElement | null {
  return (
    popup.parentElement?.querySelector<HTMLElement>(
      "[data-slot='sheet-overlay']"
    ) ?? null
  );
}

/** Aplica o deslocamento do dedo no popup (1:1 pra baixo, borracha pra cima)
 *  e alivia a opacidade do backdrop proporcionalmente. */
export function aplicarArrastoSheet(popup: HTMLElement, dy: number) {
  const t = dy >= 0 ? dy : -borracha(-dy);
  popup.style.transform = `translate3d(0, ${t}px, 0)`;
  const ov = overlayDaSheet(popup);
  if (ov) {
    const altura = popup.offsetHeight || 1;
    ov.style.opacity = String(
      Math.min(1, Math.max(0, 1 - Math.max(0, t) / altura))
    );
  }
}

/** Soltura: fecha por distância (>88px) ou flick pra baixo (>24px e v>0.45),
 *  salvo se `antesDeFechar()` barrar (ex.: FormSurface com rascunho sujo) —
 *  nesse caso faz spring back pro topo e dispara `fechar()` pro host exibir
 *  a confirmação inline sem esconder o sheet fora da viewport. */
export function soltarArrastoSheet(
  popup: HTMLElement,
  dy: number,
  v: number,
  fechar: () => void,
  opcoes?: { antesDeFechar?: () => boolean }
) {
  const ov = overlayDaSheet(popup);
  const t = dy >= 0 ? dy : -borracha(-dy);
  const querFechar = (dy > 88 || (dy > 24 && v > 0.45)) && v > -0.35;
  const podeFechar = querFechar && (opcoes?.antesDeFechar?.() ?? true);

  const limpar = () => {
    if (!popup.isConnected) return;
    popup.style.transition = "";
    popup.style.transform = "";
    if (ov?.isConnected) {
      ov.style.opacity = "";
      ov.style.transition = "";
    }
  };

  if (podeFechar) {
    const reduzido =
      typeof matchMedia !== "undefined" &&
      matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduzido || typeof popup.animate !== "function") {
      fechar();
      limpar();
      return;
    }
    const dur = Math.min(
      340,
      Math.round(150 + (popup.offsetHeight - Math.max(0, t)) * 0.25)
    );
    const anim = popup.animate(
      [
        { transform: `translate3d(0, ${t}px, 0)` },
        { transform: "translate3d(0, 115%, 0)" },
      ],
      {
        duration: dur,
        easing: "cubic-bezier(0.32, 0.72, 0, 1)",
        fill: "forwards",
      }
    );
    anim.onfinish = () => {
      fechar();
      // o fill segura o sheet fora da tela durante toda a saída CSS do Base UI
      setTimeout(() => {
        anim.cancel();
        limpar();
      }, 450);
    };
  } else {
    popup.style.transition = `transform ${Math.min(
      340,
      Math.round(160 + Math.abs(t) * 1.2)
    )}ms cubic-bezier(0.34, 1.25, 0.64, 1)`;
    popup.style.transform = "";
    if (ov) {
      ov.style.transition = "opacity 180ms cubic-bezier(0.2, 0, 0, 1)";
      ov.style.opacity = "";
    }
    setTimeout(() => {
      if (popup.isConnected) popup.style.transition = "";
      if (ov?.isConnected) ov.style.transition = "";
    }, 400);
    if (querFechar) {
      fechar();
    }
  }
}

const IGNORAR_ARRASTO = '[data-no-sheet-drag], input[type="range"]';

export function useBottomSheetDrag({
  popupEl,
  ativo,
  fechar,
  antesDeFechar,
  onArrastoMudar,
}: {
  popupEl: HTMLElement | null;
  ativo: boolean;
  fechar: () => void;
  antesDeFechar?: () => boolean;
  onArrastoMudar?: (arrastando: boolean) => void;
}) {
  const arrastoAlcaRef = useRef<{
    y0: number;
    dy: number;
    amostras: AmostraArrasto[];
  } | null>(null);
  const fecharRef = useRef(fechar);
  const antesRef = useRef(antesDeFechar);
  const mudarRef = useRef(onArrastoMudar);
  const popupElRef = useRef(popupEl);

  useEffect(() => {
    fecharRef.current = fechar;
    antesRef.current = antesDeFechar;
    mudarRef.current = onArrastoMudar;
    popupElRef.current = popupEl;
  }, [fechar, antesDeFechar, onArrastoMudar, popupEl]);

  // Overscroll pull-to-close no corpo do sheet (inclui o próprio `popupEl`
  // porque SheetContent tem overflow-y-auto). Ignora [data-no-sheet-drag]
  // (como a RodaHorario) e input[type="range"].
  useEffect(() => {
    if (!ativo || !popupEl) return;
    let g: {
      y0: number;
      x0: number;
      dy: number;
      scroller: HTMLElement | null;
      engatou: boolean;
      amostras: AmostraArrasto[];
    } | null = null;

    const inicio = (e: TouchEvent) => {
      if (e.touches.length !== 1 || arrastoAlcaRef.current) return;
      const target = e.target as Element | null;
      if (target?.closest(IGNORAR_ARRASTO)) return;

      const t = e.touches[0]!;
      let scroller: HTMLElement | null = null;
      // inclui o próprio popupEl no check de scroller (SheetContent é o
      // scrollport em FormSurface, CombinarPlano e SeletorDiaHora)
      for (
        let n = target as HTMLElement | null;
        n;
        n = n === popupEl ? null : n.parentElement
      ) {
        if (
          /(auto|scroll)/.test(getComputedStyle(n).overflowY) &&
          n.scrollHeight > n.clientHeight + 1
        ) {
          scroller = n;
          break;
        }
      }

      popupEl.style.transition = "none";
      g = {
        y0: t.clientY,
        x0: t.clientX,
        dy: 0,
        scroller,
        engatou: false,
        amostras: [{ t: performance.now(), dy: 0 }],
      };
    };

    const mover = (e: TouchEvent) => {
      if (!g || e.touches.length !== 1) {
        g = null;
        return;
      }
      const t = e.touches[0]!;
      const dy = t.clientY - g.y0;
      const dx = t.clientX - g.x0;
      if (!g.engatou) {
        if (dy <= 2) {
          if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) g = null;
          return;
        }
        if (
          (g.scroller && g.scroller.scrollTop > 0) ||
          popupEl.scrollTop > 0
        ) {
          g = null;
          return;
        }
        g.engatou = true;
        mudarRef.current?.(true);
        if (typeof popupEl.getAnimations === "function") {
          popupEl.getAnimations().forEach((a) => a.cancel());
        }
      }
      e.preventDefault();
      g.dy = dy;
      g.amostras.push({ t: performance.now(), dy });
      if (g.amostras.length > 8) g.amostras.shift();
      aplicarArrastoSheet(popupEl, dy);
    };

    const soltar = () => {
      const fim = g;
      g = null;
      mudarRef.current?.(false);
      if (!fim?.engatou) {
        popupEl.style.transition = "";
        return;
      }
      soltarArrastoSheet(
        popupEl,
        fim.dy,
        velocidadeDe(fim.amostras),
        () => fecharRef.current(),
        { antesDeFechar: () => antesRef.current?.() ?? true }
      );
    };

    popupEl.addEventListener("touchstart", inicio, { passive: true });
    popupEl.addEventListener("touchmove", mover, { passive: false });
    popupEl.addEventListener("touchend", soltar);
    popupEl.addEventListener("touchcancel", soltar);
    return () => {
      g = null;
      mudarRef.current?.(false);
      popupEl.removeEventListener("touchstart", inicio);
      popupEl.removeEventListener("touchmove", mover);
      popupEl.removeEventListener("touchend", soltar);
      popupEl.removeEventListener("touchcancel", soltar);
    };
  }, [ativo, popupEl]);

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    const el = popupElRef.current;
    if (!ativo || e.pointerType === "mouse" || !el) return;
    arrastoAlcaRef.current = {
      y0: e.clientY,
      dy: 0,
      amostras: [{ t: performance.now(), dy: 0 }],
    };
    mudarRef.current?.(true);
    el.style.transition = "none";
    if (typeof el.getAnimations === "function") {
      el.getAnimations().forEach((a) => a.cancel());
    }
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // PointerEvent sintético (teste/depuração) não tem ponteiro ativo no
      // navegador — sem capture, o arrasto ainda funciona pelos listeners.
    }

  };

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const a = arrastoAlcaRef.current;
    const el = popupElRef.current;
    if (!a || !el) return;
    a.dy = e.clientY - a.y0;
    a.amostras.push({ t: performance.now(), dy: a.dy });
    if (a.amostras.length > 8) a.amostras.shift();
    aplicarArrastoSheet(el, a.dy);
  };

  const onPointerUp = () => {
    const a = arrastoAlcaRef.current;
    arrastoAlcaRef.current = null;
    mudarRef.current?.(false);
    const el = popupElRef.current;
    if (!a || !el) return;
    soltarArrastoSheet(
      el,
      a.dy,
      velocidadeDe(a.amostras),
      () => fecharRef.current(),
      { antesDeFechar: () => antesRef.current?.() ?? true }
    );
  };

  return {
    alcaProps: {
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel: onPointerUp,
    },
  };
}
