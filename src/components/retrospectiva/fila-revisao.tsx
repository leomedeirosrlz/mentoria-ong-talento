"use client";

// Fila rápida de revisão da coordenação (F15/C3): uma edição por vez,
// prévia fiel no mesmo renderer da entrega, contador x/y, alertas do
// checklist do dry-run sempre visíveis e o ciclo inteiro por teclado —
// a fila foi desenhada pra revisar dezenas de edições sem tirar a mão
// do teclado, não pra passear de mouse.
//
// Atalhos: A aprova · P publica · R rejeita (abre o motivo) · O abre a
// lista de conectores pra omitir · G regenera · →/N próxima · ← anterior.
// Letras mortas enquanto o campo de motivo está focado.

import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowCounterClockwise,
  ArrowRight,
  ArrowLeft,
  Check,
  Eye,
  PaperPlaneTilt,
  Scissors,
  WarningOctagon,
  X,
} from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { EdicaoAgregada } from "@/components/retrospectiva/edicao-agregada";
import type { CenaSpec } from "@/lib/retrospectiva-edicao-cenas";
import {
  diffMontagens,
  type FilaRetrospectivaItem,
  type MontagemPersistida,
} from "@/lib/retrospectiva-geracoes-core";
import {
  aprovarRetrospectiva,
  omitirConectorRetrospectiva,
  publicarRetrospectiva,
  regenerarRetrospectiva,
  rejeitarRetrospectiva,
} from "@/lib/actions-retrospectiva-fila";
import type { Json } from "@/lib/database.types";
import { cn } from "@/lib/utils";

type ItemFila = FilaRetrospectivaItem & {
  publicadaAnterior: {
    versao: number;
    montagem_cenas: Json;
    fontes_hash: string;
  } | null;
};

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
  return Array.isArray(montagem.sequencia) ? montagem : null;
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

