"use client";

import Link from "next/link";
import { Info } from "@phosphor-icons/react";
import type { RecorteFatia, SaudeRecorte } from "@/lib/agenda-coordenacao";
import { cn } from "@/lib/utils";
import { Mais } from "@/components/ui/mais";
import { Placar, type ItemPlacar } from "@/components/ui/placar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

// ============================================================
// Situação das duplas: o resumo de saúde do programa, o mesmo em /duplas,
// home, registros e relatórios. Recebe os números prontos de
// `saudeDoRecorte` (lib): só apresenta, não recalcula. Risco, atenção, em
// dia e apoio viram placar; o que está fora da régua fica recolhido.
// ============================================================

/** Regras que a leitura usa. Ficam no popover "Como calculamos", nunca
 *  fixas na tela. Espelham `saudadeDaDupla` (lib/ciclo.ts). */
const REGRAS: { termo: string; texto: string }[] = [
  {
    termo: "Em andamento",
    texto:
      "Duplas ativas. Em risco, em atenção e em dia somam o total em andamento.",
  },
  {
    termo: "Em risco",
    texto:
      "2 ou mais encontros atrasados, ou avaliação baixa junto com dificuldade no último encontro.",
  },
  {
    termo: "Em atenção",
    texto:
      "1 encontro atrasado, avaliação baixa, dificuldade, agendamento vencido sem registro, registro pendente, combinado com prazo vencido ou trilha de especialista parada há 3 meses.",
  },
  {
    termo: "Em dia",
    texto: "Em andamento e sem nenhum desses sinais.",
  },
  {
    termo: "Apoio aberto",
    texto:
      "Pedido de apoio do mentor ou do jovem. Não muda a situação da dupla: ela aparece na situação dela e também no apoio.",
  },
  {
    termo: "Pausada",
    texto:
      "Jornada congelada, sem cobrança. A dupla pode voltar quando quiser.",
  },
  {
    termo: "Concluída",
    texto:
      "Registraram todos os encontros e concluíram a jornada do programa.",
  },
  {
    termo: "Encerrada",
    texto:
      "Saiu da jornada sem concluir: o jovem ou o mentor desistiu, ou a coordenação fechou a dupla (remanejo, fim de ciclo fora do rito, outro motivo). A linha da dupla distingue o desfecho.",
  },
];

