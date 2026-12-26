import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import {
  ArrowLeft,
  BookOpen,
  Buildings,
  Calendar,
  ChartBar,
  Chats,
  ChatsCircle,
  Compass,
  EnvelopeOpen,
  Files,
  Flag,
  FlagCheckered,
  GraduationCap,
  Handshake,
  Info,
  ListChecks,
  MapTrifold,
  MonitorPlay,
  Question,
  Sparkle,
  SteeringWheel,
  Target,
  Toolbox,
  UserCheck,
  Users,
  UsersThree,
} from "@phosphor-icons/react/dist/ssr";
import type {
  CorpusDoc,
  CorpusGrupo,
  CorpusJornada,
  CorpusSecao,
} from "@/lib/materiais/corpus-doc";
import {
  gruposCorpus,
  jornadaCorpus,
  normTitulo,
  tomDeFase,
  tomSemantico,
  totalSumario,
} from "@/lib/materiais/corpus-doc";
import { sistemaDoDoc } from "@/lib/como-conduzir";
import { INSTRUMENTO_INFO } from "@/lib/forms/schema";
import {
  InstrumentoEmblema,
  instrumentoVars,
} from "@/components/instrumento-icone";
import { buttonVariants } from "@/components/ui/button";
import type { DocTom } from "@/lib/materiais-documentos";
import { cn } from "@/lib/utils";
import { SumarioPill } from "./sumario-pill";
import {
  DocBlocos,
  DocumentoHero,
  LinkSecao,
  TOM_DOC,
} from "./material-documento";
import { PedirLizaPersonalizar } from "./pedir-liza-personalizar";

// RAG corpus document (docs/rag/*.md) rendered natively — the PDF guide's
// visual grammar: ink hero, keyword icons and the full-width lime rule on
// h2, rotating phase bands for the journey's month groups, the clickable
// 16-dot journey strip, encounter cards, callouts, charcoal tables and a
// two-level TOC with tone markers + dotted leader (sticky collapsible pill
// below xl, sticky rail at xl on long guides): um item por ## e os ### sob
// ele — no guia DPP é o que torna os 16 encontros navegáveis um a um. The
// per-section anchor (id = secaoAnchor) is the same slug the assistant uses
// to cite the source — headings link to their own anchor, no JS.

const TOC_MINIMO = 8; // above 8 sections the TOC shows at the top

const TIPO_ROTULO: Record<string, string> = {
  guia: "Guia",
  operacao: "Operação",
  instrumento: "Instrumento",
  conteudo: "Conteúdo",
  template: "Template",
  termo: "Termo",
};

const NATUREZA_ROTULO: Record<string, string> = {
  transcrito: "Documento oficial transcrito",
  consolidado: "Consolidado dos guias do programa",
  "sintese-operacional": "Síntese operacional da plataforma",
};

function capitalizar(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** "PDM · Onde fica na plataforma" → eyebrow "PDM" + title "Onde fica na
 *  plataforma". The corpus ` · ` separator always marks parent·child
 *  (phase, instrument, chapter); a title without it has no eyebrow.
 *  The eyebrow is dropped when it adds nothing in this doc: repeating
 *  the doc's own subject ("Roda da Vida · …" inside the Roda da Vida
 *  doc — every section stamped alike tires reading) or a bare chapter
 *  number ("01 · Carta…" — grupos already carry their own numbering). */
function eyebrowDe(
  titulo: string,
  docTitulo?: string
): { eyebrow: string | null; resto: string } {
  const m = /^(.{1,40}?)\s+·\s+(.+)$/.exec(titulo);
  if (!m) return { eyebrow: null, resto: titulo };
  const [, eyebrow, resto] = m;
  if (/^\d+$/.test(eyebrow.trim())) return { eyebrow: null, resto };
  if (
    docTitulo &&
    normTitulo(docTitulo).includes(normTitulo(eyebrow))
  )
    return { eyebrow: null, resto };
  return { eyebrow, resto };
}

