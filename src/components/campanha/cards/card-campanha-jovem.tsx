import Link from "next/link";
import {
  ArrowRight,
  CheckCircle,
  Info,
  Sparkle,
} from "@phosphor-icons/react/dist/ssr";
import {
  textoEstadoConsolidacao,
  textoProgressoPontos,
} from "@/lib/campanha";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { BarraProgressoCampanha } from "../shared/barra-progresso";
import {
  ROTULO_ENTREGA,
  formatarDataCivilCurta,
  formatarIntervaloJanela,
} from "../shared/formatadores";
import { PosterKit } from "../shared/poster-kit";
import type { ResumoCampanhaJovemVM } from "../shared/tipos";

function resumoEntregaJovem(resumo: ResumoCampanhaJovemVM): string {
  const base = ROTULO_ENTREGA[resumo.entrega.status];
  const data = resumo.entrega.dataEm
    ? ` (${formatarDataCivilCurta(resumo.entrega.dataEm)})`
    : "";
  const obs = resumo.entrega.observacao ? ` · ${resumo.entrega.observacao}` : "";
  return `${base}${data}${obs}`;
}

export function CardCampanhaJovem({
  resumo,
  className,
}: {
  resumo: ResumoCampanhaJovemVM;
  className?: string;
}) {
  if (resumo.fase === "desligada") return null;

  const intervalo = formatarIntervaloJanela(resumo.janela.inicio, resumo.janela.fim);

  if (resumo.fase === "inelegivel") {
    return (
      <article
        data-campanha-card="jovem"
        data-campanha-fase="inelegivel"
        className={cn(
          "flex h-full min-h-[172px] w-full flex-col justify-between gap-3 rounded-2xl border border-border/70 bg-card p-3.5 shadow-[var(--shadow-border)] sm:min-h-[180px] sm:p-4",
          className
        )}
      >
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold tracking-tight text-foreground sm:text-base">
              {resumo.tituloCampanha}
            </h3>
            <span className="font-mono text-xs tabular-nums text-muted-foreground sm:text-[11px]">
              {intervalo}
            </span>
          </div>
          <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
            {resumo.motivoInelegivel ?? "Esta campanha não está ativa para sua conta no momento."}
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
    return (
      <article
        data-campanha-card="jovem"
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
                    Boolean(resumo.kitTravadoEm) || (resumo.kit.completo && !resumo.autorizacaoResponsavelPendente)
                      ? "border-[var(--ok-border)] bg-[var(--ok-bg)] text-[var(--ok-text)]"
                      : "border-border bg-muted text-muted-foreground"
                  )}
                >
                  {Boolean(resumo.kitTravadoEm) || (resumo.kit.completo && !resumo.autorizacaoResponsavelPendente)
                    ? "Kit garantido"
                    : "Campanha encerrada"}
                </Badge>
              </div>
              <span className="font-mono text-xs tabular-nums text-muted-foreground sm:text-[11px]">
                {intervalo}
              </span>
            </div>

            <div className="space-y-1.5">
              <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
                <span className="font-medium text-foreground">
                  {textoProgressoPontos(resumo.pontos.total, resumo.pontos.teto)}
                </span>
                <span className="text-muted-foreground">
                  {resumoEntregaJovem(resumo)}
                </span>
              </div>
              <BarraProgressoCampanha
                valor={resumo.pontos.total}
                maximo={resumo.pontos.teto}
                valorConsolidado={resumo.pontos.consolidados}
                tom="destaque"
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
          <PosterKit nivel="jovem" compacto />
        </div>
      </article>
    );
  }

  const kitConquistado =
    Boolean(resumo.kitTravadoEm) ||
    (resumo.kit.completo && !resumo.autorizacaoResponsavelPendente);

  return (
    <article
      data-campanha-card="jovem"
      data-campanha-fase="ativa"
      className={cn(
        "flex h-full min-h-[172px] w-full gap-4 rounded-2xl border border-[var(--destaque-borda)]/70 bg-card p-3.5 shadow-[var(--shadow-border)] sm:min-h-[180px] sm:p-4",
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
              <Badge
                variant="outline"
                className={cn(
                  kitConquistado
                    ? "border-[var(--ok-border)] bg-[var(--ok-bg)] text-[var(--ok-text)]"
                    : "border-[var(--destaque-borda)] bg-[var(--destaque-suave)] text-foreground"
                )}
              >
                <Sparkle size={12} weight="fill" aria-hidden />
                {kitConquistado ? "Kit garantido" : "Sua trilha"}
              </Badge>
            </div>
            <span className="font-mono text-xs tabular-nums text-muted-foreground sm:text-[11px]">
              {intervalo}
            </span>
          </div>

          {kitConquistado ? (
            <p className="flex items-center gap-1.5 text-xs font-medium text-[var(--ok-text)]">
              <CheckCircle size={14} weight="fill" aria-hidden className="shrink-0" />
              <span>Você garantiu seu kit. {resumoEntregaJovem(resumo)}</span>
            </p>
          ) : (
            <p className="text-xs font-medium text-foreground">
              Kit do jovem: {resumo.kit.cumpridos} de {resumo.kit.total} passos
              {resumo.kit.proximoPasso && (
                <span className="font-normal text-muted-foreground">
                  {" · "}Falta: {resumo.kit.proximoPasso}
                </span>
              )}
            </p>
          )}

          {resumo.autorizacaoResponsavelPendente && (
            <p className="flex items-start gap-1.5 text-xs leading-snug text-muted-foreground">
              <Info size={14} aria-hidden className="mt-0.5 shrink-0" />
              <span>
                Autorização do responsável pendente: o kit fica aguardando essa assinatura, enquanto seus pontos continuam contando normalmente.
              </span>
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
                  {resumo.temEncontroAvaliavel
                    ? "Inclui avaliação de encontro"
                    : "Total ajustado para sua trilha"}
                </span>
              )}
            </div>
            <BarraProgressoCampanha
              valor={resumo.pontos.total}
              maximo={resumo.pontos.teto}
              valorConsolidado={resumo.pontos.consolidados}
              tom="destaque"
              altura="sm"
              ariaLabel={textoProgressoPontos(resumo.pontos.total, resumo.pontos.teto)}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          {resumo.proximoPasso && (
            <Link
              href={resumo.proximoPasso.href}
              className={cn(
                buttonVariants({ variant: "default", size: "sm" }),
                "min-h-11 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring sm:min-h-8"
              )}
            >
              {resumo.proximoPasso.rotulo}
              <ArrowRight size={14} aria-hidden />
            </Link>
          )}
          <Link
            href={resumo.hrefDetalhes}
            className={cn(
              buttonVariants({ variant: resumo.proximoPasso ? "ghost" : "outline", size: "sm" }),
              "min-h-11 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring sm:min-h-8"
            )}
          >
            Ver detalhes
          </Link>
        </div>
      </div>

      <div className="hidden self-center sm:flex">
        <PosterKit nivel="jovem" compacto />
      </div>
    </article>
  );
}
