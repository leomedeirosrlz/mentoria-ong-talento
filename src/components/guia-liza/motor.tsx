"use client";

// GuiaLiza: recorte em volta do elemento real e a Liza num balão ao lado.
// O elemento continua clicável; o resto da tela não recebe toque. Sem
// Popover do kit porque ele não expõe `anchor` nem o respiro de colisão.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Popover } from "@base-ui/react/popover";
import { LizaBlob } from "@/components/liza/liza-blob";
import { Button } from "@/components/ui/button";
import {
  GUIAS,
  paradasPresentes,
  type Parada,
  type RastroGuia,
} from "@/lib/guia-liza";
import { toast } from "@/lib/toast";
import {
  acompanharPagina,
  contarFala,
  encerrarCandidato,
  lerEstado,
  marcarVisto,
  novoRastro,
  registrarPaginaMostrada,
  useLoja,
  type Candidato,
} from "./loja";

type Caixa = { x: number; y: number; w: number; h: number };
type Area = { topo: number; base: number; largura: number };
type ParadaNaTela = Parada & { alvo: string };

const FOLGA = 6;
const VAO = 14;
const FOCAVEL = "a[href],button:not(:disabled),input,[tabindex]";

function visivel(el: Element) {
  const r = el.getBoundingClientRect();
  return (
    r.width > 1 &&
    r.height > 1 &&
    !el.closest("[hidden],[inert]") &&
    getComputedStyle(el).visibility !== "hidden"
  );
}

/** A mesma âncora pode existir duas vezes (mobile/desktop, stream do SSR):
 *  vale a primeira visível. */
function acharAlvo(nome: string): HTMLElement | null {
  return (
    Array.from(
      document.querySelectorAll<HTMLElement>(`[data-guia~="${nome}"]`)
    ).find(visivel) ?? null
  );
}

const temModal = () =>
  Array.from(
    document.querySelectorAll(
      "[role=dialog][data-open],[role=alertdialog][data-open]"
    )
  ).some((el) => !el.hasAttribute("data-guia-balao") && !el.closest("[inert]"));

/** Faixa da tela que header e nav fixos não cobrem. */
function areaLivre(): Area {
  const vv = window.visualViewport;
  const altura = vv ? vv.height + vv.offsetTop : window.innerHeight;
  const header = document.querySelector("header.sticky");
  const nav = Array.from(document.querySelectorAll("nav")).find(
    (n) => getComputedStyle(n).position === "fixed" && visivel(n)
  );
  return {
    topo: (header && visivel(header) ? header.getBoundingClientRect().bottom : 0) + 8,
    base: (nav ? nav.getBoundingClientRect().top : altura) - 8,
    largura: document.documentElement.clientWidth,
  };
}

function preso(el: HTMLElement) {
  for (let n: HTMLElement | null = el; n; n = n.parentElement) {
    const p = getComputedStyle(n).position;
    if (p === "fixed" || p === "sticky") return true;
  }
  return false;
}

/** Rola o alvo pra área livre, deixando espaço pro balão. */
function rolarAte(el: HTMLElement, alturaBalao: number) {
  if (preso(el)) return;
  const { topo, base } = areaLivre();
  const r = el.getBoundingClientRect();
  const cima = r.top - FOLGA;
  const baixo = r.bottom + FOLGA;
  const precisa = VAO + alturaBalao;
  const cabe =
    cima >= topo &&
    baixo <= base &&
    (base - baixo >= precisa || cima - topo >= precisa);
  if (cabe) return;
  const sobra = base - topo - (baixo - cima) - precisa;
  window.scrollBy({
    top: cima - topo - Math.max(0, sobra / 2),
    behavior: "instant",
  });
}

