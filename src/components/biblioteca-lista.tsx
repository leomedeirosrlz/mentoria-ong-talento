"use client";

import { Collapsible } from "@base-ui/react/collapsible";
import {
  ArrowSquareOut,
  BookOpen,
  CalendarBlank,
  CaretDown,
  ChatCircleText,
  Check,
  ClipboardText,
  Copy,
  FileText,
  LinkSimple,
  ListChecks,
  type Icon,
} from "@phosphor-icons/react";
import type { ReactNode } from "react";
import {
  AUDIENCIA_LABEL,
  audienciasDe,
  hrefMaterial,
  refDoMaterial,
} from "@/lib/materiais";
import { sistemaDoDoc } from "@/lib/como-conduzir";
import type { Material } from "@/lib/types";
import { cn } from "@/lib/utils";
import { toast } from "@/lib/toast";
import { Button } from "@/components/ui/button";
import { escolha } from "@/components/ui/escolha";
import { LinkComLeitura } from "@/components/material-leitura";
import { MaterialActions, MaterialMenu } from "@/components/material-actions";
import { HighlightText } from "@/components/highlight-text";
import { separarAcervo, usoDe, type Uso } from "@/components/biblioteca-acervo";
import { useLembrado } from "@/components/materiais-volta";

const ICONE: Record<Uso, Icon> = {
  roteiro: ListChecks,
  mensagem: ChatCircleText,
  instrumento: ClipboardText,
  cronograma: CalendarBlank,
  guia: BookOpen,
  link: LinkSimple,
  apoio: FileText,
};

/** O que muda de uma casa para outra (coordenação, mentor, jovem). */
export type LinhaOpcoes = {
  ehCoord?: boolean;
  /** teto do "vincular ao encontro" da coordenação */
  maxEncontro?: number;
  /** refs já lidas pela pessoa */
  lidos?: Set<string>;
  docBase?: string;
  /** o jovem não mede leitura nem busca */
  rastrear?: boolean;
  /** texto pronto de cada mensagem, por slug do documento */
  mensagens?: Record<string, string>;
};

async function copiarMensagem(texto: string) {
  try {
    await navigator.clipboard.writeText(texto);
    toast.success("Mensagem copiada.");
  } catch {
    toast.error("Não consegui copiar a mensagem.");
  }
}

export function Linha({
  m,
  marca,
  comEncontro = false,
  ehCoord = false,
  maxEncontro,
  lidos,
  docBase = "/materiais/documento",
  rastrear = true,
  mensagens,
}: LinhaOpcoes & {
  m: Material;
  /** busca ativa: marca o trecho casado */
  marca?: string;
  /** fora da faixa de encontros a linha diz de qual encontro é */
  comEncontro?: boolean;
}) {
  const Icone = ICONE[usoDe(m)];
  const ehDoc = m.path?.startsWith("doc:") ?? false;
  const href = hrefMaterial(m, docBase);
  const lido = lidos?.has(refDoMaterial(m)) ?? false;
  const aud = audienciasDe(m);
  const mensagem = ehDoc ? mensagens?.[m.path!.slice(4)] : undefined;
  // a descrição só entra quando foi ela que respondeu à busca
  const descricao =
    marca && m.descricao && !m.titulo.toLowerCase().includes(marca.toLowerCase())
      ? m.descricao
      : null;
  const apoio = [
    comEncontro && m.encontro_num != null && `${m.encontro_num}º encontro`,
    ehDoc && sistemaDoDoc(m.path!.slice(4)) != null && "instrumento oficial",
    m.path === "doc:mensagem-indicadas" && "para quem o jovem indicou",
    ehCoord && !aud.includes("todos") && aud.map((a) => AUDIENCIA_LABEL[a]).join(", "),
  ].filter(Boolean);

  const corpo = (
    <>
      <Icone size={20} aria-hidden className="shrink-0 text-muted-foreground" />
      <span className="min-w-0 flex-1">
        <span className="block text-sm">
          {marca ? <HighlightText texto={m.titulo} query={marca} /> : m.titulo}
        </span>
        {descricao && (
          <span className="mt-0.5 line-clamp-1 block text-xs text-muted-foreground">
            <HighlightText texto={descricao} query={marca!} />
          </span>
        )}
        {apoio.length > 0 && (
          <span className="mt-0.5 block text-xs text-muted-foreground">
            {apoio.join(" · ")}
          </span>
        )}
      </span>
      {lido && (
        <span className="shrink-0 text-muted-foreground" title="Lido">
          <Check size={15} aria-hidden />
          <span className="sr-only">Lido</span>
        </span>
      )}
      {!href && (
        <span className="shrink-0 text-xs text-muted-foreground">
          {ehCoord ? "sem conteúdo" : "em breve"}
        </span>
      )}
      {href && !ehDoc && (
        <ArrowSquareOut size={16} aria-hidden className="shrink-0 text-muted-foreground" />
      )}
    </>
  );
  const cls = "flex min-h-12 min-w-0 flex-1 items-center gap-3 py-2";
  const linkCls = cn(
    cls,
    "-mx-2 rounded-lg px-2 transition-colors hover:bg-muted/50 active:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
  );

  return (
    <li className="flex items-center gap-2">
      {!href ? (
        <div className={cls}>{corpo}</div>
      ) : rastrear ? (
        <LinkComLeitura
          materialRef={refDoMaterial(m)}
          href={href}
          externo={!ehDoc}
          className={linkCls}
        >
          {corpo}
        </LinkComLeitura>
      ) : (
        <a
          href={href}
          {...(!ehDoc ? { target: "_blank", rel: "noopener noreferrer" } : {})}
          className={linkCls}
        >
          {corpo}
        </a>
      )}
      {mensagem && (
        <Button
          variant="outline"
          size="sm"
          className="min-h-11 shrink-0 md:pointer-fine:min-h-9"
          aria-label={`Copiar mensagem: ${m.titulo}`}
          onClick={() => copiarMensagem(mensagem)}
        >
          <Copy aria-hidden />
          Copiar
        </Button>
      )}
      {/* o doc herdado do guia não existe no catálogo: não há o que editar */}
      {ehCoord && !m.id.startsWith("doc-") ? (
        <MaterialActions material={m} maxEncontro={maxEncontro} />
      ) : (
        <MaterialMenu material={m} docBase={docBase} />
      )}
    </li>
  );
}

