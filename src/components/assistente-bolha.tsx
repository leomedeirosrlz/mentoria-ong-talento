"use client";

// AssistenteBolha (REALIZA-243): o assistente sai do nav e vira um FAB fixo
// no canto inferior direito do AppShell. Desktop = drop-up ancorado no
// botão (Popover não-modal — Esc e clique fora fecham); mobile = Sheet de
// rodapé (backdrop, focus trap, cobre a bottom-nav pelo z-50). O painel é o
// mesmo AssistenteConversa nos dois. Estado aberto persiste em
// sessionStorage (a aba lembra; outra aba, outro painel) — leitura em
// useEffect pós-hidratação pra não divergir do SSR. Guard global de
// prefers-reduced-motion já zera as animações — nada por componente.
//
// REALIZA-505 — a Liza mora dentro da zona de ação, não por cima dela:
// no celular o FAB encaixa na faixa direita que a bottom-nav reserva (ver
// app-shell/jovem-shell), então o círculo nunca sobrepuja CTA, aba, aviso
// ou rodapé sticky — em nenhuma posição de scroll (antes ele flutuava
// acima da nav e interceptava toque). O balão de fala não abre sozinho
// no mobile: apresentação/dica viram o ponto de atenção no FAB e o
// "Respondi" vira ponto + status sr-only. No desktop nada muda — o balão
// segue abrindo ancorado no FAB, que continua no canto livre.

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  ArrowsIn,
  ArrowsOut,
  ClockCounterClockwise,
  Gear,
  Plus,
  X,
} from "@phosphor-icons/react";
import { usePathname } from "next/navigation";
import { AssistenteConfig } from "@/components/assistente-config";
import {
  AssistenteConversa,
  sugestoes,
} from "@/components/assistente-conversa";
// conceito escolhido: Blob — os três protótipos dividem o contrato
// LizaProps (liza/tipos.ts), então trocar de conceito é trocar o import
import { LizaBlob } from "@/components/liza/liza-blob";
import { LizaFala, LizaRotulo } from "@/components/liza/liza-fala";
import { useGuiaAberto } from "@/components/guia-liza/loja";
import type { LizaEstado } from "@/components/liza/tipos";
import { useMomento } from "@/components/liza/use-olhar";
import { useRecolherAoDescer } from "@/components/liza/use-recolher";
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import {
  APRESENTACOES_MAX,
  DURACAO_FALA,
  FALA_PRONTO,
  proximaFala,
  type FalaLiza,
  type MemoriaFalas,
} from "@/lib/liza-falas";
import { LIZA_PEDIDO_EVENTO } from "@/lib/liza-pedido";
import { cn } from "@/lib/utils";
import { trackProduto } from "@/components/produto-telemetry";
import type { AppRole } from "@/lib/types";

// mobile: flutuante acima da bottom-nav (~57px + safe-area) — a Liza não
// mora mais na barra (530): o disco paira sobre o conteúdo como sempre
// fez, fora da faixa dos itens de navegação. O toaster usa 4.5rem e a
// pill da demo 4.75rem — mesma vizinhança. No desktop segue no canto,
// acima do rodapé da página. z-40: fica sob sheet/dialog/popover (z-50)
// e infinitamente sob o toaster
const FAB_POS =
  "fixed z-40 right-[max(1rem,env(safe-area-inset-right))] bottom-[calc(4.5rem+env(safe-area-inset-bottom))] md:bottom-6 print:hidden";

// size-12 no celular: o disco flutuante cobre pouco conteúdo e segue alvo
// de toque confortável; md:size-14 = o FAB generoso de sempre no desktop
const FAB_CLS =
  "group/fab grid size-12 md:size-14 place-items-center rounded-full bg-[var(--brand-lime)] text-[var(--brand-ink)] shadow-[var(--shadow-overlay)] outline-none transition-[transform,box-shadow] duration-200 ease-[cubic-bezier(0.2,0,0,1)] hover:scale-105 hover:shadow-[var(--shadow-modal)] active:scale-95 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-offset-2";

// tamanho vem de --painel-w/--painel-h (inline, redimensionável); o min()
// segura viewport estreita e o --available-height do positioner segura
// o topo. A transição de tamanho só liga no toggle Expandir — no arrasto
// o data-redimensionando desliga pra seguir o ponteiro 1:1. Tween
// deliberado de tamanho de painel — exceção registrada da spec 028: o
// conteúdo interno não pode escalar. O zoom-90 (no
// lugar do -95 padrão) dá mais viagem à entrada: o painel "nasce" da bolha
// — a origem é o canto ancorado no FAB (transform-origin do positioner)
const PAINEL_CLS =
  "relative flex h-[min(var(--painel-h),calc(100dvh-7rem))] w-[min(var(--painel-w),calc(100vw-2rem))] max-h-(--available-height) flex-col overflow-hidden rounded-2xl p-0 [--ov-scale:0.9] transition-[transform,opacity,width,height] duration-200 ease-[cubic-bezier(0.2,0,0,1)] data-[redimensionando]:transition-none";

// px — padrão = o painel de sempre; expandido = leitura confortável de
// gráfico e tabela; os limites seguram o mínimo legível e o máximo útil
const TAM_PADRAO = { w: 384, h: 640 };

