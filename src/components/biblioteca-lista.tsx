"use client";

import { useEffect, useId, useMemo, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { Collapsible } from "@base-ui/react/collapsible";
import {
  ArrowSquareOut,
  CaretDown,
  Check,
  MagnifyingGlass,
} from "@phosphor-icons/react";
import { AUDIENCIA_LABEL, audienciasDe, hrefMaterial, refDoMaterial } from "@/lib/materiais";
import { LinkComLeitura } from "@/components/material-leitura";
import { trackProduto } from "@/components/produto-telemetry";
import { sistemaDoDoc } from "@/lib/como-conduzir";
import type { Material } from "@/lib/types";
import { cn } from "@/lib/utils";
import { fuzzyMatch } from "@/lib/fuzzy";
import { useBuscaAntesDeHidratar } from "@/lib/use-busca-antes-de-hidratar";
import { Badge } from "@/components/ui/badge";
import { useDesktop } from "@/lib/use-desktop";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MaterialActions, MaterialMenu } from "@/components/material-actions";
import { MaterialCard, TIPO_ICONE } from "@/components/material-card";
import {
  BibliotecaViewToggle,
  useViewBiblioteca,
} from "@/components/biblioteca-view-toggle";
import { HighlightText } from "@/components/highlight-text";

// Biblioteca em seções por categoria (REALIZA-250): a lista única da
// REALIZA-210 misturava guia, modelo, roteiro e link — a coordenação não
// achava por tipo. Cada material cai em exatamente uma seção derivada de
// `tipo`; o encontro segue meta discreto da linha e a busca filtra dentro
// das seções (a que ficar vazia some). Ordem dentro de cada seção:
// encontro → ordem → título.

// TIPO_ICONE vem do material-card (a mesma anatomia de ícone nas duas
// views); o TIPO_LABEL daqui é a versão capitalizada da meta visível —
// o do card é minúsculo porque só serve ao sr-only
const TIPO_LABEL = {
  guia: "Guia",
  template: "Modelo",
  conteudo: "Conteúdo",
  link: "Link",
} as const;

/** Seções da biblioteca na ordem de leitura — todo `tipo` tem uma casa:
 *  o material aparece em exatamente uma categoria, sem sobrar fora. */
const CATEGORIAS: { tipo: Material["tipo"]; rotulo: string }[] = [
  { tipo: "guia", rotulo: "Guias" },
  { tipo: "template", rotulo: "Modelos" },
  { tipo: "conteudo", rotulo: "Conteúdos e roteiros" },
  { tipo: "link", rotulo: "Links" },
];

function ordena(a: Material, b: Material): number {
  const ea = a.encontro_num ?? 0;
  const eb = b.encontro_num ?? 0;
  return ea - eb || a.ordem - b.ordem || a.titulo.localeCompare(b.titulo, "pt-BR");
}

/** Contagem ao lado do título da seção: o dígito é decorativo (aria-hidden)
 *  e o leitor de tela ouve "N itens" — sem o sr-only o número colava no
 *  rótulo ("Guias2", "Todos os materiais de apoio33"). O espaço dentro do
 *  sr-only é o separador do nome acessível. Exportada: o acervo do jovem
 *  usa a mesma contagem nos grupos colapsáveis (528). */
export function ContagemTitulo({ n }: { n: number }) {
  return (
    <span className="ml-1.5 font-normal tabular-nums text-muted-foreground">
      <span aria-hidden>{n}</span>
      <span className="sr-only"> {n === 1 ? "1 item" : `${n} itens`}</span>
    </span>
  );
}

