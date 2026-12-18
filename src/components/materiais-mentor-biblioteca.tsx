import type { CSSProperties } from "react";
import {
  ArrowSquareOut,
  BookOpen,
  Check,
  FileText,
  LinkSimple,
  PuzzlePiece,
} from "@phosphor-icons/react/dist/ssr";
import { formatDiaMes, formatDiaSemana, linkSeguro } from "@/lib/ciclo";
import { hrefMaterial, refDoMaterial } from "@/lib/materiais";
import { LinkComLeitura } from "@/components/material-leitura";
import { ExpandirTexto } from "@/components/expandir-texto";
import { guiaDoEncontro, sistemaDoDoc } from "@/lib/como-conduzir";
import type { Material } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { BibliotecaLista } from "@/components/biblioteca-lista";
import { cn } from "@/lib/utils";

// Biblioteca do mentor/especialista (rodada dores-ux-2026-10): a mesma
// /materiais da coordenação, lida de outro jeito — sem faixa de números,
// sem cobertura por encontro, sem chips de filtro, sem selo de público (o
// acervo já chega recortado pela audiência) e sem menu ⋯ (a linha inteira
// é o gesto). O que ancora a página é o encontro da semana da turma do
// mentor — um card por turma quando ele tem duplas em cronogramas
// defasados —, os dois encontros seguintes, o resto do ciclo recolhido e
// os guias transversais em lista simples. Especialista (trilha própria,
// sem calendário) lê só a lista plana; o recorte chega com `turmas`
// vazia.

export type EncontroResumo = {
  numero: number;
  titulo?: string;
  data?: string | null;
};

export type TurmaMateriais = {
  /** "Turma 1" só quando o mentor tem duplas em turmas diferentes — com
   *  uma turma só (ou no recorte global sem dupla viva) o rótulo seria
   *  redundante e vem null. */
  rotulo: string | null;
  /** nº do encontro vigente no cronograma desta turma. */
  vigente: number | null;
  /** encontros do cronograma, por numero. */
  encontros: EncontroResumo[];
};

const TIPO_ICONE = {
  guia: BookOpen,
  template: FileText,
  conteudo: PuzzlePiece,
  link: LinkSimple,
} as const;

// nome legível do tipo — os ícones são decorativos, este texto é o
// equivalente pra leitor de tela
const TIPO_LABEL = {
  guia: "guia",
  template: "modelo",
  conteudo: "conteúdo",
  link: "link",
} as const;

/** "ter, 28/10" — curto pro meta do card da semana e dos recolhíveis. */
function quandoCurto(data: string): string {
  const dia = formatDiaSemana(data).replace("-feira", "");
  const dm = formatDiaMes(data).slice(0, 5);
  return dia ? `${dia}, ${dm}` : formatDiaMes(data);
}

/** Linha única do acervo do mentor: ícone do tipo à esquerda, título +
 *  descrição curta, ação à direita (abrir arquivo/link em nova aba). Sem
 *  selo de público nem ⋯ — a linha inteira é o gesto; "em breve" é o
 *  estado legítimo de quem ainda não tem destino e não vira link. */
function LinhaMaterial({ m, lido = false }: { m: Material; lido?: boolean }) {
  const Icone = TIPO_ICONE[m.tipo];
  // arquivo oficial ganha da url externa; "doc:<slug>" é documento nativo
  // (página do app); sem os três, "em breve"
  const urlOk = linkSeguro(m.url);
  const ehDoc = m.path?.startsWith("doc:") ?? false;
  const href = hrefMaterial(m);
  const conteudo = (
    <>
      <span
        className={cn(
          "grid size-9 shrink-0 place-items-center rounded-lg bg-muted/70 text-muted-foreground",
          lido && "opacity-60"
        )}
      >
        <Icone size={17} aria-hidden />
      </span>
      <span className={cn("min-w-0 flex-1", lido && "opacity-60")}>
        {/* lido é estado do item inteiro (REALIZA-439): título sublinhado +
            conteúdo com opacidade — nunca só cor nem só o check do trilho */}
        <span
          className={cn(
            "block text-sm font-medium",
            lido &&
              "underline decoration-muted-foreground/40 underline-offset-2"
          )}
        >
          {m.titulo}
        </span>
        {m.descricao && (
          <span className="mt-0.5 line-clamp-2 block text-xs text-muted-foreground">
            {m.descricao}
          </span>
        )}
        <span className="sr-only">
          {TIPO_LABEL[m.tipo]}
          {m.path
            ? m.path.startsWith("doc:")
              ? ` · documento${sistemaDoDoc(m.path.slice(4)) ? " · instrumento oficial" : ""}`
              : " · arquivo"
            : urlOk && m.tipo !== "link"
              ? " · link externo"
              : ""}
        </span>
      </span>
    </>
  );
  // padding uniforme em toda linha: px-4/py-3 (sm:px-5), alvo ≥44px no
  // toque via min-h-11
  const cls = "flex min-h-11 items-center gap-x-3 px-0 py-3 sm:px-5";
  if (!href) {
    return (
      <div className={cls}>
        {conteudo}
        <span className="shrink-0 text-xs text-muted-foreground">
          em breve
        </span>
      </div>
    );
  }
  return (
    <LinkComLeitura
      materialRef={refDoMaterial(m)}
      href={href}
      externo={!ehDoc}
      className={cn(
        cls,
        "transition-colors hover:bg-muted/50 active:bg-muted focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring max-sm:-mx-2 max-sm:rounded-lg max-sm:px-2"
      )}
    >
      {conteudo}
      {/* trilho direito: check discreto do já-lido (0196) + "Abrir em nova
          aba" do ⋯ do MaterialMenu; doc nativo navega na mesma aba, sem
          ícone de saída */}
      {lido && (
        <span className="shrink-0 text-muted-foreground" title="Lido">
          <Check size={15} aria-hidden />
          <span className="sr-only">Lido</span>
        </span>
      )}
      {!ehDoc && (
        <ArrowSquareOut
          size={17}
          aria-hidden
          className="shrink-0 text-muted-foreground"
        />
      )}
    </LinkComLeitura>
  );
}