// mascote da conversa — a bolha é dona do componente; o estado chega por
// render-prop porque a conversa é quem conhece a rodada (stream/erro).
// "escrevendo" (stream saindo) o rosto mostra como "falando": a boca
// tagarela enquanto ela despeja a resposta
const falando = (e: LizaEstado): LizaEstado =>
  e === "escrevendo" ? "falando" : e;
const AvatarLiza = (p: {
  tamanho: number;
  estado: LizaEstado;
  responsivo?: boolean;
  className?: string;
}) => (
  <LizaBlob
    tamanho={p.tamanho}
    estado={falando(p.estado)}
    responsivo={p.responsivo}
    className={p.className}
  />
);
const TAM_EXPANDIDO = { w: 640, h: 820 };
const TAM_MIN = { w: 352, h: 440 };
const TAM_MAX = { w: 960, h: 1000 };
const STORAGE_TAM = "assistente:tamanho";
const ehExpandido = (t: { w: number }) => t.w >= 560;
// ociosa demais com o painel fechado, a Liza cochila ("sonolento") —
// qualquer gesto acorda. Soninho é charme, mas o wait não pode virar
// queda de atenção: ~20s parada já bastam pra ela começar a pesar
const SONO_MS = 20_000;

const limitar = (t: { w: number; h: number }) => ({
  w: Math.round(Math.min(TAM_MAX.w, Math.max(TAM_MIN.w, t.w))),
  h: Math.round(Math.min(TAM_MAX.h, Math.max(TAM_MIN.h, t.h))),
});

/** Alças de redimensionar do painel ancorado embaixo à direita: ele cresce
 *  pra cima e pra esquerda, então as alças moram na borda esquerda, no topo
 *  e no canto superior esquerdo. O arrasto escreve as CSS vars direto no
 *  elemento (sem render por frame); soltar grava o tamanho e o estado. */