export function GuiaLiza({ candidato }: { candidato: Candidato }) {
  const [pronto, setPronto] = useState<{
    paradas: ParadaNaTela[];
    /** null na porta: a fala que ela abre é que conta a abertura */
    rastro: RastroGuia | null;
  } | null>(null);
  const fechar = useCallback(
    () => encerrarCandidato(candidato.n),
    [candidato.n]
  );

  // espera a página assentar (stream, listas) antes de decidir o que há
  useEffect(() => {
    const { guia, forcado } = candidato;
    const { formato, porta, paradas: doGuia, semAlvo } = GUIAS[guia];
    const lista = formato === "fala" ? (porta ? [porta.parada] : []) : doGuia;
    const inicio = performance.now();
    let antes = "";
    let t: ReturnType<typeof setTimeout>;
    const avaliar = () => {
      const presentes = paradasPresentes(lista, (a) => !!acharAlvo(a));
      const agora = presentes.map((p) => p.alvo).join();
      const tempo = performance.now() - inicio;
      // pedido sem alvo nenhum não precisa esperar tanto quanto o automático
      const limite = forcado ? 2500 : 5000;
      if (tempo < limite && (!agora || agora !== antes || tempo < 500)) {
        antes = agora;
        t = setTimeout(avaliar, 250);
        return;
      }
      // a fala já está na tela (formulário aberto): não precisa apontar
      if (formato === "fala" && lerEstado().falando > 0) return fechar();
      if (!presentes.length) {
        if (forcado)
          toast.info(
            porta?.semAlvo ?? semAlvo ?? "Não há o que mostrar nesta tela agora."
          );
        return fechar();
      }
      if (temModal()) return fechar();
      let rastro: RastroGuia | null = null;
      if (formato === "pagina") {
        registrarPaginaMostrada();
        marcarVisto(guia);
        rastro = novoRastro(
          guia,
          presentes.map((p) => p.chave),
          forcado ? "pedido" : "auto"
        );
        acompanharPagina(candidato.n, rastro);
      }
      setPronto({ paradas: presentes, rastro });
    };
    t = setTimeout(avaliar, 250);
    return () => clearTimeout(t);
  }, [candidato, fechar]);

  return pronto ? <Passeio {...pronto} fechar={fechar} /> : null;
}

