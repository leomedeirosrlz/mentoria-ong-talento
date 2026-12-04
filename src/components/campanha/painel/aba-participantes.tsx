"use client";

import { useMemo, useState } from "react";
import { MagnifyingGlass, Package, ShieldCheck, WarningCircle } from "@phosphor-icons/react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FilterChipRow, filterChipCls } from "@/components/ui/filter-chip";
import { Input } from "@/components/ui/input";
import { cn, normaliza } from "@/lib/utils";
import {
  ROTULO_ENTREGA,
  ROTULO_TRILHA,
  formatarDataCivilCurta,
} from "../shared/formatadores";
import type { ParticipantePainelVM } from "../shared/tipos";

export type FiltroParticipantesPainel =
  | "todos"
  | "espera_72h"
  | "em_revisao"
  | "travados"
  | "revisao_pos_trava"
  | "jovens";

const ROTULO_KIT_COMPLETO: Record<
  ParticipantePainelVM["kitCompletoEstado"],
  { texto: string; classe: string }
> = {
  nao_alcancado: {
    texto: "Não alcançado",
    classe: "border-border text-muted-foreground",
  },
  em_espera_72h: {
    texto: "Em espera 72h",
    classe: "border-[var(--warn-border)] bg-[var(--warn-bg)] text-[var(--warn-text)]",
  },
  em_revisao: {
    texto: "Em revisão",
    classe: "border-[var(--warn-border)] bg-[var(--warn-bg)] text-[var(--warn-text)]",
  },
  travado: {
    texto: "Garantido",
    classe: "border-[var(--ok-border)] bg-[var(--ok-bg)] text-[var(--ok-text)]",
  },
  travado_via_excecao: {
    texto: "Via exceção",
    classe: "border-[var(--info-border)] bg-[var(--info-bg)] text-[var(--info-text)]",
  },
  revisao_pos_trava: {
    texto: "Revisão pós-trava",
    classe: "border-[var(--danger-border)] bg-[var(--danger-bg)] text-[var(--danger-text)]",
  },
};

function correspondeFiltro(
  p: ParticipantePainelVM,
  filtro: FiltroParticipantesPainel
): boolean {
  switch (filtro) {
    case "todos":
      return true;
    case "espera_72h":
      return p.kitCompletoEstado === "em_espera_72h";
    case "em_revisao":
      return p.kitCompletoEstado === "em_revisao";
    case "travados":
      return (
        p.kitCompletoEstado === "travado" ||
        p.kitCompletoEstado === "travado_via_excecao"
      );
    case "revisao_pos_trava":
      return p.kitCompletoEstado === "revisao_pos_trava";
    case "jovens":
      return p.trilha === "jovem";
  }
}

