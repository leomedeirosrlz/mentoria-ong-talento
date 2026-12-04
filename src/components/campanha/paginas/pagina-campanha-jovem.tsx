"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle,
  Circle,
  Info,
  Package,
} from "@phosphor-icons/react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  COPY_PONTOS,
  textoEstadoConsolidacao,
  textoProgressoPontos,
} from "@/lib/campanha";
import { cn } from "@/lib/utils";
import { BarraProgressoCampanha } from "../shared/barra-progresso";
import {
  ROTULO_ENTREGA,
  formatarDataCivilCurta,
  formatarIntervaloJanela,
} from "../shared/formatadores";
import { PosterKit } from "../shared/poster-kit";
import type {
  ItemChecklistCampanhaVM,
  PaginaCampanhaJovemVM,
} from "../shared/tipos";

export type PaginaCampanhaJovemProps = {
  dados: PaginaCampanhaJovemVM;
  visual3d?: ReactNode;
  hrefVoltar?: string;
  className?: string;
};

function ListaChecklistJovem({
  tituloId,
  titulo,
  itens,
  mostrarAcoes,
}: {
  tituloId: string;
  titulo: string;
  itens: readonly ItemChecklistCampanhaVM[];
  mostrarAcoes: boolean;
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
                    {item.naoAplicavel ? (
                      <Badge variant="outline" className="text-muted-foreground">
                        Fora do total
                      </Badge>
                    ) : (
                      <>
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
                      </>
                    )}
                  </div>
                  {item.nota && (
                    <p className="max-w-[68ch] text-xs leading-relaxed text-muted-foreground">
                      {item.nota}
                    </p>
                  )}
                </div>
              </div>

              {mostrarAcoes &&
                !item.cumprido &&
                !item.naoAplicavel &&
                item.acao && (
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
        </ul>
      </Card>
    </section>
  );
}

/** Página dedicada da campanha para o jovem mentorado (T043). */
export function PaginaCampanhaJovem({
  dados,
  visual3d,
  hrefVoltar,
  className,
}: PaginaCampanhaJovemProps) {
  const { resumo, notaEstoque, hrefAutorizacaoResponsavel } = dados;
  const campanhaAtiva = resumo.fase === "ativa";
  const kitGarantido =
    Boolean(resumo.kitTravadoEm) ||
    (resumo.kit.completo && !resumo.autorizacaoResponsavelPendente);
  const campanhaEncerrada = resumo.fase === "encerrada";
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
              {campanhaEncerrada && (
                <Badge variant="outline" className="bg-muted text-foreground">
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
              Sua jornada · {formatarIntervaloJanela(resumo.janela.inicio, resumo.janela.fim)}
            </p>
          </div>

          <Popover>
            <PopoverTrigger className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-foreground/80 transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50 sm:min-h-8">
              <Info size={14} aria-hidden />
              Como os pontos funcionam
            </PopoverTrigger>
            <PopoverContent align="end" className="w-[min(23rem,calc(100vw-2rem))] p-4">
              <p className="text-sm font-semibold text-foreground">
                Como os pontos funcionam
              </p>
              <dl className="mt-3 grid gap-3 text-sm">
                <div>
                  <dt className="font-semibold text-foreground">Sua trilha</dt>
                  <dd className="mt-0.5 text-muted-foreground">
                    {COPY_PONTOS.comoCalculamos}
                  </dd>
                </div>
                <div>
                  <dt className="font-semibold text-foreground">
                    Kits físicos
                  </dt>
                  <dd className="mt-0.5 text-muted-foreground">
                    {COPY_PONTOS.semBeneficioMaterial}
                  </dd>
                </div>
                <div>
                  <dt className="font-semibold text-foreground">
                    Avaliação de encontro
                  </dt>
                  <dd className="mt-0.5 text-muted-foreground">
                    Quando houver encontro avaliável, vale pelo envio e nunca pela nota.
                  </dd>
                </div>
              </dl>
            </PopoverContent>
          </Popover>
        </div>
      </header>

      {resumo.fase === "desligada" && (
        <Card className="p-5">
          <div className="space-y-2">
            <h2 className="text-base font-semibold text-foreground">
              Campanha pausada no momento
            </h2>
            <p className="max-w-[68ch] text-sm text-muted-foreground">
              Não há novas ações abertas agora, mas qualquer conquista sua já registrada segue salva.
            </p>
            {kitGarantido && (
              <p className="text-sm font-medium text-foreground">
                Kit garantido · {ROTULO_ENTREGA[resumo.entrega.status]}
              </p>
            )}
          </div>
        </Card>
      )}

      {resumo.fase === "inelegivel" && (
        <Card className="p-5">
          <div className="space-y-2">
            <h2 className="text-base font-semibold text-foreground">
              Campanha não disponível para esta conta
            </h2>
            <p className="max-w-[68ch] text-sm text-muted-foreground">
              {resumo.motivoInelegivel ??
                "Fale com a equipe do programa se precisar confirmar sua participação."}
            </p>
          </div>
        </Card>
      )}

      {(campanhaAtiva || campanhaEncerrada) && (
        <>
          {campanhaEncerrada && (
            <div className="rounded-xl border border-border bg-muted/60 px-4 py-3 text-sm text-foreground">
              <p className="max-w-[68ch]">
                Esta edição foi encerrada em {formatarDataCivilCurta(resumo.janela.fim)}. Confira o resultado do seu kit e os pontos da sua trilha.
              </p>
            </div>
          )}

          {/* Autorização do responsável pendente (M-4: bloqueia liberação do kit até assinar, sem travar pontos) */}
          {resumo.autorizacaoResponsavelPendente && (
            <div className="flex flex-col gap-2 rounded-xl border border-[var(--info-border)] bg-[var(--info-bg)] p-4 text-sm text-[var(--info-text)] sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <p className="font-semibold">
                  Autorização do responsável pendente
                </p>
                <p className="max-w-[68ch] text-xs leading-relaxed">
                  Para menores de 18 anos, a liberação e o envio do kit dependem da autorização do responsável assinada. Seus pontos e os demais passos continuam contando normalmente.
                </p>
              </div>
              {campanhaAtiva && hrefAutorizacaoResponsavel && (
                <Link
                  href={hrefAutorizacaoResponsavel}
                  className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-[var(--info-border)] bg-card px-3 text-xs font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-8"
                >
                  <span>Ver documentos</span>
                  <ArrowRight size={13} aria-hidden />
                </Link>
              )}
            </div>
          )}

          {/* Progresso da trilha (70 ou 60 dinâmico) */}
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
              tom={kitGarantido ? "ok" : "destaque"}
              ariaLabel={textoPontos}
            />

            {!resumo.temEncontroAvaliavel && (
              <p className="max-w-[68ch] text-xs leading-relaxed text-muted-foreground">
                Sem encontro avaliável nesta janela, a avaliação saiu do seu total de {resumo.pontos.teto} pontos sem prejuízo para o seu kit.
              </p>
            )}
          </Card>

          {/* Kit do jovem */}
          <section aria-labelledby="jovem-kit-titulo" className="space-y-3">
            <h2 id="jovem-kit-titulo" className="text-base font-semibold text-foreground">
              Seu kit da campanha
            </h2>
            <PosterKit
              nivel="jovem"
              garantido={kitGarantido}
              rotuloExtra={
                resumo.kitTravadoEm
                  ? `Garantido em ${formatarDataCivilCurta(resumo.kitTravadoEm)}`
                  : `${resumo.kit.cumpridos}/${resumo.kit.total} passos`
              }
              visual3d={visual3d}
            />
            {notaEstoque && (
              <p className="max-w-[68ch] text-xs leading-relaxed text-muted-foreground">
                {notaEstoque}
              </p>
            )}
            {kitGarantido && resumo.kitTravadoEm && (
              <p className="text-xs tabular-nums text-muted-foreground">
                Kit garantido em {formatarDataCivilCurta(resumo.kitTravadoEm)}
              </p>
            )}
          </section>

          {/* Checklists apenas na campanha ativa (FR-025: encerrada mostra só resultado/entrega) */}
          {campanhaAtiva && (
            <div className="space-y-5">
              <ListaChecklistJovem
                tituloId="jovem-checklist-kit"
                titulo="Passos do seu kit"
                itens={dados.checklistKit}
                mostrarAcoes
              />

              {dados.checklistParticipacao.length > 0 && (
                <ListaChecklistJovem
                  tituloId="jovem-checklist-participacao"
                  titulo="Pontos extras de participação"
                  itens={dados.checklistParticipacao}
                  mostrarAcoes
                />
              )}
            </div>
          )}

          {/* Entrega (sem endereço) */}
          <section aria-labelledby="jovem-entrega-titulo" className="space-y-2.5">
            <h2 id="jovem-entrega-titulo" className="text-base font-semibold text-foreground">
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
              {resumo.entrega.observacao && (
                <p className="max-w-[68ch] text-sm text-foreground">
                  {resumo.entrega.observacao}
                </p>
              )}
              <p className="max-w-[68ch] text-xs text-muted-foreground">
                Nenhum endereço é pedido aqui. Quando seu kit estiver pronto, a equipe combina a entrega com você.
              </p>
            </Card>
          </section>
        </>
      )}
    </div>
  );
}
