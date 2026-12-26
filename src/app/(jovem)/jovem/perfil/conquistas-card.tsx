"use client";

import type { CSSProperties, ReactNode } from "react";
import {
  placarDaEstante,
  proximaConquista,
} from "@/components/conquistas/novas";
import { ConquistaEmblema } from "@/components/conquista-emblema";
import {
  estadoFaixa,
  FaixaDetalhe,
  ProximoNivel,
} from "@/components/faixa-detalhe";
import { DetalheConquista, DetalheFutura } from "@/components/selos/detalhes";
import {
  Dialog,
  DialogContent,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Mais } from "@/components/ui/mais";
import { formatDate } from "@/lib/ciclo";
import type {
  Conquista,
  ConquistaFutura,
  NiveisJornada,
} from "@/lib/conquistas";
import type { OpcaoSelo } from "@/lib/selos-perfil";
import { cn } from "@/lib/utils";
import { EscolherSelos } from "./vitrine-selos";

/** "Suas conquistas": o primeiro olhar é o nível atual com a barra do
 *  próximo; depois a próxima conquista e a estante aberta, com o que ainda
 *  vem em silhueta. Toda peça abre o detalhe (critério, data, estado). */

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
      <DialogTrigger className="group flex h-full w-full cursor-pointer flex-col items-center gap-1.5 rounded-lg px-1 py-2 text-center outline-none transition-colors hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring">
        {peca}
        <span className={cn("text-xs leading-tight", apagado && "text-muted-foreground")}>
          {titulo}
        </span>
        <span className="sr-only">{leitor}</span>
      </DialogTrigger>
      <DialogContent size="sm">{children}</DialogContent>
    </Dialog>
  );
}

function ConquistaItem({ c }: { c: Conquista }) {
  return (
    <Tile
      titulo={c.titulo}
      leitor={c.data ? `Conquistada em ${formatDate(c.data)}` : "Conquistada"}
      peca={
        <ConquistaEmblema
          glifo={c.glifo}
          tom={c.tom}
          size={80}
          sizeClassName="size-20! sm:size-24!"
        />
      }
    >
      <DetalheConquista c={c} />
    </Tile>
  );
}

function FuturaItem({ f }: { f: ConquistaFutura }) {
  return (
    <Tile
      apagado
      titulo={f.titulo}
      leitor={`Ainda por vir. ${f.linha ?? f.criterio}`}
      peca={
        <ConquistaEmblema
          glifo={f.glifo}
          tom={f.tom}
          size={56}
          estado="futuro"
          // silhueta: a forma aparece, o desenho fica para quando chegar
          className="brightness-0 opacity-15! dark:invert"
        />
      }
    >
      <DetalheFutura f={f} />
    </Tile>
  );
}

function ProximaConquista({ f }: { f: ConquistaFutura }) {
  return (
    <Dialog>
      <DialogTrigger
        aria-label={`Próxima: ${f.titulo}. ${f.linha ?? f.criterio}`}
        className="mt-5 flex w-full cursor-pointer items-center gap-4 border-t border-border/60 pt-5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <ConquistaEmblema glifo={f.glifo} tom={f.tom} size={56} estado="proximo" />
        <span className="min-w-0 flex-1">
          <span className="block text-lg leading-tight font-semibold tracking-tight">
            Próxima: {f.titulo}
          </span>
          <span className="mt-1 block text-sm">{f.linha ?? f.criterio}</span>
          {f.progresso && (
            <span aria-hidden className="mt-2 block h-2 overflow-hidden rounded-full bg-muted">
              <span
                className="fill-grow block h-full rounded-full bg-[var(--destaque)]"
                style={{
                  width: `${Math.min(100, (f.progresso.atual / Math.max(1, f.progresso.alvo)) * 100)}%`,
                }}
              />
            </span>
          )}
        </span>
      </DialogTrigger>
      <DialogContent size="sm">
        <DetalheFutura f={f} />
      </DialogContent>
    </Dialog>
  );
}

function NivelResumo({ nivel }: { nivel: NiveisJornada }) {
  const atual = nivel.faixas.find((f) => f.chave === nivel.atual) ?? null;
  // antes de a jornada começar, a peça em destaque é o Início, apagado
  const vitrine = atual ?? nivel.faixas[0];
  const proxFaixa = nivel.proximo
    ? (nivel.faixas.find((f) => f.chave === nivel.proximo!.chave) ?? null)
    : null;

  return (
    <div className="mt-3">
      <Dialog>
        <DialogTrigger className="group -mx-2 flex w-[calc(100%+1rem)] cursor-pointer items-center gap-4 rounded-xl p-2 text-left outline-none transition-colors hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring">
          <ConquistaEmblema
            glifo={vitrine.glifo}
            tom={vitrine.tom}
            size={104}
            estado={atual ? "ganho" : "futuro"}
            movimento="vivo"
          />
          <span className="min-w-0">
            <span className="block text-sm text-muted-foreground">
              {atual ? "Seu nível" : "Primeiro nível"}
            </span>
            <span className="block text-[1.75rem] leading-tight font-semibold tracking-tight sm:text-[2rem]">
              {vitrine.titulo}
            </span>
          </span>
        </DialogTrigger>
        <DialogContent size="sm">
          <FaixaDetalhe f={vitrine} nivel={nivel} />
        </DialogContent>
      </Dialog>

      {proxFaixa ? (
        <>
          <p className="mt-3 text-sm">Próximo nível: {proxFaixa.titulo}</p>
          <ProximoNivel nivel={nivel} faixa={proxFaixa} curto />
        </>
      ) : (
        <p className="mt-3 text-sm">
          Você chegou à última faixa: a jornada está completa.
        </p>
      )}
    </div>
  );
}

