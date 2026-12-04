"use client";

import { CaretDown, Clock, ShieldCheck } from "@phosphor-icons/react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import {
  ROTULO_STATUS_REVISAO,
  formatarContagemRegressiva72h,
  formatarDataHoraCurta,
  formatarListaPassos,
} from "../shared/formatadores";
import type { RevisaoRegularizacaoVM } from "../shared/tipos";

/** Revisões de regularização na janela de 72h com separação estrutural entre
 *  contestações pendentes, janela aberta sem contestação e histórico (T039, FR-034). */
export function AbaRevisoes({
  revisoes,
  agoraIso,
  onAbrirContestacao,
  onRejeitarContestacao,
  onAnularRegularizacao,
}: {
  revisoes: readonly RevisaoRegularizacaoVM[];
  agoraIso: string;
  onAbrirContestacao?: (revisaoId: string) => void;
  onRejeitarContestacao?: (revisaoId: string) => void;
  onAnularRegularizacao?: (revisaoId: string) => void;
}) {
  const contestacoesPendentes = revisoes.filter(
    (r) => r.status === "contestacao_pendente"
  );

  // FR-034: inclui mesmo com requisitos do kit pendentes e ordena pelo menor tempo restante
  const emJanelaSemContestacao = revisoes
    .filter((r) => r.status === "em_janela_sem_contestacao")
    .slice()
    .sort((a, b) => {
      const aMs = new Date(a.prazo72hEm).getTime();
      const bMs = new Date(b.prazo72hEm).getTime();
      if (Number.isNaN(aMs) || Number.isNaN(bMs)) return 0;
      return aMs - bMs;
    });

  const historico = revisoes.filter(
    (r) =>
      r.status !== "contestacao_pendente" &&
      r.status !== "em_janela_sem_contestacao"
  );

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-[var(--info-border)] bg-[var(--info-bg)] px-4 py-3 text-xs text-[var(--info-text)]">
        <p className="max-w-[68ch] leading-relaxed">
          Textos de regularização e registros de revisão são restritos à coordenação e nunca são exibidos ao jovem (privacidade e LGPD).
        </p>
      </div>

      {/* Seção 1 — Contestações pendentes */}
      <section aria-labelledby="revisoes-contestacoes-titulo" className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="revisoes-contestacoes-titulo" className="text-base font-semibold text-foreground">
            Contestações pendentes
          </h2>
          <Badge variant="outline" className="tabular-nums">
            {contestacoesPendentes.length}
          </Badge>
        </div>

        {contestacoesPendentes.length === 0 ? (
          <Card size="sm" className="p-4">
            <p className="text-sm text-muted-foreground">
              Nenhuma contestação pendente no momento.
            </p>
          </Card>
        ) : (
          <Card className="py-0">
            <ul className="divide-y divide-border/60">
              {contestacoesPendentes.map((r) => {
                const contagem = formatarContagemRegressiva72h(r.prazo72hEm, agoraIso);
                return (
                  <li key={r.id} className="space-y-3 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-foreground">
                          {r.participanteNome}
                        </p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {r.duplaRotulo} · {r.turmaNome} · Passos: {formatarListaPassos(r.numerosCobertos)}
                          {r.quantidadeDeclarada != null
                            ? ` (${r.quantidadeDeclarada} declarados)`
                            : ""}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge
                          variant="outline"
                          className="border-[var(--warn-border)] bg-[var(--warn-bg)] text-[var(--warn-text)]"
                        >
                          Trava do kit pausada
                        </Badge>
                        <Badge variant="outline" className="gap-1 tabular-nums">
                          <Clock size={12} aria-hidden />
                          {contagem.rotulo}
                        </Badge>
                      </div>
                    </div>

                    <div className="rounded-lg bg-muted/60 p-3 text-sm">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-medium text-foreground">
                          Resumo enviado em {formatarDataHoraCurta(r.enviadaEm)}
                        </span>
                        <Badge variant="outline" className="text-muted-foreground">
                          Restrito à coordenação
                        </Badge>
                      </div>
                      <p className="mt-1.5 max-w-[68ch] text-sm text-foreground">
                        {r.resumoCurto}
                      </p>
                      <p className="mt-1 max-w-[68ch] text-xs text-muted-foreground">
                        Combinado de retomada: {r.combinadoRetomada}
                      </p>
                    </div>

                    {r.contestacao && (
                      <div className="rounded-lg border border-[var(--warn-border)] bg-[var(--warn-bg)] p-3 text-xs text-[var(--warn-text)]">
                        <p className="font-semibold">
                          Contestação aberta por {r.contestacao.autoraNome} em {formatarDataHoraCurta(r.contestacao.abertaEm)}
                        </p>
                        <p className="mt-1 max-w-[68ch]">{r.contestacao.motivo}</p>
                        <p className="mt-1.5 font-medium">
                          Enquanto pendente, o kit completo permanece aguardando desfecho sem travar.
                        </p>
                      </div>
                    )}

                    {(onRejeitarContestacao != null || onAnularRegularizacao != null) && (
                      <div className="flex flex-wrap gap-2">
                        {onRejeitarContestacao != null && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => onRejeitarContestacao(r.id)}
                          >
                            Rejeitar contestação
                          </Button>
                        )}
                        {onAnularRegularizacao != null && (
                          <Button
                            type="button"
                            size="sm"
                            variant="destructive"
                            onClick={() => onAnularRegularizacao(r.id)}
                          >
                            Anular regularização
                          </Button>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </Card>
        )}
      </section>

      {/* Seção 2 — Regularizações em janela de 72h (sem contestação) */}
      <section aria-labelledby="revisoes-janela-titulo" className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="revisoes-janela-titulo" className="text-base font-semibold text-foreground">
            Regularizações em janela de 72h
          </h2>
          <Badge variant="outline" className="tabular-nums">
            {emJanelaSemContestacao.length}
          </Badge>
        </div>

        {emJanelaSemContestacao.length === 0 ? (
          <Card size="sm" className="p-4">
            <p className="text-sm text-muted-foreground">
              Nenhuma regularização aberta sem contestação nesta janela.
            </p>
          </Card>
        ) : (
          <Card className="py-0">
            <ul className="divide-y divide-border/60">
              {emJanelaSemContestacao.map((r) => {
                const contagem = formatarContagemRegressiva72h(r.prazo72hEm, agoraIso);
                return (
                  <li key={r.id} className="space-y-3 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-foreground">
                          {r.participanteNome}
                        </p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {r.duplaRotulo} · {r.turmaNome} · Passos: {formatarListaPassos(r.numerosCobertos)}
                          {r.quantidadeDeclarada != null
                            ? ` (${r.quantidadeDeclarada} declarados)`
                            : ""}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge
                          variant="outline"
                          className={cn(
                            r.requisitosKitCumpridos
                              ? "border-[var(--ok-border)] bg-[var(--ok-bg)] text-[var(--ok-text)]"
                              : "border-border text-muted-foreground"
                          )}
                        >
                          {r.requisitosKitCumpridos
                            ? "Requisitos do kit cumpridos"
                            : "Demais requisitos pendentes"}
                        </Badge>
                        <Badge
                          variant="outline"
                          className={cn(
                            "gap-1 tabular-nums",
                            contagem.urgente &&
                              "border-[var(--warn-border)] bg-[var(--warn-bg)] text-[var(--warn-text)]"
                          )}
                        >
                          <Clock size={12} aria-hidden />
                          {contagem.rotulo}
                        </Badge>
                      </div>
                    </div>

                    <div className="rounded-lg bg-muted/60 p-3 text-sm">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-medium text-foreground">
                          Enviada em {formatarDataHoraCurta(r.enviadaEm)} · Prazo até {formatarDataHoraCurta(r.prazo72hEm)}
                        </span>
                        <Badge variant="outline" className="text-muted-foreground">
                          Restrito à coordenação
                        </Badge>
                      </div>
                      <p className="mt-1.5 max-w-[68ch] text-sm text-foreground">
                        {r.resumoCurto}
                      </p>
                      <p className="mt-1 max-w-[68ch] text-xs text-muted-foreground">
                        Combinado de retomada: {r.combinadoRetomada}
                      </p>
                    </div>

                    {(onAbrirContestacao != null || onAnularRegularizacao != null) && (
                      <div className="flex flex-wrap gap-2">
                        {onAbrirContestacao != null && !contagem.expirada && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => onAbrirContestacao(r.id)}
                          >
                            Abrir contestação
                          </Button>
                        )}
                        {onAnularRegularizacao != null && (
                          <Button
                            type="button"
                            size="sm"
                            variant="destructive"
                            onClick={() => onAnularRegularizacao(r.id)}
                          >
                            Anular regularização
                          </Button>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </Card>
        )}
      </section>

      {/* Seção 3 — Histórico de revisões */}
      {historico.length > 0 && (
        <details className="group rounded-xl bg-card shadow-[var(--shadow-border)]">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 text-sm font-semibold text-foreground select-none">
            <span className="inline-flex items-center gap-2">
              <ShieldCheck size={16} className="text-muted-foreground" aria-hidden />
              <span>Histórico de revisões</span>
              <Badge variant="outline" className="tabular-nums">
                {historico.length}
              </Badge>
            </span>
            <CaretDown
              size={15}
              aria-hidden
              className="text-muted-foreground transition-transform group-open:rotate-180"
            />
          </summary>

          <ul className="divide-y divide-border/60 border-t border-border/60">
            {historico.map((r) => (
              <li key={r.id} className="space-y-2 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-foreground">
                      {r.participanteNome}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {r.duplaRotulo} · {r.turmaNome} · Passos: {formatarListaPassos(r.numerosCobertos)}
                    </p>
                  </div>
                  <Badge variant="outline">{ROTULO_STATUS_REVISAO[r.status]}</Badge>
                </div>

                {r.anulacao && (
                  <div className="rounded-lg bg-muted/60 p-3 text-xs">
                    <p className="font-medium text-foreground">
                      Anulada por {r.anulacao.autoraNome} em {formatarDataHoraCurta(r.anulacao.anuladaEm)}
                    </p>
                    <p className="mt-1 max-w-[68ch] text-muted-foreground">
                      Motivo: {r.anulacao.motivo}
                    </p>
                    {r.anulacao.posTrava && (
                      <p className="mt-1.5 font-medium text-[var(--danger-text)]">
                        Anulação após trava: pontos e data preservados; entrega bloqueada para ajuste operacional.
                      </p>
                    )}
                  </div>
                )}

                {r.contestacao && !r.anulacao && (
                  <p className="text-xs text-muted-foreground">
                    Contestação de {r.contestacao.autoraNome}: {r.contestacao.motivo}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
