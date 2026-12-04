"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle,
  Circle,
  Clock,
  Info,
  Package,
  WarningCircle,
} from "@phosphor-icons/react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  COPY_KIT_EM_REVISAO,
  COPY_PONTOS,
  textoEstadoConsolidacao,
  textoProgressoPontos,
} from "@/lib/campanha";
import { cn } from "@/lib/utils";
import { BarraProgressoCampanha } from "../shared/barra-progresso";
import {
  ROTULO_ENTREGA,
  ROTULO_TRILHA,
  formatarDataCivilCurta,
  formatarIntervaloJanela,
} from "../shared/formatadores";
import { PosterKit } from "../shared/poster-kit";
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
  className?: string;
};

function resolverEstadoKitCompleto(resumo: ResumoCampanhaAdultoVM): {
  garantido: boolean;
  rotuloExtra: string | null;
} {
  if (resumo.revisaoPosTrava) {
    return { garantido: false, rotuloExtra: "Revisão pós-trava" };
  }
  if (
    resumo.esperaKitCompleto.estado === "travado" ||
    (resumo.kitCompleto.completo && resumo.kitCompletoTravadoEm != null)
  ) {
    return {
      garantido: true,
      rotuloExtra: resumo.kitCompletoTravadoEm
        ? `Garantido em ${formatarDataCivilCurta(resumo.kitCompletoTravadoEm)}`
        : null,
    };
  }
  if (resumo.esperaKitCompleto.estado === "em_revisao") {
    return { garantido: false, rotuloExtra: COPY_KIT_EM_REVISAO };
  }
  if (resumo.esperaKitCompleto.estado === "em_espera") {
    return { garantido: false, rotuloExtra: "Em espera de 72h" };
  }
  return {
    garantido: false,
    rotuloExtra: `${resumo.kitCompleto.cumpridos}/${resumo.kitCompleto.total} requisitos`,
  };
}

function ListaChecklistAdulto({
  tituloId,
  titulo,
  itens,
  mostrarAcoes,
  itemExtra,
}: {
  tituloId: string;
  titulo: string;
  itens: readonly ItemChecklistCampanhaVM[];
  mostrarAcoes: boolean;
  itemExtra?: ReactNode;
}) {
  return (
    <section aria-labelledby={tituloId} className="space-y-2.5">
      <h2 id={tituloId} className="text-base font-semibold text-foreground">
        {titulo}
      </h2>
      <Card className="py-0">
        <ul className="divide-y divide-border/60">
          {itens.map((item) => (
            <li
              key={item.chave}
              className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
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
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium text-foreground">
                      {item.titulo}
                    </span>
                    {item.pontos != null && item.pontos > 0 && (
                      <Badge variant="outline" className="tabular-nums text-muted-foreground">
                        +{item.pontos} pts
                      </Badge>
                    )}
                    {item.estadoConsolidacao && (
                      <Badge
                        variant="outline"
                        className={cn(
                          item.estadoConsolidacao === "consolidado"
                            ? "border-[var(--ok-border)] bg-[var(--ok-bg)] text-[var(--ok-text)]"
                            : "border-border text-muted-foreground"
                        )}
                      >
                        {textoEstadoConsolidacao(item.estadoConsolidacao)}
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
                  className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-border bg-background px-3 text-xs font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-8"
                >
                  <span>{item.acao.rotulo}</span>
                  <ArrowRight size={13} aria-hidden />
                </Link>
              )}
            </li>
          ))}
          {itemExtra}
        </ul>
      </Card>
    </section>
  );
}