// h2 icon by exact keyword in the normalized title (word boundary) — the
// first match wins; a title with no keyword keeps no icon, never a
// placeholder. Mirrors the PDF's chapter pictograms.
const H2_ICONE: [RegExp, typeof Info][] = [
  [/\bcarta\b/, EnvelopeOpen],
  [/\binstituto\b/, Buildings],
  [/\bintroducao\b/, Compass],
  [/\bjornada\b/, MapTrifold],
  [/\bplataforma\b/, MonitorPlay],
  [/\bfuncoes\b/, Sparkle],
  [/\binstrumentos\b/, Toolbox],
  [/\bperguntas\b/, Question],
  [/\bfeedback\b/, ChatsCircle],
  [/\b(?:pdm|plano)\b/, Target],
  [/\b(?:visao|metas)\b/, Flag],
  [/\broda\b/, SteeringWheel],
  [/\b(?:matching|duplas)\b/, Handshake],
  [/\b(?:cronograma|ritmo)\b/, Calendar],
  [/\bencontros\b/, UsersThree],
  [/\b(?:ferramentas|comunicacao)\b/, Chats],
  [/\b(?:avaliacao|suporte)\b/, ChartBar],
  [/\b(?:conteudo|complementar)\b/, BookOpen],
  [/\b(?:consideracoes|finais)\b/, FlagCheckered],
  [/\btemplates\b/, Files],
  [/\bchecklist\b/, ListChecks],
  [/\b(?:pre-requisitos|equipe)\b/, Users],
  [/\b(?:dedicacao|formacao)\b/, GraduationCap],
  [/\bperfil\b/, UserCheck],
];

// returns the node, not the type — JSX on a render-scope variable trips
// react-hooks/static-components (property lookups are the project's
// workaround everywhere else; a regex scan needs the function instead)
function iconeTitulo(titulo: string, className: string): ReactNode {
  const t = normTitulo(titulo);
  for (const [re, Icone] of H2_ICONE) {
    if (re.test(t)) {
      return <Icone size={20} aria-hidden className={className} />;
    }
  }
  return null;
}

/** The guide's h2 in two shapes: phase sections (grupo.fase) render as the
 *  PDF's full-width band — tinted bg of the rotating tone + caps eyebrow +
 *  icon + title + the tone's accent bar; regular sections keep the caps
 *  lime eyebrow + navy bold title + the full-width lime rule. */
function TituloGrupo({
  grupo,
  num,
  docTitulo,
}: {
  grupo: CorpusGrupo;
  num: number;
  docTitulo?: string;
}) {
  const { eyebrow, resto } = eyebrowDe(grupo.titulo, docTitulo);
  const tom = grupo.fase != null ? TOM_DOC[tomDeFase(grupo.fase)] : null;
  // número do capítulo na posição do eyebrow — "05 · PDM" ou só "05"
  const rotulo = `${String(num).padStart(2, "0")}${eyebrow ? ` · ${eyebrow}` : ""}`;
  const titulo = (
    <>
      {iconeTitulo(
        grupo.titulo,
        cn("shrink-0", tom ? tom.forte : "text-[var(--lime-text)]")
      )}
      <a
        href={`#${grupo.anchor}`}
        className="decoration-muted-foreground/40 underline-offset-4 hover:underline"
      >
        {resto}
      </a>
      <LinkSecao anchor={grupo.anchor} titulo={grupo.titulo} />
    </>
  );
  if (tom) {
    return (
      <h2 id={grupo.anchor} className="group scroll-mt-20 md:scroll-mt-8">
        <div className={cn("rounded-lg px-3.5 py-3 sm:rounded-xl sm:px-5 sm:py-4", tom.banda)}>
          <span
            className={cn(
              "mb-1 block text-[11px] font-bold uppercase tracking-[0.14em]",
              tom.forte
            )}
          >
            {rotulo}
          </span>
          <span className="flex items-center gap-2.5 text-lg font-semibold tracking-tight text-foreground sm:text-xl">
            {titulo}
          </span>
          <span
            aria-hidden
            className={cn("mt-3 block h-[3px] w-12 rounded-full", tom.barra)}
          />
        </div>
      </h2>
    );
  }
  return (
    <h2 id={grupo.anchor} className="group scroll-mt-20 md:scroll-mt-8">
      <span className="mb-1 block text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--ok-text)]">
        {rotulo}
      </span>
      <span className="flex items-center gap-2.5 border-b-2 border-[var(--brand-lime)] pb-2 text-lg font-semibold tracking-tight text-foreground sm:text-xl">
        {titulo}
      </span>
    </h2>
  );
}