function AlcasRedimensionar({
  painelRef,
  tamanho,
  onSoltar,
}: {
  painelRef: React.RefObject<HTMLDivElement | null>;
  tamanho: { w: number; h: number };
  onSoltar: (t: { w: number; h: number }) => void;
}) {
  const arrasto = useRef<{
    x0: number;
    y0: number;
    w0: number;
    h0: number;
    eixo: "x" | "y" | "xy";
    atual: { w: number; h: number };
  } | null>(null);

  const iniciar = (
    eixo: "x" | "y" | "xy",
    e: ReactPointerEvent<HTMLDivElement>
  ) => {
    const el = painelRef.current;
    if (!el || e.button !== 0) return;
    e.preventDefault();
    const r = el.getBoundingClientRect();
    arrasto.current = {
      x0: e.clientX,
      y0: e.clientY,
      w0: r.width,
      h0: r.height,
      eixo,
      atual: { w: r.width, h: r.height },
    };
    el.dataset.redimensionando = "";
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const mover = (e: ReactPointerEvent<HTMLDivElement>) => {
    const a = arrasto.current;
    const el = painelRef.current;
    if (!a || !el) return;
    const t = limitar({
      w: a.eixo === "y" ? a.w0 : a.w0 + (a.x0 - e.clientX),
      h: a.eixo === "x" ? a.h0 : a.h0 + (a.y0 - e.clientY),
    });
    a.atual = t;
    el.style.setProperty("--painel-w", `${t.w}px`);
    el.style.setProperty("--painel-h", `${t.h}px`);
  };
  const soltar = () => {
    const a = arrasto.current;
    arrasto.current = null;
    const el = painelRef.current;
    if (!a || !el) return;
    delete el.dataset.redimensionando;
    onSoltar(a.atual);
  };
  // props explícitas nas alças (o lint de refs não enxerga o spread de
  // um factory e acusa leitura de ref no render — nos handlers o .current
  // só é lido no gesto) — duplo clique volta ao tamanho padrão, saída
  // rápida de um arrasto ruim
  const propsArrasto = {
    onPointerMove: mover,
    onPointerUp: soltar,
    onPointerCancel: soltar,
    onDoubleClick: () => onSoltar(TAM_PADRAO),
  };
  return (
    <>
      <div
        aria-hidden
        onPointerDown={(e) => iniciar("x", e)}
        {...propsArrasto}
        className="absolute inset-y-4 left-0 z-10 w-1.5 cursor-ew-resize"
      />
      <div
        aria-hidden
        onPointerDown={(e) => iniciar("y", e)}
        {...propsArrasto}
        className="absolute inset-x-4 top-0 z-10 h-1.5 cursor-ns-resize"
      />
      {/* canto: a única alça visível (affordance), as bordas são invisíveis */}
      <div
        aria-hidden
        onPointerDown={(e) => iniciar("xy", e)}
        {...propsArrasto}
        title={`Arraste pra redimensionar (${tamanho.w} × ${tamanho.h})`}
        className="group/alca absolute left-0 top-0 z-20 grid size-5 cursor-nwse-resize place-items-center"
      >
        <svg
          viewBox="0 0 10 10"
          className="size-2.5 text-muted-foreground/40 transition-colors group-hover/alca:text-muted-foreground"
        >
          <path
            d="M1 7 L7 1 M1 10 L10 1"
            stroke="currentColor"
            strokeWidth="1.2"
            strokeLinecap="round"
            fill="none"
            transform="translate(0 -0.5)"
          />
        </svg>
      </div>
    </>
  );
}

function subscribeDesktop(cb: () => void) {
  const mq = matchMedia("(min-width: 768px)");
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}

const FAZENDO: Partial<Record<LizaEstado, string>> = {
  ouvindo: "Lendo com você…",
  consultando: "Procurando…",
  escrevendo: "Escrevendo…",
  falando: "Escrevendo…",
  acolhendo: "Com você",
  erro: "Não consegui responder",
  sonolento: "Dormindo",
};

function Cabecalho({
  onFechar,
  onNovaConversa,
  onHistorico,
  onConfig,
  expandido,
  onExpandir,
  estado,
  jovem,
}: {
  onFechar: () => void;
  onNovaConversa?: () => void;
  onHistorico?: () => void;
  onConfig?: () => void;
  /** só desktop — o painel mobile já é a sheet quase cheia */
  expandido?: boolean;
  onExpandir?: () => void;
  /** a Liza mora no header: saúda na abertura e acompanha a rodada */
  estado: LizaEstado;
  /** voz do subtítulo: "operação" é vocabulário de equipe, não de jovem */
  jovem?: boolean;
}) {
  return (
    <div className="flex shrink-0 items-center gap-1 border-b border-border/70 py-2 pr-2 pl-4">
      <span className="grid size-9 shrink-0 place-items-center">
        <LizaBlob tamanho={38} estado={estado} />
      </span>
      <div className="ml-1.5 min-w-0 flex-1">
        <p className="text-[0.9375rem] leading-tight font-semibold">Liza</p>
        {/* a linha conta o que ela está fazendo; parada, diz do que entende */}
        <p className="truncate text-xs text-muted-foreground">
          {FAZENDO[estado] ?? (jovem ? "Sua mentoria" : "Pronta para ajudar")}
        </p>
      </div>
      {onHistorico && (
        <Button
          variant="ghost"
          size="icon"
          aria-label="Histórico de conversas"
          title="Histórico de conversas"
          onClick={onHistorico}
          className="shrink-0 text-muted-foreground"
        >
          <ClockCounterClockwise aria-hidden />
        </Button>
      )}
      {onNovaConversa && (
        <Button
          variant="ghost"
          size="icon"
          aria-label="Nova conversa"
          title="Nova conversa"
          onClick={onNovaConversa}
          className="shrink-0 text-muted-foreground"
        >
          <Plus aria-hidden />
        </Button>
      )}
      {onConfig && (
        <Button
          variant="ghost"
          size="icon"
          aria-label="Ajustes do assistente"
          title="Ajustes do assistente"
          onClick={onConfig}
          className="shrink-0 text-muted-foreground"
        >
          <Gear aria-hidden />
        </Button>
      )}
      {onExpandir && (
        <Button
          variant="ghost"
          size="icon"
          aria-label={expandido ? "Reduzir painel" : "Expandir painel"}
          aria-pressed={expandido}
          title={expandido ? "Reduzir painel" : "Expandir painel"}
          onClick={onExpandir}
          className="shrink-0 text-muted-foreground"
        >
          {expandido ? <ArrowsIn aria-hidden /> : <ArrowsOut aria-hidden />}
        </Button>
      )}
      <Button
        variant="ghost"
        size="icon"
        aria-label="Fechar assistente"
        onClick={onFechar}
        className="shrink-0 text-muted-foreground"
      >
        <X aria-hidden />
      </Button>
    </div>
  );
}

// memória dos balões de fala (lib/liza-falas.ts): aparelho no localStorage,
// "já falou nesta aba" no sessionStorage. Storage indisponível (modo
// privado) → a Liza se apresenta e pronto; nunca quebra o FAB
const FALAS_LS = "liza:falas";
const FALAS_SS = "liza:falou";
// a fala espera a página assentar antes de aparecer (não disputa a
// atenção com o carregamento nem com o onboarding que abre por cima)
const FALA_ATRASO_MS = 1800;
// a boca tagarela só enquanto o balão "sai" — depois ela fica atenta
const FALA_BOCA_MS = 1400;

type MemoriaAparelho = Omit<MemoriaFalas, "falouNaSessao">;

function lerMemoria(): MemoriaFalas {
  const vazia = { apresentacoes: 0, abriu: false, dicasDispensadas: 0 };
  try {
    const m = { ...vazia, ...JSON.parse(localStorage.getItem(FALAS_LS) ?? "{}") };
    return { ...m, falouNaSessao: sessionStorage.getItem(FALAS_SS) === "1" };
  } catch {
    return { ...vazia, falouNaSessao: false };
  }
}

function gravarMemoria(muda: (m: MemoriaAparelho) => MemoriaAparelho) {
  try {
    const { apresentacoes, abriu, dicasDispensadas } = lerMemoria();
    localStorage.setItem(
      FALAS_LS,
      JSON.stringify(muda({ apresentacoes, abriu, dicasDispensadas }))
    );
  } catch {}
}

export function AssistenteBolha({
  papeis,
  demo,
  configurado,
  nome,
}: {
  papeis: AppRole[];
  demo: boolean;
  configurado: boolean;
  nome?: string;
}) {
  // SSR/hidratação renderiza o braço desktop (server snapshot true) — o
  // painel só existe aberto, então a escolha errada nunca aparece na tela
  const desktop = useSyncExternalStore(
    subscribeDesktop,
    () => matchMedia("(min-width: 768px)").matches,
    () => true
  );
  const [aberto, setAberto] = useState(false);
  // o giro X↔rosto é da TROCA de estado, não da chegada — sem ele o mount
  // inicial animava a cara girando dentro do disco que o fab-chega ainda
  // trazia (dois movimentos, rosto varrendo pra fora da bolha)
  const [trocou, setTrocou] = useState(false);
  // voz do jovem: só mentorado troca "operação" por "mentoria" no header
  const soJovem = papeis.length > 0 && papeis.every((p) => p === "mentorado");
  // aberto "agora", fora do ciclo de render: o chip do balão abre e envia
  // no mesmo gesto, e a resposta (rápida na demo) pode fechar antes do
  // re-render — o callback leria o `aberto` velho e acenderia o aviso
  const abertoRef = useRef(false);
  const [pronto, setPronto] = useState(false);

  // mascote Liza: a conversa reporta a rodada (onEstado) e o fim de
  // resposta (onRespostaPronta) — com o painel fechado isso vira o pulo
  // de "pronto" + o ponto de aviso no FAB; hover/foco no FAB acende
  // "atento" e o cochilo vira "sonolento" depois de SONO_MS quieta
  const [estadoLiza, setEstadoLiza] = useState<LizaEstado>("parado");
  const [respostaPronta, setRespostaPronta] = useState(false);
  const [aviso, setAviso] = useState(false);
  const [atento, setAtento] = useState(false);
  const [sonolento, setSonolento] = useState(false);

  // balão de fala com o painel fechado (apresentação, dica da página,
  // "respondi") — `falandoBoca` é o instante em que o balão sai e a boca
  // mexe; `pausada` segura o relógio enquanto o ponteiro/foco está nele.
  // `cutucada`: no celular o balão não abre sozinho (505) — a mesma fala
  // vira o ponto de atenção no FAB dentro da bottom-nav. É a própria
  // FalaLiza guardada — precisa do tipo pra limpar no mesmo compasso do
  // balão (apresentação ~12s, dica ~9s)
  const pagina = usePathname();
  // o guia na tela (038) é a Liza falando: aqui ela fica quieta
  const guiaAberto = useGuiaAberto();
  const recolher = useRecolherAoDescer(!desktop);
  const [fala, setFala] = useState<FalaLiza | null>(null);
  const [falandoBoca, setFalandoBoca] = useState(false);
  const [pausada, setPausada] = useState(false);
  const [cutucada, setCutucada] = useState<FalaLiza | null>(null);

  // a Liza só dorme quieta: painel fechado, sem rodada, sem aviso e sem o
  // dedo/foco em cima. Mudou qualquer condição → acorda; a flag limpa na
  // própria render (padrão "estado derivado da anterior") sem setState
  // em effect
  const ociosa =
    !aberto && !atento && !respostaPronta && !fala && !cutucada && estadoLiza === "parado";
  const [eraOciosa, setEraOciosa] = useState(ociosa);
  if (eraOciosa !== ociosa) {
    setEraOciosa(ociosa);
    if (sonolento) setSonolento(false);
  }

  // a vigia do cochilo: intervalo barato por aba, só enquanto ociosa —
  // pointermove renova o relógio sem render (só flag local), acordar de
  // verdade custa um setState
  useEffect(() => {
    if (!ociosa) return;
    let ultimo = Date.now();
    let dormindo = false;
    const acordar = () => {
      ultimo = Date.now();
      if (dormindo) {
        dormindo = false;
        setSonolento(false);
      }
    };
    const id = setInterval(() => {
      if (dormindo || document.hidden) return;
      if (Date.now() - ultimo > SONO_MS) {
        dormindo = true;
        setSonolento(true);
      }
    }, 4000);
    window.addEventListener("pointermove", acordar, { passive: true });
    window.addEventListener("pointerdown", acordar, { passive: true });
    window.addEventListener("keydown", acordar);
    return () => {
      clearInterval(id);
      window.removeEventListener("pointermove", acordar);
      window.removeEventListener("pointerdown", acordar);
      window.removeEventListener("keydown", acordar);
    };
  }, [ociosa]);

  // tamanho do painel desktop — preferência do aparelho (localStorage)
  const [tamanho, setTamanho] = useState(TAM_PADRAO);
  const painelRef = useRef<HTMLDivElement | null>(null);
  const gravarTamanho = useCallback((t: { w: number; h: number }) => {
    // o arrasto já escreveu as mesmas vars inline que o estado vai
    // renderizar — o React não precisa reescrever e nada pisca
    const v = limitar(t);
    setTamanho(v);
    try {
      localStorage.setItem(STORAGE_TAM, JSON.stringify(v));
    } catch {}
  }, []);
  const alternarExpandido = () =>
    gravarTamanho(ehExpandido(tamanho) ? TAM_PADRAO : TAM_EXPANDIDO);

  // restaura a sessão após hidratar — fora do render pra não divergir do
  // SSR; o rAF tira o setState do corpo do effect (regra react-hooks)
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      try {
        if (sessionStorage.getItem("assistente:aberto") === "1") {
          abertoRef.current = true;
          setAberto(true);
        }
        const t = JSON.parse(localStorage.getItem(STORAGE_TAM) ?? "null");
        if (t && typeof t.w === "number" && typeof t.h === "number")
          setTamanho(limitar(t));
      } catch {
        // storage indisponível (modo privado): painel simplesmente abre fechado
      }
      setPronto(true);
    });
    return () => cancelAnimationFrame(id);
  }, []);

  // offset do teclado iOS — declarado antes de mudar (que o zera ao fechar)
  const [kb, setKb] = useState(0);
  const mudar = useCallback((v: boolean) => {
    const estavaAberto = abertoRef.current;
    abertoRef.current = v;
    setAberto(v);
    setTrocou(true);
    // abrir consome os avisos — a resposta já está visível no painel
    if (v) {
      setRespostaPronta(false);
      setAviso(false);
      setCutucada(null);
      // abriu uma vez: ela já se apresentou de verdade
      setFala(null);
      gravarMemoria((m) => ({ ...m, abriu: true }));
      // telemetria (417): abrir a Liza é o gesto "dialog" na superfície
      // "ia" — fire-and-forget, só empilha na fila do beacon. Só na
      // transição fechado→aberto: um pedido com o painel já aberto não
      // conta abertura de novo
      if (!estavaAberto) trackProduto("dialog", undefined, "ia");
    }
    // fecha com offset zerado — sem isso uma reabertura herda o último kb
    // por um frame (flash de bottom: N antes da primeira medição)
    if (!v) setKb(0);
    try {
      sessionStorage.setItem("assistente:aberto", v ? "1" : "0");
    } catch {}
  }, []);

  // o pulo de "pronto" é um evento — volta sozinho pro estado da rodada
  useEffect(() => {
    if (!respostaPronta) return;
    const t = setTimeout(() => setRespostaPronta(false), 2400);
    return () => clearTimeout(t);
  }, [respostaPronta]);

  // decide a fala da página depois que ela assenta. Uma por aba: a
  // apresentação (até abrir a Liza uma vez) ou uma dica de página; troca
  // de rota re-avalia enquanto a aba ainda não falou. Provider desligado
  // = sem balão: dica que convida a "perguntar" enquanto ela dorme é
  // propaganda enganosa (a demo responde — lá a fala fica)
  useEffect(() => {
    if (!pronto || aberto || guiaAberto || (!configurado && !demo)) return;
    const t = setTimeout(() => {
      const memoria = lerMemoria();
      const nova = proximaFala({
        memoria,
        pagina,
        papeis,
        nome,
        perguntaPadrao: sugestoes(papeis, pagina)[0],
      });
      if (!nova) return;
      try {
        sessionStorage.setItem(FALAS_SS, "1");
      } catch {}
      if (nova.tipo === "apresentacao")
        gravarMemoria((m) => ({ ...m, apresentacoes: m.apresentacoes + 1 }));
      // no celular o balão aberto sozinho cobria CTA/aba/aviso (505) — a
      // fala vira o ponto de atenção no FAB; a memória conta igual, a
      // cadência ("uma por aba", apresentação até abrir) se mantém
      if (!desktop) {
        setCutucada(nova);
        setFalandoBoca(true);
        return;
      }
      setFala((atual) => atual ?? nova);
      setFalandoBoca(true);
    }, FALA_ATRASO_MS);
    return () => clearTimeout(t);
  }, [pronto, aberto, guiaAberto, pagina, papeis, nome, desktop, configurado, demo]);

  // a boca mexe só na saída do balão (liga junto com a fala, em
  // mostrarFala; aqui só o relógio que desliga)
  useEffect(() => {
    if (!falandoBoca) return;
    const t = setTimeout(() => setFalandoBoca(false), FALA_BOCA_MS);
    return () => clearTimeout(t);
  }, [falandoBoca]);

  // some sozinho (menos o "Respondi"); ponteiro/foco em cima segura
  useEffect(() => {
    const ms = fala ? DURACAO_FALA[fala.tipo] : null;
    if (!ms || pausada) return;
    const t = setTimeout(() => setFala(null), ms);
    return () => clearTimeout(t);
  }, [fala, pausada]);

  // a cutucada some no mesmo compasso do balão que substitui (505) —
  // sem relógio, a apresentação virava notificação permanente na bottom-nav
  useEffect(() => {
    const ms = cutucada ? DURACAO_FALA[cutucada.tipo] : null;
    if (!ms) return;
    const t = setTimeout(() => setCutucada(null), ms);
    return () => clearTimeout(t);
  }, [cutucada]);

  const dispensarFala = () => {
    if (fala?.tipo === "apresentacao")
      gravarMemoria((m) => ({ ...m, apresentacoes: APRESENTACOES_MAX }));
    if (fala?.tipo === "dica")
      gravarMemoria((m) => ({ ...m, dicasDispensadas: m.dicasDispensadas + 1 }));
    setFala(null);
    setPausada(false);
  };

  // voltar do sistema (gesto/botão Android) fecha a sheet: empurra um
  // state na abertura e escuta popstate. Fechando por X/backdrop/arrasto,
  // o cleanup desfaz o state empurrado (history.back sem listener é
  // silencioso). Só no mobile — desktop fecha por Esc/outside do Popover.
  // fechamento por link interno NÃO pode desfazer o state: o router.push
  // do Next ainda não commitou quando o cleanup roda — um history.back()
  // aqui estouraria a entrada recém-navegada e o link "só fecharia" a
  // sheet (bug mobile). O marker fica pra trás na pilha e o voltar do
  // browser segue funcionando — a página dele é a mesma do sheet fechado.
  const navInternaRef = useRef(false);
  useEffect(() => {
    if (desktop || !aberto) return;
    navInternaRef.current = false;
    history.pushState({ assistenteSheet: true }, "");
    const aoVoltar = () => mudar(false);
    window.addEventListener("popstate", aoVoltar);
    return () => {
      window.removeEventListener("popstate", aoVoltar);
      if (history.state?.assistenteSheet && !navInternaRef.current)
        history.back();
    };
  }, [desktop, aberto, mudar]);

  // "Nova conversa" e "Histórico" moram na conversa (dona do estado) — as
  // ações são registradas aqui pros botões do header alcançarem
  const novaConversaRef = useRef<(() => void) | null>(null);
  const historicoRef = useRef<(() => void) | null>(null);
  const enviarRef = useRef<((pergunta: string) => void) | null>(null);
  const rafPedido = useRef<number | null>(null);
  const conversa = (
    <AssistenteConversa
      papeis={papeis}
      demo={demo}
      configurado={configurado}
      // autoFocus só no desktop — no mobile focar na abertura abre o
      // teclado durante a animação da sheet (flicker + metade da tela
      // tomada); lá o foco vem do toque do usuário e o gate de viewport
      // do focarComposer segura o teclado. Com keepMounted o mount é no
      // load, então a conversa reage quando `aberto` liga — `aberto` real
      // nos dois braços: no mobile a mascote também ganha o sorriso de
      // boas-vindas do estado "aberto"
      autoFocus={desktop}
      aberto={aberto}
      nome={nome}
      registrarNova={(fn) => {
        novaConversaRef.current = fn;
      }}
      registrarHistorico={(fn) => {
        historicoRef.current = fn;
      }}
      registrarEnviar={(fn) => {
        enviarRef.current = fn;
      }}
      onNavegarInterno={() => {
        navInternaRef.current = true;
        mudar(false);
      }}
      onEstado={setEstadoLiza}
      onRespostaPronta={() => {
        // só avisa no FAB quando o painel está fora de vista — aberto,
        // a resposta já se anuncia sozinha (e a mascote da mensagem
        // comemora lá dentro)
        if (!abertoRef.current) {
          setRespostaPronta(true);
          setAviso(true);
          // o balão "Respondi" toma o lugar de qualquer outra fala (é o
          // único que espera a abertura)
          setFala(FALA_PRONTO);
          setFalandoBoca(true);
        }
      }}
      Avatar={AvatarLiza}
    />
  );
  const novaConversa = () => novaConversaRef.current?.();
  // chip do balão: abre e pergunta (a conversa fica montada fechada —
  // keepMounted — então o envio já tem pra onde ir)
  const perguntarDoBalao = (pergunta: string) => {
    mudar(true);
    enviarRef.current?.(pergunta);
  };
  // "Pedir pra Liza" fora do painel (REALIZA-388 — CTA dos templates de
  // mensagem): a página dispara o CustomEvent e aqui vira abrir+enviar,
  // mesmo caminho do chip do balão. Stream em andamento enfileira a
  // pergunta na conversa — dispara sozinha quando a rodada fecha
  useEffect(() => {
    const ouvir = (e: Event) => {
      const pergunta = (e as CustomEvent<{ pergunta?: unknown }>).detail
        ?.pergunta;
      if (typeof pergunta !== "string" || !pergunta.trim()) return;
      // o clique que disparou o CustomEvent continua borbulhando pro
      // document — abrir no mesmo tick faz o outside-press do popover ler
      // essa abertura como "clique fora" e fechar o painel na hora
      rafPedido.current = requestAnimationFrame(() => {
        mudar(true);
        enviarRef.current?.(pergunta);
      });
    };
    window.addEventListener(LIZA_PEDIDO_EVENTO, ouvir);
    return () => {
      window.removeEventListener(LIZA_PEDIDO_EVENTO, ouvir);
      if (rafPedido.current != null) cancelAnimationFrame(rafPedido.current);
    };
  }, [mudar]);
  const alternarHistorico = () => historicoRef.current?.();

  // aba de ajustes (REALIZA-328): view-stack aqui na bolha — a conversa
  // continua montada por baixo (estado do chat e do stream preservados:
  // um swap de elemento desmontava e órfanava a resposta — REALIZA-332),
  // o painel de config cobre. contents deixa a bolha filha direta do flex;
  // hidden esconde sem desmontar. Só coordenação — na demo a aba abre com
  // dados de exemplo e nada grava (REALIZA-382)
  const [viewConfig, setViewConfig] = useState(false);
  const onConfig = papeis.includes("coordenacao")
    ? () => setViewConfig(true)
    : undefined;
  const corpo = (
    <>
      <div className={viewConfig ? "hidden" : "contents"}>{conversa}</div>
      {viewConfig && (
        <AssistenteConfig demo={demo} onVoltar={() => setViewConfig(false)} />
      )}
    </>
  );

  // refs da sheet mobile: a física de arrasto e alça agora moram no
  // SheetContent compartilhado (src/lib/sheet-drag.ts); aqui mantemos
  // popupRef (foco do composer) e arrastandoRef (congela updates do teclado).
  const popupRef = useRef<HTMLDivElement | null>(null);
  const arrastandoRef = useRef(false);

  // teclado do celular (iOS Safari): a viewport visual encolhe mas a layout
  // não — visualViewport mede a diferença e a sheet sobe junto. Android já
  // cobre via interactive-widget=resizes-content no meta (kb≈0 lá).
  useEffect(() => {
    if (desktop || !aberto) return;
    const vv = window.visualViewport;
    if (!vv) return;
    let raf = 0;
    const medir = () => {
      // o iOS reporta valores intermediários durante a animação do
      // teclado — coalescer pra um setState por frame evita rajada de
      // re-layout na sheet
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        // arrasto em curso: o bottom mudaria a base enquanto o translate
        // segue o dedo — dois escritores de posição = flicker
        if (arrastandoRef.current) return;
        const diff = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
        // teclado de verdade só quando o composer está focado e a diferença
        // passa de 100px — movimentos de URL bar / scroll-lock (~60px) são
        // ruído que pulava a sheet no fim da animação
        const focoDentro = !!popupRef.current?.contains(document.activeElement);
        setKb(diff > 100 && focoDentro ? Math.round(diff) : 0);
      });
    };
    medir();
    vv.addEventListener("resize", medir);
    vv.addEventListener("scroll", medir);
    return () => {
      cancelAnimationFrame(raf);
      vv.removeEventListener("resize", medir);
      vv.removeEventListener("scroll", medir);
    };
  }, [desktop, aberto]);

  // o FAB é a Liza em si. Com o painel aberto ela atende — alerta e de
  // olho no cursor (e a rodada sobe pro rosto do FAB também:
  // consultando/escrevendo/erro); fechada, o pulo de "pronto" com o
  // ponto de aviso, o hover/foco de "atento" e o cochilo do "sonolento"
  // se revezam. Aberto, o FAB troca a mascote por um X de fechar
  const estadoFab: LizaEstado = aberto
    ? estadoLiza === "parado"
      ? "atento"
      : estadoLiza
    : respostaPronta
      ? "pronto"
      : (fala || cutucada) && falandoBoca
        ? "falando"
        : atento
        ? "atento"
        : sonolento
          ? "sonolento"
          : estadoLiza;
  // painel aberto: a Liza do FAB vira um X — fecha a bolha no mesmo lugar
  // onde ela abriu e evita três mascotes simultâneas na tela (o X do
  // cabeçalho continua pra quem já está com a mão dentro do painel). O
  // press amassa só o conteúdo — a bolha de fundo segue o scale-95 do FAB
  const icons = (
    <span className="pointer-events-none grid place-items-center transition-transform duration-150 group-active/fab:scale-x-110 group-active/fab:scale-y-[.8] [transform-origin:50%_100%]">
      {aberto ? (
        <X
          size={24}
          weight="bold"
          className={trocou ? "animate-in zoom-in-50 spin-in-45 duration-200" : undefined}
        />
      ) : (
        // a mascote mede o próprio slot (REALIZA-447 — o container manda,
        // não o matchMedia de viewport): no mobile o slot enche o botão
        // (a bolha é da mesma lima do FAB — só a cara cresce); no desktop
        // fica o respiro de 44 dentro de 56. `tamanho` é só o fallback do
        // primeiro frame
        <LizaBlob
          responsivo
          tamanho={48}
          estado={falando(estadoFab)}
          className={cn(
            "size-11",
            trocou && "animate-in zoom-in-50 spin-in-[-45deg] duration-200"
          )}
        />
      )}
    </span>
  );

  // a Liza do header saúda na abertura (o momento "aberto" do mascote) e
  // depois acompanha a rodada — a mesma persona do FAB, agora no painel
  const recemAberto = useMomento(aberto ? "aberto" : "parado");
  const estadoCab: LizaEstado = recemAberto ? "aberto" : estadoLiza;

  // ponto de resposta pronta no canto do FAB: halo ping-once na chegada,
  // depois o sólido espera a abertura (amarelo da marca = próximo passo).
  // No celular o mesmo dot carrega a `cutucada` — a apresentação/dica que
  // o balão cobriria a página vira o ponto dentro da bottom-nav (505)
  const pontoAviso = !guiaAberto && (aviso || cutucada) && (
    <span
      aria-hidden
      className="pointer-events-none absolute -right-0.5 -top-0.5"
    >
      <span className="absolute inset-0 block size-3 animate-[ping-once_0.6s_ease-out_120ms_both] rounded-full bg-[var(--destaque)]" />
      <span className="block size-3 animate-in zoom-in-50 rounded-full bg-[var(--destaque)] shadow-[0_0_0_2px_var(--background)] duration-150" />
    </span>
  );
  // balão de fala e rótulo do hover moram no container fixo do FAB — só
  // no desktop: no celular não existe canto que o torne seguro, ele
  // sempre paira sobre conteúdo. A apresentação/dica viram `cutucada`
  // acima e o "Respondi" vira `aviso` + o status sr-only abaixo (505)
  const balao = !aberto && !guiaAberto && fala && desktop ? (
    <LizaFala
      key={fala.tipo}
      fala={fala}
      onPergunta={perguntarDoBalao}
      onAbrir={() => mudar(true)}
      onDispensar={dispensarFala}
      onPausar={setPausada}
    />
  ) : null;

  // o "Respondi" do balão tem role=status e chega falado no desktop — no
  // celular ele não tem balão, então a mesma fala sai por uma região
  // status estável ao lado do FAB (a região sempre existe; só o texto muda)
  const falaStatus = (
    <span role="status" className="sr-only">
      {!desktop && !aberto && fala?.tipo === "pronto" ? fala.texto : ""}
    </span>
  );
  const rotuloHover =
    desktop && atento && !aberto && !fala && !guiaAberto ? <LizaRotulo /> : null;
  const rotuloFab = aberto
    ? "Fechar assistente"
    : aviso
      ? "Abrir assistente, a Liza respondeu"
      : "Abrir assistente";

  // resposta esperando ou foco no botão: ela fica, é a pessoa que decide
  const recolhido = recolher && !aberto && !aviso && !atento && !guiaAberto;

  if (desktop) {
    return (
      <Popover open={aberto} onOpenChange={mudar}>
        {/* entrada única, do mount: pulinho com overshoot (fab-chega) —
            uma animação só, sem placeholder nem gate de estado */}
        <div className={`${FAB_POS} animate-fab-chega`}>
          <PopoverTrigger
            aria-label={rotuloFab}
            aria-expanded={aberto}
            aria-controls="painel-assistente"
            data-telemetry-alvo="abrir-liza"
            onPointerEnter={() => setAtento(true)}
            onPointerLeave={() => setAtento(false)}
            // só foco-via-teclado merece a atenção do hover — o focus-restore
            // do dialog ao fechar (programático) não marca :focus-visible;
            // sem o gate ela ficava "atenta" (olhos maiores) após cada fechar
            onFocus={(e) => {
              if (e.currentTarget.matches(":focus-visible")) setAtento(true);
            }}
            onBlur={() => setAtento(false)}
            className={FAB_CLS}
          >
            {icons}
          </PopoverTrigger>
          {pontoAviso}
          {balao}
          {falaStatus}
          {rotuloHover}
        </div>
        <PopoverContent
          id="painel-assistente"
          side="top"
          align="end"
          sideOffset={12}
          // keepMounted: fechar esconde mas não desmonta — o stream segue
          // rodando e a resposta não se perde (REALIZA-332). O Base UI
          // aplica inert no fechado (sem foco/interação/árvore a11y)
          keepMounted
          ref={painelRef}
          className={PAINEL_CLS}
          style={
            {
              "--painel-w": `${tamanho.w}px`,
              "--painel-h": `${tamanho.h}px`,
            } as React.CSSProperties
          }
        >
          <AlcasRedimensionar
            painelRef={painelRef}
            tamanho={tamanho}
            onSoltar={gravarTamanho}
          />
          <Cabecalho
            onFechar={() => mudar(false)}
            jovem={soJovem}
            onNovaConversa={novaConversa}
            onHistorico={alternarHistorico}
            onConfig={onConfig}
            expandido={ehExpandido(tamanho)}
            onExpandir={alternarExpandido}
            estado={falando(estadoCab)}
          />
          <PopoverTitle className="sr-only">Assistente</PopoverTitle>
          {corpo}
        </PopoverContent>
      </Popover>
    );
  }

  return (
    <>
      {/* o deslize mora num invólucro: o pulinho da chegada já usa o transform
          do elemento de dentro */}
      <div
        className={cn(
          FAB_POS,
          "transition-[translate,opacity] duration-200 ease-snappy",
          recolhido && "pointer-events-none translate-y-6 opacity-0"
        )}
      >
      <div className="relative animate-fab-chega">
        <Button
          aria-label={rotuloFab}
          aria-expanded={aberto}
          aria-controls="painel-assistente"
          data-telemetry-alvo="abrir-liza"
          onPointerEnter={() => setAtento(true)}
          onPointerLeave={() => setAtento(false)}
          // idem braço desktop — :focus-visible só, senão o focus-restore
          // da sheet a deixava atenta (olhos maiores) ao fechar
          onFocus={(e) => {
            if (e.currentTarget.matches(":focus-visible")) setAtento(true);
          }}
          onBlur={() => setAtento(false)}
          onClick={() => mudar(true)}
          className={FAB_CLS}
        >
          {icons}
        </Button>
        {pontoAviso}
        {balao}
        {falaStatus}
      </div>
      </div>
      <Sheet open={aberto} onOpenChange={mudar} voltarFecha={false}>
        <SheetContent
          ref={popupRef}
          id="painel-assistente"
          side="bottom"
          showCloseButton={false}
          onArrastoMudar={(v) => {
            arrastandoRef.current = v;
          }}
          // idem PopoverContent acima — fechar não órfana o stream
          keepMounted
          style={
            {
              // teclado iOS: a sheet sobe inteira acima dele e encolhe pra
              // não estourar o topo — bottom (offset) não briga com o
              // transform do arrasto
              bottom: kb || undefined,
              maxHeight: kb ? `calc(100svh - ${kb}px)` : undefined,
              // a sheet é full-width: --painel-w faz a mascote do empty
              // state medir o container real (mesma régua do popover)
              "--painel-w": "100vw",
            } as React.CSSProperties
          }
          // svh (não dvh): altura estável — dvh re-resolve quando a URL bar
          // do iOS se move com o scroll-lock do dialog, e a sheet pulava
          // no fim da animação de abrir/fechar
          className="h-[min(88svh,760px)] gap-0 overflow-hidden bg-popover text-popover-foreground duration-300"
        >
          <SheetTitle className="sr-only">Assistente</SheetTitle>
          <Cabecalho
            onFechar={() => mudar(false)}
            jovem={soJovem}
            onNovaConversa={novaConversa}
            onHistorico={alternarHistorico}
            onConfig={onConfig}
            estado={falando(estadoCab)}
          />
          {corpo}
        </SheetContent>
      </Sheet>
    </>
  );
}