export function SaudePrograma({
  saude,
  titulo = "Situação das duplas",
  nivel = "h2",
  comoCalculamos = true,
  className,
  linkBase,
  onRecorte,
  ativo,
  semOutras = false,
  compacto = false,
}: {
  /** Números de `saudeDoRecorte` — mesmo objeto em qualquer tela. */
  saude: SaudeRecorte;
  titulo?: string;
  /** h2 em página; h3 dentro de um card que já tem título de seção. */
  nivel?: "h2" | "h3";
  /** Mostra o "Como calculamos" com as regras acima. */
  comoCalculamos?: boolean;
  className?: string;
  /** Fora da /duplas: as fatias que têm chip lá viram link
   *  `{linkBase}?recorte=<id>` — o resumo navega pra lista já filtrada. */
  linkBase?: string;
  /** Na própria /duplas: a fatia ativa o chip correspondente em vez de
   *  navegar (mutuamente exclusivo com `linkBase` — ganha se os dois
   *  vierem). Sem os dois o resumo é leitura pura. */
  onRecorte?: (id: RecorteFatia) => void;
  /** Fatia ligada na lista: a casa correspondente fica afundada. */
  ativo?: RecorteFatia | "todas";
  /** A tela já oferece pausadas, concluídas, encerradas e o "Como
   *  calculamos" em outro lugar. */
  semOutras?: boolean;
  /** Dentro de outra seção: números pequenos, pra não disputar o topo. */
  compacto?: boolean;
}) {
  const Titulo = nivel;
  const { emAndamento, risco, atencao, emDia, apoio, pausadas, concluidas, encerradas, total } =
    saude;
  const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
  const destino = (id: RecorteFatia) =>
    linkBase ? `${linkBase}${linkBase.includes("?") ? "&" : "?"}recorte=${id}` : undefined;
  const casa = (id: RecorteFatia): Pick<ItemPlacar, "aoTocar" | "href" | "ativo"> =>
    onRecorte
      ? { aoTocar: () => onRecorte(id), ativo: ativo === id }
      : { href: destino(id) };
  const itens: ItemPlacar[] = [
    { id: "risco", n: risco, rotulo: "em risco", tom: "risco", ...casa("risco") },
    { id: "atencao", n: atencao, rotulo: "em atenção", tom: "atencao", ...casa("atencao") },
  ];
  if (apoio > 0)
    itens.push({ id: "apoio", n: apoio, rotulo: "apoio aberto", tom: "apoio", ...casa("apoio") });
  // por último: não filtra nada, e no meio das teclas parecia um buraco
  itens.push({ id: "emdia", n: emDia, rotulo: "em dia", tom: "ok" });
  const outras: { id: RecorteFatia; texto: string }[] = [
    { id: "andamento", texto: `${emAndamento} em andamento` },
    { id: "pausada", texto: plural(pausadas, "pausada", "pausadas") },
    { id: "concluida", texto: plural(concluidas, "concluída", "concluídas") },
    { id: "encerrada", texto: plural(encerradas, "encerrada", "encerradas") },
  ];
  const regras = comoCalculamos && <ComoCalculamos />;

  return (
    <section aria-label={titulo} className={cn("@container min-w-0", className)}>
      <Titulo className={compacto ? "text-lg font-semibold tracking-tight" : "sr-only"}>
        {titulo}
      </Titulo>
      {total === 0 ? (
        <p className="text-sm text-muted-foreground">Nenhuma dupla neste recorte ainda.</p>
      ) : compacto ? (
        <ul aria-label={titulo} className="flex flex-wrap gap-x-4">
          {itens.map((i) => {
            const texto = (
              <span className={COR_COMPACTA[i.tom ?? "neutro"]}>
                <b className="font-semibold tabular-nums">{i.n}</b> {i.rotulo}
              </span>
            );
            return (
              <li key={i.id} className="inline-flex min-h-11 items-center text-sm">
                {i.href ? (
                  <Link href={i.href} prefetch={false} className={LINK}>
                    {texto}
                  </Link>
                ) : (
                  texto
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <Placar rotulo={titulo} itens={itens} />
      )}
      {!semOutras && (
        <div className="mt-1 flex items-start gap-2">
          {total > 0 ? (
            <Mais rotulo="Outras situações" className="min-w-0 flex-1 sm:max-w-md">
              <ul className="flex flex-wrap gap-x-5 text-sm">
                {outras.map((o) => {
                  const href = destino(o.id);
                  return (
                    <li key={o.id} className="inline-flex min-h-11 items-center">
                      {onRecorte ? (
                        <button type="button" onClick={() => onRecorte(o.id)} className={LINK}>
                          {o.texto}
                        </button>
                      ) : href ? (
                        <Link href={href} prefetch={false} className={LINK}>
                          {o.texto}
                        </Link>
                      ) : (
                        o.texto
                      )}
                    </li>
                  );
                })}
              </ul>
            </Mais>
          ) : (
            <span className="flex-1" />
          )}
          {regras}
        </div>
      )}
    </section>
  );
}

const LINK =
  "inline-flex min-h-11 cursor-pointer items-center rounded-sm underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

const COR_COMPACTA = {
  risco: "text-[var(--danger-text)]",
  atencao: "text-[var(--warn-text)]",
  ok: "text-[var(--ok-text)]",
  apoio: "text-[var(--info-text)]",
  neutro: "text-foreground",
} as const;

export function ComoCalculamos() {
  return (
    <Popover>
      <PopoverTrigger
        aria-label="Como calculamos"
        title="Como calculamos"
        className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <Info size={18} aria-hidden />
      </PopoverTrigger>
      <PopoverContent align="end" tabIndex={0} className="w-[min(22rem,calc(100vw-2rem))] p-4">
        <p className="text-sm font-semibold">Como calculamos</p>
        <dl className="mt-3 grid gap-3 text-sm">
          {REGRAS.map((r) => (
            <div key={r.termo}>
              <dt className="font-semibold">{r.termo}</dt>
              <dd className="mt-0.5 text-muted-foreground">{r.texto}</dd>
            </div>
          ))}
        </dl>
      </PopoverContent>
    </Popover>
  );
}
