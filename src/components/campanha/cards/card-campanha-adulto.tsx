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
  textoEstadoConsolidacao,
  textoProgressoPontos,
} from "@/lib/campanha";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  ROTULO_ENTREGA,
  calcularFracao,
  formatarDataCivilCurta,
  formatarIntervaloJanela,
} from "../shared/formatadores";
import {
  TrilhaMarcosCampanha,
  type MarcoCampanhaItem,
  type TomConectorTrilha,
} from "../shared/trilha-marcos-campanha";
import type { ResumoCampanhaAdultoVM } from "../shared/tipos";

const THUMB_KIT_PADRAO = "/campanha-031/kits/thumb-kit-padrao.webp";
const THUMB_KIT_COMPLETO = "/campanha-031/kits/thumb-kit-completo.webp";

function resumoEntregaTexto(resumo: ResumoCampanhaAdultoVM): string {
  const base = ROTULO_ENTREGA[resumo.entrega.status];
  const data = resumo.entrega.dataEm
    ? ` (${formatarDataCivilCurta(resumo.entrega.dataEm)})`
    : "";
  const obs = resumo.entrega.observacao ? ` · ${resumo.entrega.observacao}` : "";
  return `${base}${data}${obs}`;
}

function CabecalhoPontosAdulto({ resumo }: { resumo: ResumoCampanhaAdultoVM }) {
  const labelTotal = textoProgressoPontos(resumo.pontos.total, resumo.pontos.teto);
  return (
    <div className="flex flex-wrap items-baseline justify-end gap-1.5 text-right">
      <span
        title={labelTotal}
        aria-label={labelTotal}
        className="font-mono text-xs font-medium tabular-nums text-foreground"
      >
        {resumo.pontos.total} pts
      </span>
      {resumo.pontos.aConsolidar > 0 && (
        <span
          title="Pontos novos levam até 24h para confirmar"
          className="font-mono text-xs tabular-nums text-muted-foreground sm:text-[11px]"
        >
          (+{resumo.pontos.aConsolidar} {textoEstadoConsolidacao("a_consolidar")})
        </span>
      )}
    </div>
  );
}

