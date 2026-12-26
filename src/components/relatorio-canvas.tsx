"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { Minus, Plus, Question, WhatsappLogo } from "@phosphor-icons/react";
import { toast } from "@/lib/toast";
import { waChatLink } from "@/lib/ciclo";
import {
  textoCelula,
  type AlvoRelatorio,
  type CampoCadastro,
  type ColunaRelatorio,
  type LinhaRelatorio,
} from "@/lib/relatorio";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

const LARGURA_MIN = 56;
const LARGURA_INICIAL = 168;
const ZOOM_MIN = 0.5;
const ZOOM_MAX = 2.5;

type Ordem = { col: string; dir: 1 | -1 } | null;

/** Célula em edição — `key` identifica o editor entre re-renders (o estado
 *  é recriado a cada keystroke) e `linhaKey` é a identidade estável da linha:
 *  montarLinhas devolve objetos novos a cada save que aterrissa, então
 *  referência não serve — a chave mantém o editor grudado na row certa mesmo
 *  reordenando ou salvando outra célula com a edição aberta. */
type Edicao = {
  key: string;
  linhaKey: string;
  col: string;
  alvos: AlvoRelatorio[];
  valores: string[];
  salvando: boolean;
};

/** Identidade estável da linha pra edição: os ids das pessoas que ela
 *  escreve (`tabela:id`, únicos por linha nos dois relatórios). Linhas sem
 *  `__alvos` (resumo público) nunca entram em edição — a chave vazia não
 *  é consultada. */
function chaveLinha(l: LinhaRelatorio): string {
  const ids = new Set<string>();
  for (const lista of Object.values(l.__alvos ?? {})) {
    for (const a of lista) ids.add(`${a.tabela}:${a.id}`);
  }
  return [...ids].sort().join("|");
}

/** Tom do chip de status da dupla — mesma gramática dos badges de /pessoas:
 *  ok/warn/danger com texto na versão -text (AA); pausada é neutra,
 *  encerrada é muted com borda vermelha suave (fim de ciclo, não alarme). */
const CHIP_STATUS: Record<string, string> = {
  ativa: "border-[var(--ok)]/60 text-[var(--ok-text)]",
  pausada: "text-muted-foreground",
  concluida: "border-[var(--ok)]/40 text-muted-foreground",
  encerrada: "border-[var(--danger)]/40 text-muted-foreground",
  sem_dupla: "border-[var(--warn)]/60 text-[var(--warn-text)]",
};

const CAMPO_PLACEHOLDER: Record<CampoCadastro, string> = {
  nome: "Nome",
  email: "E-mail",
  whatsapp: "WhatsApp",
  cidade: "Cidade",
  uf: "UF",
};

/** Grade livre estilo planilha: colunas redimensionáveis arrastando a borda
 *  do header, ordenação por clique, gutter de nº de linha (sticky à esquerda),
 *  seleção de intervalo e cópia TSV (cola direto no Excel/Sheets). O scroll é
 *  interno (header fixo) e devolve o gesto pra página no limite — sem
 *  overscroll-contain, que engolia a roda do mouse. Sem moldura de card —
 *  o canvas é a página.
 *
 *  Com `editavel` (só /relatorios, que é coord-only) as células de cadastro
 *  ficam tingidas e abrem edição inline por clique ou Enter — os alvos de
 *  escrita chegam prontos em `__alvos` (montarLinhas paraApp), então a
 *  página pública nunca tem o que editar mesmo se a prop vazar.
 *
 *  Colunas entram e saem animadas: o pai marca `colunasEntrando` no clique
 *  que liga a coluna (a célula monta já com fade+slide e a marca cai depois
 *  da animação) e `colunasSaindo` no que desliga (o id segue no array
 *  ~170ms pro fade-out rodar antes de desmontar). */
