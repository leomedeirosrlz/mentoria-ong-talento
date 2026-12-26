"use client";

import { Collapsible } from "@base-ui/react/collapsible";
import { CaretDown } from "@phosphor-icons/react";
import { useState, type ReactNode } from "react";
import { ConquistaEmblema } from "@/components/conquista-emblema";
import { ConquistasNovas } from "@/components/conquistas/conquistas-novas";
import { proximaConquista, type Fonte } from "@/components/conquistas/novas";
import { estadoFaixa, FaixaDetalhe } from "@/components/faixa-detalhe";
import { DetalheConquista, DetalheFutura } from "@/components/selos/detalhes";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { formatDate } from "@/lib/ciclo";
import type {
  Conquista,
  ConquistaFutura,
  NiveisJornada,
} from "@/lib/conquistas";
import {
  agruparConquistas,
  grupoDaConquista,
  type GrupoConquistas,
} from "@/lib/conquistas-grupos";
import type { OpcaoSelo } from "@/lib/selos-perfil";
import { cn } from "@/lib/utils";

/** Conquistas num cartão curto: o nível com a barra do próximo e uma
 *  linha por grupo, fechada. Toda peça abre o detalhe. */

const PAINEL = "collapsible-motion [&[hidden]:not([hidden='until-found'])]:hidden";

const PARADA = {
  pausada: "Sua dupla está pausada: a contagem volta com os encontros.",
  encerrada: "Sua dupla foi encerrada: o nível fica com você.",
} as const;

/** O tile da peça na grade: o tile inteiro é o gatilho do detalhe. */
function Tile({
  peca,
  titulo,
  leitor,
  children,
  apagado = false,
}: {
  peca: ReactNode;
  titulo: string;
  /** data ou o que falta: só para o leitor de tela, quem vê abre o detalhe */
  leitor: string;
  children: ReactNode;
  apagado?: boolean;
}) {
  return (
    <Dialog>
      <DialogTrigger className="flex h-full w-full cursor-pointer flex-col items-center gap-1.5 rounded-lg px-1 py-2 text-center outline-none transition-colors hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring">
        <span className="grid h-16 place-items-center">{peca}</span>
        <span className={cn("text-xs leading-tight", apagado && "text-muted-foreground")}>
          {titulo}
        </span>
        <span className="sr-only">{leitor}</span>
      </DialogTrigger>
      <DialogContent size="sm">{children}</DialogContent>
    </Dialog>
  );
}

const GRADE = "grid grid-cols-3 gap-x-1 gap-y-2 sm:grid-cols-4";