function Passeio({
  paradas,
  rastro,
  fechar,
}: {
  paradas: ParadaNaTela[];
  rastro: RastroGuia | null;
  fechar: () => void;
}) {
  const fatos = useLoja().chegada?.fatos ?? {};
  const [indice, setIndice] = useState(0);
  const [medida, setMedida] = useState<{ caixa: Caixa; area: Area } | null>(null);
  const [alturaBalao, setAlturaBalao] = useState(200);
  const balao = useRef<HTMLDivElement | null>(null);
  const parada = paradas[indice];

  useEffect(() => contarFala(), []);

  /** Próxima parada cujo alvo ainda está na tela; sem nenhuma, fecha. */
  const avancar = useCallback(() => {
    const prox = paradas.findIndex((p, i) => i > indice && acharAlvo(p.alvo));
    if (prox < 0) return false;
    setIndice(prox);
    return true;
  }, [paradas, indice]);

  // saída pedida pela pessoa: o foco volta pro elemento apontado
  const sair = () => {
    const el = acharAlvo(parada.alvo);
    const foco = el?.matches(FOCAVEL)
      ? el
      : (el?.querySelector<HTMLElement>(FOCAVEL) ??
        document.getElementById("conteudo"));
    foco?.focus({ preventScroll: true });
    fechar();
  };

  const medir = useCallback(() => {
    if (temModal()) return fechar();
    const el = acharAlvo(parada.alvo);
    if (!el) {
      if (!avancar()) fechar();
      return;
    }
    const area = areaLivre();
    const r = el.getBoundingClientRect();
    const x = Math.max(2, r.left - FOLGA);
    const w = Math.min(area.largura - 2, r.right + FOLGA) - x;
    let y = r.top - FOLGA;
    let h = r.height + FOLGA * 2;
    // alvo alto demais (fonte grande, card inteiro): o recorte encolhe pro
    // balão ter onde ficar sem cobrir o que ele aponta
    const teto = Math.max(56, area.base - area.topo - alturaBalao - VAO);
    if (h > teto) {
      const visto = Math.max(y, area.topo);
      h = Math.max(44, Math.min(teto, y + h - visto));
      y = visto;
    }
    const nova = { caixa: { x, y, w, h }, area };
    setMedida((m) => (JSON.stringify(m) === JSON.stringify(nova) ? m : nova));
  }, [parada, alturaBalao, avancar, fechar]);

  useEffect(() => {
    let quadro = 0;
    const agendar = () => {
      cancelAnimationFrame(quadro);
      quadro = requestAnimationFrame(medir);
    };
    agendar();
    // só eventos, nunca um laço de rAF; `style`/`class` ficam de fora porque
    // a própria Liza anima por eles
    const muta = new MutationObserver(agendar);
    muta.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["hidden", "open", "data-open", "inert"],
    });
    const tamanho = new ResizeObserver(agendar);
    tamanho.observe(document.body);
    const el = acharAlvo(parada.alvo);
    if (el) tamanho.observe(el);
    const vv = window.visualViewport;
    const eventos = ["scroll", "resize", "animationend", "transitionend"];
    eventos.forEach((e) => window.addEventListener(e, agendar, true));
    vv?.addEventListener("resize", agendar);
    vv?.addEventListener("scroll", agendar);
    return () => {
      cancelAnimationFrame(quadro);
      muta.disconnect();
      tamanho.disconnect();
      eventos.forEach((e) => window.removeEventListener(e, agendar, true));
      vv?.removeEventListener("resize", agendar);
      vv?.removeEventListener("scroll", agendar);
    };
  }, [medir, parada]);

  // uma rolagem por parada (e de novo quando o balão revela o tamanho real
  // ou a tela gira); depois disso quem manda na rolagem é a pessoa
  const largura = medida?.area.largura;
  useEffect(() => {
    const el = acharAlvo(parada.alvo);
    if (el) rolarAte(el, alturaBalao);
  }, [parada, alturaBalao, largura]);

  // o toque no elemento real é o "próximo" das paradas "toque"
  useEffect(() => {
    if (parada.avanca !== "toque") return;
    const ouvir = (e: MouseEvent) => {
      if (!acharAlvo(parada.alvo)?.contains(e.target as Node)) return;
      // já: o que o toque abre (modal, outra rota) fecharia como "pulou"
      if (!paradas.slice(indice + 1).length) rastro?.concluir();
      // depois do handler do próprio elemento
      setTimeout(() => {
        if (!avancar()) fechar();
      }, 0);
    };
    document.addEventListener("click", ouvir, true);
    return () => document.removeEventListener("click", ouvir, true);
  }, [parada, paradas, indice, rastro, avancar, fechar]);

  // o foco vai pro balão a cada parada: é o que faz o leitor de tela ler
  const pronto = medida != null;
  useEffect(() => {
    if (!pronto) return;
    balao.current?.focus({ preventScroll: true });
    rastro?.chegar(paradas[indice].chave);
  }, [indice, pronto, paradas, rastro]);

  const observarBalao = useCallback((el: HTMLDivElement | null) => {
    balao.current = el;
    if (!el) return;
    const obs = new ResizeObserver(() => setAlturaBalao(el.offsetHeight));
    obs.observe(el);
    return () => {
      obs.disconnect();
      balao.current = null;
    };
  }, []);

  const caixa = medida?.caixa;
  const ancora = useMemo(
    () =>
      caixa
        ? {
            getBoundingClientRect: () =>
              new DOMRect(caixa.x, caixa.y, caixa.w, caixa.h),
          }
        : null,
    [caixa]
  );
  // sem retângulo medido não há véu: a tela nunca fica escura à toa
  if (!medida || !caixa || !ancora) return null;

  const { area } = medida;
  const precisa = alturaBalao + VAO;
  const aoLado = caixa.x + caixa.w < 260 && area.largura >= 768;
  const lado = aoLado
    ? "right"
    : area.base - (caixa.y + caixa.h) >= precisa
      ? "bottom"
      : caixa.y - area.topo >= precisa
        ? "top"
        : "bottom";
  const ultima = !paradas.slice(indice + 1).length;
  const bloqueio = "fixed z-[45] touch-manipulation print:hidden";

  return (
    <Popover.Root
      open
      modal={false}
      onOpenChange={(aberto, detalhe) => {
        // toque no alvo e saída de foco contam como "fora": só Esc fecha
        if (!aberto && detalhe.reason === "escape-key") sair();
      }}
    >
      <Popover.Portal>
        <div aria-hidden className="animate-in fade-in-0 duration-200">
          <div
            className={bloqueio}
            style={{ top: 0, left: 0, right: 0, height: Math.max(0, caixa.y) }}
          />
          <div
            className={bloqueio}
            style={{ top: caixa.y + caixa.h, left: 0, right: 0, bottom: 0 }}
          />
          <div
            className={bloqueio}
            style={{ top: caixa.y, left: 0, width: caixa.x, height: caixa.h }}
          />
          <div
            className={bloqueio}
            style={{ top: caixa.y, left: caixa.x + caixa.w, right: 0, height: caixa.h }}
          />
          <div
            data-guia-recorte
            className="pointer-events-none fixed z-[45] rounded-xl shadow-[0_0_0_200vmax_hsl(0_0%_0%/0.62)] print:hidden"
            style={{ left: caixa.x, top: caixa.y, width: caixa.w, height: caixa.h }}
          >
            {/* anel remontado por parada: o crossfade entre um alvo e outro,
                sem piscar o véu */}
            <span
              key={indice}
              className="absolute inset-0 animate-in rounded-[inherit] ring-[3px] ring-[var(--destaque)] fade-in-0 zoom-in-95 duration-300"
            />
          </div>
        </div>
        <Popover.Positioner
          className="z-50 outline-none"
          anchor={ancora}
          side={lado}
          sideOffset={VAO}
          collisionPadding={{
            top: area.topo,
            bottom: Math.max(8, window.innerHeight - area.base),
            left: 12,
            right: 12,
          }}
        >
          <Popover.Popup
            ref={observarBalao}
            data-guia-balao=""
            tabIndex={-1}
            initialFocus={balao}
            finalFocus={false}
            className="overlay-motion relative w-[min(22rem,calc(100vw-1.5rem))] rounded-2xl border border-border bg-popover text-popover-foreground shadow-[var(--shadow-modal)] outline-none print:hidden"
          >
            <Popover.Arrow className="size-3 rotate-45 border-border bg-popover data-[side=bottom]:-top-[7px] data-[side=bottom]:border-t data-[side=bottom]:border-l data-[side=left]:-right-[7px] data-[side=left]:border-t data-[side=left]:border-r data-[side=right]:-left-[7px] data-[side=right]:border-b data-[side=right]:border-l data-[side=top]:-bottom-[7px] data-[side=top]:border-r data-[side=top]:border-b" />
            <div className="scroll-fina max-h-(--available-height) overflow-y-auto p-4">
              <div className="flex gap-3">
                <LizaFalante key={indice} />
                <div className="min-w-0 flex-1">
                  <Popover.Title className="flex items-baseline justify-between gap-2 text-sm font-semibold">
                    <span>
                      Liza<span className="sr-only">, guia</span>
                    </span>
                    {paradas.length > 1 && (
                      <span className="text-xs font-medium text-muted-foreground tabular-nums">
                        {indice + 1} de {paradas.length}
                      </span>
                    )}
                  </Popover.Title>
                  <Popover.Description className="mt-1 text-[0.9375rem] leading-relaxed text-pretty">
                    <span key={indice} className="block animate-in fade-in-0 duration-200">
                      {parada.texto(fatos)}
                    </span>
                  </Popover.Description>
                </div>
              </div>
              <div className="mt-3 flex items-center justify-between gap-2">
                <Button
                  variant="ghost"
                  size="lg"
                  className="min-h-11 px-3 text-muted-foreground"
                  onClick={sair}
                >
                  Pular
                </Button>
                {parada.avanca === "botao" && (
                  <Button
                    size="lg"
                    className="min-h-11 min-w-28 px-5"
                    onClick={() => {
                      if (!ultima && avancar()) return;
                      rastro?.concluir();
                      sair();
                    }}
                  >
                    {ultima ? "Entendi" : "Próximo"}
                  </Button>
                )}
              </div>
            </div>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** A boca mexe quando a fala chega; depois ela só escuta. */
function LizaFalante() {
  const [falando, setFalando] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setFalando(false), 1400);
    return () => clearTimeout(t);
  }, []);
  return (
    <span aria-hidden className="grid size-11 shrink-0 place-items-center">
      <LizaBlob tamanho={44} estado={falando ? "falando" : "atento"} />
    </span>
  );
}
