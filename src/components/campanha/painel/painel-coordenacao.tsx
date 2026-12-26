"use client";

import type { KeyboardEvent } from "react";
import { useMemo, useRef, useState } from "react";
import { Info } from "@phosphor-icons/react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { formatarIntervaloJanela } from "../shared/formatadores";
import type { PainelCoordenacaoVM } from "../shared/tipos";
import { AbaParticipantes } from "./aba-participantes";
import { AbaRevisoes } from "./aba-revisoes";
import { AbaSinaisCuidado } from "./aba-sinais-cuidado";

export type AbaPainelCoordenacao = "participantes" | "revisoes" | "sinais";

export type PainelCoordenacaoProps = {
  dados: PainelCoordenacaoVM;
  abaInicial?: AbaPainelCoordenacao;
  onRegistrarEntrega?: (participanteId: string) => void;
  onConcederExcecao?: (participanteId: string) => void;
  onAbrirContestacao?: (revisaoId: string) => void;
  onRejeitarContestacao?: (revisaoId: string) => void;
  onAnularRegularizacao?: (revisaoId: string) => void;
  className?: string;
};

/** Painel operacional da coordenação para acompanhar participantes, entregas,
 *  regularizações na janela de 72h e sinais de cuidado (T037, T039, T041). */
export function PainelCoordenacao({
  dados,
  abaInicial = "participantes",
  onRegistrarEntrega,
  onConcederExcecao,
  onAbrirContestacao,
  onRejeitarContestacao,
  onAnularRegularizacao,
  className,
}: PainelCoordenacaoProps) {
  const [abaAtiva, setAbaAtiva] = useState<AbaPainelCoordenacao>(abaInicial);
  const tabRefs = useRef<Record<AbaPainelCoordenacao, HTMLButtonElement | null>>({
    participantes: null,
    revisoes: null,
    sinais: null,
  });

  const metricas = useMemo(() => {
    const contestacoesPendentes = dados.revisoes.filter(
      (r) => r.status === "contestacao_pendente"
    ).length;
    const emJanela72h = dados.revisoes.filter(
      (r) => r.status === "em_janela_sem_contestacao"
    ).length;
    const kitsEntregues = dados.participantes.filter(
      (p) => p.entrega.status === "entregue"
    ).length;
    const kitsGarantidos = dados.participantes.filter(
      (p) =>
        p.kitPadraoGarantido ||
        p.kitCompletoEstado === "travado" ||
        p.kitCompletoEstado === "travado_via_excecao"
    ).length;

    return {
      contestacoesPendentes,
      emJanela72h,
      kitsEntregues,
      kitsGarantidos,
      revisoesAtivas: contestacoesPendentes + emJanela72h,
    };
  }, [dados.participantes, dados.revisoes]);

  const abas: readonly {
    id: AbaPainelCoordenacao;
    rotulo: string;
    contagem: number;
  }[] = [
    {
      id: "participantes",
      rotulo: "Participantes e entregas",
      contagem: dados.participantes.length,
    },
    {
      id: "revisoes",
      rotulo: "Revisões 72h",
      contagem: metricas.revisoesAtivas,
    },
    {
      id: "sinais",
      rotulo: "Sinais de cuidado",
      contagem: dados.sinaisCuidado.length,
    },
  ];

  function onTabKeyDown(
    e: KeyboardEvent<HTMLButtonElement>,
    indiceAtual: number
  ) {
    let proximo: number | null = null;
    if (e.key === "ArrowRight") proximo = (indiceAtual + 1) % abas.length;
    else if (e.key === "ArrowLeft")
      proximo = (indiceAtual - 1 + abas.length) % abas.length;
    else if (e.key === "Home") proximo = 0;
    else if (e.key === "End") proximo = abas.length - 1;

    if (proximo == null) return;
    e.preventDefault();
    const destino = abas[proximo]!;
    setAbaAtiva(destino.id);
    tabRefs.current[destino.id]?.focus();
  }

  return (
    <div className={cn("space-y-6", className)}>
      <header className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-semibold tracking-tight text-foreground">
                {dados.tituloCampanha}
              </h1>
              {dados.exemplo === true && (
                <Badge variant="outline" className="text-muted-foreground">
                  Dados ilustrativos
                </Badge>
              )}
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              Painel da coordenação · {formatarIntervaloJanela(dados.janela.inicio, dados.janela.fim)}
            </p>
          </div>

          <Popover>
            <PopoverTrigger className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-foreground/80 transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50 sm:min-h-8">
              <Info size={14} aria-hidden />
              Como calculamos
            </PopoverTrigger>
            <PopoverContent align="end" className="w-[min(23rem,calc(100vw-2rem))] p-4">
              <p className="text-sm font-semibold text-foreground">
                Como calculamos
              </p>
              <dl className="mt-3 grid gap-3 text-sm">
                <div>
                  <dt className="font-semibold text-foreground">
                    Realizado com registro
                  </dt>
                  <dd className="mt-0.5 text-muted-foreground">
                    Encontro efetivamente ocorrido e registrado pela dupla.
                  </dd>
                </div>
                <div>
                  <dt className="font-semibold text-foreground">
                    Resolvido por plano
                  </dt>
                  <dd className="mt-0.5 text-muted-foreground">
                    Passo encerrado mediante plano de retomada acompanhado.
                  </dd>
                </div>
                <div>
                  <dt className="font-semibold text-foreground">
                    Regularizado por resumo
                  </dt>
                  <dd className="mt-0.5 text-muted-foreground">
                    Resumo objetivo de passos do início da campanha. Nunca conta como encontro realizado nem quita instrumentos.
                  </dd>
                </div>
                <div>
                  <dt className="font-semibold text-foreground">
                    Duplas em dia após início
                  </dt>
                  <dd className="mt-0.5 text-muted-foreground">
                    Conta somente dupla com ao menos 1 encontro registrado após a abertura da campanha.
                  </dd>
                </div>
              </dl>
            </PopoverContent>
          </Popover>
        </div>

        {/* Faixa de indicadores operacionais (grade única dividida por hairline) */}
        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl bg-border/60 shadow-[var(--shadow-border)] sm:grid-cols-3 lg:grid-cols-5">
          <div className="bg-card p-3.5 sm:p-4">
            <p className="text-xs text-muted-foreground">Duplas em dia</p>
            <p className="mt-1 text-xl font-semibold tabular-nums text-foreground">
              {dados.duplasEmDiaPosD0} / {dados.totalDuplasElegiveis}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Com 1+ encontro após início
            </p>
          </div>

          <div className="bg-card p-3.5 sm:p-4">
            <p className="text-xs text-muted-foreground">Participantes</p>
            <p className="mt-1 text-xl font-semibold tabular-nums text-foreground">
              {dados.participantes.length}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Dados essenciais sem endereço
            </p>
          </div>

          <div className="bg-card p-3.5 sm:p-4">
            <p className="text-xs text-muted-foreground">Contestações pendentes</p>
            <p
              className={cn(
                "mt-1 text-xl font-semibold tabular-nums",
                metricas.contestacoesPendentes > 0
                  ? "text-[var(--warn-text)]"
                  : "text-foreground"
              )}
            >
              {metricas.contestacoesPendentes}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Trava de kit pausada
            </p>
          </div>

          <div className="bg-card p-3.5 sm:p-4">
            <p className="text-xs text-muted-foreground">Em janela de 72h</p>
            <p className="mt-1 text-xl font-semibold tabular-nums text-foreground">
              {metricas.emJanela72h}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Aguardando consolidação
            </p>
          </div>

          <div className="col-span-2 bg-card p-3.5 sm:col-span-1 sm:p-4">
            <p className="text-xs text-muted-foreground">Kits entregues</p>
            <p className="mt-1 text-xl font-semibold tabular-nums text-foreground">
              {metricas.kitsEntregues}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
              De {metricas.kitsGarantidos} garantidos
            </p>
          </div>
        </div>
      </header>

      {/* Navegação por abas acessíveis */}
      <div className="space-y-4">
        <div
          role="tablist"
          aria-label="Visões do painel da coordenação"
          className="flex w-fit max-w-full items-center gap-1 overflow-x-auto overscroll-x-contain rounded-[0.875rem] bg-muted p-1 shadow-[var(--trilho)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {abas.map((aba, indice) => {
            const selecionada = aba.id === abaAtiva;
            return (
              <Button
                key={aba.id}
                ref={(el) => {
                  tabRefs.current[aba.id] = el;
                }}
                type="button"
                variant="ghost"
                role="tab"
                id={`painel-tab-${aba.id}`}
                aria-selected={selecionada}
                aria-controls={`painel-panel-${aba.id}`}
                tabIndex={selecionada ? 0 : -1}
                onClick={() => setAbaAtiva(aba.id)}
                onKeyDown={(e) => onTabKeyDown(e, indice)}
                className={cn(
                  "h-auto min-h-11 shrink-0 gap-1.5 rounded-md px-3 text-sm font-medium sm:min-h-8",
                  selecionada
                    ? "bg-[var(--brand-lime)] font-semibold text-[var(--brand-ink)] shadow-[var(--tecla-pilula)] hover:bg-[var(--brand-lime)] hover:text-[var(--brand-ink)]"
                    : "text-muted-foreground hover:bg-card/70 hover:text-foreground"
                )}
              >
                <span>{aba.rotulo}</span>
                <span
                  className={cn(
                    "font-mono text-[11px] tabular-nums",
                    selecionada ? "text-[var(--brand-ink)]/80" : "text-muted-foreground"
                  )}
                >
                  {aba.contagem}
                </span>
              </Button>
            );
          })}
        </div>

        <div
          role="tabpanel"
          id={`painel-panel-${abaAtiva}`}
          aria-labelledby={`painel-tab-${abaAtiva}`}
          tabIndex={0}
          className="outline-none"
        >
          {abaAtiva === "participantes" && (
            <AbaParticipantes
              participantes={dados.participantes}
              onRegistrarEntrega={onRegistrarEntrega}
              onConcederExcecao={onConcederExcecao}
            />
          )}
          {abaAtiva === "revisoes" && (
            <AbaRevisoes
              revisoes={dados.revisoes}
              agoraIso={dados.agoraIso}
              onAbrirContestacao={onAbrirContestacao}
              onRejeitarContestacao={onRejeitarContestacao}
              onAnularRegularizacao={onAnularRegularizacao}
            />
          )}
          {abaAtiva === "sinais" && (
            <AbaSinaisCuidado sinais={dados.sinaisCuidado} />
          )}
        </div>
      </div>
    </div>
  );
}