/** h3: navy bold, no rule (the eyebrow applies here too — "Momento N · …"
 *  and the routes' "Nº encontro · …" come out in caps lime). */
function TituloSub({
  s,
  docTitulo,
}: {
  s: CorpusSecao;
  docTitulo?: string;
}) {
  const { eyebrow, resto } = eyebrowDe(s.titulo, docTitulo);
  return (
    <h3 id={s.anchor} className="group scroll-mt-20 md:scroll-mt-8">
      {eyebrow ? (
        <span className="mb-0.5 block text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--lime-text)]">
          {eyebrow}
        </span>
      ) : null}
      <a
        href={`#${s.anchor}`}
        className="text-[15px] font-semibold decoration-muted-foreground/40 underline-offset-4 hover:underline sm:text-base"
      >
        {resto}
      </a>
      <LinkSecao anchor={s.anchor} titulo={s.titulo} />
    </h3>
  );
}

function GrupoSecao({
  grupo,
  num,
  trilha,
  docTitulo,
}: {
  grupo: CorpusGrupo;
  num: number;
  trilha?: ReactNode;
  docTitulo?: string;
}) {
  // semantic tone of the numbered chips (the PDF's pill diagram) — the sub
  // inherits the parent section's tone when it has no dimension of its own
  const tomGrupo = tomSemantico(grupo.titulo) ?? undefined;
  return (
    <section>
      <TituloGrupo grupo={grupo} num={num} docTitulo={docTitulo} />
      {trilha}
      {grupo.intro ? (
        <div className="mt-3 space-y-3">
          <DocBlocos blocos={grupo.intro.blocos} tom={tomGrupo} />
        </div>
      ) : null}
      {grupo.subs.map((s) => {
        const tomSub = tomSemantico(s.titulo) ?? tomGrupo;
        return (
          <section key={s.anchor} className="mt-5">
            {s.blocos[0]?.kind === "encontro" ? (
              // encounter section: the card itself carries heading + anchor
              <DocBlocos blocos={s.blocos} tom={tomSub} />
            ) : (
              <>
                <TituloSub s={s} docTitulo={docTitulo} />
                <div className="mt-2 space-y-3">
                  <DocBlocos blocos={s.blocos} tom={tomSub} />
                </div>
              </>
            )}
          </section>
        );
      })}
    </section>
  );
}

/** Texto do sumário: com o eyebrow informativo fica o título inteiro;
 *  redundante (assunto do doc ou número cru) mostra só o resto. */
function rotuloDe(titulo: string, docTitulo?: string): string {
  const { eyebrow, resto } = eyebrowDe(titulo, docTitulo);
  return eyebrow ? titulo : resto;
}

/** TOC item: tone marker (the phase's own color on bands, lime elsewhere)
 *  + title + dotted leader — the guide's printed TOC rite. `sub` é a linha
 *  de ### sob o grupo: recuada, menor e apagada, sem número de capítulo. */