/** Página dedicada da campanha para mentores, especialistas e híbridos (T042). */
export function PaginaCampanhaAdulto({
  dados,
  visual3dPadrao,
  visual3dCompleto,
  hrefVoltar,
  className,
}: PaginaCampanhaAdultoProps) {
  const { resumo, resumoEncontros, feedbackFinal, notaEstoque } = dados;
  const campanhaAtiva = resumo.fase === "ativa";
  const campanhaEncerrada = resumo.fase === "encerrada";
  const estadoCompleto = resolverEstadoKitCompleto(resumo);
  const textoPontos = textoProgressoPontos(resumo.pontos.total, resumo.pontos.teto);

  return (
    <div className={cn("space-y-6", className)}>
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
              Janela de {formatarIntervaloJanela(resumo.janela.inicio, resumo.janela.fim)}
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
                  <dt className="font-semibold text-foreground">Pontos na trilha</dt>
                  <dd className="mt-0.5 text-muted-foreground">
                    {COPY_PONTOS.comoCalculamos}
                  </dd>
                </div>
                <div>
                  <dt className="font-semibold text-foreground">
                    Sem benefício material por pontos
                  </dt>
                  <dd className="mt-0.5 text-muted-foreground">
                    {COPY_PONTOS.semBeneficioMaterial}
                  </dd>
                </div>
                <div>
                  <dt className="font-semibold text-foreground">
                    Consolidado vs a consolidar
                  </dt>
                  <dd className="mt-0.5 text-muted-foreground">
                    Pontos recentes aparecem como prévia a consolidar até o fechamento diário, quando ficam permanentes.
                  </dd>
                </div>
              </dl>
            </PopoverContent>
          </Popover>
        </div>
      </header>

      {/* Estados desligada ou inelegível */}
      {resumo.fase === "desligada" && (
        <Card className="p-5">
          <div className="space-y-2">
            <h2 className="text-base font-semibold text-foreground">
              Campanha pausada nesta edição
            </h2>
            <p className="max-w-[68ch] text-sm text-muted-foreground">
              Esta edição não está recebendo novos passos no momento. Suas conquistas já registradas seguem preservadas.
            </p>
            {(resumo.kitPadrao.completo || resumo.kitCompleto.completo) && (
              <p className="text-sm font-medium text-foreground">
                Situação preservada: {resumo.kitCompleto.completo ? "Kit completo" : "Kit padrão"} · {ROTULO_ENTREGA[resumo.entrega.status]}
              </p>
            )}
          </div>
        </Card>
      )}

      {resumo.fase === "inelegivel" && (
        <Card className="p-5">
          <div className="space-y-2">
            <h2 className="text-base font-semibold text-foreground">
              Participação não disponível nesta trilha
            </h2>
            <p className="max-w-[68ch] text-sm text-muted-foreground">
              {resumo.motivoInelegivel ??
                "Seu papel atual acompanha a campanha sem trilha individual de brindes."}
            </p>
          </div>
        </Card>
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
            <div className="rounded-xl border border-border bg-muted/60 px-4 py-3 text-sm text-foreground">
              <p className="max-w-[68ch]">
                Campanha encerrada em {formatarDataCivilCurta(resumo.janela.fim)}. Veja abaixo seu resultado final, pontos registrados e situação de entrega.
              </p>
            </div>
          )}

          {/* Progresso na trilha (FR-026) */}
          <Card className="space-y-3 p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="text-base font-semibold tabular-nums text-foreground">
                {textoPontos}
              </p>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="tabular-nums text-muted-foreground">
                  {resumo.pontos.consolidados} consolidados
                </span>
                {resumo.pontos.aConsolidar > 0 && (
                  <Badge variant="outline" className="tabular-nums">
                    +{resumo.pontos.aConsolidar} a consolidar
                  </Badge>
                )}
              </div>
            </div>

            <BarraProgressoCampanha
              valor={resumo.pontos.total}
              maximo={resumo.pontos.teto}
              valorConsolidado={resumo.pontos.consolidados}
              tom={estadoCompleto.garantido ? "ok" : "lime"}
              ariaLabel={textoPontos}
            />

            <p className="max-w-[68ch] text-xs text-muted-foreground">
              {COPY_PONTOS.comoCalculamos}
            </p>
          </Card>

          {/* Kits físicos */}
          <section aria-labelledby="adulto-kits-titulo" className="space-y-3">
            <h2 id="adulto-kits-titulo" className="text-base font-semibold text-foreground">
              Kits da edição
            </h2>
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <PosterKit
                nivel="padrao"
                garantido={resumo.kitPadrao.completo}
                rotuloExtra={
                  resumo.kitPadraoTravadoEm
                    ? `Garantido em ${formatarDataCivilCurta(resumo.kitPadraoTravadoEm)}`
                    : `${resumo.kitPadrao.cumpridos}/${resumo.kitPadrao.total} requisitos`
                }
                visual3d={visual3dPadrao}
              />
              <PosterKit
                nivel="completo"
                garantido={estadoCompleto.garantido}
                rotuloExtra={estadoCompleto.rotuloExtra}
                visual3d={visual3dCompleto}
              />
            </div>
            {notaEstoque && (
              <p className="max-w-[68ch] text-xs leading-relaxed text-muted-foreground">
                {notaEstoque}
              </p>
            )}
            {(resumo.kitPadraoTravadoEm || resumo.kitCompletoTravadoEm) && (
              <p className="text-xs tabular-nums text-muted-foreground">
                {resumo.kitPadraoTravadoEm &&
                  `Kit padrão garantido em ${formatarDataCivilCurta(resumo.kitPadraoTravadoEm)}`}
                {resumo.kitPadraoTravadoEm && resumo.kitCompletoTravadoEm && " · "}
                {resumo.kitCompletoTravadoEm &&
                  `Kit completo garantido em ${formatarDataCivilCurta(resumo.kitCompletoTravadoEm)}`}
              </p>
            )}
          </section>

          {/* Checklists apenas com campanha ativa (FR-025: encerrada mostra só resultado/entrega) */}
          {campanhaAtiva && (
            <div className="space-y-5">
              <ListaChecklistAdulto
                tituloId="adulto-checklist-base"
                titulo="Base obrigatória (Kit padrão)"
                itens={dados.checklistBase}
                mostrarAcoes
              />

              <ListaChecklistAdulto
                tituloId="adulto-checklist-completo"
                titulo="Requisitos do kit completo"
                itens={dados.checklistCompleto}
                mostrarAcoes
              />

              {(dados.checklistHabito.length > 0 || feedbackFinal != null) && (
                <ListaChecklistAdulto
                  tituloId="adulto-checklist-habito"
                  titulo="Hábito e fechamento"
                  itens={dados.checklistHabito}
                  mostrarAcoes
                  itemExtra={
                    feedbackFinal && (
                      <li className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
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
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-medium text-foreground">
                                Enviar feedback final da campanha
                              </span>
                              <Badge variant="outline" className="tabular-nums text-muted-foreground">
                                +{feedbackFinal.pontos} pts
                              </Badge>
                            </div>
                            <p className="max-w-[68ch] text-xs text-muted-foreground">
                              {feedbackFinal.enviado
                                ? "Feedback final registrado."
                                : feedbackFinal.disponivel
                                  ? "Opcional para somar pontos na sua trilha."
                                  : "Disponível ao se aproximar do fechamento da campanha."}
                            </p>
                          </div>
                        </div>

                        {feedbackFinal.disponivel &&
                          !feedbackFinal.enviado &&
                          feedbackFinal.href && (
                            <Link
                              href={feedbackFinal.href}
                              className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-border bg-background px-3 text-xs font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-8"
                            >
                              <span>Enviar feedback</span>
                              <ArrowRight size={13} aria-hidden />
                            </Link>
                          )}
                      </li>
                    )
                  }
                />
              )}
            </div>
          )}

          {/* Resumo factual dos encontros (SC-004: 3 estados nunca misturados) */}
          {resumoEncontros && (
            <section aria-labelledby="adulto-resumo-encontros" className="space-y-2.5">
              <h2 id="adulto-resumo-encontros" className="text-base font-semibold text-foreground">
                Resumo factual dos encontros
              </h2>
              <Card className="py-0">
                <div className="grid grid-cols-1 divide-y divide-border/60 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
                  <div className="p-4">
                    <p className="text-xs text-muted-foreground">
                      Realizados com registro
                    </p>
                    <p className="mt-1 text-xl font-semibold tabular-nums text-foreground">
                      {resumoEncontros.realizadosComRegistro}
                    </p>
                  </div>
                  <div className="p-4">
                    <p className="text-xs text-muted-foreground">
                      Resolvidos por plano
                    </p>
                    <p className="mt-1 text-xl font-semibold tabular-nums text-foreground">
                      {resumoEncontros.resolvidosPorPlano}
                    </p>
                  </div>
                  <div className="p-4">
                    <p className="text-xs text-muted-foreground">
                      Regularizados por resumo
                    </p>
                    <p className="mt-1 text-xl font-semibold tabular-nums text-foreground">
                      {resumoEncontros.regularizadosPorResumo}
                    </p>
                  </div>
                </div>
                <div className="border-t border-border/60 px-4 py-3">
                  <p className="max-w-[68ch] text-xs text-muted-foreground">
                    Passos regularizados por resumo encerram pendências iniciais e permanecem separados dos encontros realizados com registro.
                  </p>
                </div>
              </Card>
            </section>
          )}

          {/* Entrega física (LGPD: nunca coleta endereço) */}
          <section aria-labelledby="adulto-entrega-titulo" className="space-y-2.5">
            <h2 id="adulto-entrega-titulo" className="text-base font-semibold text-foreground">
              Entrega do kit
            </h2>
            <Card className="space-y-2 p-4">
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
              <p className="max-w-[68ch] text-xs text-muted-foreground">
                Nenhum endereço é coletado pela plataforma. A coordenação combina a entrega diretamente com cada participante.
              </p>
            </Card>
          </section>
        </>
      )}
    </div>
  );
}
