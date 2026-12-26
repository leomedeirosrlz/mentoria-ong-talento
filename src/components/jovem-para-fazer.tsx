"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Collapsible } from "@base-ui/react/collapsible";
import {
  CalendarDots,
  CaretDown,
  CheckCircle,
  ClockCounterClockwise,
  HandHeart,
  ListChecks,
  Megaphone,
  ShareNetwork,
  Signature,
  Sparkle,
  Star,
  XCircle,
} from "@phosphor-icons/react";
import { marcarCombinadoFeito } from "@/lib/actions";
import { maxEncontros } from "@/lib/ciclo";
import { demoAtivoClient } from "@/lib/demo/shared";
import { toast } from "@/lib/toast";
import {
  pendenciaTemAcao,
  type PendenciaJovem,
  type TipoPendencia,
} from "@/lib/pendencias-jovem";
import type { JovemEncontro } from "@/lib/queries-jovem";
import {
  AvaliarPendenteButton,
  type AvaliacaoPendente,
} from "@/components/jovem-avaliacoes";
import { abrirAvaliacaoEncadeada } from "@/components/jovem-avaliacao-encadeada";
import { AcoesMenu, type AcaoMenuItem } from "@/components/acoes-menu";
import {
  AconteceuJovem,
  NaoAconteceuJovem,
} from "@/components/jovem-encontro-acoes";
import { JovemAgendarDialog } from "@/components/jovem-agendar-dialog";
import { JovemRetroativoDialog } from "@/components/jovem-retroativo-dialog";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

/** Contexto que a página resolve por encontro — a pendência carrega só o
 *  id; os gestos (desfecho, remarcação) precisam da row e da dupla. */
export type EncontroCtx = {
  e: JovemEncontro;
  /** Dupla 'ativa' — as RPCs do jovem exigem; sem ela o gesto não renderiza
   *  (botão que falha é promessa quebrada). */
  ativa: boolean;
  /** Trilha de especialista — remarcar por aqui é DPP-only (a RPC recusa). */
  esp: boolean;
};

const ICONE: Record<
  TipoPendencia,
  { Icone: typeof Star; cls: string }
> = {
  encontro_sem_desfecho: {
    Icone: CalendarDots,
    cls: "bg-[var(--warn)]/15 text-[var(--warn-text)]",
  },
  registro_retroativo: {
    Icone: ClockCounterClockwise,
    cls: "bg-[var(--brand-lime)]/20 text-foreground",
  },
  termo: { Icone: Signature, cls: "bg-muted text-muted-foreground" },
  combinado: { Icone: ListChecks, cls: "bg-muted text-muted-foreground" },
  avaliacao: {
    Icone: Star,
    cls: "bg-[var(--brand-lime)]/20 text-foreground",
  },
  especialista: { Icone: Sparkle, cls: "bg-muted text-muted-foreground" },
  aviso: { Icone: Megaphone, cls: "bg-muted text-muted-foreground" },
  chamado: { Icone: HandHeart, cls: "bg-muted text-muted-foreground" },
};

/** Lista única de pendências do jovem (REALIZA-493): a ordem vem pronta do
 *  motor (`derivarPendencias`) — 3 à vista e o resto em "e mais N". O
 *  primeiro item (destaque do motor) ganha a única ação preenchida; os
 *  demais ficam em outline/ghost. Mesma peça da home ("Para fazer agora")
 *  e do topo da agenda ("Precisa de você"). */
