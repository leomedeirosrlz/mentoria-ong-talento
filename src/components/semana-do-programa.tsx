import Link from "next/link";
import { FadeX } from "@/components/fade-x";
import { GuiaPopover } from "@/components/guia-popover";
import type { ItemPrograma, TipoItemPrograma } from "@/lib/agenda-coordenacao";
import { formatDate, partesTurma } from "@/lib/ciclo";
import { dowCurto, Tag } from "@/components/agenda-partes";
import { cn } from "@/lib/utils";

// ============================================================
// Faixa "Semana do programa" (REALIZA-195 · mock v8b) — cards
// compactos em scroll horizontal em TODAS as larguras (nunca
// grade achatada): flex overflow-x + scroll-snap + fade nas
// bordas (o FadeX é a ilha client do scrollport — o resto segue
// server-safe de propósito: monta no RSC da coordenação/auxiliar
// e dentro do client da Minha agenda do mentor — quem precisa
// de estado (filtro etc.) fica fora da faixa).
// ============================================================

/** Acento superior do card por tipo — a cor mora na borda de 3px, o
 *  corpo segue neutro (badge carrega a cor, card não ganha tinta). */
const ACENTO: Record<TipoItemPrograma, string> = {
  encontro: "border-t-[var(--brand-lime)]",
  formacao: "border-t-[var(--warn)]",
  evento: "border-t-[var(--info)]",
};

const ROTULO_TIPO: Record<TipoItemPrograma, string> = {
  encontro: "Encontro",
  formacao: "Formação",
  evento: "Evento",
};

function CardPrograma({
  item,
  hoje,
  modo,
  sufixoVisao,
  comLinkDia,
  podeChamada,
}: {
  item: ItemPrograma;
  hoje: string;
  /** coord/auxiliar leem "o que cobre"; o mentor lê "como conduzir". */
  modo: "coord" | "mentor";
  /** "&visao=dpp" quando o link precisa preservar a visão híbrida. */
  sufixoVisao: string;
  /** O título linka `?aba=calendario&dia=` — false quando o ramo do
   *  viewer engole o param (supervisor sem papel mentor). */
  comLinkDia: boolean;
  /** "Abrir chamada" — o painel de presença só existe pra coordenação
   *  (`ehCoord` no calendário); auxiliar/supervisor nunca tem a ação. */
  podeChamada: boolean;
}) {
  const dia = new Date(`${item.diaKey}T12:00:00`);
  const ehHoje = item.diaKey === hoje;
  const amanha = new Date(`${hoje}T12:00:00`);
  amanha.setDate(amanha.getDate() + 1);
  const ehAmanha = item.diaKey === amanha.toISOString().slice(0, 10);
  const href = `/agenda?aba=calendario&dia=${item.diaKey}${sufixoVisao}`;
  const guia = item.guia
    ? modo === "mentor"
      ? { rotulo: "Como conduzir", texto: item.guia.conduzir }
      : { rotulo: "O que cobre", texto: item.guia.cobre }
    : item.tema?.instrumentos.length
      ? {
          rotulo: modo === "mentor" ? "Como conduzir" : "O que cobre",
          texto: "",
        }
      : null;
  const turmaInfo = item.turma ? partesTurma(item.turma) : null;
  const tagsConteudo = item.tema?.instrumentos ?? [];

  return (
    <li
      className={cn(
        "flex w-[236px] shrink-0 snap-start flex-col rounded-xl border border-t-2 bg-card p-3.5",
        ACENTO[item.tipoItem],
        // convidado = agenda alheia: borda tracejada é o marcador visual
        // (a nota carrega o texto) — opacidade nunca, card é conteúdo
        item.convidado && "border-dashed"
      )}
    >
      {/* linha tipográfica única: data + hoje/amanhã + turma + tipo */}
      <p
        className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted-foreground"
        title={
          turmaInfo?.ano
            ? `${formatDate(`${item.diaKey}T12:00:00`)} · ${turmaInfo.nome} · ${turmaInfo.ano}`
            : formatDate(`${item.diaKey}T12:00:00`)
        }
      >
        <span className="font-semibold capitalize text-foreground tabular-nums">
          {dowCurto(item.diaKey)} {dia.getDate()}
        </span>
        {(ehHoje || ehAmanha) && (
          <>
            <span aria-hidden>·</span>
            <span className="font-medium text-[var(--warn-text)]">
              {ehHoje ? "Hoje" : "Amanhã"}
            </span>
          </>
        )}
        {turmaInfo && (
          <>
            <span aria-hidden>·</span>
            <span>{turmaInfo.nome}</span>
          </>
        )}
        <span aria-hidden>·</span>
        <span>{ROTULO_TIPO[item.tipoItem]}</span>
      </p>

      <h3 className="mt-1.5 line-clamp-2 text-sm leading-snug font-semibold">
        {comLinkDia ? (
          <Link
            href={href}
            prefetch={false}
            className="inline-flex min-h-11 items-center rounded-sm underline-offset-2 transition-colors hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:pointer-fine:inline md:pointer-fine:min-h-0"
          >
            {item.titulo}
          </Link>
        ) : (
          item.titulo
        )}
      </h3>
      {item.detalhe && (
        <p
          className="mt-0.5 truncate text-xs text-muted-foreground"
          title={item.detalhe}
        >
          {item.detalhe}
        </p>
      )}
      {item.aviso && (
        <p className="mt-1.5">
          <Tag tom="warn">{item.aviso}</Tag>
        </p>
      )}

      {/* tema da semana: título editorial + fase em uma linha de meta;
          chips de instrumento movidos pro disclosure "O que cobre" */}
      {item.tema && (
        <div className="mt-2">
          <p
            className="truncate text-xs"
            title={`${item.tema.titulo}${item.tema.fase ? ` · ${item.tema.fase}` : ""}`}
          >
            <span className="font-medium">“{item.tema.titulo}”</span>
            {item.tema.fase && (
              <span className="text-muted-foreground">
                {" "}
                · {item.tema.fase}
              </span>
            )}
          </p>
        </div>
      )}

      {/* condução/conteúdo em popover: texto do guia + tags no mesmo lugar */}
      {guia && (
        <div className="mt-2 border-t border-border/60 pt-1">
          <GuiaPopover
            rotulo={guia.rotulo}
            texto={guia.texto}
            titulo={item.titulo}
            tags={tagsConteudo}
          />
        </div>
      )}

      {/* rodapé: nota contextual + ação da coordenação (chamada só no
          dia e só pra quem tem o painel — `podeChamada` resolve no RSC).
          Encosta no conteúdo (mt-2.5): com items-start no scroller cada
          card mede só a própria altura — não existe "fundo" pra empurrar */}
      {(item.nota || (item.eventoId && ehHoje && podeChamada)) && (
        <p className="mt-2.5 flex items-center gap-2 border-t border-border/60 pt-2 text-xs text-muted-foreground">
          {item.nota && <span className="min-w-0 flex-1">{item.nota}</span>}
          {item.eventoId && ehHoje && podeChamada && (
            <Link
              href={href}
              className="ml-auto inline-flex min-h-11 shrink-0 items-center rounded-sm font-semibold text-foreground underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:pointer-fine:min-h-0"
            >
              Abrir chamada
            </Link>
          )}
        </p>
      )}
    </li>
  );
}