function montarMarcosAdulto(
  resumo: ResumoCampanhaAdultoVM
): {
  marcos: readonly [MarcoCampanhaItem, MarcoCampanhaItem];
  conectorFracao: number;
  conectorTom: TomConectorTrilha;
} {
  const padraoDesbloqueado =
    resumo.kitPadrao.completo || Boolean(resumo.kitPadraoTravadoEm);
  const completoCumprido = resumo.kitCompleto.completo;
  const completoTravado = Boolean(resumo.kitCompletoTravadoEm);
  const encerrada = resumo.fase === "encerrada";

  const marcoPadrao: MarcoCampanhaItem = padraoDesbloqueado
    ? {
        id: "kit-padrao",
        titulo: "Kit padrão",
        subtitulo: "Caderneta + canetas",
        imagemSrc: THUMB_KIT_PADRAO,
        imagemAlt: "Kit padrão: caderneta kraft e estojo com duas canetas",
        estado: "desbloqueado",
        rotuloEstado: "Desbloqueado",
      }
    : {
        id: "kit-padrao",
        titulo: "Kit padrão",
        subtitulo: "Caderneta + canetas",
        imagemSrc: THUMB_KIT_PADRAO,
        imagemAlt: "Kit padrão: caderneta kraft e estojo com duas canetas",
        estado: encerrada ? "bloqueado" : "ativo",
        rotuloEstado: encerrada
          ? "Não alcançado"
          : `${resumo.kitPadrao.cumpridos} de ${resumo.kitPadrao.total} passos`,
        progresso: encerrada
          ? null
          : {
              atual: resumo.kitPadrao.cumpridos,
              total: resumo.kitPadrao.total,
            },
      };

  let marcoCompleto: MarcoCampanhaItem;
  let conectorFracao = 0;
  let conectorTom: TomConectorTrilha = "padrao";

  if (resumo.revisaoPosTrava) {
    marcoCompleto = {
      id: "kit-completo",
      titulo: "Kit completo",
      subtitulo: "+ Copo de bambu",
      imagemSrc: THUMB_KIT_COMPLETO,
      imagemAlt: "Kit completo: caderneta, estojo com canetas e copo de fibra de bambu",
      estado: "confirmando",
      tomConfirmacao: "warn",
      rotuloEstado: "Em análise",
    };
    conectorFracao = 1;
    conectorTom = "warn";
  } else if (
    completoTravado ||
    (completoCumprido &&
      resumo.esperaKitCompleto.estado !== "em_espera" &&
      resumo.esperaKitCompleto.estado !== "em_revisao")
  ) {
    marcoCompleto = {
      id: "kit-completo",
      titulo: "Kit completo",
      subtitulo: "+ Copo de bambu",
      imagemSrc: THUMB_KIT_COMPLETO,
      imagemAlt: "Kit completo: caderneta, estojo com canetas e copo de fibra de bambu",
      estado: "desbloqueado",
      rotuloEstado: "Desbloqueado",
    };
    conectorFracao = 1;
    conectorTom = "ok";
  } else if (encerrada) {
    marcoCompleto = {
      id: "kit-completo",
      titulo: "Kit completo",
      subtitulo: "+ Copo de bambu",
      imagemSrc: THUMB_KIT_COMPLETO,
      imagemAlt: "Kit completo: caderneta, estojo com canetas e copo de fibra de bambu",
      estado: "bloqueado",
      rotuloEstado: "Não alcançado",
    };
    conectorFracao = padraoDesbloqueado ? 0.5 : 0;
    conectorTom = "neutro";
  } else if (completoCumprido && resumo.esperaKitCompleto.estado === "em_espera") {
    marcoCompleto = {
      id: "kit-completo",
      titulo: "Kit completo",
      subtitulo: "+ Copo de bambu",
      imagemSrc: THUMB_KIT_COMPLETO,
      imagemAlt: "Kit completo: caderneta, estojo com canetas e copo de fibra de bambu",
      estado: "confirmando",
      tomConfirmacao: "info",
      rotuloEstado: "Confirmando",
    };
    conectorFracao = 1;
    conectorTom = "info";
  } else if (completoCumprido && resumo.esperaKitCompleto.estado === "em_revisao") {
    marcoCompleto = {
      id: "kit-completo",
      titulo: "Kit completo",
      subtitulo: "+ Copo de bambu",
      imagemSrc: THUMB_KIT_COMPLETO,
      imagemAlt: "Kit completo: caderneta, estojo com canetas e copo de fibra de bambu",
      estado: "confirmando",
      tomConfirmacao: "warn",
      rotuloEstado: "Em análise",
    };
    conectorFracao = 1;
    conectorTom = "warn";
  } else if (!padraoDesbloqueado) {
    marcoCompleto = {
      id: "kit-completo",
      titulo: "Kit completo",
      subtitulo: "+ Copo de bambu",
      imagemSrc: THUMB_KIT_COMPLETO,
      imagemAlt: "Kit completo: caderneta, estojo com canetas e copo de fibra de bambu",
      estado: "bloqueado",
      rotuloEstado: "Após Kit padrão",
    };
    conectorFracao = calcularFracao(
      resumo.kitPadrao.cumpridos,
      resumo.kitPadrao.total
    ) * 0.45;
  } else if (resumo.trilha === "mentor_sem_dupla") {
    marcoCompleto = {
      id: "kit-completo",
      titulo: "Kit completo",
      subtitulo: "+ Copo de bambu",
      imagemSrc: THUMB_KIT_COMPLETO,
      imagemAlt: "Kit completo: caderneta, estojo com canetas e copo de fibra de bambu",
      estado: "bloqueado",
      rotuloEstado: "Via coordenação",
    };
    conectorFracao = 0.4;
    conectorTom = "neutro";
  } else {
    marcoCompleto = {
      id: "kit-completo",
      titulo: "Kit completo",
      subtitulo: "+ Copo de bambu",
      imagemSrc: THUMB_KIT_COMPLETO,
      imagemAlt: "Kit completo: caderneta, estojo com canetas e copo de fibra de bambu",
      estado: "ativo",
      rotuloEstado: `${resumo.kitCompleto.cumpridos} de ${resumo.kitCompleto.total} passos`,
      progresso: {
        atual: resumo.kitCompleto.cumpridos,
        total: resumo.kitCompleto.total,
      },
    };
    conectorFracao = Math.max(
      0.35,
      calcularFracao(resumo.kitCompleto.cumpridos, resumo.kitCompleto.total)
    );
  }

  return {
    marcos: [marcoPadrao, marcoCompleto],
    conectorFracao,
    conectorTom,
  };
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

  if (resumo.fase === "inelegivel") {
    return (
      <article
        data-campanha-card="adulto"
        data-campanha-fase="inelegivel"
        className={cn(
          "flex h-full w-full flex-col justify-between gap-3 rounded-2xl bg-card p-3.5 shadow-[var(--shadow-border)] sm:p-4",
          className
        )}
      >
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-semibold tracking-tight text-foreground sm:text-base">
                {resumo.tituloCampanha}
              </h3>
              <Badge variant="outline" className="border-border bg-muted text-muted-foreground">
                Participação
              </Badge>
            </div>
            <span className="font-mono text-xs tabular-nums text-muted-foreground sm:text-[11px]">
              {intervalo}
            </span>
          </div>
          <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
            {resumo.motivoInelegivel ??
              "Você acompanha esta edição como apoio da equipe, sem trilha individual de kits."}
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

  const { marcos, conectorFracao, conectorTom } = montarMarcosAdulto(resumo);

  if (resumo.fase === "encerrada") {
    const conquista =
      resumo.kitCompleto.completo || Boolean(resumo.kitCompletoTravadoEm)
        ? "Kit completo desbloqueado"
        : resumo.kitPadrao.completo || Boolean(resumo.kitPadraoTravadoEm)
          ? "Kit padrão desbloqueado"
          : "Campanha encerrada";

    return (
      <article
        data-campanha-card="adulto"
        data-campanha-fase="encerrada"
        className={cn(
          "flex h-full w-full flex-col justify-between gap-2.5 rounded-2xl bg-card p-3.5 shadow-[var(--shadow-border)] sm:p-4",
          className
        )}
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="flex flex-wrap items-baseline gap-2">
            <h3 className="text-sm font-semibold tracking-tight text-foreground sm:text-base">
              {resumo.tituloCampanha}
            </h3>
            <span className="font-mono text-xs tabular-nums text-muted-foreground sm:text-[11px]">
              {intervalo}
            </span>
          </div>
          <CabecalhoPontosAdulto resumo={resumo} />
        </div>

        <TrilhaMarcosCampanha
          marcos={marcos}
          tom="lime"
          conectorFracao={conectorFracao}
          conectorTom={conectorTom}
        />

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <Badge
              variant="outline"
              className={cn(
                resumo.revisaoPosTrava
                  ? "border-[var(--warn-border)] bg-[var(--warn-bg)] text-[var(--warn-text)]"
                  : resumo.kitPadrao.completo ||
                      Boolean(resumo.kitPadraoTravadoEm) ||
                      resumo.kitCompleto.completo ||
                      Boolean(resumo.kitCompletoTravadoEm)
                    ? "border-[var(--ok-border)] bg-[var(--ok-bg)] text-[var(--ok-text)]"
                    : "border-border bg-muted text-muted-foreground"
              )}
            >
              {resumo.revisaoPosTrava ? "Em análise" : conquista}
            </Badge>
            <span className="text-muted-foreground">{resumoEntregaTexto(resumo)}</span>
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
            Ver conquistas
            <ArrowRight size={14} aria-hidden />
          </Link>
        </div>
      </article>
    );
  }

  const kitCompletoCumprido = resumo.kitCompleto.completo;
  const espera = resumo.esperaKitCompleto;
  const mostrarEspera = kitCompletoCumprido && !resumo.revisaoPosTrava;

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
        "flex h-full w-full flex-col justify-between gap-2.5 rounded-2xl bg-card p-3.5 shadow-[var(--shadow-border)] sm:p-4",
        className
      )}
    >
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="flex flex-wrap items-baseline gap-2">
            <h3 className="text-sm font-semibold tracking-tight text-foreground sm:text-base">
              {resumo.tituloCampanha}
            </h3>
            <span className="font-mono text-xs tabular-nums text-muted-foreground sm:text-[11px]">
              {intervalo}
            </span>
          </div>
          <CabecalhoPontosAdulto resumo={resumo} />
        </div>

        <TrilhaMarcosCampanha
          marcos={marcos}
          tom="lime"
          conectorFracao={conectorFracao}
          conectorTom={conectorTom}
        />

        {resumo.revisaoPosTrava ? (
          <p className="flex items-start gap-1.5 text-xs leading-snug text-muted-foreground">
            <WarningCircle
              size={14}
              aria-hidden
              className="mt-0.5 shrink-0 text-[var(--warn-text)]"
            />
            <span>
              Sua conquista está salva. O envio aguarda revisão da coordenação.
            </span>
          </p>
        ) : !kitCompletoCumprido ? (
          // FR-033: antes de todos os requisitos do kit completo, exibe apenas o que falta.
          <div className="space-y-0.5 text-xs leading-snug">
            {!resumo.kitPadrao.completo ? (
              <p className="text-foreground">
                <span className="font-medium">
                  Kit padrão: {resumo.kitPadrao.cumpridos} de {resumo.kitPadrao.total} passos
                </span>
                {resumo.kitPadrao.proximoPasso && (
                  <span className="text-muted-foreground">
                    {" · "}Falta: {resumo.kitPadrao.proximoPasso}
                  </span>
                )}
              </p>
            ) : resumo.trilha === "mentor_sem_dupla" ? (
              <p className="text-muted-foreground">
                Kit padrão desbloqueado. O kit completo depende de liberação pela coordenação.
              </p>
            ) : (
              <p className="text-foreground">
                <span className="font-medium">
                  Kit completo: {resumo.kitCompleto.cumpridos} de {resumo.kitCompleto.total} passos
                </span>
                {resumo.kitCompleto.proximoPasso && (
                  <span className="text-muted-foreground">
                    {" · "}Falta: {resumo.kitCompleto.proximoPasso}
                  </span>
                )}
              </p>
            )}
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
          <p className="flex items-center gap-1.5 text-xs font-medium text-[var(--warn-text)]">
            <Info size={14} aria-hidden className="shrink-0" />
            <span>{espera.copy ?? COPY_KIT_EM_REVISAO}</span>
          </p>
        ) : (
          <p className="flex items-center gap-1.5 text-xs font-medium text-[var(--ok-text)]">
            <CheckCircle size={14} weight="fill" aria-hidden className="shrink-0" />
            <span>{resumoEntregaTexto(resumo)}</span>
          </p>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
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
          Explorar kit em 3D
        </Link>
      </div>
    </article>
  );
}