export function ListaMateriais({
  itens,
  ...opcoes
}: LinhaOpcoes & { itens: Material[]; marca?: string; comEncontro?: boolean }) {
  return (
    <ul className="divide-y divide-border/60">
      {itens.map((m) => (
        <Linha key={m.id} m={m} {...opcoes} />
      ))}
    </ul>
  );
}

export function Grupo({
  titulo,
  n,
  aberto,
  aoMudar,
  children,
}: {
  titulo: string;
  n: number;
  aberto: boolean;
  aoMudar: (aberto: boolean) => void;
  children: ReactNode;
}) {
  return (
    <Collapsible.Root
      open={aberto}
      onOpenChange={aoMudar}
      className="border-t border-border/60"
    >
      <h3 className="text-lg font-semibold tracking-tight">
        <Collapsible.Trigger className="group flex min-h-13 w-full items-center gap-2 rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <span className="min-w-0 flex-1">
            {titulo}
            <span className="ml-2 text-sm font-normal tabular-nums text-muted-foreground">
              <span aria-hidden>{n}</span>
              <span className="sr-only"> {n === 1 ? "1 item" : `${n} itens`}</span>
            </span>
          </span>
          <CaretDown
            size={16}
            aria-hidden
            className="shrink-0 text-muted-foreground transition-transform group-data-[panel-open]:rotate-180"
          />
        </Collapsible.Trigger>
      </h3>
      <Collapsible.Panel
        hiddenUntilFound
        className="h-[var(--collapsible-panel-height)] overflow-hidden transition-[height] duration-150 data-ending-style:h-0 data-starting-style:h-0 [&[hidden]:not([hidden='until-found'])]:hidden"
      >
        {children}
      </Collapsible.Panel>
    </Collapsible.Root>
  );
}

/** A biblioteca sem busca: a faixa de encontros e os dois grupos. */
export function BibliotecaLista({
  materiais,
  porEncontro = null,
  daVez = [],
  titulos,
  ...opcoes
}: LinhaOpcoes & {
  materiais: Material[];
  /** null = trilha sem encontros numerados (especialista) */
  porEncontro?: Map<number, Material[]> | null;
  /** números que os jovens da pessoa vão viver agora */
  daVez?: number[];
  titulos?: Map<number, string>;
}) {
  const [escolhido, setEscolhido] = useLembrado<number | null>("encontro", null);
  const [abertos, setAbertos] = useLembrado<Record<string, boolean>>("grupos", {});
  const faixa = porEncontro && porEncontro.size > 0;
  const { mensagens, apoio } = separarAcervo(materiais, !!faixa);
  const teto = faixa ? Math.max(opcoes.maxEncontro ?? 0, ...porEncontro.keys()) : 0;
  const doEscolhido = (escolhido != null && porEncontro?.get(escolhido)) || [];

  const grupo = (chave: string, titulo: string, itens: Material[], padrao = false) =>
    itens.length > 0 && (
      <Grupo
        titulo={titulo}
        n={itens.length}
        aberto={abertos[chave] ?? padrao}
        aoMudar={(a) => setAbertos((s) => ({ ...s, [chave]: a }))}
      >
        <ListaMateriais itens={itens} {...opcoes} />
      </Grupo>
    );

  return (
    <section aria-label="Biblioteca" className="max-w-3xl space-y-5">
      {faixa && (
        <div>
          <h2 className="text-lg font-semibold tracking-tight">Todos os encontros</h2>
          <div className="-mx-1 mt-2 grid grid-cols-8 gap-0.5 sm:mx-0 sm:gap-1.5 lg:grid-cols-16">
            {Array.from({ length: teto }, (_, i) => i + 1).map((n) => {
              const vez = daVez.includes(n);
              return (
                <button
                  key={n}
                  type="button"
                  aria-pressed={escolhido === n}
                  aria-label={`${n}º encontro${vez ? ", o da vez" : ""}`}
                  onClick={() => setEscolhido(escolhido === n ? null : n)}
                  className={cn(
                    escolha(escolhido === n),
                    "h-11 min-w-0 cursor-pointer px-0 text-sm tabular-nums",
                    vez && "font-semibold",
                    vez && escolhido !== n && "bg-[var(--destaque-suave)]"
                  )}
                >
                  {n}
                </button>
              );
            })}
          </div>
          {escolhido != null && (
            <div className="mt-3">
              <p className="text-xs text-muted-foreground">
                {[`${escolhido}º encontro`, titulos?.get(escolhido)]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              {doEscolhido.length > 0 ? (
                <ListaMateriais itens={doEscolhido} {...opcoes} />
              ) : (
                <p className="py-3 text-sm text-muted-foreground">
                  Nada publicado para esse encontro.
                </p>
              )}
            </div>
          )}
        </div>
      )}
      <div>
        {grupo("mensagens", "Para mandar ao jovem", mensagens)}
        {grupo("apoio", "Guias e apoio", apoio, !faixa)}
      </div>
    </section>
  );
}