/** A faixa completa — heading + scroller. `ariaLabel` nomeia a seção (a
 *  spec e o leitor de tela leem "Semana do programa" / "Minha agenda"). */
export function SemanaDoPrograma({
  itens,
  hoje,
  modo,
  titulo,
  ariaLabel,
  sufixoVisao = "",
  comLinkDia = true,
  podeChamada = false,
}: {
  itens: ItemPrograma[];
  /** "YYYY-MM-DD" de hoje (São Paulo) — âncora das etiquetas. */
  hoje: string;
  modo: "coord" | "mentor";
  titulo: string;
  ariaLabel: string;
  sufixoVisao?: string;
  /** false ⇒ os cards são leitura pura — sem link `?dia=` e sem
   *  "Abrir chamada" (supervisor sem superfície de dia). */
  comLinkDia?: boolean;
  /** true só na coordenação — o painel de presença é dela. */
  podeChamada?: boolean;
}) {
  return (
    <section aria-label={ariaLabel}>
      <h2 className="text-base font-semibold">{titulo}</h2>
      {itens.length === 0 ? (
        <p className="mt-3 rounded-xl border border-dashed px-4 py-3 text-sm text-muted-foreground">
          Nada marcado na semana do programa.
        </p>
      ) : (
        <FadeX
          role="region"
          aria-label={`${titulo}. Role horizontalmente`}
          tabIndex={0}
          className="scroll-fina -mx-4 mt-3 overflow-x-auto overscroll-x-contain scroll-px-4 px-4 pb-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ul className="flex w-max snap-x snap-proximity items-start gap-3">
            {itens.map((item) => (
              <CardPrograma
                key={item.id}
                item={item}
                hoje={hoje}
                modo={modo}
                sufixoVisao={sufixoVisao}
                comLinkDia={comLinkDia}
                podeChamada={podeChamada}
              />
            ))}
          </ul>
        </FadeX>
      )}
    </section>
  );
}
