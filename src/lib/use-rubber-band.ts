"use client";

import { useEffect, useRef, type RefObject } from "react";
import { borracha } from "@/lib/sheet-drag";

// Rubber band elástico (60fps na GPU via translate3d):
// - Eixo Y da página: aplica no <main data-rubber-y> (irmão de nav/header/FAB
//   fixed) tanto no topo quanto no fundo, zerando style.transform no onfinish
//   para nunca criar containing block permanente nem quebrar position: sticky.
// - Eixo X delegado: qualquer faixa com [data-rubber-x] ou [data-trilho-destaques]
//   (ex.: BannerCarousel, FilterChipRow, AbasAgenda) ganha borracha nos filhos
//   sem mexer no scrollport (preservando scrollLeft, scroll-snap e maskStyle).
// - Eixo Y interno: containers com [data-rubber-y-inner] (ex.: nav da sidebar).
// - Desativa automaticamente com prefers-reduced-motion: reduce ou quando há
//   Sheet/Dialog aberto ([data-slot="sheet-content"][data-open] etc.).

const MAX_Y_PAGINA = 56;
const MAX_X = 40;
const MAX_Y_INTERNO = 40;
// pull-to-refresh: limiar deliberado no gesto bruto (o elástico visual
// continua suave em ~56-72px — o disparo exige intenção clara, nunca um
// esticadinha casual no topo). Com refresh ativo o teto sobe p/ caber a pílula.
const LIMIAR_REFRESH = 140;
const MAX_Y_PAGINA_REFRESH = 72;

const OVERLAY_ABERTO_SEL =
  '[data-slot="sheet-content"][data-open], [data-slot="dialog-content"][data-open]';
const IGNORAR_SEL = '[data-no-rubber], [data-no-sheet-drag], input[type="range"]';
const TRILHO_X_SEL = "[data-rubber-x], [data-trilho-destaques]";
const SCROLLER_Y_INTERNO_SEL = "[data-rubber-y-inner]";

function alvosDoScroll(scroller: HTMLElement): HTMLElement[] {
  if (
    scroller.children.length === 1 &&
    scroller.firstElementChild instanceof HTMLElement
  ) {
    return [scroller.firstElementChild];
  }
  return Array.from(scroller.children).filter(
    (c): c is HTMLElement => c instanceof HTMLElement
  );
}

function temOverlayAberto(): boolean {
  return Boolean(document.querySelector(OVERLAY_ABERTO_SEL));
}

/* F5 acidental é pior que F5 a menos: com o foco num campo editável, o
   puxão no topo nunca arma o refresh — a pessoa pode estar só rolando o
   form pra reler o que digitou. */
function campoEditavelFocado(): boolean {
  const el = document.activeElement;
  if (!el) return false;
  if (
    el instanceof HTMLInputElement ||
    el instanceof HTMLTextAreaElement ||
    el instanceof HTMLSelectElement
  ) {
    return true;
  }
  return el instanceof HTMLElement && el.isContentEditable;
}

function limparAlvos(alvos: HTMLElement[]) {
  for (const el of alvos) {
    if (!el.isConnected) continue;
    el.style.transform = "";
    el.style.willChange = "";
  }
}

function aplicarTranslate(
  alvos: HTMLElement[],
  eixo: "x" | "y",
  offset: number
) {
  const tf =
    eixo === "x"
      ? `translate3d(${offset}px, 0, 0)`
      : `translate3d(0, ${offset}px, 0)`;
  for (const el of alvos) {
    if (!el.isConnected) continue;
    el.style.willChange = "transform";
    el.style.transform = tf;
  }
}

function soltarComMola(
  alvos: HTMLElement[],
  eixo: "x" | "y",
  offset: number,
  ativas: Set<Animation>
) {
  if (offset === 0) {
    limparAlvos(alvos);
    return;
  }
  const inicio =
    eixo === "x"
      ? `translate3d(${offset}px, 0, 0)`
      : `translate3d(0, ${offset}px, 0)`;
  const dur = eixo === "x" ? 280 : 300;

  for (const el of alvos) {
    if (!el.isConnected) continue;
    if (typeof el.animate !== "function") {
      el.style.transform = "";
      el.style.willChange = "";
      continue;
    }
    const anim = el.animate(
      [{ transform: inicio }, { transform: "translate3d(0, 0, 0)" }],
      {
        duration: dur,
        easing: "cubic-bezier(0.22, 1, 0.36, 1)",
      }
    );
    ativas.add(anim);
    const finalizar = () => {
      ativas.delete(anim);
      if (!el.isConnected) return;
      el.style.transform = "";
      el.style.willChange = "";
    };
    anim.onfinish = finalizar;
    anim.oncancel = finalizar;
  }
}

