"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  CaretDown,
  CheckCircle,
  Circle,
  Clock,
  Info,
  MapPin,
  Package,
  WarningCircle,
} from "@phosphor-icons/react";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  COPY_KIT_EM_REVISAO,
  COPY_PONTOS,
  textoEstadoConsolidacao,
  textoProgressoPontos,
} from "@/lib/campanha";
import { cn } from "@/lib/utils";
import {
  ITENS_FISICOS_KIT,
  NOTA_ESTOQUE_PADRAO,
  ROTULO_CONTADORES_ENCONTROS,
  ROTULO_ENTREGA,
  ROTULO_TRILHA,
  formatarDataCivilCurta,
  formatarIntervaloJanela,
} from "../shared/formatadores";
import { VitrineKit3D } from "../shared/vitrine-kit-3d";
import type {
  ItemChecklistCampanhaVM,
  PaginaCampanhaAdultoVM,
  ResumoCampanhaAdultoVM,
} from "../shared/tipos";

export type PaginaCampanhaAdultoProps = {
  dados: PaginaCampanhaAdultoVM;
  visual3dPadrao?: ReactNode;
  visual3dCompleto?: ReactNode;
  hrefVoltar?: string;
  enderecoStatus?: "confirmado" | "pendente" | "conferir";
  hrefEndereco?: string;
  onAbrirEndereco?: () => void;
  className?: string;
};

type KitSelecionado = "padrao" | "completo";

function resolverEstadoKitCompleto(resumo: ResumoCampanhaAdultoVM): {
  desbloqueado: boolean;
  rotulo: string;
} {
  if (resumo.revisaoPosTrava) {
    return { desbloqueado: false, rotulo: "Em análise" };
  }
  if (
    resumo.esperaKitCompleto.estado === "travado" ||
    (resumo.kitCompleto.completo && resumo.kitCompletoTravadoEm != null)
  ) {
    return {
      desbloqueado: true,
      rotulo: resumo.kitCompletoTravadoEm
        ? `Desbloqueado em ${formatarDataCivilCurta(resumo.kitCompletoTravadoEm)}`
        : "Desbloqueado",
    };
  }
  if (resumo.esperaKitCompleto.estado === "em_revisao") {
    return { desbloqueado: false, rotulo: COPY_KIT_EM_REVISAO };
  }
  if (resumo.esperaKitCompleto.estado === "em_espera") {
    return { desbloqueado: false, rotulo: "Confirmando (72h)" };
  }
  return {
    desbloqueado: false,
    rotulo: `${resumo.kitCompleto.cumpridos} de ${resumo.kitCompleto.total} passos`,
  };
}

function ItensChecklistAdulto({
  itens,
  mostrarAcoes,
  itemExtra,
  bordaTopo = true,
}: {
  itens: readonly ItemChecklistCampanhaVM[];
  mostrarAcoes: boolean;
  itemExtra?: ReactNode;
  bordaTopo?: boolean;
}) {
  return (
    <ul
      className={cn(
        "divide-y divide-border/60 border-b border-border/60",
        bordaTopo && "border-t"
      )}
    >
      {itens.map((item) => (
        <li
          key={item.chave}
          className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex min-w-0 items-start gap-3">
            {item.cumprido ? (
              <CheckCircle
                size={18}
                weight="fill"
                aria-hidden
                className="mt-0.5 shrink-0 text-[var(--ok)]"
              />
            ) : (
              <Circle
                size={18}
                aria-hidden
                className="mt-0.5 shrink-0 text-muted-foreground"
              />
            )}
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                <span className="text-sm font-medium text-foreground">
                  {item.titulo}
                </span>
                {item.pontos != null && item.pontos > 0 && (
                  <span className="font-mono text-xs tabular-nums text-muted-foreground">
                    +{item.pontos} pts
                  </span>
                )}
                {item.estadoConsolidacao === "consolidado" && (
                  <span className="font-mono text-xs tabular-nums text-muted-foreground">
                    {textoEstadoConsolidacao("consolidado")}
                  </span>
                )}
                {item.estadoConsolidacao === "a_consolidar" && (
                  <Badge variant="outline" className="text-muted-foreground">
                    {textoEstadoConsolidacao("a_consolidar")}
                  </Badge>
                )}
              </div>
              {item.nota && (
                <p className="max-w-[68ch] text-xs leading-relaxed text-muted-foreground">
                  {item.nota}
                </p>
              )}
            </div>
          </div>

          {mostrarAcoes && !item.cumprido && item.acao && (
            <Link
              href={item.acao.href}
              className={cn(
                buttonVariants({ variant: "outline", size: "sm" }),
                "min-h-11 shrink-0 sm:min-h-8"
              )}
            >
              <span>{item.acao.rotulo}</span>
              <ArrowRight size={13} aria-hidden />
            </Link>
          )}
        </li>
      ))}
      {itemExtra}
    </ul>
  );
}

