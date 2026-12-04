import Link from "next/link";
import {
  ArrowRight,
  CheckCircle,
  Clock,
  Info,
  WarningCircle,
} from "@phosphor-icons/react/dist/ssr";
import {
  COPY_KIT_EM_REVISAO,
  COPY_PONTOS,
  textoEstadoConsolidacao,
  textoProgressoPontos,
} from "@/lib/campanha";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { BarraProgressoCampanha } from "../shared/barra-progresso";
import {
  ROTULO_ENTREGA,
  ROTULO_TRILHA,
  formatarDataCivilCurta,
  formatarIntervaloJanela,
} from "../shared/formatadores";
import { PosterKit } from "../shared/poster-kit";
import type { NivelKitCampanha, ResumoCampanhaAdultoVM } from "../shared/tipos";

function nivelPosterAdulto(resumo: ResumoCampanhaAdultoVM): Exclude<NivelKitCampanha, "nenhum"> {
  if (resumo.kitCompleto.completo || resumo.kitCompletoTravadoEm) {
    return "completo";
  }
  return "padrao";
}

function resumoEntregaTexto(resumo: ResumoCampanhaAdultoVM): string {
  const base = ROTULO_ENTREGA[resumo.entrega.status];
  const data = resumo.entrega.dataEm
    ? ` (${formatarDataCivilCurta(resumo.entrega.dataEm)})`
    : "";
  const obs = resumo.entrega.observacao ? ` · ${resumo.entrega.observacao}` : "";
  return `${base}${data}${obs}`;
}