function scrollerVerticalInterno(
  target: Element,
  limite: HTMLElement
): HTMLElement | null {
  for (
    let n = target as HTMLElement | null;
    n && n !== limite;
    n = n.parentElement
  ) {
    if (
      /(auto|scroll)/.test(getComputedStyle(n).overflowY) &&
      n.scrollHeight > n.clientHeight + 1
    ) {
      return n;
    }
  }
  return null;
}

/** Ativa rubber band no `<main data-rubber-y>` (topo + fundo) e, por
 *  delegação, em qualquer container `[data-rubber-x]`, `[data-trilho-destaques]`
 *  ou `[data-rubber-y-inner]` da página. */
export function useRubberBand(
  mainRef: RefObject<HTMLElement | null>,
  opcoes?: {
    /** callback de refresh (ex.: window.location.reload) — sem ele o
     *  pull-to-refresh não arma nem mostra indicador. */
    aoAtualizar?: () => void;
    /** pílula do indicador controlada por DOM direto (sem setState por frame). */
    indicador?: RefObject<HTMLElement | null>;
  }
) {
  const opcoesRef = useRef(opcoes);
  useEffect(() => {
    opcoesRef.current = opcoes;
  });
  useEffect(() => {
    if (
      typeof window === "undefined" ||
      typeof matchMedia === "undefined" ||
      matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    const animsAtivas = new Set<Animation>();

    type Estado = {
      x0: number;
      y0: number;
      trilhoX: HTMLElement | null;
      internoY: HTMLElement | null;
      outroScrollerY: HTMLElement | null;
      dentroMain: boolean;
      modo: null | "x" | "y-pagina" | "y-interno" | "nativo";
      lado: "inicio" | "fim" | null;
      ancora: number;
      alvos: HTMLElement[];
      offset: number;
      ptrOk: boolean;
      ptrArmado: boolean;
    };

    let g: Estado | null = null;

    // ── pull-to-refresh (só y-pagina no topo, e só com aoAtualizar) ──
    const ptrEl = (): HTMLElement | null =>
      opcoesRef.current?.indicador?.current ?? null;

    const esconderPtr = () => {
      const el = ptrEl();
      if (!el) return;
      el.style.opacity = "0";
      delete el.dataset.armado;
      delete el.dataset.atualizando;
      const txt = el.querySelector("[data-ptr-text]");
      if (txt) txt.textContent = "Puxe para atualizar";
    };

    /* progresso e texto mudam por DOM direto a cada frame — nada de setState
       a 60fps; as transições discretas (armou/desarmou) é que trocam texto,
       cor (data-armado) e a vibração de confirmação. */
    const atualizarPtr = (estado: Estado, raw: number) => {
      const progresso = Math.min(1, Math.max(0, raw) / LIMIAR_REFRESH);
      const el = ptrEl();
      if (el) {
        el.style.opacity =
          progresso === 0 ? "0" : String(Math.min(1, progresso * 1.6));
        const icone = el.querySelector<HTMLElement>("[data-ptr-icon]");
        if (icone) icone.style.transform = `rotate(${progresso * 360}deg)`;
      }
      const armadoAgora = raw >= LIMIAR_REFRESH;
      if (armadoAgora !== estado.ptrArmado) {
        estado.ptrArmado = armadoAgora;
        if (el) {
          if (armadoAgora) el.dataset.armado = "";
          else delete el.dataset.armado;
          const txt = el.querySelector("[data-ptr-text]");
          if (txt)
            txt.textContent = armadoAgora
              ? "Solte para atualizar"
              : "Puxe para atualizar";
        }
        if (armadoAgora) {
          try {
            navigator.vibrate?.(10);
          } catch {
            // vibrate é cortesia — sem ele o gesto vale do mesmo jeito
          }
        }
      }
    };

    const cancelarAnims = () => {
      for (const a of animsAtivas) a.cancel();
      animsAtivas.clear();
    };

    const inicio = (e: TouchEvent) => {
      if (e.touches.length !== 1) {
        g = null;
        return;
      }
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const target = e.target as Element | null;
      if (!target || target.closest(IGNORAR_SEL)) return;

      cancelarAnims();

      const mainEl = mainRef.current;
      const t = e.touches[0]!;
      const trilhoX = target.closest<HTMLElement>(TRILHO_X_SEL);
      const internoY = target.closest<HTMLElement>(SCROLLER_Y_INTERNO_SEL);
      const dentroMain = Boolean(mainEl && mainEl.contains(target));
      const outroScrollerY =
        dentroMain && mainEl && !internoY
          ? scrollerVerticalInterno(target, mainEl)
          : null;

      g = {
        x0: t.clientX,
        y0: t.clientY,
        trilhoX,
        internoY,
        outroScrollerY,
        dentroMain,
        modo: null,
        lado: null,
        ancora: 0,
        alvos: [],
        offset: 0,
        ptrOk: false,
        ptrArmado: false,
      };
    };

    const mover = (e: TouchEvent) => {
      if (!g || e.touches.length !== 1) return;
      const t = e.touches[0]!;
      const dx = t.clientX - g.x0;
      const dy = t.clientY - g.y0;

      if (g.modo === "nativo") return;

      if (!g.modo) {
        if (Math.abs(dx) < 5 && Math.abs(dy) < 5) return;

        // 1) Gesto horizontal sobre trilho [data-rubber-x] / [data-trilho-destaques]
        if (Math.abs(dx) > Math.abs(dy)) {
          const sx = g.trilhoX;
          if (!sx || sx.scrollWidth <= sx.clientWidth + 1) {
            g.modo = "nativo";
            return;
          }
          const noInicio = sx.scrollLeft <= 1 && dx > 0;
          const noFim =
            sx.scrollLeft >= sx.scrollWidth - sx.clientWidth - 1 && dx < 0;
          if (!noInicio && !noFim) {
            // ainda há espaço pra rolar nativamente; checa de novo se encostar
            return;
          }
          if (!e.cancelable) {
            g.modo = "nativo";
            return;
          }
          g.modo = "x";
          g.lado = noInicio ? "inicio" : "fim";
          g.ancora = t.clientX;
          g.alvos = alvosDoScroll(sx);
        } else {
          // 2) Gesto vertical: respeita sheets/dialogs abertos
          if (temOverlayAberto()) {
            g.modo = "nativo";
            return;
          }

          // 2a) Scroller vertical interno opt-in ([data-rubber-y-inner])
          if (
            g.internoY &&
            g.internoY.scrollHeight > g.internoY.clientHeight + 1
          ) {
            const sy = g.internoY;
            const noTopo = sy.scrollTop <= 1 && dy > 0;
            const noFundo =
              sy.scrollTop >= sy.scrollHeight - sy.clientHeight - 1 && dy < 0;
            if (!noTopo && !noFundo) return;
            if (!e.cancelable) {
              g.modo = "nativo";
              return;
            }
            g.modo = "y-interno";
            g.lado = noTopo ? "inicio" : "fim";
            g.ancora = t.clientY;
            g.alvos = alvosDoScroll(sy);
          } else {
            // 2b) Scroller vertical da página (<main data-rubber-y>)
            const mainEl = mainRef.current;
            if (!mainEl || !g.dentroMain) {
              g.modo = "nativo";
              return;
            }
            // se há um scroller interno que ainda pode rolar nessa direção, deixa rolar
            const sub = g.outroScrollerY;
            if (sub) {
              const podeSubir = dy > 0 && sub.scrollTop > 0;
              const podeDescer =
                dy < 0 && sub.scrollTop < sub.scrollHeight - sub.clientHeight - 1;
              if (podeSubir || podeDescer) {
                g.modo = "nativo";
                return;
              }
            }
            const doc = document.scrollingElement ?? document.documentElement;
            const maxScroll = Math.max(0, doc.scrollHeight - window.innerHeight);
            const noTopo = window.scrollY <= 1 && dy > 0;
            const noFundo = window.scrollY >= maxScroll - 1 && dy < 0;
            if (!noTopo && !noFundo) return;
            if (!e.cancelable) {
              g.modo = "nativo";
              return;
            }
            g.modo = "y-pagina";
            g.lado = noTopo ? "inicio" : "fim";
            g.ancora = t.clientY;
            g.alvos = [mainEl];
            g.ptrOk =
              Boolean(opcoesRef.current?.aoAtualizar) && !campoEditavelFocado();
          }
        }
      }

      // Já engatado em um dos modos elásticos
      const eixo: "x" | "y" = g.modo === "x" ? "x" : "y";
      const raw =
        eixo === "x" ? t.clientX - g.ancora : t.clientY - g.ancora;
      const inverteu =
        (g.lado === "inicio" && raw < 0) || (g.lado === "fim" && raw > 0);

      if (inverteu) {
        limparAlvos(g.alvos);
        if (g.ptrArmado || g.ptrOk) esconderPtr();
        g.offset = 0;
        g.modo = null;
        g.lado = null;
        g.alvos = [];
        g.ptrOk = false;
        g.ptrArmado = false;
        return;
      }

      if (e.cancelable) e.preventDefault();
      // frame do engate: raw === 0 porque a âncora é o próprio ponto do
      // toque — mantém o gesto cativo (preventDefault acima) sem escrever
      // transform. Se o dedo voltou exatamente à âncora depois de esticar,
      // recolhe o que restou em vez de congelar o deslocamento.
      if (raw === 0) {
        if (g.offset !== 0) {
          limparAlvos(g.alvos);
          g.offset = 0;
        }
        return;
      }
      const max =
        g.modo === "x"
          ? MAX_X
          : g.modo === "y-interno"
            ? MAX_Y_INTERNO
            : g.ptrOk
              ? MAX_Y_PAGINA_REFRESH
              : MAX_Y_PAGINA;
      const offset = (raw >= 0 ? 1 : -1) * borracha(Math.abs(raw), max);
      g.offset = offset;
      aplicarTranslate(g.alvos, eixo, offset);

      if (g.modo === "y-pagina" && g.lado === "inicio" && g.ptrOk) {
        atualizarPtr(g, raw);
      }
    };

    const soltar = () => {
      const fim = g;
      g = null;
      if (!fim || !fim.modo || fim.modo === "nativo") return;

      // soltou ARMADO no topo da página: dispara o refresh uma única vez e
      // segura a pílula em "Atualizando..." — a navegação desmonta tudo;
      // o timeout é o plano B se um beforeunload cancelar a saída.
      if (
        fim.modo === "y-pagina" &&
        fim.lado === "inicio" &&
        fim.ptrOk &&
        fim.ptrArmado &&
        opcoesRef.current?.aoAtualizar &&
        !campoEditavelFocado()
      ) {
        const el = ptrEl();
        if (el) {
          delete el.dataset.armado;
          el.dataset.atualizando = "";
          el.style.opacity = "1";
          const txt = el.querySelector("[data-ptr-text]");
          if (txt) txt.textContent = "Atualizando...";
        }
        const alvos = fim.alvos;
        setTimeout(() => {
          limparAlvos(alvos);
          esconderPtr();
        }, 3000);
        opcoesRef.current.aoAtualizar();
        return;
      }

      // soltou desarmado (ou fora do topo): a pílula recolhe com a mola
      if (fim.ptrOk || fim.ptrArmado) esconderPtr();
      const eixo: "x" | "y" = fim.modo === "x" ? "x" : "y";
      soltarComMola(fim.alvos, eixo, fim.offset, animsAtivas);
    };

    document.addEventListener("touchstart", inicio, { passive: true });
    document.addEventListener("touchmove", mover, { passive: false });
    document.addEventListener("touchend", soltar, { passive: true });
    document.addEventListener("touchcancel", soltar, { passive: true });

    return () => {
      g = null;
      cancelarAnims();
      document.removeEventListener("touchstart", inicio);
      document.removeEventListener("touchmove", mover);
      document.removeEventListener("touchend", soltar);
      document.removeEventListener("touchcancel", soltar);
    };
  }, [mainRef]);
}