/** Página dedicada da campanha para mentores, especialistas e híbridos (T042). */
export function PaginaCampanhaAdulto({
  dados,
  visual3dPadrao,
  visual3dCompleto,
  hrefVoltar,
  enderecoStatus = "conferir",
  hrefEndereco = "/perfil#endereco",
  onAbrirEndereco,
  className,
}: PaginaCampanhaAdultoProps) {
  const { resumo, resumoEncontros, feedbackFinal, notaEstoque } = dados;
  const campanhaAtiva = resumo.fase === "ativa";
  const campanhaEncerrada = resumo.fase === "encerrada";
  const estadoCompleto = resolverEstadoKitCompleto(resumo);
  const textoPontos = textoProgressoPontos(resumo.pontos.total, resumo.pontos.teto);

  const etapa1Concluida =
    resumo.kitPadrao.completo || dados.checklistBase.every((i) => i.cumprido);
  const [etapa1Aberta, setEtapa1Aberta] = useState(!etapa1Concluida);
  const iniciarNoCompleto =
    Boolean(resumo.kitCompletoTravadoEm) ||
    resumo.kitCompleto.completo ||
    resumo.revisaoPosTrava === true ||
    resumo.esperaKitCompleto.estado === "travado" ||
    resumo.esperaKitCompleto.estado === "em_espera" ||
    resumo.esperaKitCompleto.estado === "em_revisao";
  const [kitSelecionado, setKitSelecionado] = useState<KitSelecionado>(
    iniciarNoCompleto ? "completo" : "padrao"
  );

  const kitPadraoDesbloqueado =
    resumo.kitPadrao.completo || Boolean(resumo.kitPadraoTravadoEm);
  const kitAtualDesbloqueado =
    kitSelecionado === "padrao"
      ? kitPadraoDesbloqueado
      : estadoCompleto.desbloqueado;
  const rotuloKitAtual =
    kitSelecionado === "padrao"
      ? resumo.kitPadraoTravadoEm
        ? `Desbloqueado em ${formatarDataCivilCurta(resumo.kitPadraoTravadoEm)}`
        : kitPadraoDesbloqueado
          ? "Desbloqueado"
          : `${resumo.kitPadrao.cumpridos} de ${resumo.kitPadrao.total} passos`
      : estadoCompleto.rotulo;

  const acaoHero =
    campanhaAtiva && !resumo.revisaoPosTrava
      ? resumo.proximoPasso ?? resumo.acaoRegularizacao ?? null
      : null;

  return (
    <div className={cn("space-y-8", className)}>
      <header className="space-y-3">
        {hrefVoltar && (
          <Link
            href={hrefVoltar}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-md text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-0"
          >
            <ArrowLeft size={14} aria-hidden />
            <span>Voltar</span>
          </Link>
        )}

        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-semibold tracking-tight text-foreground">
                {resumo.tituloCampanha}
              </h1>
              <Badge variant="outline">{ROTULO_TRILHA[resumo.trilha]}</Badge>
              {campanhaEncerrada && (
                <Badge
                  variant="outline"
                  className="border-border bg-muted text-foreground"
                >
                  Campanha encerrada
                </Badge>
              )}
              {resumo.fase === "desligada" && (
                <Badge variant="outline" className="text-muted-foreground">
                  Campanha inativa
                </Badge>
              )}
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              De {formatarIntervaloJanela(resumo.janela.inicio, resumo.janela.fim)}
            </p>
          </div>

          <Popover>
            <PopoverTrigger className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-foreground/80 transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50 sm:min-h-8">
              <Info size={14} aria-hidden />
              Como funciona
            </PopoverTrigger>
            <PopoverContent align="end" className="w-[min(23rem,calc(100vw-2rem))] p-4">
              <p className="text-sm font-semibold text-foreground">
                Como funciona
              </p>
              <dl className="mt-3 grid gap-3 text-sm">
                <div>
                  <dt className="font-semibold text-foreground">
                    Como desbloquear os kits
                  </dt>
                  <dd className="mt-0.5 text-muted-foreground">
                    {COPY_PONTOS.comoCalculamos}
                  </dd>
                </div>
                <div>
                  <dt className="font-semibold text-foreground">
                    Para que servem os pontos
                  </dt>
                  <dd className="mt-0.5 text-muted-foreground">
                    {COPY_PONTOS.semBeneficioMaterial}
                  </dd>
                </div>
                <div>
                  <dt className="font-semibold text-foreground">
                    Pontos em confirmação
                  </dt>
                  <dd className="mt-0.5 text-muted-foreground">
                    Pontos novos levam até 24h para confirmar.
                  </dd>
                </div>
                <div>
                  <dt className="font-semibold text-foreground">
                    Resumo dos encontros
                  </dt>
                  <dd className="mt-0.5 text-muted-foreground">
                    Realizados com registro, resolvidos por plano e regularizados por resumo são contabilizados separadamente.
                  </dd>
                </div>
              </dl>
            </PopoverContent>
          </Popover>
        </div>
      </header>

      {resumo.fase === "desligada" && (
        <section className="space-y-2 border-t border-border/60 pt-5">
          <h2 className="text-base font-semibold text-foreground">
            Campanha pausada nesta edição
          </h2>
          <p className="max-w-[68ch] text-sm text-muted-foreground">
            Novos passos estão pausados no momento. Tudo o que você já desbloqueou continua salvo.
          </p>
          {(resumo.kitPadrao.completo || resumo.kitCompleto.completo) && (
            <p className="text-sm font-medium text-foreground">
              Situação preservada:{" "}
              {resumo.kitCompleto.completo ? "Kit completo" : "Kit padrão"} ·{" "}
              {ROTULO_ENTREGA[resumo.entrega.status]}
            </p>
          )}
        </section>
      )}

      {resumo.fase === "inelegivel" && (
        <section className="space-y-2 border-t border-border/60 pt-5">
          <h2 className="text-base font-semibold text-foreground">
            Edição sem trilha de kits para este perfil
          </h2>
          <p className="max-w-[68ch] text-sm text-muted-foreground">
            {resumo.motivoInelegivel ??
              "Você acompanha a campanha junto com sua equipe, sem trilha individual de brindes."}
          </p>
        </section>
      )}

      {(campanhaAtiva || campanhaEncerrada) && (
        <>
          {/* Faixa FR-031 / FR-033 (somente após cumprir requisitos ou revisão pós-trava) */}
          {resumo.revisaoPosTrava ? (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-xl border border-[var(--danger-border)] bg-[var(--danger-bg)] px-4 py-3 text-sm text-[var(--danger-text)]"
            >
              <WarningCircle size={18} className="mt-0.5 shrink-0" aria-hidden />
              <p className="max-w-[68ch]">
                Revisão operacional pós-trava: seus pontos e a data do kit completo continuam preservados, e a entrega aguarda ajuste pela coordenação.
              </p>
            </div>
          ) : resumo.esperaKitCompleto.estado === "em_revisao" ? (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-xl border border-[var(--warn-border)] bg-[var(--warn-bg)] px-4 py-3 text-sm font-medium text-[var(--warn-text)]"
            >
              <Clock size={18} className="mt-0.5 shrink-0" aria-hidden />
              <span>{COPY_KIT_EM_REVISAO}</span>
            </div>
          ) : resumo.esperaKitCompleto.estado === "em_espera" &&
            resumo.esperaKitCompleto.copy ? (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-xl border border-[var(--info-border)] bg-[var(--info-bg)] px-4 py-3 text-sm font-medium text-[var(--info-text)]"
            >
              <Clock size={18} className="mt-0.5 shrink-0" aria-hidden />
              <span>{resumo.esperaKitCompleto.copy}</span>
            </div>
          ) : null}

          {campanhaEncerrada && (
            <p className="max-w-[68ch] border-y border-border/60 py-3 text-sm text-foreground">
              Edição encerrada em {formatarDataCivilCurta(resumo.janela.fim)}. Confira suas conquistas e o status de envio.
            </p>
          )}

          {/* Hero 3D único */}
          <section
            aria-labelledby="adulto-kits-titulo"
            className="rounded-2xl bg-card p-4 shadow-[var(--shadow-border)] sm:p-6"
          >
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-center">
              <div className="min-w-0 lg:col-span-7">
                {kitSelecionado === "padrao" && visual3dPadrao ? (
                  visual3dPadrao
                ) : kitSelecionado === "completo" && visual3dCompleto ? (
                  visual3dCompleto
                ) : (
                  <VitrineKit3D
                    kit={kitSelecionado}
                    titulo={
                      kitSelecionado === "padrao"
                        ? "Kit padrão"
                        : "Kit completo"
                    }
                    emProgresso={!kitAtualDesbloqueado}
                    className="rounded-none bg-transparent p-0 shadow-none"
                  />
                )}
              </div>

              <div className="min-w-0 space-y-4 lg:col-span-5">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2
                      id="adulto-kits-titulo"
                      className="text-base font-semibold text-foreground"
                    >
                      Kits para desbloquear
                    </h2>
                    <span
                      className={cn(
                        "text-xs font-medium",
                        kitAtualDesbloqueado
                          ? "text-[var(--ok-text)]"
                          : "text-muted-foreground"
                      )}
                    >
                      {rotuloKitAtual}
                    </span>
                  </div>

                  <div
                    role="group"
                    aria-label="Escolher kit para visualizar"
                    className="inline-flex w-full rounded-full bg-muted p-1"
                  >
                    {(
                      [
                        { id: "padrao", label: "Kit padrão" },
                        { id: "completo", label: "Kit completo" },
                      ] as const
                    ).map((opcao) => {
                      const ativo = kitSelecionado === opcao.id;
                      return (
                        <Button
                          key={opcao.id}
                          type="button"
                          variant="ghost"
                          size="sm"
                          aria-pressed={ativo}
                          onClick={() => setKitSelecionado(opcao.id)}
                          className={cn(
                            "min-h-11 flex-1 rounded-full px-3 text-xs font-medium sm:min-h-8",
                            ativo
                              ? "bg-card text-foreground shadow-[var(--shadow-border)] hover:bg-card"
                              : "text-muted-foreground hover:bg-transparent hover:text-foreground"
                          )}
                        >
                          {opcao.label}
                        </Button>
                      );
                    })}
                  </div>
                </div>

                <ul className="divide-y divide-border/60 border-y border-border/60">
                  {ITENS_FISICOS_KIT[kitSelecionado].map((item) => (
                    <li key={item.id} className="py-2.5 text-sm">
                      <p className="font-medium text-foreground">{item.nome}</p>
                      <p className="text-xs text-muted-foreground">
                        {item.material}
                      </p>
                    </li>
                  ))}
                </ul>

                {acaoHero && (
                  <div>
                    <Link
                      href={acaoHero.href}
                      className={cn(
                        buttonVariants({ variant: "default", size: "default" }),
                        "min-h-11 w-full sm:min-h-9 sm:w-auto"
                      )}
                    >
                      <span>{acaoHero.rotulo}</span>
                      <ArrowRight size={15} aria-hidden />
                    </Link>
                  </div>
                )}

                {(resumo.kitPadraoTravadoEm || resumo.kitCompletoTravadoEm) && (
                  <p className="text-xs tabular-nums text-muted-foreground">
                    {resumo.kitPadraoTravadoEm &&
                      `Kit padrão desbloqueado em ${formatarDataCivilCurta(resumo.kitPadraoTravadoEm)}`}
                    {resumo.kitPadraoTravadoEm &&
                      resumo.kitCompletoTravadoEm &&
                      " · "}
                    {resumo.kitCompletoTravadoEm &&
                      `Kit completo desbloqueado em ${formatarDataCivilCurta(resumo.kitCompletoTravadoEm)}`}
                  </p>
                )}
              </div>
            </div>
          </section>

          {/* Checklists abertos sem Card (FR-025: encerrada mostra só resultado/entrega) */}
          {campanhaAtiva && (
            <section aria-labelledby="adulto-passos-titulo" className="space-y-6">
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border/60 pb-3">
                <h2
                  id="adulto-passos-titulo"
                  className="text-base font-semibold text-foreground"
                >
                  Seus passos
                </h2>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-mono font-semibold tabular-nums text-foreground">
                    Seus pontos: {textoPontos}
                  </span>
                  <span className="font-mono tabular-nums text-muted-foreground">
                    {resumo.pontos.consolidados} confirmados
                  </span>
                  {resumo.pontos.aConsolidar > 0 && (
                    <Badge variant="outline" className="tabular-nums">
                      +{resumo.pontos.aConsolidar}{" "}
                      {textoEstadoConsolidacao("a_consolidar")}
                    </Badge>
                  )}
                </div>
              </div>

              {/* Etapa 1 recolhível quando concluída */}
              <div className="space-y-2.5">
                {etapa1Concluida ? (
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 py-3">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <CheckCircle
                          size={18}
                          weight="fill"
                          aria-hidden
                          className="shrink-0 text-[var(--ok)]"
                        />
                        <span className="text-sm font-medium text-foreground">
                          Etapa 1 · Kit padrão · Desbloqueado
                          {resumo.kitPadraoTravadoEm
                            ? ` em ${formatarDataCivilCurta(resumo.kitPadraoTravadoEm)}`
                            : ""}
                        </span>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-expanded={etapa1Aberta}
                        onClick={() => setEtapa1Aberta((aberta) => !aberta)}
                        className="min-h-11 gap-1 text-xs text-muted-foreground hover:text-foreground sm:min-h-8"
                      >
                        <span>{etapa1Aberta ? "Ocultar itens" : "Ver itens"}</span>
                        <CaretDown
                          size={14}
                          aria-hidden
                          className={cn(
                            "transition-transform duration-200",
                            etapa1Aberta && "rotate-180"
                          )}
                        />
                      </Button>
                    </div>
                    {etapa1Aberta && (
                      <ItensChecklistAdulto
                        itens={dados.checklistBase}
                        mostrarAcoes
                        bordaTopo={false}
                      />
                    )}
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <h3 className="text-sm font-semibold text-foreground">
                      Passos para o Kit padrão
                    </h3>
                    <ItensChecklistAdulto
                      itens={dados.checklistBase}
                      mostrarAcoes
                    />
                  </div>
                )}
              </div>

              <div className="space-y-2.5">
                <h3 className="text-sm font-semibold text-foreground">
                  Passos para o Kit completo
                </h3>
                <ItensChecklistAdulto
                  itens={dados.checklistCompleto}
                  mostrarAcoes
                />
              </div>

              {(dados.checklistHabito.length > 0 || feedbackFinal != null) && (
                <div className="space-y-2.5">
                  <h3 className="text-sm font-semibold text-foreground">
                    Pontos extras da trilha
                  </h3>
                  <ItensChecklistAdulto
                    itens={dados.checklistHabito}
                    mostrarAcoes
                    itemExtra={
                      feedbackFinal && (
                        <li className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                          <div className="flex min-w-0 items-start gap-3">
                            {feedbackFinal.enviado ? (
                              <CheckCircle
                                size={18}
                                weight="fill"
                                aria-hidden
                                className="mt-0.5 shrink-0 text-[var(--ok)]"
                              />
                            ) : (
                              <Circle
                                size={18}
                                aria-hidden
                                className="mt-0.5 shrink-0 text-muted-foreground"
                              />
                            )}
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-baseline gap-2">
                                <span className="text-sm font-medium text-foreground">
                                  Enviar feedback final da campanha
                                </span>
                                <span className="font-mono text-xs tabular-nums text-muted-foreground">
                                  +{feedbackFinal.pontos} pts
                                </span>
                              </div>
                              <p className="max-w-[68ch] text-xs text-muted-foreground">
                                {feedbackFinal.enviado
                                  ? "Feedback final registrado."
                                  : feedbackFinal.disponivel
                                    ? "Opcional · soma pontos na sua trilha."
                                    : "Abre perto do encerramento da edição."}
                              </p>
                            </div>
                          </div>

                          {feedbackFinal.disponivel &&
                            !feedbackFinal.enviado &&
                            feedbackFinal.href && (
                              <Link
                                href={feedbackFinal.href}
                                className={cn(
                                  buttonVariants({ variant: "outline", size: "sm" }),
                                  "min-h-11 shrink-0 sm:min-h-8"
                                )}
                              >
                                <span>Enviar feedback</span>
                                <ArrowRight size={13} aria-hidden />
                              </Link>
                            )}
                        </li>
                      )
                    }
                  />
                </div>
              )}
            </section>
          )}

          {/* Resumo factual dos encontros (SC-004: 3 estados nunca misturados) */}
          {resumoEncontros && (
            <section
              aria-labelledby="adulto-resumo-encontros"
              className="space-y-3"
            >
              <h2
                id="adulto-resumo-encontros"
                className="text-base font-semibold text-foreground"
              >
                Resumo dos encontros
              </h2>
              <div className="grid grid-cols-1 divide-y divide-border/60 border-y border-border/60 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
                <div className="py-3 sm:pr-4">
                  <p className="text-xs text-muted-foreground">
                    {ROTULO_CONTADORES_ENCONTROS.realizadosComRegistro}
                  </p>
                  <p className="mt-1 text-xl font-semibold tabular-nums text-foreground">
                    {resumoEncontros.realizadosComRegistro}
                  </p>
                </div>
                <div className="py-3 sm:px-4">
                  <p className="text-xs text-muted-foreground">
                    {ROTULO_CONTADORES_ENCONTROS.resolvidosPorPlano}
                  </p>
                  <p className="mt-1 text-xl font-semibold tabular-nums text-foreground">
                    {resumoEncontros.resolvidosPorPlano}
                  </p>
                </div>
                <div className="py-3 sm:pl-4">
                  <p className="text-xs text-muted-foreground">
                    {ROTULO_CONTADORES_ENCONTROS.regularizadosPorResumo}
                  </p>
                  <p className="mt-1 text-xl font-semibold tabular-nums text-foreground">
                    {resumoEncontros.regularizadosPorResumo}
                  </p>
                </div>
              </div>
            </section>
          )}

          {/* Bloco Envio e Endereço (Spec 035 — sem Card e sem expor endereço em claro) */}
          <section
            aria-labelledby="adulto-entrega-titulo"
            className="space-y-3 border-t border-border/60 pt-5"
          >
            <h2
              id="adulto-entrega-titulo"
              className="text-base font-semibold text-foreground"
            >
              Envio do kit
            </h2>

            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <Package size={16} className="text-muted-foreground" aria-hidden />
                <span className="text-sm font-semibold text-foreground">
                  {ROTULO_ENTREGA[resumo.entrega.status]}
                </span>
                {resumo.entrega.dataEm && (
                  <span className="text-xs tabular-nums text-muted-foreground">
                    · {formatarDataCivilCurta(resumo.entrega.dataEm)}
                  </span>
                )}
              </div>

              {resumo.entrega.registradaPor && (
                <p className="text-xs text-muted-foreground">
                  Registrada por {resumo.entrega.registradaPor}
                </p>
              )}

              {resumo.entrega.observacao && (
                <p className="max-w-[68ch] text-sm text-foreground">
                  {resumo.entrega.observacao}
                </p>
              )}

              <div className="flex flex-col gap-2 pt-1 sm:flex-row sm:items-center sm:justify-between">
                <p className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
                  <MapPin
                    size={15}
                    aria-hidden
                    className={cn(
                      "mt-0.5 shrink-0",
                      enderecoStatus === "confirmado"
                        ? "text-[var(--ok)]"
                        : enderecoStatus === "pendente"
                          ? "text-[var(--warn)]"
                          : "text-muted-foreground"
                    )}
                  />
                  <span>
                    {enderecoStatus === "confirmado"
                      ? "Endereço de envio confirmado no seu perfil."
                      : "Usamos o endereço cadastrado no seu perfil para enviar o kit. Confira se ele está atualizado."}
                  </span>
                </p>

                {onAbrirEndereco ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={onAbrirEndereco}
                    className="min-h-11 shrink-0 sm:min-h-8"
                  >
                    {enderecoStatus === "pendente"
                      ? "Confirmar endereço"
                      : "Editar endereço no perfil"}
                  </Button>
                ) : (
                  <Link
                    href={hrefEndereco}
                    className={cn(
                      buttonVariants({ variant: "outline", size: "sm" }),
                      "min-h-11 shrink-0 sm:min-h-8"
                    )}
                  >
                    {enderecoStatus === "pendente"
                      ? "Confirmar endereço"
                      : "Editar endereço no perfil"}
                  </Link>
                )}
              </div>

              <p className="max-w-[68ch] text-xs leading-relaxed text-muted-foreground">
                {notaEstoque ?? NOTA_ESTOQUE_PADRAO}
              </p>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