/** "Guia · Encontro 3" — a meta tabular da linha e da linha do card. */
function metaTexto(m: Material): string {
  return [
    TIPO_LABEL[m.tipo],
    m.encontro_num != null ? `Encontro ${m.encontro_num}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** Selos da meta — "instrumento oficial" (doc de instrumento ao vivo,
 *  REALIZA-386), "desta semana" (encontro vigente do mentor) e "lido"
 *  (0196). Compartilhados entre a linha e a linha do card. */
function SelosMaterial({
  m,
  vigente,
  lido,
}: {
  m: Material;
  vigente: number | null;
  lido: boolean;
}) {
  const ehDoc = m.path?.startsWith("doc:") ?? false;
  const ehInstrumento = ehDoc && sistemaDoDoc(m.path!.slice(4)) != null;
  const desta = vigente != null && m.encontro_num === vigente;
  return (
    <>
      {ehInstrumento && (
        <Badge variant="outline" className="text-[11px]">
          instrumento oficial
        </Badge>
      )}
      {desta && (
        <Badge variant="outline" className="text-[11px]">
          desta semana
        </Badge>
      )}
      {lido && (
        <Badge variant="outline" className="gap-1 text-[11px]">
          <Check size={10} aria-hidden />
          lido
        </Badge>
      )}
    </>
  );
}

/** Selos da coordenação: audiência (quando não é "todos") e "sem
 *  conteúdo" do material sem destino. Na linha ficam antes do ⋯; no
 *  card a audiência entra na meta e o "sem conteúdo" já sai no badge
 *  trailing do próprio card (semDestino) — mostrarDestino=false evita
 *  o selo duplicado. */
function SelosCoord({
  m,
  temDestino,
  mostrarDestino = true,
}: {
  m: Material;
  temDestino: boolean;
  mostrarDestino?: boolean;
}) {
  const aud = audienciasDe(m);
  return (
    <>
      {!aud.includes("todos") && (
        <Badge
          variant="outline"
          className="hidden gap-1 text-xs sm:inline-flex"
        >
          {aud.map((a) => AUDIENCIA_LABEL[a]).join(" · ")}
        </Badge>
      )}
      {mostrarDestino && !temDestino && (
        <Badge variant="outline" className="text-xs text-muted-foreground">
          sem conteúdo
        </Badge>
      )}
    </>
  );
}

export function Linha({
  m,
  ehCoord,
  maxEncontro,
  vigente,
  indice,
  marca,
  lido = false,
  docBase = "/materiais/documento",
  menu = null,
  rastrear = true,
}: {
  m: Material;
  ehCoord: boolean;
  /** teto do select "vincular ao encontro" — só entra quando ehCoord; o
   *  acervo do jovem reutiliza a linha sem régua de publicação. */
  maxEncontro?: number;
  vigente: number | null;
  indice: number;
  /** busca ativa — marca os trechos casados no título e na descrição */
  marca?: string;
  /** leitura já registrada (0196) — estado do item inteiro + selo "lido" */
  lido?: boolean;
  /** casa dos documentos nativos — a do acervo do jovem é outra rota. */
  docBase?: string;
  /** ⋯ de leitura (MaterialMenu) no fim da linha — simétrico ao canto do
   *  card; pra coord o bloco ehCoord + MaterialActions segue valendo. */
  menu?: ReactNode;
  /** marca a leitura no clique (staff); a linha do jovem mantém a âncora
   *  simples, como no card dele. */
  rastrear?: boolean;
}) {
  const Icone = TIPO_ICONE[m.tipo];
  // arquivo oficial ganha da url externa; "doc:<slug>" é documento nativo
  // (página do app); sem os três o material ainda não chegou ("em breve"
  // pro leitor, "sem conteúdo" pra coord que publica)
  const ehDoc = m.path?.startsWith("doc:") ?? false;
  const href = hrefMaterial(m, docBase);
  const meta = metaTexto(m);

  const corpo = (
    <>
      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-muted/70 text-muted-foreground">
        <Icone size={17} aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        {/* já lido é o selo na meta; cinza e sublinhado pareciam desativado */}
        <span className="block text-sm font-medium">
          {marca ? <HighlightText texto={m.titulo} query={marca} /> : m.titulo}
        </span>
        {m.descricao && (
          <span className="mt-0.5 line-clamp-2 block text-xs text-muted-foreground">
            {marca ? (
              <HighlightText texto={m.descricao} query={marca} />
            ) : (
              m.descricao
            )}
          </span>
        )}
        <span className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
          {meta}
          <SelosMaterial m={m} vigente={vigente} lido={lido} />
        </span>
      </span>
    </>
  );
  const cls = "flex min-h-11 min-w-0 flex-1 items-center gap-x-3 px-0 py-3";
  const linkCls = cn(
    cls,
    "-mx-2 rounded-lg px-2 transition-colors hover:bg-muted/50 active:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
  );
  const seta = !ehCoord && !ehDoc && (
    <ArrowSquareOut
      size={17}
      aria-hidden
      className="shrink-0 text-muted-foreground"
    />
  );

  return (
    <li
      className="animate-enter flex items-center gap-2"
      style={{ "--i": Math.min(indice, 10) } as CSSProperties}
    >
      {href ? (
        rastrear ? (
          <LinkComLeitura
            materialRef={refDoMaterial(m)}
            href={href}
            externo={!ehDoc}
            className={linkCls}
          >
            {corpo}
            {seta}
          </LinkComLeitura>
        ) : (
          <a
            href={href}
            {...(!ehDoc
              ? { target: "_blank", rel: "noopener noreferrer" }
              : {})}
            className={linkCls}
          >
            {corpo}
            {seta}
          </a>
        )
      ) : (
        <div className={cls}>
          {corpo}
          {!ehCoord && (
            <span className="shrink-0 text-xs text-muted-foreground">em breve</span>
          )}
        </div>
      )}
      {ehCoord ? (
        <span className="flex shrink-0 items-center gap-2">
          <SelosCoord m={m} temDestino={href != null} />
          <MaterialActions material={m} maxEncontro={maxEncontro} />
        </span>
      ) : (
        menu
      )}
    </li>
  );
}

/** Painel colapsável das seções (528) — o idioma do repo: altura anima
 *  via --collapsible-panel-height (a exceção sancionada da spec 028) e
 *  `hidden="until-found"` deixa o find-in-page do browser revelar item
 *  dentro de seção fechada. */
const PAINEL_COLAPSAVEL =
  "h-[var(--collapsible-panel-height)] overflow-hidden transition-[height] duration-150 data-ending-style:h-0 data-starting-style:h-0 [&[hidden]:not([hidden='until-found'])]:hidden";

export function BibliotecaLista({
  materiais,
  ehCoord = false,
  maxEncontro = 16,
  vigente = null,
  titulo = "Todos os materiais de apoio",
  lidos,
  recolhidaNoCelular = false,
}: {
  materiais: Material[];
  ehCoord?: boolean;
  maxEncontro?: number;
  /** encontro da semana (mentor) — marca as linhas dele. */
  vigente?: number | null;
  titulo?: string;
  /** refs já lidas pelo usuário (0196) — selo "lido" na linha. */
  lidos?: Set<string>;
  /** abre as seções dobradas no celular: o mentor já tem o encontro da
   *  semana em cima, e o acervo inteiro aberto virava 5 telas de rolagem. */
  recolhidaNoCelular?: boolean;
}) {
  const desktop = useDesktop();
  const abertaDeInicio = desktop || !recolhidaNoCelular;
  const [busca, setBusca] = useState("");
  const refBusca = useBuscaAntesDeHidratar(setBusca);
  const [view] = useViewBiblioteca("staff");
  const baseId = useId();
  // seções colapsáveis (528): o estado mora AQUI, fora da subárvore
  // re-keyed por `${qt}:${view}` — um Collapsible não-controlado dentro
  // dela perderia o aberto/fechado a cada tecla da busca. Guarda só o que
  // a pessoa mexeu; a busca força aberto pra nenhum hit ficar invisível.
  const [escolhas, setEscolhas] = useState<
    ReadonlyMap<Material["tipo"], boolean>
  >(() => new Map());
  const alternaSecao = (tipo: Material["tipo"], aberta: boolean) =>
    setEscolhas((s) => new Map(s).set(tipo, aberta));
  const buscaQ = busca.trim();
  // adoção (0197): emite o gesto depois de 800ms parado — cada tecla não é
  // uma busca; o texto nunca sai daqui (só o comprimento, zero conteúdo)
  useEffect(() => {
    if (!buscaQ) return;
    const t = setTimeout(() => trackProduto("busca", { len: buscaQ.length }), 800);
    return () => clearTimeout(t);
  }, [buscaQ]);
  const ordenados = useMemo(() => [...materiais].sort(ordena), [materiais]);
  const qt = buscaQ;
  // busca fuzzy (REALIZA-391): título, descrição e o tipo visível pesquisam;
  // o score do melhor campo ranqueia dentro de cada seção
  const scoreDe = (m: Material) =>
    qt
      ? Math.max(
          ...[m.titulo, m.descricao, TIPO_LABEL[m.tipo]].map(
            (t) => (t ? (fuzzyMatch(qt, t)?.score ?? 0) : 0)
          )
        )
      : 0;
  const visiveis = qt
    ? ordenados
        .filter((m) => scoreDe(m) > 0)
        .sort((a, b) => scoreDe(b) - scoreDe(a) || ordena(a, b))
    : ordenados;

  return (
    <section aria-labelledby="biblioteca-titulo" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 id="biblioteca-titulo" className="text-base font-semibold">
          {titulo}
          <ContagemTitulo n={materiais.length} />
        </h2>
        <div className="flex w-full items-center gap-2 sm:w-auto">
          <BibliotecaViewToggle superficie="staff" total={materiais.length} />
          {materiais.length > 6 && (
            <label className="relative min-w-0 flex-1 sm:w-72 sm:flex-none">
              <span className="sr-only">Buscar material de apoio</span>
              <MagnifyingGlass
                size={15}
                aria-hidden
                className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                ref={refBusca}
                type="search"
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder="Buscar material"
                className="pl-8"
              />
            </label>
          )}
        </div>
      </div>
      {visiveis.length === 0 ? (
        <div className="border-t border-border/60 py-8 text-center text-sm text-muted-foreground">
          <p>Nenhum material com “{busca.trim()}”.</p>
          <Button variant="outline" className="mt-3" onClick={() => setBusca("")}>
            Limpar busca
          </Button>
        </div>
      ) : (
        // re-key na busca e na view: as seções remontam e a entrada anima
        // (convenção de movimento — troca de filtro nunca é repaint seco).
        // O estado do collapse NÃO mora aqui dentro — ver `escolhas` acima
        <div key={`${qt}:${view}`} className="space-y-1">
          {CATEGORIAS.map(({ tipo, rotulo }) => {
            const itens = visiveis.filter((m) => m.tipo === tipo);
            if (itens.length === 0) return null;
            // o servidor não sabe a largura da tela: o CSS já esconde no
            // celular antes da hidratação, sem abrir e fechar na frente
            const dobraPorCss =
              recolhidaNoCelular && !qt && !escolhas.has(tipo);
            return (
              <section key={tipo} aria-labelledby={`${baseId}-${tipo}`}>
                <Collapsible.Root
                  open={Boolean(qt) || (escolhas.get(tipo) ?? abertaDeInicio)}
                  onOpenChange={(o) => alternaSecao(tipo, o)}
                >
                  {/* o trigger mora DENTRO do h3 — button é phrasing
                      content, então a região segue nomeada por heading
                      de verdade e o alvo de toque cobre a linha toda */}
                  <h3 id={`${baseId}-${tipo}`} className="text-sm font-semibold">
                    <Collapsible.Trigger className="group flex min-h-11 w-full items-center gap-1.5 rounded-lg px-2 -mx-2 text-left transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:pointer-fine:min-h-8">
                      <span className="min-w-0 flex-1">
                        {rotulo}
                        <ContagemTitulo n={itens.length} />
                      </span>
                      <CaretDown
                        size={14}
                        aria-hidden
                        className={cn(
                          "shrink-0 text-muted-foreground transition-transform group-data-[panel-open]:rotate-180",
                          dobraPorCss && "max-md:!rotate-0"
                        )}
                      />
                    </Collapsible.Trigger>
                  </h3>
                  <Collapsible.Panel
                    hiddenUntilFound
                    className={cn(
                      "mt-2",
                      PAINEL_COLAPSAVEL,
                      dobraPorCss && "max-md:hidden"
                    )}
                  >
                    {view === "list" ? (
                      <ul className="divide-y divide-border/60 border-t border-border/60">
                        {itens.map((m, i) => (
                          <Linha
                            key={m.id}
                            m={m}
                            ehCoord={ehCoord}
                            maxEncontro={maxEncontro}
                            vigente={vigente}
                            indice={i}
                            marca={qt || undefined}
                            lido={lidos?.has(refDoMaterial(m))}
                            menu={<MaterialMenu material={m} />}
                          />
                        ))}
                      </ul>
                    ) : (
                      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                        {itens.map((m, i) => (
                          <MaterialCard
                            key={m.id}
                            m={m}
                            className="animate-enter"
                            style={{ "--i": Math.min(i, 10) } as CSSProperties}
                            marca={qt || undefined}
                            rastrear
                            lido={lidos?.has(refDoMaterial(m))}
                            semDestino={ehCoord ? "sem conteúdo" : "em breve"}
                            acoes={
                              ehCoord ? (
                                <MaterialActions
                                  material={m}
                                  maxEncontro={maxEncontro}
                                />
                              ) : (
                                <MaterialMenu material={m} />
                              )
                            }
                            acoesSempre={ehCoord}
                            meta={
                              <span className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                                {metaTexto(m)}
                                <SelosMaterial
                                  m={m}
                                  vigente={vigente}
                                  lido={lidos?.has(refDoMaterial(m)) ?? false}
                                />
                                {ehCoord && (
                                  <SelosCoord
                                    m={m}
                                    temDestino={hrefMaterial(m) != null}
                                    mostrarDestino={false}
                                  />
                                )}
                              </span>
                            }
                          />
                        ))}
                      </div>
                    )}
                  </Collapsible.Panel>
                </Collapsible.Root>
              </section>
            );
          })}
        </div>
      )}
    </section>
  );
}