export function CardCampanhaAdulto({
  resumo,
  className,
}: {
  resumo: ResumoCampanhaAdultoVM;
  className?: string;
}) {
  if (resumo.fase === "desligada") return null;

  const intervalo = formatarIntervaloJanela(resumo.janela.inicio, resumo.janela.fim);
  const posterNivel = nivelPosterAdulto(resumo);

  if (resumo.fase === "inelegivel") {
    return (
      <article
        data-campanha-card="adulto"
        data-campanha-fase="inelegivel"
        className={cn(
          "flex h-full min-h-[172px] w-full flex-col justify-between gap-3 rounded-2xl border border-border/70 bg-card p-3.5 shadow-[var(--shadow-border)] sm:min-h-[180px] sm:p-4",
          className
        )}
      >
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-semibold tracking-tight text-foreground sm:text-base">
                {resumo.tituloCampanha}
              </h3>
              <Badge variant="outline" className="border-border bg-muted text-muted-foreground">
                Acompanhamento
              </Badge>
            </div>
            <span className="font-mono text-xs tabular-nums text-muted-foreground sm:text-[11px]">
              {intervalo}
            </span>
          </div>
          <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
            {resumo.motivoInelegivel ??
              "Sua participação nesta edição segue pelo acompanhamento operacional."}
          </p>
        </div>

        <div className="flex items-center">
          <Link
            href={resumo.hrefDetalhes}
            className={cn(
              buttonVariants({ variant: "outline", size: "sm" }),
              "min-h-11 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring sm:min-h-8"
            )}
          >
            Ver detalhes
            <ArrowRight size={14} aria-hidden />
          </Link>
        </div>
      </article>
    );
  }

  if (resumo.fase === "encerrada") {
    const conquista =
      resumo.kitCompleto.completo || Boolean(resumo.kitCompletoTravadoEm)
        ? "Kit completo garantido"
        : resumo.kitPadrao.completo || Boolean(resumo.kitPadraoTravadoEm)
          ? "Kit padrão garantido"
          : "Campanha encerrada";

    return (
      <article
        data-campanha-card="adulto"
        data-campanha-fase="encerrada"
        className={cn(
          "flex h-full min-h-[172px] w-full gap-4 rounded-2xl border border-border/70 bg-card p-3.5 shadow-[var(--shadow-border)] sm:min-h-[180px] sm:p-4",
          className
        )}
      >
        <div className="flex min-w-0 flex-1 flex-col justify-between gap-3">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-semibold tracking-tight text-foreground sm:text-base">
                  {resumo.tituloCampanha}
                </h3>
                <Badge
                  variant="outline"
                  className={cn(
                    resumo.revisaoPosTrava
                      ? "border-[var(--warn-border)] bg-[var(--warn-bg)] text-[var(--warn-text)]"
                      : resumo.kitPadrao.completo || resumo.kitCompleto.completo
                        ? "border-[var(--ok-border)] bg-[var(--ok-bg)] text-[var(--ok-text)]"
                        : "border-border bg-muted text-muted-foreground"
                  )}
                >
                  {resumo.revisaoPosTrava ? "Em revisão operacional" : conquista}
                </Badge>
              </div>
              <span className="font-mono text-xs tabular-nums text-muted-foreground sm:text-[11px]">
                {intervalo}
              </span>
            </div>

            <div className="space-y-1.5">
              <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs text-muted-foreground">
                <span className="font-medium text-foreground">
                  {textoProgressoPontos(resumo.pontos.total, resumo.pontos.teto)}
                </span>
                <span>{resumoEntregaTexto(resumo)}</span>
              </div>
              <BarraProgressoCampanha
                valor={resumo.pontos.total}
                maximo={resumo.pontos.teto}
                valorConsolidado={resumo.pontos.consolidados}
                tom="ok"
                altura="sm"
                ariaLabel={textoProgressoPontos(resumo.pontos.total, resumo.pontos.teto)}
              />
            </div>
          </div>

          <div className="flex items-center">
            <Link
              href={resumo.hrefDetalhes}
              className={cn(
                buttonVariants({ variant: "outline", size: "sm" }),
                "min-h-11 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring sm:min-h-8"
              )}
            >
              Ver resultado
              <ArrowRight size={14} aria-hidden />
            </Link>
          </div>
        </div>

        <div className="hidden self-center sm:flex">
          <PosterKit nivel={posterNivel} compacto />
        </div>
      </article>
    );
  }

  // Fase ativa: requisitos binários do kit e trilha de pontos ficam sempre separados.
  const kitCompletoCumprido = resumo.kitCompleto.completo;
  const espera = resumo.esperaKitCompleto;
  const mostrarEspera = kitCompletoCumprido && !resumo.revisaoPosTrava;

  let seloTexto = ROTULO_TRILHA[resumo.trilha];
  let seloClasse = "border-border bg-muted text-muted-foreground";
  if (resumo.revisaoPosTrava) {
    seloTexto = "Em revisão operacional";
    seloClasse = "border-[var(--warn-border)] bg-[var(--warn-bg)] text-[var(--warn-text)]";
  } else if (kitCompletoCumprido) {
    if (espera.estado === "em_revisao") {
      seloTexto = "Em revisão";
      seloClasse = "border-border bg-muted text-muted-foreground";
    } else if (espera.estado === "em_espera") {
      seloTexto = "Em confirmação";
      seloClasse = "border-[var(--info-border)] bg-[var(--info-bg)] text-[var(--info-text)]";
    } else {
      seloTexto = "Kit completo garantido";
      seloClasse = "border-[var(--ok-border)] bg-[var(--ok-bg)] text-[var(--ok-text)]";
    }
  } else if (resumo.kitPadrao.completo) {
    seloTexto = "Kit padrão garantido";
    seloClasse = "border-[var(--ok-border)] bg-[var(--ok-bg)] text-[var(--ok-text)]";
  }

  const acaoPrimaria = resumo.revisaoPosTrava
    ? null
    : resumo.proximoPasso ?? resumo.acaoRegularizacao ?? null;
  const acaoSecundariaExtra =
    !resumo.revisaoPosTrava &&
    resumo.proximoPasso &&
    resumo.acaoRegularizacao &&
    resumo.acaoRegularizacao.href !== resumo.proximoPasso.href
      ? resumo.acaoRegularizacao
      : null;

  return (
    <article
      data-campanha-card="adulto"
      data-campanha-fase="ativa"
      className={cn(
        "flex h-full min-h-[172px] w-full gap-4 rounded-2xl border border-border/70 bg-card p-3.5 shadow-[var(--shadow-border)] sm:min-h-[180px] sm:p-4",
        className
      )}
    >
      <div className="flex min-w-0 flex-1 flex-col justify-between gap-2.5">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-semibold tracking-tight text-foreground sm:text-base">
                {resumo.tituloCampanha}
              </h3>
              <Badge variant="outline" className={seloClasse}>
                {seloTexto}
              </Badge>
            </div>
            <span className="font-mono text-xs tabular-nums text-muted-foreground sm:text-[11px]">
              {intervalo}
            </span>
          </div>

          {resumo.revisaoPosTrava ? (
            <p className="flex items-start gap-1.5 text-xs leading-relaxed text-muted-foreground">
              <WarningCircle
                size={15}
                aria-hidden
                className="mt-0.5 shrink-0 text-[var(--warn-text)]"
              />
              <span>
                Pontos e data da conquista preservados. {ROTULO_ENTREGA[resumo.entrega.status]} até ajuste pela coordenação.
              </span>
            </p>
          ) : !kitCompletoCumprido ? (
            // FR-033: antes de todos os requisitos do kit completo, exibe apenas o que falta.
            <div className="space-y-0.5 text-xs">
              <p className="font-medium text-foreground">
                {!resumo.kitPadrao.completo
                  ? `Kit padrão: ${resumo.kitPadrao.cumpridos} de ${resumo.kitPadrao.total} requisitos`
                  : `Kit completo: ${resumo.kitCompleto.cumpridos} de ${resumo.kitCompleto.total} requisitos`}
                {(!resumo.kitPadrao.completo
                  ? resumo.kitPadrao.proximoPasso
                  : resumo.kitCompleto.proximoPasso) && (
                  <span className="font-normal text-muted-foreground">
                    {" · "}Falta:{" "}
                    {!resumo.kitPadrao.completo
                      ? resumo.kitPadrao.proximoPasso
                      : resumo.kitCompleto.proximoPasso}
                  </span>
                )}
              </p>
              {resumo.passosAbsorvidos && resumo.passosAbsorvidos.length > 0 && (
                <p className="text-xs text-muted-foreground">
                  Inclui: {resumo.passosAbsorvidos.join(", ")}
                </p>
              )}
            </div>
          ) : mostrarEspera && espera.estado === "em_espera" ? (
            <p className="flex items-center gap-1.5 text-xs font-medium text-[var(--info-text)]">
              <Clock size={14} aria-hidden className="shrink-0" />
              <span>{espera.copy}</span>
            </p>
          ) : mostrarEspera && espera.estado === "em_revisao" ? (
            <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <Info size={14} aria-hidden className="shrink-0" />
              <span>{espera.copy ?? COPY_KIT_EM_REVISAO}</span>
            </p>
          ) : (
            <p className="flex items-center gap-1.5 text-xs font-medium text-[var(--ok-text)]">
              <CheckCircle size={14} weight="fill" aria-hidden className="shrink-0" />
              <span>{resumoEntregaTexto(resumo)}</span>
            </p>
          )}

          <div className="space-y-1">
            <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
              <span className="font-medium text-foreground">
                {textoProgressoPontos(resumo.pontos.total, resumo.pontos.teto)}
              </span>
              {resumo.pontos.aConsolidar > 0 ? (
                <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                  +{resumo.pontos.aConsolidar} {textoEstadoConsolidacao("a_consolidar")}
                </span>
              ) : (
                <span className="text-[11px] text-muted-foreground">
                  {COPY_PONTOS.comoCalculamos}
                </span>
              )}
            </div>
            <BarraProgressoCampanha
              valor={resumo.pontos.total}
              maximo={resumo.pontos.teto}
              valorConsolidado={resumo.pontos.consolidados}
              tom={kitCompletoCumprido ? "ok" : "lime"}
              altura="sm"
              ariaLabel={textoProgressoPontos(resumo.pontos.total, resumo.pontos.teto)}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          {acaoPrimaria && (
            <Link
              href={acaoPrimaria.href}
              className={cn(
                buttonVariants({ variant: "default", size: "sm" }),
                "min-h-11 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring sm:min-h-8"
              )}
            >
              {acaoPrimaria.rotulo}
              <ArrowRight size={14} aria-hidden />
            </Link>
          )}
          {acaoSecundariaExtra && (
            <Link
              href={acaoSecundariaExtra.href}
              className={cn(
                buttonVariants({ variant: "outline", size: "sm" }),
                "min-h-11 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring sm:min-h-8"
              )}
            >
              {acaoSecundariaExtra.rotulo}
            </Link>
          )}
          <Link
            href={resumo.hrefDetalhes}
            className={cn(
              buttonVariants({ variant: acaoPrimaria ? "ghost" : "outline", size: "sm" }),
              "min-h-11 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring sm:min-h-8"
            )}
          >
            Ver detalhes
          </Link>
        </div>
      </div>

      <div className="hidden self-center sm:flex">
        <PosterKit nivel={posterNivel} compacto />
      </div>
    </article>
  );
}