export function FilaRevisaoRetrospectivas({ itens }: { itens: ItemFila[] }) {
  const router = useRouter();
  const [indice, setIndice] = useState(0);
  const [motivoAberto, setMotivoAberto] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [omitirAberto, setOmitirAberto] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();

  const item = itens[Math.min(indice, itens.length - 1)];
  const montagem = item ? montagemDe(item.montagem_cenas) : null;

  const executar = useCallback(
    (acao: () => Promise<{ ok?: true; error?: string }>) => {
      setErro(null);
      iniciar(async () => {
        const resultado = await acao();
        if ("error" in resultado && resultado.error) {
          setErro(resultado.error);
          return;
        }
        setMotivoAberto(false);
        setMotivo("");
        setOmitirAberto(false);
        router.refresh();
      });
    },
    [iniciar, router],
  );

  const proxima = useCallback(() => {
    setIndice((atual) => Math.min(atual + 1, itens.length - 1));
    setMotivoAberto(false);
    setOmitirAberto(false);
  }, [itens.length]);

  const anteriorItem = useCallback(() => {
    setIndice((atual) => Math.max(atual - 1, 0));
    setMotivoAberto(false);
    setOmitirAberto(false);
  }, []);

  useEffect(() => {
    function aoTeclar(evento: KeyboardEvent) {
      const alvo = evento.target as HTMLElement | null;
      if (
        alvo &&
        (alvo.tagName === "INPUT" ||
          alvo.tagName === "TEXTAREA" ||
          alvo.isContentEditable)
      ) {
        return;
      }
      if (document.querySelector("dialog[open]")) return;
      if (!item || pendente) return;
      const tecla = evento.key.toLowerCase();
      if (tecla === "arrowright" || tecla === "n") {
        evento.preventDefault();
        proxima();
      } else if (tecla === "arrowleft") {
        evento.preventDefault();
        anteriorItem();
      } else if (tecla === "a" && item.estado === "rascunho") {
        executar(() => aprovarRetrospectiva(item.id));
      } else if (tecla === "p" && item.estado === "revisada") {
        executar(() => publicarRetrospectiva(item.id));
      } else if (tecla === "r") {
        setMotivoAberto(true);
      } else if (tecla === "g" && item.estado === "rascunho") {
        executar(() => regenerarRetrospectiva(item.id));
      } else if (tecla === "o" && item.estado === "rascunho") {
        setOmitirAberto((aberto) => !aberto);
      }
    }
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, [item, pendente, proxima, anteriorItem, executar]);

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

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">
            Revisão de retrospectivas
          </h1>
          <p className="text-sm text-muted-foreground">
            {indice + 1}/{itens.length} · {item.leitor_nome ?? "Leitor"} ·{" "}
            {item.papel_leitura === "jovem" ? "edição da jovem" : "edição do mentor"} ·
            versão {item.versao} ·{" "}
            <span
              className={cn(
                "font-medium",
                item.estado === "revisada" ? "text-primary" : "text-amber-600",
              )}
            >
              {item.estado === "revisada" ? "revisada" : "rascunho"}
            </span>
          </p>
        </div>
        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={anteriorItem}
            disabled={indice === 0 || pendente}
            aria-label="Edição anterior"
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
          >
            <ArrowRight size={16} />
          </Button>
        </div>
      </header>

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

      {diff && item.publicadaAnterior && (
        <p className="rounded-xl border border-border bg-card px-3 py-2 text-sm text-muted-foreground">
          Versão {item.versao} contra a publicada v{item.publicadaAnterior.versao}:{" "}
          {diff.mudadas === 0 && diff.novas === 0 && diff.sumidas === 0
            ? "mesma sequência de cenas — os fatos não mudaram o texto."
            : `${diff.mudadas} cena(s) alterada(s), ${diff.novas} nova(s), ${diff.sumidas} removida(s) de ${diff.total}.`}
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
              {item.estado === "rascunho" && (
                <Button
                  type="button"
                  onClick={() => executar(() => aprovarRetrospectiva(item.id))}
                  disabled={pendente}
                >
                  <Check size={16} className="mr-1.5" /> Aprovar{" "}
                  <kbd className="ml-1.5 rounded bg-white/20 px-1 text-[10px]">A</kbd>
                </Button>
              )}
              {item.estado === "revisada" && (
                <Button
                  type="button"
                  onClick={() => executar(() => publicarRetrospectiva(item.id))}
                  disabled={pendente}
                >
                  <PaperPlaneTilt size={16} className="mr-1.5" /> Publicar{" "}
                  <kbd className="ml-1.5 rounded bg-white/20 px-1 text-[10px]">P</kbd>
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                onClick={() => setMotivoAberto((aberto) => !aberto)}
                disabled={pendente}
              >
                <X size={16} className="mr-1.5" /> Rejeitar{" "}
                <kbd className="ml-1.5 rounded bg-muted px-1 text-[10px]">R</kbd>
              </Button>
              {item.estado === "rascunho" && (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setOmitirAberto((aberto) => !aberto)}
                    disabled={pendente}
                  >
                    <Scissors size={16} className="mr-1.5" /> Omitir conector{" "}
                    <kbd className="ml-1.5 rounded bg-muted px-1 text-[10px]">O</kbd>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => executar(() => regenerarRetrospectiva(item.id))}
                    disabled={pendente}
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
              >
                <Eye size={16} className="mr-1.5" /> Próxima{" "}
                <kbd className="ml-1.5 rounded bg-muted px-1 text-[10px]">→</kbd>
              </Button>
            </div>
          </div>

          {motivoAberto && (
            <form
              className="rounded-2xl border border-border bg-card p-4"
              onSubmit={(evento) => {
                evento.preventDefault();
                executar(() => rejeitarRetrospectiva(item.id, motivo));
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
                className="mt-2 w-full"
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
                O texto vira o neutro — a frase nunca fica com buraco.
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
                    className="h-auto flex-col items-start gap-0 px-2.5 py-1.5 text-left text-xs font-normal whitespace-normal"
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
    </div>
  );
}