/** "Encontro desta semana" — card neutro com acento de jornada na borda
 *  (o amarelo é próximo passo, não banho de fundo: REALIZA-335), o "Como
 *  conduzir" do guia e os materiais do encontro como linhas clicáveis.
 *  O "Ler tudo" é do ExpandirTexto (REALIZA-438): gate por linhas
 *  renderizadas, controle no fim do bloco — texto que cabe na prévia de
 *  3 linhas não ganha toggle (antes o gate era por caracteres e em tela
 *  larga o clique só deslocava o mesmo texto). */

function CardSemana({
  turma,
  itens,
  indice,
  lidos,
}: {
  turma: TurmaMateriais;
  itens: Material[];
  indice: number;
  lidos?: Set<string>;
}) {
  const encontro = turma.encontros.find((e) => e.numero === turma.vigente);
  if (!encontro) return null;
  const conduzir = guiaDoEncontro(encontro.numero)?.conduzir;
  const id = `semana-${turma.rotulo ? turma.rotulo.replace(/\s+/g, "-") : "ciclo"}`;
  return (
    <section
      aria-labelledby={id}
      className="animate-enter text-foreground border-l-[3px] border-l-[var(--destaque)] max-sm:pl-3.5 sm:overflow-hidden sm:rounded-xl sm:border sm:border-border sm:border-l-[3px] sm:border-l-[var(--destaque)] sm:bg-card"
      style={{ "--i": Math.min(indice, 10) } as CSSProperties}
    >
      <div className="pb-3 pt-1 sm:px-5 sm:pb-3.5 sm:pt-4">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
          <p
            id={id}
            className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground"
          >
            Encontro desta semana
          </p>
          {turma.rotulo && (
            <Badge variant="outline" className="font-semibold">
              {turma.rotulo}
            </Badge>
          )}
          {encontro.data && (
            <span className="ml-auto text-xs text-muted-foreground">
              {quandoCurto(encontro.data)}
            </span>
          )}
        </div>
        <h2 className="mt-1 text-base font-semibold">
          Encontro {encontro.numero}
          {encontro.titulo && ` · ${encontro.titulo}`}
        </h2>
        {conduzir && (
          <ExpandirTexto className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
            <strong className="font-semibold text-foreground">
              Como conduzir:
            </strong>{" "}
            {conduzir}
          </ExpandirTexto>
        )}
      </div>
      <div className="border-t border-border/60">
        {itens.length > 0 ? (
          <div className="divide-y divide-border/60">
            {itens.map((m) => (
              <LinhaMaterial
                key={m.id}
                m={m}
                lido={lidos?.has(refDoMaterial(m))}
              />
            ))}
          </div>
        ) : (
          <p className="py-3 text-sm text-muted-foreground sm:px-5">
            Nada publicado pra esse encontro por enquanto.
          </p>
        )}
      </div>
    </section>
  );
}

export function MateriaisMentorBiblioteca({
  turmas,
  porEncontro,
  referenciais,
  lidos,
}: {
  /** Turmas do mentor DPP (vigente + encontros do cronograma); vazia =
   *  especialista — a biblioteca vira lista plana, sem encontros. */
  turmas: TurmaMateriais[];
  /** materiais por nº de encontro (mesmo recorte de audiência da page). */
  porEncontro: Map<number, Material[]>;
  /** transversais pro mentor DPP; pro especialista, tudo que ele vê. */
  referenciais: Material[];
  /** refs já lidas pelo usuário (0196) — check discreto na linha. */
  lidos?: Set<string>;
}) {
  // um card por turma com o encontro da semana; abaixo, o acervo agrupado
  // por categoria (REALIZA-250) — sem próximos/adiante/anteriores
  // Dedup por path (REALIZA-394): a linha sintetizada do encontro e a real
  // apontam pro mesmo `doc:<slug>` — a real sempre vence (ela carrega
  // descrição e ordem do catálogo; a sintética só cobre a lacuna).
  const todos = new Map<string, Material>();
  const sinteticos: Material[] = [];
  for (const lista of porEncontro.values())
    for (const m of lista) {
      if (m.id.startsWith("doc-")) sinteticos.push(m);
      else todos.set(m.path ?? m.id, m);
    }
  for (const m of referenciais) todos.set(m.path ?? m.id, m);
  for (const m of sinteticos) {
    const chave = m.path ?? m.id;
    if (!todos.has(chave)) todos.set(chave, m);
  }
  const vigentes = turmas.map((t) => t.vigente).filter((n): n is number => n != null);

  return (
    // o marco "Resumo da biblioteca" é contrato dos specs do mentor
    <section className="space-y-6" aria-label="Resumo da biblioteca">
      {turmas.map((t, i) => {
        const vigenteE = t.encontros.find((e) => e.numero === t.vigente);
        return vigenteE ? (
          <CardSemana
            key={t.rotulo ?? "ciclo"}
            turma={t}
            itens={porEncontro.get(vigenteE.numero) ?? []}
            indice={i}
            lidos={lidos}
          />
        ) : null;
      })}
      <BibliotecaLista
        materiais={[...todos.values()]}
        vigente={vigentes.length === 1 ? vigentes[0]! : null}
        lidos={lidos}
      />
    </section>
  );
}