/** A régua das 4 faixas: quatro peças em fila, a atual com o anel de
 *  destaque, o estado sempre em texto embaixo. */
function ReguaFaixas({ nivel }: { nivel: NiveisJornada }) {
  return (
    <ol aria-label="Faixas de nível" className="grid grid-cols-4 gap-1">
      {nivel.faixas.map((f) => {
        const eAtual = f.chave === nivel.atual;
        return (
          <li key={f.chave} className="min-w-0">
            <Dialog>
              <DialogTrigger className="group flex h-full w-full flex-col items-center gap-1.5 rounded-lg px-1 py-2 text-center outline-none transition-colors hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring">
                <span
                  className={cn(
                    "rounded-[28%]",
                    eAtual &&
                      "ring-2 ring-[var(--destaque)] ring-offset-2 ring-offset-card"
                  )}
                >
                  <ConquistaEmblema
                    glifo={f.glifo}
                    tom={f.tom}
                    size={48}
                    estado={f.estado === "futuro" ? "futuro" : "ganho"}
                  />
                </span>
                <span className="text-xs leading-tight">
                  {f.titulo}
                </span>
                <span
                  className={cn(
                    "text-xs sm:text-[11px]",
                    eAtual ? "font-semibold" : "text-muted-foreground"
                  )}
                >
                  {estadoFaixa(f, nivel)}
                </span>
              </DialogTrigger>
              <DialogContent size="sm">
                <FaixaDetalhe f={f} nivel={nivel} />
              </DialogContent>
            </Dialog>
          </li>
        );
      })}
    </ol>
  );
}

export function ConquistasCard({
  conquistas,
  futuras,
  nivel,
  opcoes,
  escolhidas,
}: {
  conquistas: Conquista[];
  /** a área das que vêm — vazia quando tudo foi conquistado */
  futuras: ConquistaFutura[];
  nivel: NiveisJornada | null;
  /** o que o jovem pode pôr no perfil, e o que já está lá */
  opcoes: OpcaoSelo[];
  escolhidas: string[];
}) {
  const placar = placarDaEstante(conquistas, futuras);
  const proxima = proximaConquista(futuras);
  return (
    <section
      id="conquistas"
      className="scroll-mt-20 rounded-xl bg-card p-4 shadow-[var(--shadow-border)] sm:p-6"
    >
      <h2 className="text-lg font-semibold tracking-tight">Suas conquistas</h2>

      {nivel && <NivelResumo nivel={nivel} />}

      {proxima && <ProximaConquista f={proxima} />}

      <div className="mt-5 border-t border-border/60 pt-4">
        <h3 className="flex items-baseline justify-between gap-3">
          <span className="text-lg font-semibold tracking-tight">Conquistadas</span>
          <span className="text-sm tabular-nums">
            {placar.ganhas} de {placar.total}
          </span>
        </h3>
        {conquistas.length > 0 ? (
          <ul aria-label="Estante" className="mt-2 grid grid-cols-3 gap-x-1 gap-y-2 sm:grid-cols-4 lg:grid-cols-5">
            {conquistas.map((c, i) => (
              <li
                key={c.chave}
                className="animate-enter min-w-0"
                style={{ "--i": Math.min(i, 10) } as CSSProperties}
              >
                <ConquistaItem c={c} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-muted-foreground">
            A sua primeira conquista está logo abaixo.
          </p>
        )}
      </div>

      {futuras.length > 0 ? (
        <div className="mt-4">
          <h3 className="text-sm text-muted-foreground">Ainda por vir</h3>
          <ul aria-label="Ainda por vir" className="mt-1 grid grid-cols-4 gap-x-1 gap-y-2 sm:grid-cols-5 lg:grid-cols-6">
            {futuras.map((f) => (
              <li key={f.chave} className="min-w-0">
                <FuturaItem f={f} />
              </li>
            ))}
          </ul>
        </div>
      ) : (
        conquistas.length > 0 && (
          <p className="mt-4 text-sm">
            Estante completa: todas as conquistas da jornada são suas.
          </p>
        )
      )}

      <div className="mt-3 border-t border-border/60 pt-1">
        {nivel && (
          <Mais rotulo="Faixas de nível" resumo={nivel.faixas.length}>
            <ReguaFaixas nivel={nivel} />
          </Mais>
        )}
        <EscolherSelos opcoes={opcoes} escolhidas={escolhidas} variante="texto" />
      </div>
    </section>
  );
}