export function JovemParaFazer({
  pendencias,
  encontros,
  pendentes,
  retro,
  primeiroNome,
  titulo = "Para fazer agora",
  id = "fazer-titulo",
  maxVisiveis = 3,
  mediaPorDupla,
  totalAntesPromocao,
  ocultarCombinados = false,
  acaoPrincipal = true,
}: {
  pendencias: PendenciaJovem[];
  /** alvoId → row + régua da dupla (só encontros viram gesto na tela). */
  encontros: Record<string, EncontroCtx>;
  /** Avaliações abertas — resolve o alvoId do item "avaliacao". */
  pendentes: AvaliacaoPendente[];
  /** Retroativo do jovem (0207): candidatos do dialog do item retro. */
  retro: { duplaId: string | null; numeros: number[] };
  primeiroNome: string;
  titulo?: string;
  /** id do h2 pro aria-labelledby da seção. */
  id?: string;
  /** Itens à vista antes do "e mais N" (o motor já ordenou). */
  maxVisiveis?: number;
  /** dupla_id → lote da média já existe (≥3 respostas) — a copy do
   *  dialog de avaliar não promete média que não existe (027/FR-003). */
  mediaPorDupla?: ReadonlyMap<string, boolean>;
  /** Total antes da dedup com destaques (só na Home): quando tudo foi
   *  promovido (`pendencias.length === 0 && totalAntesPromocao > 0`), oculta
   *  a seção para não exibir o falso vazio "Nada pendente por agora". */
  totalAntesPromocao?: number;
  /** Evita repetir combinados abertos quando Meus combinados já está aberto na tela. */
  ocultarCombinados?: boolean;
  /** Permite rebaixar o 1º item para outline quando o card do próximo encontro
   *  segura o CTA preenchido na 1ª dobra. */
  acaoPrincipal?: boolean;
}) {
  const listaPendencias = ocultarCombinados
    ? pendencias.filter((p) => p.tipo !== "combinado")
    : pendencias;

  if (listaPendencias.length === 0 && (totalAntesPromocao ?? 0) > 0) {
    return null;
  }

  const visiveis = listaPendencias.slice(0, maxVisiveis);
  const resto = listaPendencias.slice(maxVisiveis);
  const ctxItem = {
    encontros,
    pendentes,
    retro,
    primeiroNome,
    mediaPorDupla,
  };
  // Único botão preenchido: destaque do motor com ação; sem ele, a primeira
  // acionável. Encerrar a tarefa (ação real da linha) tira o item da lista
  // e o próximo assume — sem botão que só troca a cor do CTA.
  const temBotao = (p: PendenciaJovem) =>
    pendenciaTemBotao(p, encontros, pendentes, retro);
  const idEmDestaque = !acaoPrincipal
    ? null
    : (listaPendencias.find((p) => p.destaque && temBotao(p)) ??
        listaPendencias.find(temBotao))?.id ?? null;

  return (
    <section data-guia="jovem-fazer" aria-labelledby={id} className="space-y-3">
      <h2 id={id} className="font-semibold">
        {titulo}
      </h2>
      <Card className="animate-enter" style={{ "--i": 1 } as React.CSSProperties}>
        <CardContent className="p-0">
          {listaPendencias.length === 0 ? (
            <p className="flex items-center gap-3 px-5 py-3.5 text-sm text-muted-foreground">
              <CheckCircle
                size={18}
                weight="fill"
                className="shrink-0 text-[var(--ok-text)]"
                aria-hidden
              />
              Tudo em dia por aqui.
            </p>
          ) : (
            <>
              <ul className="divide-y divide-border/60">
                {visiveis.map((p) => (
                  <PendenciaItem
                    key={p.id}
                    p={p}
                    emDestaque={p.id === idEmDestaque}
                    {...ctxItem}
                  />
                ))}
              </ul>
              {resto.length > 0 && (
                <Collapsible.Root>
                  <Collapsible.Trigger className="group flex min-h-11 w-full items-center gap-1 border-t border-border/60 px-5 text-left text-xs font-medium text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-ring/50">
                    e mais {resto.length}
                    <CaretDown
                      size={14}
                      aria-hidden
                      className="transition-transform group-aria-expanded:rotate-180"
                    />
                  </Collapsible.Trigger>
                  <Collapsible.Panel>
                    <ul className="divide-y divide-border/60 border-t border-border/60">
                      {resto.map((p) => (
                        <PendenciaItem
                          key={p.id}
                          p={p}
                          emDestaque={p.id === idEmDestaque}
                          {...ctxItem}
                        />
                      ))}
                    </ul>
                  </Collapsible.Panel>
                </Collapsible.Root>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </section>
  );
}

/** Mesmo corte da RPC (0121): pelo nº da row, o último do ciclo é do mentor. */
function ehPassoFinal(e: JovemEncontro, esp: boolean): boolean {
  return e.numero >= maxEncontros(esp ? "especialista" : "dpp");
}

function pendenciaTemBotao(
  p: PendenciaJovem,
  encontros: Record<string, EncontroCtx>,
  pendentes: AvaliacaoPendente[],
  retro: { duplaId: string | null; numeros: number[] }
): boolean {
  return pendenciaTemAcao(p, {
    encontroAtivo: (id) => Boolean(encontros[id]?.ativa),
    temRetroativo: retro.duplaId != null && retro.numeros.length > 0,
    temAvaliacao: (id) => pendentes.some((a) => a.encontroId === id),
  });
}

function PendenciaItem({
  p,
  emDestaque,
  encontros,
  pendentes,
  retro,
  primeiroNome,
  mediaPorDupla,
}: {
  p: PendenciaJovem;
  emDestaque: boolean;
  encontros: Record<string, EncontroCtx>;
  pendentes: AvaliacaoPendente[];
  retro: { duplaId: string | null; numeros: number[] };
  primeiroNome: string;
  mediaPorDupla?: ReadonlyMap<string, boolean>;
}) {
  const { Icone, cls } = ICONE[p.tipo];
  // no passo final o "Já aconteceu" não existe: perguntar sem oferecer o
  // "sim" deixaria o jovem sem saída, então a linha diz quem confirma
  const ctx =
    p.tipo === "encontro_sem_desfecho" && p.acao.alvoId
      ? encontros[p.acao.alvoId]
      : undefined;
  const espera = ctx?.ativa && ehPassoFinal(ctx.e, ctx.esp) ? ctx : null;
  const titulo = espera ? (p.tituloSemPergunta ?? p.titulo) : p.titulo;
  const contexto = espera
    ? `Quem confirma ${espera.esp ? "esta sessão" : "o último encontro"} é ${
        p.comQuem ?? (espera.esp ? "seu especialista" : "seu mentor")
      }, no registro.`
    : p.contexto;
  const acoes = acoesPendencia({
    p,
    emDestaque,
    encontros,
    pendentes,
    retro,
    primeiroNome,
    mediaPorDupla,
  });
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 px-5 py-3">
      <span
        aria-hidden
        className={cn(
          "grid size-9 shrink-0 place-items-center rounded-full",
          cls
        )}
      >
        <Icone size={16} />
      </span>
      <div className="min-w-0 flex-1 basis-44">
        <p className="text-sm font-medium">{titulo}</p>
        {contexto && (
          <p className="mt-0.5 text-xs text-muted-foreground">{contexto}</p>
        )}
      </div>
      {acoes && (
        <div className="ms-auto flex flex-wrap items-center justify-end gap-2">
          <span
            className="inline-flex flex-wrap items-center gap-2"
            data-telemetry-alvo={`jovem-cta-fazer:${p.tipo}:${emDestaque ? "primario" : "secundario"}`}
          >
            {acoes}
          </span>
        </div>
      )}
    </li>
  );
}

/** Uma ação por pendência — o `destaque` do motor (só o 1º item) decide a
 *  única variante preenchida; os demais gestos ficam em outline/ghost. */
function acoesPendencia({
  p,
  emDestaque,
  encontros,
  pendentes,
  retro,
  primeiroNome,
  mediaPorDupla,
}: {
  p: PendenciaJovem;
  emDestaque: boolean;
  encontros: Record<string, EncontroCtx>;
  pendentes: AvaliacaoPendente[];
  retro: { duplaId: string | null; numeros: number[] };
  primeiroNome: string;
  mediaPorDupla?: ReadonlyMap<string, boolean>;
}) {
  const cheio = emDestaque ? "default" : "outline";

  switch (p.tipo) {
    case "encontro_sem_desfecho": {
      const ctx = p.acao.alvoId ? encontros[p.acao.alvoId] : undefined;
      // sem a row ou com a dupla parada não há gesto honesto a oferecer —
      // as RPCs (0072/0121) recusariam na hora
      if (!ctx?.ativa) return null;
      return (
        <PendenciaEncontroAcoes
          e={ctx.e}
          esp={ctx.esp}
          cheio={cheio}
          primeiroNome={primeiroNome}
          // dupla fora do mapa = zero respostas, sem média pra prometer
          temMedia={mediaPorDupla?.get(ctx.e.dupla_id) ?? false}
        />
      );
    }

    case "registro_retroativo":
      if (retro.duplaId == null) return null;
      // sem candidato no guia a RPC recusaria: o botão prometia um gesto
      // impossível (o texto da pendência já explica a fronteira)
      if (retro.numeros.length === 0) return null;
      return (
        <JovemRetroativoDialog
          duplaId={retro.duplaId}
          numeros={retro.numeros}
          numeroInicial={p.acao.alvoId ? Number(p.acao.alvoId) : undefined}
          primeiroNome={primeiroNome}
          temMedia={retro.duplaId ? (mediaPorDupla?.get(retro.duplaId) ?? false) : false}
          trigger={
            <Button variant={cheio} size="sm">
              <ClockCounterClockwise size={15} aria-hidden />
              {p.acao.rotulo}
            </Button>
          }
        />
      );

    case "termo":
      // token nulo = link que não existe — o estado honesto é o pedido de
      // um novo, nunca um botão morto
      if (!p.acao.href) {
        return (
          <span className="text-xs text-muted-foreground">
            Peça um novo link à coordenação
          </span>
        );
      }
      return (
        <Link href={p.acao.href} className={buttonVariants({ variant: cheio, size: "sm" })}>
          {p.acao.rotulo === "Encaminhar" ? (
            <ShareNetwork size={15} aria-hidden />
          ) : (
            <Signature size={15} aria-hidden />
          )}
          {p.acao.rotulo}
        </Link>
      );

    case "combinado":
      return (
        <MarcarCombinadoButton
          combinadoId={p.acao.alvoId}
          href={p.acao.href}
          variant={cheio}
        />
      );

    case "avaliacao": {
      const alvo = pendentes.find((a) => a.encontroId === p.acao.alvoId);
      if (!alvo) return null;
      // dupla conhecida fora do mapa = zero respostas → sem lote,
      // a copy não promete média; sem duplaId o default otimista vale
      const temMedia = (a: AvaliacaoPendente) =>
        a.duplaId ? (mediaPorDupla?.get(a.duplaId) ?? false) : true;
      const proximas = pendentes
        .filter((a) => a.encontroId !== alvo.encontroId)
        .sort(
          (a, b) =>
            Date.parse(b.realizado_em ?? "") - Date.parse(a.realizado_em ?? "")
        )
        .map((a) => ({ pendente: a, temMedia: temMedia(a) }));
      if (proximas.length === 0) {
        return (
          <AvaliarPendenteButton
            pendente={alvo}
            primeiroNome={primeiroNome}
            variant={cheio}
            temMedia={temMedia(alvo)}
          />
        );
      }
      return (
        <Button
          data-guia="jovem-avaliar"
          variant={cheio}
          size="sm"
          onClick={() =>
            abrirAvaliacaoEncadeada({
              pendente: alvo,
              temMedia: temMedia(alvo),
              primeiroNome,
              proximas,
            })
          }
        >
          <Star size={15} aria-hidden />
          {p.acao.rotulo}
        </Button>
      );
    }

    case "especialista":
    case "aviso":
    case "chamado":
      if (!p.acao.href) return null;
      return (
        <Link href={p.acao.href} className={buttonVariants({ variant: cheio, size: "sm" })}>
          {p.acao.rotulo}
        </Link>
      );

    default:
      // tipos novos do motor sem gesto mapeado: link simples quando há href
      return p.acao.href ? (
        <Link
          href={p.acao.href}
          className="inline-flex min-h-11 items-center gap-1 text-sm font-medium underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          {p.acao.rotulo}
        </Link>
      ) : null;
  }
}

// tamanho e cor explícitos — alinha o texto do item com o da linha (mesma
// norma do ICONE do ⋯ da dupla)
const ICONE_MENU = "size-4 shrink-0 text-muted-foreground";

/** O trio do "encontro sem desfecho" (507) no formato 530: a decisiva à
 *  vista — "Aconteceu" (Remarcar sobe no passo de encerramento, quando ele
 *  some — o fecho do ciclo é do mentor) — e o resto no ⋯. Remarcar é
 *  DPP-only (a RPC recusa a trilha de especialista); "não aconteceu" vale
 *  em qualquer trilha. Com uma ação só ela fica solta, sem ⋯. */
function PendenciaEncontroAcoes({
  e,
  esp,
  cheio,
  primeiroNome,
  temMedia,
}: {
  e: JovemEncontro;
  /** trilha de especialista — remarcar por aqui é DPP-only. */
  esp: boolean;
  /** destaque do motor (só o 1º item) — a única variante preenchida. */
  cheio: "default" | "outline";
  primeiroNome: string;
  temMedia: boolean;
}) {
  const [dialog, setDialog] = useState<"remarcar" | "nao" | null>(null);
  const encerramento = ehPassoFinal(e, esp);
  const temAconteceu = !encerramento;
  const temRemarcar = !esp;

  // ação única (encerramento na trilha esp): "não aconteceu" solto, sem ⋯
  if (!temAconteceu && !temRemarcar)
    return <NaoAconteceuJovem encontroId={e.id} sessao={esp} />;

  const remarcarNoMenu = temRemarcar && temAconteceu;
  const itens: AcaoMenuItem[] = [];
  if (remarcarNoMenu)
    itens.push({
      id: "remarcar",
      rotulo: "Remarcar encontro",
      icone: <CalendarDots aria-hidden className={ICONE_MENU} />,
      onEscolher: () => setDialog("remarcar"),
    });
  itens.push({
    id: "nao",
    rotulo: "Não aconteceu",
    icone: <XCircle aria-hidden className={ICONE_MENU} />,
    onEscolher: () => setDialog("nao"),
  });

  return (
    <>
      {temAconteceu ? (
        <AconteceuJovem
          encontro={e}
          sessao={esp}
          variant={cheio}
          rotulo={esp ? undefined : `${e.numero}º encontro`}
          primeiroNome={primeiroNome}
          temMedia={temMedia}
        />
      ) : (
        <JovemAgendarDialog
          duplaId={e.dupla_id}
          numero={e.numero}
          atual={e}
          trigger={
            <Button variant="ghost" size="sm">
              <CalendarDots size={15} aria-hidden />
              Remarcar encontro
            </Button>
          }
        />
      )}
      <AcoesMenu
        itens={itens}
        label={esp ? "Ações da sessão" : `Ações: ${e.numero}º encontro`}
      />
      {/* dialogs fora do popup, controlados — fechar o menu não os desmonta
          e o foco volta pro ⋯ ao sair */}
      {remarcarNoMenu && (
        <JovemAgendarDialog
          duplaId={e.dupla_id}
          numero={e.numero}
          atual={e}
          trigger={null}
          open={dialog === "remarcar"}
          onOpenChange={(o) => setDialog(o ? "remarcar" : null)}
        />
      )}
      <NaoAconteceuJovem
        encontroId={e.id}
        sessao={esp}
        trigger={null}
        open={dialog === "nao"}
        onOpenChange={(o) => setDialog(o ? "nao" : null)}
      />
    </>
  );
}

function MarcarCombinadoButton({
  combinadoId,
  href,
  variant,
}: {
  combinadoId?: string;
  href?: string;
  variant: "default" | "outline";
}) {
  const [pending, start] = useTransition();
  const [marcadoDemo, setMarcadoDemo] = useState(false);
  const [demo] = useState(demoAtivoClient);
  const router = useRouter();

  if (!combinadoId) {
    return (
      <Link
        href={href ?? "/jovem#combinados-titulo"}
        className={buttonVariants({ variant, size: "sm" })}
      >
        Ver combinado
      </Link>
    );
  }

  return (
    <Button
      type="button"
      variant={variant}
      size="sm"
      disabled={pending || marcadoDemo}
      onClick={() => {
        if (demo) {
          setMarcadoDemo(true);
          toast.success("Combinado marcado como feito.");
          return;
        }
        start(async () => {
          try {
            const res = await marcarCombinadoFeito(combinadoId, true);
            if (res?.error) {
              toast.error(res.error);
            } else {
              toast.success("Combinado marcado como feito.");
              router.refresh();
            }
          } catch {
            toast.error("Sem conexão. Tente de novo.");
          }
        });
      }}
    >
      {marcadoDemo ? "Feito" : pending ? "Salvando…" : "Marcar como feito"}
    </Button>
  );
}