function SumarioItem({
  anchor,
  titulo,
  tom,
  num,
  docTitulo,
  sub = false,
}: {
  anchor: string;
  titulo: string;
  tom?: DocTom;
  num?: number;
  docTitulo?: string;
  /** item de 2º nível (### do grupo) — rótulo já diz o número quando é
   *  encontro/momento ("1º encontro · …") */
  sub?: boolean;
}) {
  return (
    <a
      href={`#${anchor}`}
      className={cn(
        "flex items-center gap-2.5 rounded-md hover:bg-muted/60",
        sub
          ? "min-h-11 py-2 pl-3 pr-2 text-[13px] leading-snug text-muted-foreground hover:text-foreground md:pointer-fine:min-h-0 md:pointer-fine:py-1.5 md:pointer-fine:pl-4 md:pointer-fine:pr-3"
          : "min-h-11 px-2.5 py-2.5 text-sm md:pointer-fine:min-h-0 md:pointer-fine:px-3"
      )}
    >
      {num != null ? (
        // capítulo: número no lugar do marcador
        <span
          aria-hidden
          className={cn(
            "w-6 shrink-0 text-[11px] font-bold tabular-nums",
            tom ? TOM_DOC[tom].forte : "text-[var(--lime-text)]"
          )}
        >
          {String(num).padStart(2, "0")}
        </span>
      ) : (
        <span
          aria-hidden
          className={cn(
            "shrink-0 self-center rounded-full",
            sub ? "size-1" : "size-1.5",
            tom ? TOM_DOC[tom].barra : "bg-[var(--brand-lime)]"
          )}
        />
      )}
      <span className="min-w-0">{rotuloDe(titulo, docTitulo)}</span>
      <span
        aria-hidden
        className="ml-1 min-w-4 flex-1 border-b border-dotted border-muted-foreground/40"
      />
    </a>
  );
}

function SumarioLista({
  grupos,
  docTitulo,
}: {
  grupos: CorpusGrupo[];
  docTitulo?: string;
}) {
  return (
    <ol className="space-y-1">
      {grupos.map((g, i) => (
        <li key={g.anchor}>
          <SumarioItem
            anchor={g.anchor}
            titulo={g.titulo}
            num={i + 1}
            tom={g.fase != null ? tomDeFase(g.fase) : undefined}
            docTitulo={docTitulo}
          />
          {/* 2º nível: cada ### vira item clicável sob o capítulo — nos
              guias são os encontros/momentos que o H2 escondia; o trilho
              lateral guia o olho de volta ao grupo na lista longa */}
          {g.subs.length > 0 ? (
            <ol className="mb-1 ml-4 mt-0.5 space-y-0.5 border-l border-border/50 pl-2.5">
              {g.subs.map((s) => (
                <li key={s.anchor}>
                  <SumarioItem
                    anchor={s.anchor}
                    titulo={s.titulo}
                    sub
                    docTitulo={docTitulo}
                  />
                </li>
              ))}
            </ol>
          ) : null}
        </li>
      ))}
    </ol>
  );
}

/** Sumário mobile: pill sticky colapsável (SumarioPill — client: fecha em
 *  clique fora/Esc/link e anima abre/fecha com grid-rows; o <details>
 *  nativo esconde o conteúdo na hora e não deixa animar o fechamento). A
 *  lista é renderizada no server e chega como children. Escondido no xl
 *  (rail lateral assume) e no print, onde as seções já saem abertas. */
function Sumario({
  grupos,
  total,
  docTitulo,
}: {
  grupos: CorpusGrupo[];
  total: number;
  docTitulo?: string;
}) {
  return (
    <SumarioPill total={total}>
      <SumarioLista grupos={grupos} docTitulo={docTitulo} />
    </SumarioPill>
  );
}

/** Side TOC rail on long guides — sticky, always open, xl only (below that
 *  the top <details> takes over). */
function SumarioRail({
  grupos,
  total,
  docTitulo,
}: {
  grupos: CorpusGrupo[];
  total: number;
  docTitulo?: string;
}) {
  return (
    <nav
      aria-label="Sumário do documento"
      className="scroll-fina sticky top-14 hidden max-h-[calc(100vh-4.5rem)] self-start overflow-y-auto pb-4 xl:block print:hidden"
    >
      <p className="px-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
        Neste documento
        <span className="ml-1 font-normal normal-case tracking-normal">
          {total} seções
        </span>
      </p>
      <div className="mt-3">
        <SumarioLista grupos={grupos} docTitulo={docTitulo} />
      </div>
    </nav>
  );
}

