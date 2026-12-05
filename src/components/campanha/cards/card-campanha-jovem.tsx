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
import type { ResumoCampanhaJovemVM } from "../shared/tipos";

const THUMB_KIT_PADRAO = "/campanha-031/kits/thumb-kit-padrao.webp";
const THUMB_KIT_COMPLETO = "/campanha-031/kits/thumb-kit-completo.webp";

function resumoEntregaJovem(resumo: ResumoCampanhaJovemVM): string {
  const base = ROTULO_ENTREGA[resumo.entrega.status];
  const data = resumo.entrega.dataEm
    ? ` (${formatarDataCivilCurta(resumo.entrega.dataEm)})`
    : "";
  const obs = resumo.entrega.observacao ? ` · ${resumo.entrega.observacao}` : "";
  return `${base}${data}${obs}`;
}

function CabecalhoPontosJovem({ resumo }: { resumo: ResumoCampanhaJovemVM }) {
  const textoPontos = textoProgressoPontos(resumo.pontos.total, resumo.pontos.teto);
  return (
    <div className="flex flex-wrap items-baseline justify-end gap-1.5 text-right">
      <span className="font-mono text-xs font-medium tabular-nums text-foreground">
        {textoPontos}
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

function montarMarcosJovem(
  resumo: ResumoCampanhaJovemVM
): {
  marcos: readonly [MarcoCampanhaItem, MarcoCampanhaItem];
  conectorFracao: number;
  conectorTom: TomConectorTrilha;
  kitPadraoConcluidoTrilha: boolean;
  kitPadraoLiberado: boolean;
  kitCompletoConcluidoTrilha: boolean;
  kitCompletoLiberado: boolean;
} {
  const autorizacaoPendente = resumo.autorizacaoResponsavelPendente === true;
  const kitPadraoConcluidoTrilha =
    Boolean(resumo.kitPadraoTravadoEm) || resumo.kitPadrao.completo;
  const kitPadraoLiberado = kitPadraoConcluidoTrilha && !autorizacaoPendente;
  const espera = resumo.esperaKitCompleto;
  const kitCompletoConcluidoTrilha =
    !resumo.revisaoPosTrava &&
    (Boolean(resumo.kitCompletoTravadoEm) ||
      (resumo.kitCompleto.completo &&
        espera.estado !== "em_espera" &&
        espera.estado !== "em_revisao"));
  const kitCompletoLiberado = kitCompletoConcluidoTrilha && !autorizacaoPendente;
  const encerrada = resumo.fase === "encerrada";

  let marcoPadrao: MarcoCampanhaItem;
  if (kitPadraoLiberado) {
    marcoPadrao = {
      id: "kit-padrao",
      titulo: "Kit padrão",
      subtitulo: "Caderneta + canetas",
      imagemSrc: THUMB_KIT_PADRAO,
      imagemAlt: "Kit padrão: caderneta kraft e estojo com duas canetas",
      estado: "desbloqueado",
      rotuloEstado: "Desbloqueado",
    };
  } else if (kitPadraoConcluidoTrilha && autorizacaoPendente) {
    marcoPadrao = {
      id: "kit-padrao",
      titulo: "Kit padrão",
      subtitulo: "Caderneta + canetas",
      imagemSrc: THUMB_KIT_PADRAO,
      imagemAlt: "Kit padrão: caderneta kraft e estojo com duas canetas",
      estado: "confirmando",
      tomConfirmacao: "info",
      rotuloEstado: "Aguarda assinatura",
    };
  } else {
    marcoPadrao = {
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
  }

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
  } else if (kitCompletoLiberado) {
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
    if (kitCompletoConcluidoTrilha && autorizacaoPendente) {
      marcoCompleto = {
        id: "kit-completo",
        titulo: "Kit completo",
        subtitulo: "+ Copo de bambu",
        imagemSrc: THUMB_KIT_COMPLETO,
        imagemAlt: "Kit completo: caderneta, estojo com canetas e copo de fibra de bambu",
        estado: "confirmando",
        tomConfirmacao: "info",
        rotuloEstado: "Aguarda assinatura",
      };
      conectorFracao = 1;
      conectorTom = "info";
    } else {
      marcoCompleto = {
        id: "kit-completo",
        titulo: "Kit completo",
        subtitulo: "+ Copo de bambu",
        imagemSrc: THUMB_KIT_COMPLETO,
        imagemAlt: "Kit completo: caderneta, estojo com canetas e copo de fibra de bambu",
        estado: "bloqueado",
        rotuloEstado: "Não alcançado",
      };
      conectorFracao = kitPadraoConcluidoTrilha ? 0.5 : 0;
      conectorTom = "neutro";
    }
  } else if (kitCompletoConcluidoTrilha && autorizacaoPendente) {
    marcoCompleto = {
      id: "kit-completo",
      titulo: "Kit completo",
      subtitulo: "+ Copo de bambu",
      imagemSrc: THUMB_KIT_COMPLETO,
      imagemAlt: "Kit completo: caderneta, estojo com canetas e copo de fibra de bambu",
      estado: "confirmando",
      tomConfirmacao: "info",
      rotuloEstado: "Aguarda assinatura",
    };
    conectorFracao = 1;
    conectorTom = "info";
  } else if (resumo.kitCompleto.completo && espera.estado === "em_espera") {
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
  } else if (resumo.kitCompleto.completo && espera.estado === "em_revisao") {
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
  } else if (!kitPadraoConcluidoTrilha) {
    marcoCompleto = {
      id: "kit-completo",
      titulo: "Kit completo",
      subtitulo: "+ Copo de bambu",
      imagemSrc: THUMB_KIT_COMPLETO,
      imagemAlt: "Kit completo: caderneta, estojo com canetas e copo de fibra de bambu",
      estado: "bloqueado",
      rotuloEstado: resumo.progressoKitCompleto.texto,
    };
    conectorFracao =
      calcularFracao(resumo.kitPadrao.cumpridos, resumo.kitPadrao.total) * 0.45;
  } else {
    marcoCompleto = {
      id: "kit-completo",
      titulo: "Kit completo",
      subtitulo: "+ Copo de bambu",
      imagemSrc: THUMB_KIT_COMPLETO,
      imagemAlt: "Kit completo: caderneta, estojo com canetas e copo de fibra de bambu",
      estado: "ativo",
      rotuloEstado: resumo.progressoKitCompleto.texto,
      progresso: {
        atual: resumo.progressoKitCompleto.totalQuitados,
        total: resumo.progressoKitCompleto.meta,
      },
    };
    conectorFracao = Math.max(
      0.35,
      calcularFracao(
        resumo.progressoKitCompleto.totalQuitados,
        resumo.progressoKitCompleto.meta
      )
    );
  }

  return {
    marcos: [marcoPadrao, marcoCompleto],
    conectorFracao,
    conectorTom,
    kitPadraoConcluidoTrilha,
    kitPadraoLiberado,
    kitCompletoConcluidoTrilha,
    kitCompletoLiberado,
  };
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
          "flex h-full w-full flex-col justify-between gap-3 rounded-2xl bg-card p-3.5 shadow-[var(--shadow-border)] sm:p-4",
          className
        )}
      >
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold tracking-tight text-foreground sm:text-base">
              {resumo.tituloCampanha}
            </h3>
            <span className="font-mono text-xs tabular-nums text-muted-foreground sm:text-[11px]">
              {intervalo}
            </span>
          </div>
          <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
            {resumo.motivoInelegivel ?? "Esta edição não está disponível para sua conta."}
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

  const {
    marcos,
    conectorFracao,
    conectorTom,
    kitPadraoConcluidoTrilha,
    kitPadraoLiberado,
    kitCompletoConcluidoTrilha,
    kitCompletoLiberado,
  } = montarMarcosJovem(resumo);

  if (resumo.fase === "encerrada") {
    const autorizacaoPendente = resumo.autorizacaoResponsavelPendente === true;
    const conquista = kitCompletoLiberado
      ? "Kit completo desbloqueado"
      : kitCompletoConcluidoTrilha && autorizacaoPendente
        ? "Aguarda assinatura"
        : kitPadraoLiberado
          ? "Kit padrão desbloqueado"
          : kitPadraoConcluidoTrilha && autorizacaoPendente
            ? "Aguarda assinatura"
            : "Campanha encerrada";

    return (
      <article
        data-campanha-card="jovem"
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
          <CabecalhoPontosJovem resumo={resumo} />
        </div>

        <TrilhaMarcosCampanha
          marcos={marcos}
          tom="destaque"
          conectorFracao={conectorFracao}
          conectorTom={conectorTom}
        />

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Badge
            variant="outline"
            className={cn(
              kitPadraoLiberado || kitCompletoLiberado
                ? "border-[var(--ok-border)] bg-[var(--ok-bg)] text-[var(--ok-text)]"
                : (kitPadraoConcluidoTrilha || kitCompletoConcluidoTrilha) &&
                    autorizacaoPendente
                  ? "border-[var(--info-border)] bg-[var(--info-bg)] text-[var(--info-text)]"
                  : "border-border bg-muted text-muted-foreground"
            )}
          >
            {conquista}
          </Badge>
          <span className="text-muted-foreground">
            {(kitPadraoConcluidoTrilha || kitCompletoConcluidoTrilha) &&
            autorizacaoPendente
              ? "Envio aguarda assinatura do responsável."
              : resumoEntregaJovem(resumo)}
          </span>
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

  const espera = resumo.esperaKitCompleto;
  const mostrarEspera =
    resumo.kitCompleto.completo && !resumo.revisaoPosTrava;
  const temAcaoPrimaria = Boolean(resumo.proximoPasso) && !resumo.revisaoPosTrava;

  return (
    <article
      data-campanha-card="jovem"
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
          <CabecalhoPontosJovem resumo={resumo} />
        </div>

        <TrilhaMarcosCampanha
          marcos={marcos}
          tom="destaque"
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
        ) : kitCompletoLiberado ? (
          <p className="flex items-center gap-1.5 text-xs font-medium text-[var(--ok-text)]">
            <CheckCircle size={14} weight="fill" aria-hidden className="shrink-0" />
            <span>Kit completo desbloqueado! {resumoEntregaJovem(resumo)}</span>
          </p>
        ) : kitCompletoConcluidoTrilha && resumo.autorizacaoResponsavelPendente ? (
          <p className="flex items-center gap-1.5 text-xs font-medium text-[var(--info-text)]">
            <CheckCircle size={14} weight="fill" aria-hidden className="shrink-0" />
            <span>Passos do kit completo concluídos na trilha.</span>
          </p>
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
        ) : kitPadraoConcluidoTrilha ? (
          <p className="text-xs leading-snug text-foreground">
            <span className="font-medium">
              Kit completo: {resumo.progressoKitCompleto.texto}
            </span>
          </p>
        ) : (
          <p className="text-xs leading-snug text-foreground">
            <span className="font-medium">
              Seu kit: {resumo.kitPadrao.cumpridos} de {resumo.kitPadrao.total} passos
            </span>
            {resumo.kitPadrao.proximoPasso && (
              <span className="text-muted-foreground">
                {" · "}Falta: {resumo.kitPadrao.proximoPasso}
              </span>
            )}
          </p>
        )}

        {resumo.autorizacaoResponsavelPendente && (
          <p className="flex items-start gap-1.5 text-xs leading-snug text-[var(--info-text)]">
            <Info size={14} aria-hidden className="mt-0.5 shrink-0" />
            <span>
              Falta a assinatura do seu responsável para liberar o envio do kit.
            </span>
          </p>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {temAcaoPrimaria && resumo.proximoPasso && (
          <Link
            href={resumo.proximoPasso.href}
            className={cn(
              buttonVariants({ variant: "outline", size: "sm" }),
              "min-h-11 border-transparent bg-secondary text-secondary-foreground hover:bg-secondary/90 hover:text-secondary-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring sm:min-h-8"
            )}
          >
            {resumo.proximoPasso.rotulo}
            <ArrowRight size={14} aria-hidden />
          </Link>
        )}
        <Link
          href={resumo.hrefDetalhes}
          className={cn(
            buttonVariants({
              variant: temAcaoPrimaria ? "ghost" : "outline",
              size: "sm",
            }),
            "min-h-11 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring sm:min-h-8"
          )}
        >
          Explorar kit em 3D
        </Link>
      </div>
    </article>
  );
}