/** Lista operacional de participantes e entregas do painel da coordenação (T037). */
export function AbaParticipantes({
  participantes,
  onRegistrarEntrega,
  onConcederExcecao,
}: {
  participantes: readonly ParticipantePainelVM[];
  onRegistrarEntrega?: (participanteId: string) => void;
  onConcederExcecao?: (participanteId: string) => void;
}) {
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<FiltroParticipantesPainel>("todos");

  const contagens = useMemo(() => {
    return {
      todos: participantes.length,
      espera_72h: participantes.filter((p) => correspondeFiltro(p, "espera_72h")).length,
      em_revisao: participantes.filter((p) => correspondeFiltro(p, "em_revisao")).length,
      travados: participantes.filter((p) => correspondeFiltro(p, "travados")).length,
      revisao_pos_trava: participantes.filter((p) =>
        correspondeFiltro(p, "revisao_pos_trava")
      ).length,
      jovens: participantes.filter((p) => correspondeFiltro(p, "jovens")).length,
    };
  }, [participantes]);

  const filtrados = useMemo(() => {
    const termo = normaliza(busca.trim());
    return participantes.filter((p) => {
      if (!correspondeFiltro(p, filtro)) return false;
      if (!termo) return true;
      return (
        normaliza(p.nome).includes(termo) ||
        normaliza(p.turmaNome).includes(termo) ||
        normaliza(ROTULO_TRILHA[p.trilha]).includes(termo)
      );
    });
  }, [participantes, filtro, busca]);

  const opcoesFiltro: readonly {
    id: FiltroParticipantesPainel;
    rotulo: string;
    qtd: number;
  }[] = [
    { id: "todos", rotulo: "Todos", qtd: contagens.todos },
    { id: "espera_72h", rotulo: "Em espera 72h", qtd: contagens.espera_72h },
    { id: "em_revisao", rotulo: "Em revisão", qtd: contagens.em_revisao },
    { id: "travados", rotulo: "Travados", qtd: contagens.travados },
    { id: "revisao_pos_trava", rotulo: "Revisão pós-trava", qtd: contagens.revisao_pos_trava },
    { id: "jovens", rotulo: "Jovens", qtd: contagens.jovens },
  ];

  return (
    <div className="@container space-y-4">
      <div className="flex flex-col gap-3 @3xl:flex-row @3xl:items-center @3xl:justify-between">
        <div className="relative w-full @3xl:max-w-xs">
          <MagnifyingGlass
            size={15}
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            type="search"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar participante por nome"
            aria-label="Buscar participante por nome"
            className="pl-8"
          />
        </div>

        <FilterChipRow aria-label="Filtrar participantes por estado">
          {opcoesFiltro.map((op) => {
            const ativo = filtro === op.id;
            return (
              <Button
                key={op.id}
                type="button"
                variant="ghost"
                aria-pressed={ativo}
                onClick={() => setFiltro(op.id)}
                className={cn(
                  "h-auto border-solid",
                  filterChipCls(ativo),
                  ativo && "hover:bg-foreground hover:text-background"
                )}
              >
                <span>{op.rotulo}</span>
                <span
                  className={cn(
                    "font-mono text-[11px] tabular-nums",
                    ativo ? "text-background/80" : "text-muted-foreground"
                  )}
                >
                  {op.qtd}
                </span>
              </Button>
            );
          })}
        </FilterChipRow>
      </div>

      {filtrados.length === 0 ? (
        <Card size="sm" className="p-6 text-center">
          <p className="text-sm font-medium text-foreground">
            Nenhum participante encontrado para este filtro.
          </p>
          <p className="mx-auto mt-1 max-w-[68ch] text-xs text-muted-foreground">
            Ajuste o termo de busca ou volte para o filtro &ldquo;Todos&rdquo; para ver a turma completa.
          </p>
        </Card>
      ) : (
        <Card className="py-0">
          <div
            aria-hidden="true"
            className="hidden border-b border-border/60 bg-muted/40 px-4 py-2.5 text-[11px] font-semibold tracking-[0.06em] text-muted-foreground uppercase @4xl:grid @4xl:grid-cols-[minmax(0,1.5fr)_7.5rem_12.5rem_4.75rem_4.75rem_4.75rem_minmax(0,1.35fr)] @4xl:gap-3"
          >
            <span>Participante</span>
            <span>Pontos</span>
            <span>Kits</span>
            <span className="text-right">Realizado</span>
            <span className="text-right">Plano</span>
            <span className="text-right">Resumo</span>
            <span>Entrega</span>
          </div>

          <ul
            key={`${filtro}:${busca.trim()}`}
            className="divide-y divide-border/60"
          >
            {filtrados.map((p, idx) => {
              const kitBadge = ROTULO_KIT_COMPLETO[p.kitCompletoEstado];
              const bloqueada = p.entrega.status === "bloqueada_revisao";
              const podeRegistrarEntrega =
                onRegistrarEntrega != null &&
                p.entrega.status !== "nao_aplicavel" &&
                p.entrega.status !== "entregue" &&
                !bloqueada;
              const podeConcederExcecao =
                onConcederExcecao != null &&
                p.trilha !== "jovem" &&
                !p.excecao &&
                p.kitCompletoEstado !== "travado" &&
                p.kitCompletoEstado !== "travado_via_excecao" &&
                p.kitCompletoEstado !== "revisao_pos_trava";

              return (
                <li
                  key={p.id}
                  style={{ "--i": Math.min(idx, 10) } as React.CSSProperties}
                  className="animate-enter p-4 @4xl:grid @4xl:grid-cols-[minmax(0,1.5fr)_7.5rem_12.5rem_4.75rem_4.75rem_4.75rem_minmax(0,1.35fr)] @4xl:items-start @4xl:gap-3"
                >
                  {/* Identificação */}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm font-semibold text-foreground">
                        {p.nome}
                      </span>
                      {p.turmaSigla ? (
                        <Badge variant="outline" title={p.turmaNome}>
                          {p.turmaSigla}
                        </Badge>
                      ) : (
                        <span className="text-xs text-muted-foreground">
                          {p.turmaNome}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {normaliza(p.papelLabel) === normaliza(ROTULO_TRILHA[p.trilha])
                        ? p.papelLabel
                        : `${p.papelLabel} · ${ROTULO_TRILHA[p.trilha]}`}{" "}
                      · <span className="whitespace-nowrap">{p.turmaNome}</span>
                    </p>
                  </div>

                  {/* Pontos */}
                  <div className="mt-3 @4xl:mt-0">
                    <p className="text-xs text-muted-foreground @4xl:hidden">Pontos</p>
                    <p className="text-sm font-semibold tabular-nums text-foreground">
                      {p.pontosConsolidados} de {p.tetoPontos}
                    </p>
                    {p.pontosAConsolidar > 0 && (
                      <p className="mt-0.5 text-xs tabular-nums text-muted-foreground">
                        +{p.pontosAConsolidar} a consolidar
                      </p>
                    )}
                  </div>

                  {/* Kits */}
                  <div className="mt-3 space-y-1.5 @4xl:mt-0">
                    <p className="text-xs text-muted-foreground @4xl:hidden">Kits</p>
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="font-medium text-foreground">
                        {p.trilha === "jovem" ? "Kit único:" : "Padrão:"}
                      </span>
                      <span className="text-muted-foreground">
                        {p.kitPadraoGarantido
                          ? p.kitPadraoEm
                            ? `Garantido (${formatarDataCivilCurta(p.kitPadraoEm)})`
                            : "Garantido"
                          : "Em andamento"}
                      </span>
                    </div>

                    {p.trilha !== "jovem" && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-medium text-foreground">
                          Completo:
                        </span>
                        <Badge variant="outline" className={kitBadge.classe}>
                          {kitBadge.texto}
                        </Badge>
                        {p.kitCompletoEm && (
                          <span className="text-xs tabular-nums text-muted-foreground">
                            {formatarDataCivilCurta(p.kitCompletoEm)}
                          </span>
                        )}
                      </div>
                    )}

                    {p.excecao && (
                      <div className="rounded-lg border border-[var(--info-border)] bg-[var(--info-bg)] px-2.5 py-2 text-xs text-[var(--info-text)]">
                        <p className="inline-flex items-center gap-1 font-medium">
                          <ShieldCheck size={13} aria-hidden />
                          Exceção por {p.excecao.concedidaPor} ({formatarDataCivilCurta(p.excecao.concedidaEm)})
                        </p>
                        <p className="mt-0.5">{p.excecao.motivo}</p>
                      </div>
                    )}
                  </div>

                  {/* 3 estados separados (SC-004 / T039) */}
                  <div className="mt-3 grid grid-cols-3 gap-2 rounded-lg bg-muted/60 p-2 @4xl:contents @4xl:bg-transparent @4xl:p-0">
                    <div className="text-center @4xl:text-right">
                      <span className="block text-[11px] text-muted-foreground @4xl:hidden">
                        Realizado
                      </span>
                      <span className="text-sm font-semibold tabular-nums text-foreground">
                        {p.realizadosComRegistro}
                      </span>
                    </div>
                    <div className="text-center @4xl:text-right">
                      <span className="block text-[11px] text-muted-foreground @4xl:hidden">
                        Plano
                      </span>
                      <span className="text-sm font-semibold tabular-nums text-foreground">
                        {p.resolvidosPorPlano}
                      </span>
                    </div>
                    <div className="text-center @4xl:text-right">
                      <span className="block text-[11px] text-muted-foreground @4xl:hidden">
                        Resumo
                      </span>
                      <span className="text-sm font-semibold tabular-nums text-foreground">
                        {p.regularizadosPorResumo}
                      </span>
                    </div>
                  </div>

                  {/* Entrega e ações condicionais */}
                  <div className="mt-3 space-y-1.5 @4xl:mt-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-medium text-foreground">
                        {ROTULO_ENTREGA[p.entrega.status]}
                      </span>
                      {p.entrega.dataEm && (
                        <span className="text-xs tabular-nums text-muted-foreground">
                          · {formatarDataCivilCurta(p.entrega.dataEm)}
                        </span>
                      )}
                    </div>
                    {p.entrega.registradaPor && (
                      <p className="text-xs text-muted-foreground">
                        Registrada por {p.entrega.registradaPor}
                      </p>
                    )}
                    {p.entrega.observacao && (
                      <p className="text-xs text-muted-foreground">
                        {p.entrega.observacao}
                      </p>
                    )}

                    {bloqueada && (
                      <p className="inline-flex items-start gap-1.5 rounded-lg border border-[var(--danger-border)] bg-[var(--danger-bg)] px-2.5 py-1.5 text-xs text-[var(--danger-text)]">
                        <WarningCircle size={14} className="mt-0.5 shrink-0" aria-hidden />
                        <span>
                          Entrega bloqueada para ajuste operacional após revisão.
                        </span>
                      </p>
                    )}

                    {(podeRegistrarEntrega || podeConcederExcecao) && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {podeRegistrarEntrega && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => onRegistrarEntrega(p.id)}
                          >
                            <Package size={14} aria-hidden />
                            Registrar entrega
                          </Button>
                        )}
                        {podeConcederExcecao && (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => onConcederExcecao(p.id)}
                          >
                            Conceder exceção
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </div>
  );
}