/** The clickable journey map the PDF doesn't have: one numbered dot per
 *  encounter card, grouped and colored by phase band, connected by a line.
 *  Each dot links to the card's own anchor (the same secaoAnchor the
 *  citations use). Scrolls horizontally on mobile, hidden in print. */
function JornadaStrip({ jornada }: { jornada: CorpusJornada }) {
  return (
    <nav
      aria-label={`Mapa dos ${jornada.total} encontros`}
      data-rubber-x=""
      className="mt-4 overflow-x-auto border-y border-border/60 py-3.5 print:hidden"
    >
      <ol className="flex w-max items-start">
        {jornada.fases.map((f, i) => {
          const t = TOM_DOC[f.tom];
          return (
            <li key={f.rotulo} className="flex items-start">
              {i > 0 ? (
                // mt-[21px] = center of the size-11 dot row (md:pointer-fine
                // mt-[15px] = size-8), so the link between phase groups
                // sits on the same line as the intra-group connectors
                <span
                  aria-hidden
                  className="mx-2.5 mt-[21px] h-0.5 w-3.5 shrink-0 rounded-full bg-border md:pointer-fine:mt-[15px]"
                />
              ) : null}
              <div>
                <ol className="flex items-center">
                  {f.pontos.map((p, j) => (
                    <li key={p.anchor} className="flex items-center">
                      {j > 0 ? (
                        <span
                          aria-hidden
                          className={cn(
                            "h-0.5 w-2.5 rounded-full",
                            t.trilho
                          )}
                        />
                      ) : null}
                      <a
                        href={`#${p.anchor}`}
                        title={`${p.numero}º encontro · ${p.titulo}`}
                        aria-label={`${p.numero}º encontro · ${p.titulo}`}
                        className={cn(
                          "grid size-11 shrink-0 place-items-center rounded-full border-2 text-xs font-bold transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:pointer-fine:size-8",
                          t.dot
                        )}
                      >
                        {p.numero}
                      </a>
                    </li>
                  ))}
                </ol>
                <p
                  className={cn(
                    "mt-1.5 text-[11px] font-semibold uppercase tracking-[0.08em]",
                    t.forte
                  )}
                >
                  {f.rotulo}
                </p>
              </div>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/** Document body: lede + TOC + sections. Exported apart from the shell
 *  (without the "back" Link) for direct render in tests. */
export function CorpusDocBody({ doc }: { doc: CorpusDoc }) {
  const grupos = gruposCorpus(doc.secoes);
  const jornada = jornadaCorpus(grupos);
  const longo = doc.secoes.length > TOC_MINIMO;
  // contagem do sumário = itens clicáveis dele (grupos + subs) — difere de
  // doc.secoes quando um ## não tem intro (o h2 ancora sem virar seção)
  const total = totalSumario(grupos);
  return (
    <div className={cn("mt-5", longo && "xl:grid xl:grid-cols-[15rem_minmax(0,1fr)] xl:gap-10")}>
      {longo ? (
        <SumarioRail
          grupos={grupos}
          total={total}
          docTitulo={doc.titulo}
        />
      ) : null}
      <div className="min-w-0">
        {doc.lede.length > 0 ? (
          <section
            id={doc.ledeAnchor ?? undefined}
            aria-label="Introdução"
            className="space-y-3"
          >
            <DocBlocos blocos={doc.lede} />
          </section>
        ) : null}

        {longo ? (
          <Sumario
            grupos={grupos}
            total={total}
            docTitulo={doc.titulo}
          />
        ) : null}

        <div className="mt-6 space-y-8">
          {grupos.map((g, i) => (
            <Fragment key={g.anchor}>
              {jornada && !jornada.home && jornada.inicio === g.anchor ? (
                <JornadaStrip jornada={jornada} />
              ) : null}
              <GrupoSecao
                grupo={g}
                num={i + 1}
                docTitulo={doc.titulo}
                trilha={
                  jornada && jornada.home === g.anchor ? (
                    <JornadaStrip jornada={jornada} />
                  ) : undefined
                }
              />
            </Fragment>
          ))}
        </div>
      </div>
    </div>
  );
}

export function CorpusDocumento({
  doc,
  voltar,
  lizaPergunta,
  ponte,
}: {
  doc: CorpusDoc;
  voltar: { href: string; rotulo: string };
  /** quando setada (só a rota de staff, com a bolha ligada), mostra o CTA
   *  "Pedir pra Liza personalizar" — os templates de mensagem chegam por
   *  este renderer (docs/rag/mensagem-*.md, tipo: template) */
  lizaPergunta?: string;
  /** Ponte doc → instrumento ao vivo (REALIZA-386): o destino do "Abrir
   *  instrumento" + a frase que diz onde ele mora na casa de quem lê.
   *  Renderiza só nos docs de instrumento de sistema (sistemaDoDoc) —
   *  roteiros, guias e templates a ignoram. */
  ponte?: { href: string; rotulo: string; dica: string };
}) {
  const sistema = sistemaDoDoc(doc.slug);
  // singular real: template curto tem "1 seção", não "1 seções"
  const totalSecoes = totalSumario(gruposCorpus(doc.secoes));
  const meta = [
    // the frontmatter version carries parenthesized editorial notes
    // ("documento nativo em /materiais/...") — meta shows only the status
    doc.versao ? capitalizar(doc.versao.replace(/\s*\([^)]*\)/g, "").trim()) : null,
    doc.natureza ? (NATUREZA_ROTULO[doc.natureza] ?? null) : null,
    totalSecoes === 1 ? "1 seção" : `${totalSecoes} seções`,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div
      className={cn(
        "mx-auto w-full max-w-3xl print:px-0",
        // wider reading surface on desktop — long docs also carry a 15rem
        // TOC rail inside this container
        doc.secoes.length <= TOC_MINIMO && "xl:max-w-4xl",
        doc.secoes.length > TOC_MINIMO && "xl:max-w-6xl 2xl:max-w-7xl"
      )}
    >
      <Link
        href={voltar.href}
        className="mb-3 -ml-1 inline-flex min-h-11 items-center gap-1.5 rounded-sm px-1 text-sm font-medium text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:pointer-fine:min-h-8 md:pointer-fine:text-xs print:hidden"
      >
        <ArrowLeft size={13} aria-hidden />
        {voltar.rotulo}
      </Link>

      <DocumentoHero
        kicker={TIPO_ROTULO[doc.tipo ?? ""] ?? "Documento"}
        titulo={doc.titulo}
        meta={meta}
      />

      {/* a outra ponta do cross-link: este doc acompanha um instrumento
          oficial — a régua da ficha que emite o link e recebe a resposta */}
      {sistema && ponte && (
        <div
          style={instrumentoVars(sistema)}
          className="mt-4 flex flex-col gap-3 border-y border-border/60 py-3.5 sm:flex-row sm:items-center sm:gap-x-3 print:hidden"
        >
          <div className="flex min-w-0 flex-1 items-start gap-3">
            <InstrumentoEmblema instrumento={sistema} size={34} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold leading-snug">
                {INSTRUMENTO_INFO[sistema].titulo}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {ponte.dica}
              </p>
            </div>
          </div>
          <Link
            href={ponte.href}
            prefetch={false}
            className={cn(
              buttonVariants({ variant: "outline", size: "sm" }),
              "w-full sm:w-auto sm:shrink-0"
            )}
          >
            {ponte.rotulo}
          </Link>
        </div>
      )}

      <CorpusDocBody doc={doc} />

      {lizaPergunta ? (
        <div className="mt-6">
          <PedirLizaPersonalizar pergunta={lizaPergunta} />
        </div>
      ) : null}

      <footer className="mt-8 border-t border-border/60 pt-3 text-xs text-muted-foreground">
        Fonte: {doc.fonte}.
      </footer>
    </div>
  );
}