function Pecas({ grupo }: { grupo: GrupoConquistas }) {
  return (
    <div className="space-y-2 pb-3">
      {grupo.ganhas.length > 0 && (
        <ul aria-label="Estante" className={GRADE}>
          {grupo.ganhas.map((c) => (
            <li key={c.chave} className="min-w-0">
              <Tile
                titulo={c.titulo}
                leitor={c.data ? `Conquistada em ${formatDate(c.data)}` : "Conquistada"}
                peca={<ConquistaEmblema glifo={c.glifo} tom={c.tom} size={64} />}
              >
                <DetalheConquista c={c} />
              </Tile>
            </li>
          ))}
        </ul>
      )}
      {grupo.faltam.length > 0 && (
        <ul aria-label="Ainda por vir" className={GRADE}>
          {grupo.faltam.map((f) => (
            <li key={f.chave} className="min-w-0">
              <Tile
                apagado
                titulo={f.titulo}
                leitor={`Ainda por vir. ${f.linha ?? f.criterio}`}
                peca={
                  <ConquistaEmblema
                    glifo={f.glifo}
                    tom={f.tom}
                    size={52}
                    estado="futuro"
                    // silhueta: a forma aparece, o desenho fica para quando chegar
                    className="brightness-0 opacity-15! dark:invert"
                  />
                }
              >
                <DetalheFutura f={f} />
              </Tile>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** As 4 faixas em fila, o estado sempre em texto embaixo. */
function ReguaFaixas({ nivel }: { nivel: NiveisJornada }) {
  return (
    <ol aria-label="Faixas de nível" className="grid grid-cols-4 gap-1 pt-2">
      {nivel.faixas.map((f) => (
        <li key={f.chave} className="min-w-0">
          <Dialog>
            <DialogTrigger className="flex h-full w-full cursor-pointer flex-col items-center gap-1.5 rounded-lg px-1 py-2 text-center outline-none transition-colors hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring">
              <ConquistaEmblema
                glifo={f.glifo}
                tom={f.tom}
                size={48}
                estado={f.estado === "futuro" ? "futuro" : "ganho"}
              />
              <span className="text-xs leading-tight">{f.titulo}</span>
              <span className="text-xs text-muted-foreground sm:text-[11px]">
                {estadoFaixa(f, nivel)}
              </span>
            </DialogTrigger>
            <DialogContent size="sm">
              <FaixaDetalhe f={f} nivel={nivel} />
            </DialogContent>
          </Dialog>
        </li>
      ))}
    </ol>
  );
}

function Nivel({ nivel }: { nivel: NiveisJornada }) {
  const atual = nivel.faixas.find((f) => f.chave === nivel.atual) ?? null;
  // antes de a jornada começar, a peça em destaque é o Início, apagado
  const vitrine = atual ?? nivel.faixas[0];
  const prox = nivel.proximo;
  const faixa = prox ? nivel.faixas.find((f) => f.chave === prox.chave) : null;
  // uma barra só: a dos encontros, ou a do tempo quando eles já bastam
  const barra =
    prox &&
    (prox.dias && prox.encontros.atual >= prox.encontros.alvo
      ? { rotulo: "Tempo de programa", ...prox.dias }
      : { rotulo: nivel.sessao ? "Sessões" : "Encontros", ...prox.encontros });

  return (
    <Collapsible.Root>
      {/* o gatilho se estica sobre o bloco: o toque vale na barra e na linha */}
      <div className="relative py-1">
        <div className="flex items-center gap-4">
          <ConquistaEmblema
            glifo={vitrine.glifo}
            tom={vitrine.tom}
            size={76}
            estado={atual ? "ganho" : "futuro"}
            movimento="vivo"
          />
          <div className="min-w-0 flex-1">
            <Collapsible.Trigger className="group flex w-full cursor-pointer items-center gap-2 text-left outline-none after:absolute after:inset-0 after:rounded-lg focus-visible:after:ring-2 focus-visible:after:ring-ring">
              <span className="min-w-0 flex-1 text-[1.75rem] leading-tight font-semibold tracking-tight sm:text-[2rem]">
                <span className="sr-only">{atual ? "Seu nível " : "Primeiro nível "}</span>
                {vitrine.titulo}
              </span>
              <CaretDown
                size={16}
                aria-hidden
                className="shrink-0 text-muted-foreground transition-transform duration-150 group-data-[panel-open]:rotate-180"
              />
            </Collapsible.Trigger>
            {barra && (
              <div
                role="progressbar"
                aria-label={`${barra.rotulo}: ${barra.atual} de ${barra.alvo}`}
                aria-valuemin={0}
                aria-valuemax={barra.alvo}
                aria-valuenow={barra.atual}
                className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted"
              >
                <div
                  className="fill-grow h-full rounded-full bg-[var(--destaque)]"
                  style={{ width: `${Math.min(100, (barra.atual / Math.max(1, barra.alvo)) * 100)}%` }}
                />
              </div>
            )}
        <p className="mt-1.5 text-sm leading-snug">
          {!faixa
            ? "Jornada completa: você chegou à última faixa."
            : prox!.falta
              ? `${prox!.falta} para ${faixa.titulo}`
              : nivel.parada
                ? PARADA[nivel.parada]
                : `Próximo nível: ${faixa.titulo}`}
        </p>
          </div>
        </div>
      </div>
      <Collapsible.Panel className={PAINEL}>
        <ReguaFaixas nivel={nivel} />
      </Collapsible.Panel>
    </Collapsible.Root>
  );
}

/** "Faltam 4 encontros para Metade do caminho". */
function linhaDaProxima(f: ConquistaFutura): string {
  const linha = f.linha?.replace(/ com (o )?seu mentor$/, "");
  return linha && /^Falta/.test(linha)
    ? `${linha} para ${f.titulo}`
    : `Próxima: ${f.titulo}`;
}

export function ConquistasCard({
  dono,
  conquistas,
  futuras,
  nivel,
  fontes,
  opcoes,
  escolhidas,
}: {
  dono: string;
  conquistas: Conquista[];
  /** a área das que vêm; vazia quando tudo foi conquistado */
  futuras: ConquistaFutura[];
  nivel: NiveisJornada | null;
  fontes: Fonte[];
  /** o que o jovem pode pôr no perfil, e o que já está lá */
  opcoes: OpcaoSelo[];
  escolhidas: string[];
}) {
  const grupos = agruparConquistas(conquistas, futuras);
  const proxima = proximaConquista(futuras);
  const grupoDaProxima = proxima ? grupoDaConquista(proxima.chave) : null;
  const [aberto, setAberto] = useState<string | null>(null);

  return (
    <section
      id="conquistas"
      className="scroll-mt-20 rounded-xl bg-card px-4 pt-2 pb-1 shadow-[var(--shadow-border)] sm:px-6"
    >
      {/* altura reservada: o aviso chega depois e não pode empurrar a página */}
      <div className="flex min-h-12 items-center justify-between gap-2">
        <h2 className="min-w-0 truncate text-lg font-semibold tracking-tight">
          Conquistas
        </h2>
        <ConquistasNovas
          compacto
          dono={dono}
          conquistas={conquistas}
          futuras={futuras}
          nivel={nivel}
          fontes={fontes}
          perfil={{ escolhidas, opcoes }}
          aoComemorar={(chaves) => {
            const chave = chaves.find((c) => !c.startsWith("nivel:"));
            if (chave) setAberto(grupoDaConquista(chave));
          }}
          className="shrink-0"
        />
      </div>

      {nivel && <Nivel nivel={nivel} />}

      <ul aria-label="Grupos de conquistas" className="divide-y divide-border/60 border-t border-border/60">
        {grupos.map((g) => (
          <li key={g.id}>
            <Collapsible.Root
              open={aberto === g.id}
              onOpenChange={(o) => setAberto(o ? g.id : null)}
            >
              <Collapsible.Trigger className="group flex min-h-13 w-full cursor-pointer flex-col justify-center rounded-md py-1.5 text-left outline-none transition-colors hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring">
                <span className="flex w-full items-center gap-2">
                  <span className="min-w-0 flex-1 text-sm font-semibold">{g.nome}</span>
                  <span aria-hidden className="flex shrink-0 -space-x-1">
                    {g.ganhas.slice(-4).map((c) => (
                      <ConquistaEmblema
                        key={c.chave}
                        glifo={c.glifo}
                        tom={c.tom}
                        size={28}
                        movimento="quieto"
                      />
                    ))}
                  </span>
                  <span className="w-12 shrink-0 text-right text-sm tabular-nums">
                    {g.ganhas.length} de {g.ganhas.length + g.faltam.length}
                  </span>
                  <CaretDown
                    size={14}
                    aria-hidden
                    className="shrink-0 text-muted-foreground transition-transform duration-150 group-data-[panel-open]:rotate-180"
                  />
                </span>
                {proxima && grupoDaProxima === g.id && (
                  <span className="text-xs text-muted-foreground">{linhaDaProxima(proxima)}</span>
                )}
              </Collapsible.Trigger>
              <Collapsible.Panel className={PAINEL}>
                <Pecas grupo={g} />
              </Collapsible.Panel>
            </Collapsible.Root>
          </li>
        ))}
      </ul>
    </section>
  );
}