export function RelatorioCanvas({
  colunas,
  linhas,
  storageKey,
  editavel = false,
  colunasEntrando,
  colunasSaindo,
  onSalvarCampo,
}: {
  colunas: ColunaRelatorio[];
  linhas: LinhaRelatorio[];
  /** persiste larguras por relatório (ex.: "t2-pessoas") */
  storageKey?: string;
  /** modo edição inline — exige `__alvos` nas linhas + `onSalvarCampo` */
  editavel?: boolean;
  /** ids recém-ligados — entram animados (a marca cai após o fade+slide) */
  colunasEntrando?: ReadonlySet<string>;
  /** ids que estão saindo (o pai remove do array quando o fade termina) */
  colunasSaindo?: ReadonlySet<string>;
  /** devolve mensagem de erro pra exibir em toast, ou null no sucesso */
  onSalvarCampo?: (alvo: AlvoRelatorio, novoValor: string) => Promise<string | null>;
}) {
  // larguras persistem por relatório — init lazy do localStorage; quem usa
  // deve passar key={storageKey} pra remontar quando o recorte mudar
  const [larguras, setLarguras] = useState<Record<string, number>>(() => {
    if (typeof window === "undefined" || !storageKey) return {};
    try {
      return JSON.parse(localStorage.getItem(`relatorio-w:${storageKey}`) ?? "{}");
    } catch {
      return {};
    }
  });
  const [ordem, setOrdem] = useState<Ordem>(null);
  const [selAncora, setSelAncora] = useState<number | null>(null);
  const [selFim, setSelFim] = useState<number | null>(null);
  const [edicao, setEdicao] = useState<Edicao | null>(null);
  // sequencial que dá identidade única a cada abertura de editor — o confirm
  // assíncrono só fecha o editor se ele ainda for o mesmo (key casa)
  const seqEdicao = useRef(0);
  // células recém-gravadas piscam verde (animate-flash-ok) — chave efêmera
  // `${id do alvo}|${col}`: o id é da pessoa, então acha a célula certa
  // depois do rebuild das linhas (o pai devolve objetos novos). O
  // animationend do td remove as chaves dela — efêmera por definição.
  const [flash, setFlash] = useState<Set<string> | null>(null);
  const drag = useRef<{ col: string; x0: number; w0: number; wAtual?: number } | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);

  // ---------- zoom da grade ----------
  // `zoom` (CSS) relayouta a tabela de verdade — o scroller nativo cuida do
  // pan, sticky/resize/seleção seguem íntegros e as medidas de scroll já
  // vêm no espaço ampliado (scrollLeft conta px de tela). zoomRef espelha o
  // estado síncrono: os gestos leem/escrevem fora do ciclo de render.
  const [zoom, setZoom] = useState(1);
  const zoomRef = useRef(1);
  // `zoom` padronizado: Chrome 128+/Safari/FF126+. Sem suporte o style é
  // ignorado — esconde a pill e trava o gesto (senão a âncora moveria o
  // scroll sem efeito visual). useSyncExternalStore com snapshot do server
  // = false: sem hydration mismatch e sem setState-em-effect (lint)
  const zoomOk = useSyncExternalStore(
    () => () => {},
    () => CSS.supports("zoom", "1"),
    () => false
  );
  // âncora do zoom pendente: ponto do conteúdo que deve ficar parado sob
  // `ax/ay` (px dentro do scroller). Aplicado no layout-effect pós-render,
  // quando o novo tamanho já mede.
  const ancoraZoom = useRef<{ cx: number; cy: number; ax: number; ay: number } | null>(null);

  // zDom: escala do conteúdo renderizado AGORA (zoomRef pode estar à
  // frente com zoom pendente). A âncora é guardada em unidades de
  // conteúdo absolutas ((scroll+offset)/zDom) — zooms enfileirados num
  // mesmo frame compõem certo em vez de derivar.
  const zDom = useRef(1);

  const aplicarZoom = useCallback((novo: number, pto?: { x: number; y: number }) => {
    const el = wrapRef.current;
    const z = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, novo));
    if (!el || !zoomOk || z === zoomRef.current) return;
    const r = el.getBoundingClientRect();
    const ax = pto ? pto.x - r.left : r.width / 2;
    const ay = pto ? pto.y - r.top : r.height / 2;
    // ponto do conteúdo sob a âncora em unidades de layout — o scroll'
    // multiplica pela escala nova e devolve o conteúdo sob o dedo/cursor
    ancoraZoom.current = {
      cx: (el.scrollLeft + ax) / zDom.current,
      cy: (el.scrollTop + ay) / zDom.current,
      ax,
      ay,
    };
    zoomRef.current = z;
    setZoom(z);
  }, [zoomOk]);

  useLayoutEffect(() => {
    const el = wrapRef.current;
    const a = ancoraZoom.current;
    ancoraZoom.current = null;
    zDom.current = zoom;
    if (!el || !a) return;
    el.scrollLeft = a.cx * zoom - a.ax;
    el.scrollTop = a.cy * zoom - a.ay;
  }, [zoom]);

  // Pinça (toque): dois pointers no scroller — distância relativa × zoom do
  // início do gesto, ancorado no ponto médio. `touch-pan` no scroller já
  // bloqueia o pinch-zoom da página; o preventDefault no touchmove de 2+
  // dedos segura o pan nativo de dois dedos, que brigaria com a âncora.
  const toques = useRef(new Map<number, { x: number; y: number }>());
  const pinca = useRef<{ d0: number; z0: number } | null>(null);

  const onCanvasPointerDown = (e: React.PointerEvent) => {
    // resize de coluna ativo por toque: um 2º dedo não pode virar pinça —
    // o drag mede em px de tela e derivaria com a escala mudando
    if (e.pointerType !== "touch" || drag.current) return;
    toques.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (toques.current.size === 2) {
      const [a, b] = [...toques.current.values()];
      pinca.current = { d0: Math.hypot(a.x - b.x, a.y - b.y), z0: zoomRef.current };
    }
  };
  const onCanvasPointerMove = (e: React.PointerEvent) => {
    const p = toques.current.get(e.pointerId);
    if (!p) return;
    toques.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (toques.current.size < 2) return;
    const [a, b] = [...toques.current.values()];
    const pin = pinca.current;
    // 3→2 dedos (ou cancelamento nativo): semeia a pinça aqui — sem isso
    // o gesto morria até levantar tudo
    if (!pin) {
      pinca.current = { d0: Math.hypot(a.x - b.x, a.y - b.y), z0: zoomRef.current };
      return;
    }
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    // dedos no mesmo ponto: d/d0 = Inf ou NaN saltava zoom/scroll
    if (pin.d0 < 8 || d < 8) return;
    aplicarZoom((pin.z0 * d) / pin.d0, {
      x: (a.x + b.x) / 2,
      y: (a.y + b.y) / 2,
    });
  };
  const onCanvasPointerEnd = (e: React.PointerEvent) => {
    toques.current.delete(e.pointerId);
    if (toques.current.size < 2) pinca.current = null;
  };

  // Ctrl/Cmd+roda = zoom no cursor (convenção de canvas/Figma); touchmove
  // de 2+ dedos bloqueado pro pan nativo não disputar a âncora da pinça.
  // Os dois precisam de listener não-passivo — React registra wheel/touch
  // como passive e o preventDefault morreria.
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      // deltaMode: Firefox manda LINHAS (≈3/notch), páginas (≈1) também
      // existe — normaliza pra px antes da curva exponencial
      const dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 120 : 1);
      if (!dy) return; // roda horizontal: não engole o evento à toa
      e.preventDefault();
      aplicarZoom(zoomRef.current * Math.exp(-dy * 0.0022), {
        x: e.clientX,
        y: e.clientY,
      });
    };
    // segura o pan nativo de 2 dedos só durante a pinça da grade —
    // `touches` conta o documento inteiro e mataria pan legítimo de
    // 1 dedo aqui + outro dedo parado noutro canto da página
    const touch = (e: TouchEvent) => {
      if (toques.current.size >= 2) e.preventDefault();
    };
    el.addEventListener("wheel", wheel, { passive: false });
    el.addEventListener("touchmove", touch, { passive: false });
    return () => {
      el.removeEventListener("wheel", wheel);
      el.removeEventListener("touchmove", touch);
    };
  }, [aplicarZoom]);

  const ordenadas = useMemo(() => {
    if (!ordem) return linhas;
    return [...linhas].sort(
      (a, b) =>
        textoCelula(a, ordem.col).localeCompare(textoCelula(b, ordem.col), "pt-BR") * ordem.dir
    );
  }, [linhas, ordem]);

  // o editor morre junto com a célula: modo edição desligado, coluna oculta
  // ou a linha fora do recorte. O match é por linhaKey, não por referência —
  // o save de outra célula reconstrói `linhas` sem derrubar este editor.
  const linhaEditada = edicao
    ? ordenadas.find((l) => chaveLinha(l) === edicao.linhaKey)
    : undefined;
  if (
    edicao &&
    (!linhaEditada || !editavel || !colunas.some((c) => c.id === edicao.col))
  ) {
    setEdicao(null);
  }

  const selecionadas = useMemo(() => {
    if (selAncora === null || selFim === null) return null;
    const [a, b] = [Math.min(selAncora, selFim), Math.max(selAncora, selFim)];
    return new Set(ordenadas.slice(a, b + 1).map((_, i) => a + i));
  }, [selAncora, selFim, ordenadas]);

  const paraTsv = useCallback(
    (rows: LinhaRelatorio[]) =>
      [colunas.map((c) => c.label).join("\t"),
        ...rows.map((l) => colunas.map((c) => textoCelula(l, c.id)).join("\t"))].join("\n"),
    [colunas]
  );

  const copiar = useCallback(async () => {
    const rows =
      selecionadas === null
        ? ordenadas
        : ordenadas.filter((_, i) => selecionadas.has(i));
    try {
      await navigator.clipboard.writeText(paraTsv(rows));
    } catch {}
  }, [ordenadas, selecionadas, paraTsv]);

  // Ctrl+C com seleção de LINHAS ativa copia como TSV (mesmo gesto do
  // Excel) — mas só quando não há seleção de texto nativa no canvas: se a
  // pessoa arrastou o mouse sobre o texto de uma célula (a seleção começa
  // ou termina dentro da grade), o Ctrl+C é do texto e o browser copia
  // normal. Idem com foco em campo editável: dentro do input da edição
  // inline a cópia é sempre do conteúdo do campo, nunca da grade.
  useEffect(() => {
    const el = wrapRef.current;
    if (!el || selecionadas === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== "c") return;
      if (selecionadas.size === 0) return;
      const alvo = e.target;
      if (
        alvo instanceof HTMLElement &&
        (alvo.isContentEditable || alvo.closest("input, textarea") !== null)
      ) {
        return;
      }
      const sel = window.getSelection();
      if (
        sel &&
        !sel.isCollapsed &&
        sel.toString() !== "" &&
        (el.contains(sel.anchorNode) || el.contains(sel.focusNode))
      ) {
        return;
      }
      e.preventDefault();
      void copiar();
    };
    el.addEventListener("keydown", onKey);
    return () => el.removeEventListener("keydown", onKey);
  }, [selecionadas, copiar]);

  // ---------- edição inline ----------

  const abrirEdicao = useCallback(
    (linha: LinhaRelatorio, col: string) => {
      if (!editavel || !onSalvarCampo) return;
      const alvos = linha.__alvos?.[col];
      if (!alvos?.length) return;
      setEdicao({
        key: String(++seqEdicao.current),
        linhaKey: chaveLinha(linha),
        col,
        alvos,
        valores: alvos.map((a) => a.valor),
        salvando: false,
      });
    },
    [editavel, onSalvarCampo]
  );

  const confirmarEdicao = useCallback(async () => {
    const ed = edicao;
    if (!ed || ed.salvando || !onSalvarCampo) return;
    // campo que voltou ao valor original não dispara escrita
    const mudancas = ed.alvos
      .map((a, j) => ({ a, novo: ed.valores[j].trim() }))
      .filter(({ a, novo }) => novo !== a.valor);
    if (!mudancas.length) {
      setEdicao(null);
      return;
    }
    setEdicao((cur) => (cur?.key === ed.key ? { ...ed, salvando: true } : cur));
    // sequencial e para no primeiro erro — campo errado não arrasta os outros
    for (const { a, novo } of mudancas) {
      const erro = await onSalvarCampo(a, novo);
      if (erro) {
        toast.error(erro);
        // o pai só aplicou os campos salvos — fechar devolve a célula ao
        // valor anterior sem reload
        setEdicao((cur) => (cur?.key === ed.key ? null : cur));
        return;
      }
    }
    // todos gravaram — marca a(s) célula(s) tocada(s) pro flash verde ao
    // voltar pra leitura (merge: um save rápido atrás do outro não apaga
    // o flash ainda correndo em outra célula)
    setFlash((f) => new Set([...(f ?? []), ...mudancas.map(({ a }) => `${a.id}|${ed.col}`)]));
    setEdicao((cur) => (cur?.key === ed.key ? null : cur));
  }, [edicao, onSalvarCampo]);

  // ---------- render ----------

  const iniciarDrag = (e: React.PointerEvent, col: string) => {
    e.preventDefault();
    drag.current = {
      col,
      x0: e.clientX,
      // w0 em unidades de layout: o style.width do th já é `larguras ??
      // LARGURA_INICIAL` — e sob `zoom` padronizado o offsetWidth também
      // mede layout (não tela), então ler do estado é certo em toda escala
      w0: larguras[col] ?? LARGURA_INICIAL,
    };
    const move = (ev: PointerEvent) => {
      const d = drag.current;
      if (!d) return;
      // clientX anda em px de tela — a variação em layout divide por zoom
      const w = Math.max(LARGURA_MIN, d.w0 + (ev.clientX - d.x0) / zoomRef.current);
      d.wAtual = w;
      setLarguras((prev) => ({ ...prev, [d.col]: w }));
    };
    const up = () => {
      const d = drag.current;
      if (storageKey && d) {
        setLarguras((prev) => {
          const next = { ...prev, [d.col]: d.wAtual ?? prev[d.col] ?? d.w0 };
          try {
            localStorage.setItem(`relatorio-w:${storageKey}`, JSON.stringify(next));
          } catch {}
          return next;
        });
      }
      drag.current = null;
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };

  const clicarHeader = (col: string) => {
    setOrdem((o) =>
      o?.col !== col ? { col, dir: 1 } : o.dir === 1 ? { col, dir: -1 } : null
    );
  };

  // Sticky vai no th/td, não no thead/tr — Safari só respeita sticky em célula.
  // E a borda é por célula via border-separate: em border-collapse a borda não
  // acompanha a célula quando ela "descola". Cada célula desenha só direita +
  // baixo; topo fica com o header, esquerda com o gutter — sem dobras.
  const celula = "border-r border-b border-border";
  const gutter =
    "sticky left-0 border-r border-b border-l border-border bg-muted px-1 py-1 " +
    "text-center text-[10px] tabular-nums text-muted-foreground select-none";

  /** Conteúdo da célula por coluna — chips/links são leitura (a edição é por
   *  `__alvos`), então a mesma renderização serve o resumo público. */
  const conteudoCelula = (l: LinhaRelatorio, c: ColunaRelatorio) => {
    const texto = textoCelula(l, c.id);
    if (c.id === "status_dupla" && texto) {
      return (
        <Badge
          variant="outline"
          className={cn("font-normal", CHIP_STATUS[l.__status ?? ""])}
        >
          {texto}
        </Badge>
      );
    }
    if (!texto) {
      return <span className="text-muted-foreground/50">—</span>;
    }
    if (c.id === "papel") {
      // o dot amarelo é o marcador de papel do mentorado em toda a
      // plataforma (DuplaNomes, labels de parear) — o mentor não leva marca
      return (
        <span className="inline-flex items-center gap-1.5">
          {l.__papel === "mentorado" && (
            <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-[var(--role-mentorado)]" />
          )}
          {texto}
        </span>
      );
    }
    if (c.id === "par" && l.__links?.par) {
      // nome do par → ficha da dupla: o caminho pra mexer em status/demanda
      // (colunas derivadas, sem edição inline)
      return (
        <Link
          href={l.__links.par}
          prefetch={false}
          onClick={(e) => e.stopPropagation()}
          className="break-words rounded-sm underline-offset-2 decoration-muted-foreground/40 hover:decoration-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {texto}
        </Link>
      );
    }
    if (c.id === "whatsapp") {
      const wa = waChatLink(texto);
      return (
        <span className="inline-flex items-center gap-1">
          <span className="break-words">{texto}</span>
          {wa && (
            // alvo real 44px (size-11) no mobile sem engordar a linha: a
            // margem negativa come o excesso e o ícone fica no lugar —
            // desktop encolhe pra size-8 (mesma régua dos icones size-11/8)
            <a
              href={wa}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Chamar ${textoCelula(l, "nome") || texto} no WhatsApp`}
              onClick={(e) => e.stopPropagation()}
              className="grid size-11 shrink-0 -m-3.5 place-items-center rounded-sm text-muted-foreground/60 transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:size-8 sm:-m-2"
            >
              <WhatsappLogo size={13} aria-hidden />
            </a>
          )}
        </span>
      );
    }
    return <span className="break-words">{texto}</span>;
  };

  return (
    <div>
      {/* scroller: overscroll-behavior padrão (auto) — roda/chaining sobem pra
          página quando a grade está no limite; NUNCA overscroll-contain aqui,
          que segura o gesto mesmo sem nada pra rolar. touch-pan-* libera o pan
          nativo e tira o pinch-zoom da página — a pinça vira zoom da grade */}
      <div className="relative">
      <div
        ref={wrapRef}
        tabIndex={-1}
        onPointerDown={onCanvasPointerDown}
        onPointerMove={onCanvasPointerMove}
        onPointerUp={onCanvasPointerEnd}
        onPointerCancel={onCanvasPointerEnd}
        className={cn(
          "scroll-fina max-h-[70dvh] touch-pan-x touch-pan-y overflow-auto overscroll-auto [scrollbar-gutter:stable]",
          // moldura do modo edição: inset lime sutil em volta da área toda —
          // box-shadow no scroller não rola com o conteúdo nem é clipada
          editavel &&
            "shadow-[inset_0_0_0_1.5px_color-mix(in_srgb,var(--brand-lime)_45%,transparent)]"
        )}
      >
        <table
          className="border-separate border-spacing-0 text-left text-[13px] leading-snug"
          style={{ tableLayout: "fixed", width: "max-content", zoom }}
        >
          <thead>
            <tr className="bg-muted">
              <th
                aria-hidden
                className={cn(gutter, "sticky top-0 z-30 w-10 border-t font-normal")}
              />
              {colunas.map((c) => {
                const ativo = ordem?.col === c.id;
                const saindo = colunasSaindo?.has(c.id) ?? false;
                return (
                  <th
                    key={c.id}
                    className={cn(
                      celula,
                      "sticky top-0 z-20 border-t bg-muted px-2.5 py-1.5 text-left text-xs font-medium text-foreground select-none",
                      "cursor-pointer hover:bg-accent",
                      (colunasEntrando?.has(c.id) ?? false) &&
                        "animate-in fade-in slide-in-from-left-2 duration-200 ease-snappy",
                      saindo &&
                        "animate-out fade-out slide-out-to-left-2 duration-150 ease-snappy"
                    )}
                    style={{ width: larguras[c.id] ?? LARGURA_INICIAL }}
                    onClick={() => clicarHeader(c.id)}
                    aria-sort={ativo ? (ordem!.dir === 1 ? "ascending" : "descending") : undefined}
                  >
                    <span className="flex items-center justify-between gap-1">
                      <span className="truncate">{c.label}</span>
                      {ativo && <span aria-hidden className="text-[10px]">{ordem!.dir === 1 ? "↑" : "↓"}</span>}
                    </span>
                    {/* alça de redimensionamento — borda direita, como no Sheets;
                        w-5 (20px) centrada na borda: alvo de toque decente no
                        celular sem engordar a linha visual de 2px */}
                    <span
                      role="separator"
                      aria-orientation="vertical"
                      aria-label={`Redimensionar ${c.label}`}
                      className="group/hdl absolute inset-y-0 -right-2.5 z-10 w-5 cursor-col-resize touch-none"
                      onPointerDown={(e) => iniciarDrag(e, c.id)}
                      onClick={(e) => e.stopPropagation()}
                    >
                      <span
                        aria-hidden
                        className="absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 bg-[var(--brand-lime)] opacity-0 transition-opacity group-hover/hdl:opacity-100 group-active/hdl:opacity-100"
                      />
                    </span>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {ordenadas.map((l, i) => (
              <tr
                key={i}
                className={cn(
                  "hover:bg-[var(--brand-lime)]/8",
                  selecionadas?.has(i) && "bg-[var(--brand-lime)]/15"
                )}
                onClick={(e) => {
                  if (e.shiftKey && selAncora !== null) setSelFim(i);
                  else { setSelAncora(i); setSelFim(i); }
                }}
              >
                <td className={cn(gutter, "z-10")}>
                  {i + 1}
                </td>
                {colunas.map((c) => {
                  const saindo = colunasSaindo?.has(c.id) ?? false;
                  const emEdicao =
                    !!edicao && edicao.col === c.id && linhaEditada === l;
                  const alvosCelula = l.__alvos?.[c.id];
                  const podeEditar =
                    !emEdicao &&
                    !saindo &&
                    editavel &&
                    !!onSalvarCampo &&
                    (alvosCelula?.length ?? 0) > 0;
                  const piscando =
                    flash != null &&
                    (alvosCelula?.some((a) => flash.has(`${a.id}|${c.id}`)) ?? false);
                  return (
                    <td
                      key={c.id}
                      className={cn(
                        celula,
                        "px-2.5 py-1.5 align-top",
                        (colunasEntrando?.has(c.id) ?? false) &&
                          "animate-in fade-in slide-in-from-left-2 duration-200 ease-snappy",
                        saindo &&
                          "animate-out fade-out slide-out-to-left-2 duration-150 ease-snappy",
                        piscando && "animate-flash-ok",
                        podeEditar &&
                          // tinta permanente no modo edição — a célula avisa
                          // que é clicável antes do hover (o ring lime segue
                          // no hover/focus)
                          "bg-[var(--brand-lime)]/6 cursor-text hover:shadow-[inset_0_0_0_1.5px_var(--brand-lime)] focus-visible:shadow-[inset_0_0_0_1.5px_var(--brand-lime)] focus-visible:outline-none"
                      )}
                      // o flash termina de apagar → tira as chaves da célula
                      // (cada td limpa só as suas — o flash de outra segue).
                      // animationend borbulha do span filho (animate-in de
                      // entrada) — só o evento do próprio td conta
                      onAnimationEnd={
                        piscando
                          ? (e) => {
                              if (e.target !== e.currentTarget) return;
                              setFlash((f) => {
                                if (!f) return f;
                                const next = new Set(f);
                                for (const a of alvosCelula ?? [])
                                  next.delete(`${a.id}|${c.id}`);
                                return next.size ? next : null;
                              });
                            }
                          : undefined
                      }
                      style={{ width: larguras[c.id] ?? LARGURA_INICIAL }}
                      tabIndex={podeEditar ? 0 : undefined}
                      title={podeEditar ? "Clique pra editar" : undefined}
                      onClick={
                        podeEditar
                          ? (e) => {
                              // shift+clique segue a seleção de intervalo da
                              // linha (borbulha pro tr); clique simples abre
                              // a edição sem mexer na seleção
                              if (e.shiftKey) return;
                              // o mouseup que fecha um arrasto de seleção de
                              // texto dentro da célula também dispara click —
                              // abrir o editor aqui trocaria a célula por
                              // inputs e destruiria a seleção antes do Ctrl+C.
                              // Seleção ativa → não é clique de editar; deixa
                              // borbulhar pro tr (vira clique de linha, como
                              // numa célula não-editável)
                              const sel = window.getSelection();
                              if (sel && !sel.isCollapsed) return;
                              e.stopPropagation();
                              abrirEdicao(l, c.id);
                            }
                          : undefined
                      }
                      onKeyDown={
                        podeEditar
                          ? (e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                abrirEdicao(l, c.id);
                              }
                            }
                          : undefined
                      }
                    >
                      {emEdicao ? (
                        // o blur confirma só quando o foco sai do editor
                        // inteiro — Tab entre os inputs da célula composta
                        // (Cidade/UF, contato) não fecha a edição.
                        // O fade-in (e o da leitura ao fechar) suaviza a troca
                        // célula↔editor — CSS, não motion: é só enter/mount.
                        <span
                          className="flex animate-in fade-in duration-150 ease-snappy items-center gap-1"
                          onBlur={(e) => {
                            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                              void confirmarEdicao();
                            }
                          }}
                        >
                          {edicao.alvos.map((a, j) => (
                            <input
                              key={a.campo}
                              autoFocus={j === 0}
                              value={edicao.valores[j]}
                              disabled={edicao.salvando}
                              placeholder={CAMPO_PLACEHOLDER[a.campo]}
                              inputMode={
                                a.campo === "whatsapp"
                                  ? "tel"
                                  : a.campo === "email"
                                    ? "email"
                                    : undefined
                              }
                              aria-label={CAMPO_PLACEHOLDER[a.campo]}
                              onChange={(e) =>
                                setEdicao((cur) =>
                                  cur
                                    ? {
                                        ...cur,
                                        valores: cur.valores.map((v, k) =>
                                          k === j ? e.target.value : v
                                        ),
                                      }
                                    : cur
                                )
                              }
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  void confirmarEdicao();
                                } else if (e.key === "Escape") {
                                  e.preventDefault();
                                  setEdicao(null);
                                }
                              }}
                              className={cn(
                                // text-base/min-h-11 no mobile: evita o auto-zoom
                                // do iOS (a <table> força text-[13px]) e dá alvo
                                // de toque; desktop volta ao compacto da grade
                                "min-w-0 flex-1 rounded-sm bg-background px-1.5 py-0.5 text-base min-h-11 outline-none ring-1 ring-[var(--brand-lime)] disabled:opacity-60 md:min-h-0 md:text-[13px]",
                                a.campo === "uf" && "w-12 flex-none uppercase"
                              )}
                            />
                          ))}
                        </span>
                      ) : (
                        // remonta só quando a célula sai da edição (o fade-in
                        // é a "volta" do valor gravado, junto do flash-ok)
                        <span className="block animate-in fade-in duration-150 ease-snappy">
                          {conteudoCelula(l, c)}
                        </span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
        {ordenadas.length === 0 && (
          <p className="px-4 py-10 text-center text-sm text-muted-foreground">
            Nenhuma linha nesse recorte.
          </p>
        )}
      </div>
      {/* controles de zoom — flutuam sobre o canto do scroller tipo canvas
          (Figma/Maps). O gesto é útil até em grade estreita — leitura
          confortável no celular, por isso a pill é sempre visível. A ajuda
          da tabela mora junto, a um toque */}
      <div className="absolute bottom-3 right-3 z-40 flex items-center gap-0.5 rounded-full border border-border bg-popover/95 p-1 shadow-md backdrop-blur">
        <Popover>
          <PopoverTrigger
            aria-label="Como usar a tabela"
            title="Como usar a tabela"
            className="inline-flex size-11 cursor-pointer items-center justify-center rounded-full text-muted-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring sm:size-7"
          >
            <Question size={15} aria-hidden />
          </PopoverTrigger>
          <PopoverContent align="end" className="w-[min(20rem,calc(100vw-2rem))] p-4">
            {/* no toque o gesto é deslizar; os atalhos de teclado só fazem
                sentido com teclado */}
            <p className="text-sm sm:hidden">
              Deslize pra ver mais colunas. Use dois dedos ou os botões pra dar zoom. Toque no
              título pra ordenar.
              {editavel && " Toque numa célula destacada pra editar."}
            </p>
            <ul className="space-y-1.5 text-sm max-sm:hidden">
              <li>Arraste a borda de uma coluna pra redimensionar.</li>
              <li>Toque no título pra ordenar.</li>
              <li>Toque numa linha e Shift+toque em outra pra selecionar.</li>
              <li>Ctrl+C copia pra planilha.</li>
              <li>Ctrl+roda dá zoom.</li>
              {editavel && <li>Numa célula destacada, Enter confirma e Esc desfaz.</li>}
            </ul>
          </PopoverContent>
        </Popover>
      {zoomOk && (
      <>
        <Button
          variant="ghost"
          aria-label="Reduzir zoom"
          onClick={() => aplicarZoom(zoomRef.current / 1.25)}
          className="size-9 rounded-full text-muted-foreground sm:size-7"
        >
          <Minus size={15} aria-hidden />
        </Button>
        <Button
          variant="ghost"
          title="Voltar ao tamanho normal"
          aria-label={`Zoom ${Math.round(zoom * 100)}%, voltar ao tamanho normal`}
          onClick={() => aplicarZoom(1)}
          className="min-w-10 rounded-full px-1.5 text-xs tabular-nums text-muted-foreground"
        >
          {Math.round(zoom * 100)}%
        </Button>
        <Button
          variant="ghost"
          aria-label="Ampliar zoom"
          onClick={() => aplicarZoom(zoomRef.current * 1.25)}
          className="size-9 rounded-full text-muted-foreground sm:size-7"
        >
          <Plus size={15} aria-hidden />
        </Button>
      </>
      )}
      </div>
      </div>
    </div>
  );
}
