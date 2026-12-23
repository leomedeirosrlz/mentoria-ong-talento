"use client";

// Fila rápida de revisão da coordenação (F15/C3): uma edição por vez no
// preview linear rápido ou no modo imersivo completo (StoriesPlayerAgregado),
// contador de sessão persistido por estado real, alertas do checklist do
// dry-run e ciclo completo por teclado.
//
// Atalhos na fila (modo linear):
//   A aprova · P publica · R rejeita (abre motivo) · O omite conector ·
//   G regenera · →/N próxima · ← anterior · Shift+N próxima pendente · I modo imersivo.
// Atalhos no modo imersivo (sem conflito com cenas):
//   ←/↑/PageUp cena anterior · →/↓/PageDown/Espaço/Enter próxima cena ·
//   [ ou Shift+← item anterior · ] ou Shift+→ próximo item ·
//   Shift+N próximo pendente · A/P/R/O/G ações · Esc volta à fila no mesmo item.

import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowCounterClockwise,
  ArrowLeft,
  ArrowRight,
  ArrowsOutSimple,
  Check,
  CheckCircle,
  CircleDashed,
  Eye,
  FastForward,
  Paperclip,
  PaperPlaneTilt,
  Scissors,
  WarningOctagon,
  X,
  XCircle,
} from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { EdicaoAgregada } from "@/components/retrospectiva/edicao-agregada";
import { RevisaoImersivaDialog } from "@/components/retrospectiva/revisao-imersiva";
import { lerRoteiroSalvo } from "@/lib/retrospectiva-roteiro";
import type { CenaSpec } from "@/lib/retrospectiva-edicao-cenas";
import {
  diffMontagens,
  type MontagemPersistida,
} from "@/lib/retrospectiva-geracoes-core";
import {
  capitulosComAnexo,
  indiceInicialDaFila,
  indiceProximaPendente,
  resumoProgressoFila,
  rotuloAnexoNaFila,
  rotuloEstadoItem,
  rotuloPapelLeitura,
  type ItemFilaRevisao,
} from "@/lib/retrospectiva-fila-progresso";
import {
  aprovarRetrospectiva,
  omitirConectorRetrospectiva,
  publicarRetrospectiva,
  regenerarRetrospectiva,
  rejeitarRetrospectiva,
} from "@/lib/actions-retrospectiva-fila";
import type { Json } from "@/lib/database.types";
import { cn } from "@/lib/utils";

/** Aviso de origem (E1/T3): o revisor vê que o capítulo resumiu com
 *  documento de anexo e em quais encontros, para conferir o PDF na
 *  ficha. Exportado para o teste de render da fixture sintética. */
export function AvisoAnexosNaFila({ sequencia }: { sequencia: CenaSpec[] }) {
  const rotulo = rotuloAnexoNaFila(capitulosComAnexo(sequencia));
  if (!rotulo) return null;
  return (
    <p className="flex items-start gap-2 rounded-xl border border-sky-300 bg-sky-50 px-3 py-2 text-sm text-sky-900 dark:border-sky-900 dark:bg-sky-950/40 dark:text-sky-200">
      <Paperclip size={16} className="mt-0.5 shrink-0" aria-hidden />
      <span>{rotulo}</span>
    </p>
  );
}

const ROTULOS_CHECKLIST: Record<string, string> = {
  totais_batem: "Totais batem com a fonte",
  tema_resolvido_ou_pergunta: "Tema resolvido",
  transicoes_presentes: "Transições entre capítulos",
  privacidade_papel: "Privacidade do papel",
  sem_primeira_pessoa_da_leitora: "Sem primeira pessoa",
  sem_fallback_neutro: "Fallback neutro em uso",
  sem_slots_pendentes: "Interpolação completa",
};

function montagemDe(json: Json): MontagemPersistida | null {
  if (!json || typeof json !== "object" || Array.isArray(json)) return null;
  const montagem = json as unknown as MontagemPersistida;
  return Array.isArray(montagem.sequencia) ? { ...montagem, sequencia: lerRoteiroSalvo(montagem) } : null;
}

/** Diff compacto contra a publicada anterior: a comparação em si é pura e
 *  vive testada no módulo de serviço; aqui só o parse do jsonb. */
function diffContraPublicada(
  atual: MontagemPersistida,
  anteriorJson: Json,
): { total: number; mudadas: number; novas: number; sumidas: number } | null {
  const anterior = montagemDe(anteriorJson);
  if (!anterior) return null;
  return diffMontagens(atual, anterior);
}

function sincronizarUrlRevisao(itemId: string | null, imersivo: boolean) {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  if (itemId) url.searchParams.set("item", itemId);
  else url.searchParams.delete("item");
  if (imersivo && itemId) url.searchParams.set("modo", "imersivo");
  else url.searchParams.delete("modo");
  const destino = `${url.pathname}${url.search}${url.hash}`;
  const atual = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  if (destino !== atual) {
    window.history.replaceState(null, "", destino);
  }
}

export function FilaRevisaoRetrospectivas({
  itens,
  itemInicial = null,
  modoInicial = false,
}: {
  itens: ItemFilaRevisao[];
  itemInicial?: string | null;
  modoInicial?: boolean;
}) {
  const router = useRouter();
  const [itemSelecionadoId, setItemSelecionadoId] = useState<string | null>(() => {
    const idx = indiceInicialDaFila(itens, itemInicial);
    return itens[idx]?.id ?? null;
  });
  const [imersivo, setImersivo] = useState(
    () => Boolean(modoInicial && itens.length > 0),
  );
  const [motivoAberto, setMotivoAberto] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [omitirAberto, setOmitirAberto] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();

  const indice = useMemo(() => {
    if (itens.length === 0) return 0;
    if (itemSelecionadoId) {
      const encontrado = itens.findIndex((entry) => entry.id === itemSelecionadoId);
      if (encontrado >= 0) return encontrado;
    }
    return indiceInicialDaFila(itens, itemInicial);
  }, [itemInicial, itemSelecionadoId, itens]);

  const item = itens[indice];
  const montagem = useMemo(() => {
    return item ? montagemDe(item.montagem_cenas) : null;
  }, [item]);
  const resumo = useMemo(
    () => resumoProgressoFila(itens, indice),
    [indice, itens],
  );
  const proximaPendenteIdx = useMemo(
    () => indiceProximaPendente(itens, indice),
    [indice, itens],
  );

  useEffect(() => {
    sincronizarUrlRevisao(item?.id ?? null, imersivo);
  }, [imersivo, item?.id]);

  const selecionarIndice = useCallback(
    (novoIndice: number) => {
      const alvo = itens[novoIndice];
      if (!alvo) return;
      setItemSelecionadoId(alvo.id);
      setMotivoAberto(false);
      setMotivo("");
      setOmitirAberto(false);
      setErro(null);
    },
    [itens],
  );

  const executar = useCallback(
    (
      acao: () => Promise<{ ok?: true; error?: string }>,
      opcoes?: { avancarParaPendente?: boolean },
    ) => {
      setErro(null);
      const idAtual = item?.id;
      iniciar(async () => {
        const resultado = await acao();
        if ("error" in resultado && resultado.error) {
          setErro(resultado.error);
          return;
        }
        setMotivoAberto(false);
        setMotivo("");
        setOmitirAberto(false);
        if (opcoes?.avancarParaPendente && idAtual) {
          const proximoIdx = indiceProximaPendente(itens, indice, idAtual);
          if (proximoIdx !== null && itens[proximoIdx]) {
            setItemSelecionadoId(itens[proximoIdx].id);
            sincronizarUrlRevisao(itens[proximoIdx].id, imersivo);
          }
        }
        router.refresh();
      });
    },
    [imersivo, indice, iniciar, item?.id, itens, router],
  );

  const proxima = useCallback(() => {
    if (indice < itens.length - 1) selecionarIndice(indice + 1);
  }, [indice, itens.length, selecionarIndice]);

  const anteriorItem = useCallback(() => {
    if (indice > 0) selecionarIndice(indice - 1);
  }, [indice, selecionarIndice]);

  const irProximaPendente = useCallback(() => {
    if (proximaPendenteIdx !== null) selecionarIndice(proximaPendenteIdx);
  }, [proximaPendenteIdx, selecionarIndice]);

  useEffect(() => {
    if (imersivo) return;
    function aoTeclar(evento: KeyboardEvent) {
      const alvo = evento.target as HTMLElement | null;
      if (
        alvo &&
        (alvo.tagName === "INPUT" ||
          alvo.tagName === "TEXTAREA" ||
          alvo.tagName === "SELECT" ||
          alvo.isContentEditable)
      ) {
        return;
      }
      if (document.querySelector("dialog[open]")) return;
      if (!item || pendente) return;
      if (evento.ctrlKey || evento.metaKey || evento.altKey) return;
      const tecla = evento.key.toLowerCase();
      if (evento.shiftKey && tecla === "n") {
        evento.preventDefault();
        irProximaPendente();
        return;
      }
      if (evento.shiftKey) return;

      if (tecla === "arrowright" || tecla === "n") {
        evento.preventDefault();
        proxima();
      } else if (tecla === "arrowleft") {
        evento.preventDefault();
        anteriorItem();
      } else if (tecla === "i") {
        evento.preventDefault();
        setImersivo(true);
      } else if (tecla === "a" && item.estado === "rascunho") {
        executar(() => aprovarRetrospectiva(item.id), {
          avancarParaPendente: true,
        });
      } else if (tecla === "p" && item.estado === "revisada") {
        executar(() => publicarRetrospectiva(item.id), {
          avancarParaPendente: true,
        });
      } else if (
        tecla === "r" &&
        (item.estado === "rascunho" || item.estado === "revisada")
      ) {
        setMotivoAberto((aberto) => !aberto);
      } else if (tecla === "g" && item.estado === "rascunho") {
        executar(() => regenerarRetrospectiva(item.id), {
          avancarParaPendente: true,
        });
      } else if (tecla === "o" && item.estado === "rascunho") {
        setOmitirAberto((aberto) => !aberto);
      }
    }
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, [
    anteriorItem,
    executar,
    imersivo,
    irProximaPendente,
    item,
    pendente,
    proxima,
  ]);

  const alertas = useMemo(
    () => (montagem?.checklist ?? []).filter((entrada) => !entrada.ok),
    [montagem],
  );
  const diff = useMemo(
    () =>
      montagem && item?.publicadaAnterior
        ? diffContraPublicada(montagem, item.publicadaAnterior.montagem_cenas)
        : null,
    [montagem, item],
  );
  const conectoresDaEdicao = useMemo(
    () =>
      (montagem?.sequencia ?? []).filter(
        (cena): cena is Extract<CenaSpec, { tipo: "conector" }> =>
          cena.tipo === "conector",
      ),
    [montagem],
  );

  if (!item || !montagem) {
    return (
      <div className="rounded-2xl border border-border bg-card p-10 text-center">
        <Check size={32} className="mx-auto mb-3 text-primary" weight="bold" />
        <h1 className="text-xl font-semibold">Fila de revisão vazia</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Nenhuma retrospectiva aguardando revisão. Quando a próxima montagem
          do batch rodar, os rascunhos aparecem aqui.
        </p>
      </div>
    );
  }

  const statusAtual = rotuloEstadoItem(item.estado);
  const percentualConcluido =
    resumo.total > 0 ? Math.round((resumo.decididas / resumo.total) * 100) : 0;

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">
            Revisão de retrospectivas
          </h1>
          <div
            data-fila-cabecalho-item
            className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1"
          >
            <span className="font-mono text-xs font-medium tabular-nums text-muted-foreground">
              {resumo.posicao} de {resumo.total}
            </span>
            <span className="text-base font-semibold tracking-tight text-foreground sm:text-lg">
              {item.leitor_nome ?? "Leitor"}
            </span>
            <span
              data-papel-leitura={item.papel_leitura}
              className="inline-flex items-center rounded-full border border-primary/25 bg-primary/12 px-2.5 py-0.5 text-xs font-semibold text-primary"
            >
              {rotuloPapelLeitura(item.papel_leitura)}
            </span>
            {item.estado !== "rascunho" && (
              <span
                data-estado-item={item.estado}
                className={cn(
                  "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium",
                  item.estado === "revisada" && "bg-primary/15 text-primary",
                  item.estado === "publicada" &&
                    "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
                  item.estado === "rejeitada" &&
                    "bg-destructive/15 text-destructive",
                )}
              >
                {statusAtual.rotulo}
              </span>
            )}
            <span className="text-xs tabular-nums text-muted-foreground">
              versão {item.versao}
            </span>
            {item.conectorOmitido && (
              <span className="inline-flex items-center rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                Conector omitido
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            type="button"
            onClick={() => setImersivo(true)}
            disabled={pendente}
            className="min-h-11"
          >
            <ArrowsOutSimple size={16} className="mr-1.5" />
            Modo imersivo
            <kbd className="ml-1.5 hidden rounded bg-white/20 px-1 text-[10px] sm:inline">
              I
            </kbd>
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={irProximaPendente}
            disabled={proximaPendenteIdx === null || pendente}
            aria-label="Próxima pendente"
            className="min-h-11"
          >
            <FastForward size={16} className="mr-1.5" />
            Próx. pendente
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={anteriorItem}
            disabled={indice === 0 || pendente}
            aria-label="Edição anterior"
            className="min-h-11 min-w-11"
          >
            <ArrowLeft size={16} />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={proxima}
            disabled={indice >= itens.length - 1 || pendente}
            aria-label="Próxima edição"
            className="min-h-11 min-w-11"
          >
            <ArrowRight size={16} />
          </Button>
        </div>
      </header>

      {/* Progresso persistido da sessão de revisão */}
      <section
        aria-label="Progresso da revisão"
        className="rounded-2xl border border-border bg-card p-3 sm:p-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
          <p className="font-medium tabular-nums">
            {resumo.pendentes === 0
              ? `Sessão concluída · ${resumo.decididas} de ${resumo.total} decidida(s)`
              : `${resumo.pendentes} pendente${resumo.pendentes === 1 ? "" : "s"} · ${resumo.decididas} de ${resumo.total} decidida(s)`}
          </p>
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground tabular-nums">
            {resumo.aprovadas > 0 && (
              <span className="text-primary">{resumo.aprovadas} aprovada(s)</span>
            )}
            {resumo.publicadas > 0 && (
              <span className="text-emerald-700 dark:text-emerald-300">
                {resumo.publicadas} publicada(s)
              </span>
            )}
            {resumo.rejeitadas > 0 && (
              <span className="text-destructive">
                {resumo.rejeitadas} rejeitada(s)
              </span>
            )}
            {resumo.comConectorOmitido > 0 && (
              <span>{resumo.comConectorOmitido} com conector omitido</span>
            )}
          </div>
        </div>

        <div
          className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-muted"
          role="progressbar"
          aria-label="Progresso da sessão de revisão"
          aria-valuemin={0}
          aria-valuemax={resumo.total}
          aria-valuenow={resumo.decididas}
        >
          <div
            className="h-full rounded-full bg-primary transition-[width] duration-300"
            style={{ width: `${percentualConcluido}%` }}
          />
        </div>

        <div
          className="mt-3 flex gap-1.5 overflow-x-auto pb-1"
          role="list"
          aria-label="Edições na fila"
        >
          {itens.map((entry, idx) => {
            const st = rotuloEstadoItem(entry.estado);
            const atual = idx === indice;
            return (
              <Button
                key={entry.id}
                type="button"
                variant="outline"
                size={null}
                role="listitem"
                onClick={() => selecionarIndice(idx)}
                aria-current={atual ? "true" : undefined}
                data-fila-item-estado={entry.estado}
                data-fila-item-feito={st.feito ? "true" : "false"}
                className={cn(
                  "min-h-11 h-auto shrink-0 gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium",
                  atual
                    ? "border-primary bg-primary/10 text-foreground hover:bg-primary/15"
                    : "border-border bg-background/70 text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                )}
              >
                {entry.estado === "revisada" || entry.estado === "publicada" ? (
                  <CheckCircle
                    size={14}
                    weight="fill"
                    className="shrink-0 text-primary"
                  />
                ) : entry.estado === "rejeitada" ? (
                  <XCircle
                    size={14}
                    weight="fill"
                    className="shrink-0 text-destructive"
                  />
                ) : (
                  <CircleDashed
                    size={14}
                    className="shrink-0 text-amber-600 dark:text-amber-400"
                  />
                )}
                <span className="font-mono tabular-nums">{idx + 1}.</span>
                <span className="max-w-56 truncate text-sm font-semibold">
                  {entry.leitor_nome ?? "Leitor"}
                </span>
                <span
                  data-papel-leitura={entry.papel_leitura}
                  className="inline-flex items-center rounded-full border border-current/15 bg-background/60 px-2 py-0.5 text-[11px] font-semibold"
                >
                  {rotuloPapelLeitura(entry.papel_leitura)}
                </span>
                {entry.estado !== "rascunho" && (
                  <span className="text-[11px] opacity-75">
                    {st.rotulo.toLowerCase()}
                  </span>
                )}
              </Button>
            );
          })}
        </div>
      </section>

      {alertas.length > 0 && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 dark:border-amber-900 dark:bg-amber-950/40">
          <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-400">
            <WarningOctagon size={14} weight="fill" /> Alertas automáticos
          </p>
          <ul className="space-y-0.5 text-sm text-amber-900 dark:text-amber-200">
            {alertas.map((alerta) => (
              <li key={alerta.id}>
                <strong>{ROTULOS_CHECKLIST[alerta.id] ?? alerta.id}</strong>
                {alerta.detalhe ? ` — ${alerta.detalhe}` : ""}
              </li>
            ))}
          </ul>
        </div>
      )}

      <AvisoAnexosNaFila sequencia={montagem?.sequencia ?? []} />

      {diff && item.publicadaAnterior && (
        <p className="rounded-xl border border-border bg-card px-3 py-2 text-sm text-muted-foreground">
          Versão {item.versao} contra a publicada v{item.publicadaAnterior.versao}:{" "}
          {diff.mudadas === 0 && diff.novas === 0 && diff.sumidas === 0
            ? "mesma sequência de cenas — os fatos não mudaram o texto."
            : `${diff.mudadas} cena(s) alterada(s), ${diff.novas} nova(s), ${diff.sumidas} removida(s) de ${diff.total}.`}
        </p>
      )}

      {item.estado === "rejeitada" && item.motivo_rejeicao && (
        <p className="rounded-xl border border-destructive/35 bg-destructive/8 px-3 py-2 text-sm text-foreground">
          <strong>Motivo da rejeição:</strong> {item.motivo_rejeicao}
        </p>
      )}

      {erro && (
        <p className="rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {erro}
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
        <div className="overflow-hidden rounded-2xl border border-border shadow-sm">
          <div className="h-[70dvh]">
            <EdicaoAgregada
              cenas={montagem.sequencia}
              sairPara="/retrospectivas"
              ocultarFechar
            />
          </div>
        </div>

        <aside className="space-y-3">
          <div className="rounded-2xl border border-border bg-card p-4">
            <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Ações da revisão
            </p>
            <div className="flex flex-col gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setImersivo(true)}
                disabled={pendente}
                className="min-h-11"
              >
                <ArrowsOutSimple size={16} className="mr-1.5" /> Assistir no modo imersivo{" "}
                <kbd className="ml-1.5 rounded bg-muted px-1 text-[10px]">I</kbd>
              </Button>
              {item.estado === "rascunho" && (
                <Button
                  type="button"
                  onClick={() =>
                    executar(() => aprovarRetrospectiva(item.id), {
                      avancarParaPendente: true,
                    })
                  }
                  disabled={pendente}
                  className="min-h-11"
                >
                  <Check size={16} className="mr-1.5" /> Aprovar{" "}
                  <kbd className="ml-1.5 rounded bg-white/20 px-1 text-[10px]">A</kbd>
                </Button>
              )}
              {item.estado === "revisada" && (
                <Button
                  type="button"
                  onClick={() =>
                    executar(() => publicarRetrospectiva(item.id), {
                      avancarParaPendente: true,
                    })
                  }
                  disabled={pendente}
                  className="min-h-11"
                >
                  <PaperPlaneTilt size={16} className="mr-1.5" /> Publicar{" "}
                  <kbd className="ml-1.5 rounded bg-white/20 px-1 text-[10px]">P</kbd>
                </Button>
              )}
              {(item.estado === "rascunho" || item.estado === "revisada") && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setMotivoAberto((aberto) => !aberto)}
                  disabled={pendente}
                  className="min-h-11"
                >
                  <X size={16} className="mr-1.5" /> Rejeitar{" "}
                  <kbd className="ml-1.5 rounded bg-muted px-1 text-[10px]">R</kbd>
                </Button>
              )}
              {item.estado === "rascunho" && (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setOmitirAberto((aberto) => !aberto)}
                    disabled={pendente}
                    className="min-h-11"
                  >
                    <Scissors size={16} className="mr-1.5" /> Omitir conector{" "}
                    <kbd className="ml-1.5 rounded bg-muted px-1 text-[10px]">O</kbd>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() =>
                      executar(() => regenerarRetrospectiva(item.id), {
                        avancarParaPendente: true,
                      })
                    }
                    disabled={pendente}
                    className="min-h-11"
                  >
                    <ArrowCounterClockwise size={16} className="mr-1.5" /> Regenerar{" "}
                    <kbd className="ml-1.5 rounded bg-muted px-1 text-[10px]">G</kbd>
                  </Button>
                </>
              )}
              <Button
                type="button"
                variant="ghost"
                onClick={proxima}
                disabled={indice >= itens.length - 1 || pendente}
                className="min-h-11"
              >
                <Eye size={16} className="mr-1.5" /> Próxima{" "}
                <kbd className="ml-1.5 rounded bg-muted px-1 text-[10px]">→</kbd>
              </Button>
            </div>
          </div>

          {motivoAberto &&
            (item.estado === "rascunho" || item.estado === "revisada") && (
              <form
                className="rounded-2xl border border-border bg-card p-4"
                onSubmit={(evento) => {
                  evento.preventDefault();
                  executar(() => rejeitarRetrospectiva(item.id, motivo), {
                    avancarParaPendente: true,
                  });
                }}
              >
                <label
                  htmlFor="motivo-rejeicao"
                  className="mb-2 block text-xs font-semibold uppercase tracking-wide text-muted-foreground"
                >
                  Motivo da rejeição
                </label>
                <Textarea
                  id="motivo-rejeicao"
                  value={motivo}
                  onChange={(evento) => setMotivo(evento.target.value)}
                  rows={3}
                  autoFocus
                  placeholder="O que precisa mudar nesta edição?"
                />
                <Button
                  type="submit"
                  variant="destructive"
                  className="mt-2 min-h-11 w-full"
                  disabled={pendente || motivo.trim().length < 3}
                >
                  Confirmar rejeição
                </Button>
              </form>
            )}

          {omitirAberto && item.estado === "rascunho" && (
            <div className="rounded-2xl border border-border bg-card p-4">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Omitir qual conector?
              </p>
              <p className="mb-2 text-xs text-muted-foreground">
                A frase sai da prévia. As outras cenas continuam na mesma ordem.
              </p>
              <div className="flex flex-col gap-1.5">
                {conectoresDaEdicao.map((cena) => (
                  <Button
                    key={cena.chave}
                    type="button"
                    variant="outline"
                    disabled={pendente}
                    onClick={() =>
                      executar(() => omitirConectorRetrospectiva(item.id, cena.chave))
                    }
                    className="min-h-11 h-auto flex-col items-start gap-0 px-2.5 py-1.5 text-left text-xs font-normal whitespace-normal"
                  >
                    <span className="font-medium">
                      capítulo {cena.indiceCapitulo + 1} · {cena.juncao}
                    </span>
                    <span className="mt-0.5 block truncate text-muted-foreground">
                      {cena.texto}
                    </span>
                  </Button>
                ))}
              </div>
            </div>
          )}
        </aside>
      </div>

      {imersivo && (
        <RevisaoImersivaDialog
          item={item}
          montagem={montagem}
          indice={indice}
          resumo={resumo}
          alertas={alertas}
          rotulosChecklist={ROTULOS_CHECKLIST}
          diff={diff}
          conectores={conectoresDaEdicao}
          pendente={pendente}
          erro={erro}
          temAnterior={indice > 0}
          temProxima={indice < itens.length - 1}
          temProximaPendente={proximaPendenteIdx !== null}
          onFechar={() => setImersivo(false)}
          onAnterior={anteriorItem}
          onProxima={proxima}
          onProximaPendente={irProximaPendente}
          onAprovar={() =>
            executar(() => aprovarRetrospectiva(item.id), {
              avancarParaPendente: true,
            })
          }
          onPublicar={() =>
            executar(() => publicarRetrospectiva(item.id), {
              avancarParaPendente: true,
            })
          }
          onRejeitar={(texto) =>
            executar(() => rejeitarRetrospectiva(item.id, texto), {
              avancarParaPendente: true,
            })
          }
          onOmitirConector={(chave) =>
            executar(() => omitirConectorRetrospectiva(item.id, chave))
          }
          onRegenerar={() =>
            executar(() => regenerarRetrospectiva(item.id), {
              avancarParaPendente: true,
            })
          }
        />
      )}
    </div>
  );
}
