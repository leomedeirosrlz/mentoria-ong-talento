import Link from "next/link";
import {
  COPY_KIT_EM_REVISAO,
  textoProgressoPontos,
} from "@/lib/campanha";
import { cn } from "@/lib/utils";
import {
  ROTULO_ENTREGA,
  calcularFracao,
  formatarDataCivilCurta,
} from "../shared/formatadores";
import { PillCampanha } from "../shared/pill-campanha";
import {
  TrilhaMarcosMiniCampanha,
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

export type MarcosJovemResultado = {
  marcos: readonly [MarcoCampanhaItem, MarcoCampanhaItem];
  conectorFracao: number;
  conectorTom: TomConectorTrilha;
  kitPadraoConcluidoTrilha: boolean;
  kitPadraoLiberado: boolean;
  kitCompletoConcluidoTrilha: boolean;
  kitCompletoLiberado: boolean;
};

export function montarMarcosJovem(
  resumo: ResumoCampanhaJovemVM
): MarcosJovemResultado {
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

/** Linha única de estado do card: responde "onde estou" sem ensinar a UI. */
function linhaEstadoJovem(
  resumo: ResumoCampanhaJovemVM,
  m: MarcosJovemResultado
): string {
  const autorizacaoPendente = resumo.autorizacaoResponsavelPendente === true;

  // Revisão pós-trava é o estado mais específico (mesma ordem dos marcos).
  if (resumo.revisaoPosTrava) {
    return "Sua conquista está salva. O envio aguarda revisão da coordenação.";
  }

  if (resumo.fase === "encerrada") {
    const conquista = m.kitCompletoLiberado
      ? "Kit completo desbloqueado"
      : (m.kitCompletoConcluidoTrilha || m.kitPadraoConcluidoTrilha) &&
          autorizacaoPendente
        ? "Aguarda assinatura"
        : m.kitPadraoLiberado
          ? "Kit padrão desbloqueado"
          : "Campanha encerrada";
    const entrega =
      (m.kitPadraoConcluidoTrilha || m.kitCompletoConcluidoTrilha) &&
      autorizacaoPendente
        ? "Envio aguarda assinatura do responsável"
        : resumoEntregaJovem(resumo);
    return `${conquista} · ${entrega}`;
  }

  const espera = resumo.esperaKitCompleto;
  if (
    resumo.kitCompleto.completo &&
    (espera.estado === "em_espera" || espera.estado === "em_revisao")
  ) {
    return espera.copy ?? COPY_KIT_EM_REVISAO;
  }

  if (m.kitCompletoLiberado) {
    return `Kit completo desbloqueado · ${resumoEntregaJovem(resumo)}`;
  }

  if (
    (m.kitPadraoConcluidoTrilha || m.kitCompletoConcluidoTrilha) &&
    autorizacaoPendente
  ) {
    return "Passos concluídos. O envio aguarda a assinatura do responsável.";
  }

  if (m.kitPadraoConcluidoTrilha) {
    return `Kit completo: ${resumo.progressoKitCompleto.texto}`;
  }

  const falta = resumo.kitPadrao.proximoPasso
    ? ` · Falta: ${resumo.kitPadrao.proximoPasso}`
    : "";
  return `Kit padrão: ${resumo.kitPadrao.cumpridos} de ${resumo.kitPadrao.total} passos${falta}`;
}

/** Chamada principal do banner da campanha: sempre ação (CTA), nunca status. */
function chamadaCtaJovem(
  resumo: ResumoCampanhaJovemVM,
  m: MarcosJovemResultado
): string {
  const autorizacaoPendente = resumo.autorizacaoResponsavelPendente === true;
  if (resumo.fase === "encerrada") {
    return "Veja suas conquistas na campanha";
  }
  if (
    resumo.revisaoPosTrava ||
    m.kitCompletoLiberado ||
    (resumo.kitCompleto.completo &&
      (resumo.esperaKitCompleto.estado === "em_espera" ||
        resumo.esperaKitCompleto.estado === "em_revisao"))
  ) {
    return "Acompanhe o seu kit completo";
  }
  if (
    (m.kitPadraoConcluidoTrilha || m.kitCompletoConcluidoTrilha) &&
    autorizacaoPendente
  ) {
    return "Falta a assinatura pra liberar seu kit";
  }
  if (m.kitPadraoConcluidoTrilha) {
    return "Falta pouco pro kit completo";
  }
  return "Complete os passos e garanta seu kit";
}

const SHELL_CARD =
  "squircle group/card relative flex h-full w-full overflow-hidden rounded-[var(--radius-banner)] bg-[radial-gradient(ellipse_at_84%_50%,hsl(44_46%_23%/0.92)_0%,#1e1d17_48%,#131513_82%)] p-4 text-white shadow-[var(--shadow-border)] transition-[box-shadow,background-color] duration-150 hover:shadow-[var(--shadow-border-hover)] sm:px-7 sm:py-5";
const LINK_COVER =
  "absolute inset-0 z-10 rounded-[var(--radius-banner)] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#f5d95a]";

/** Banner da campanha na home do jovem (T029).
 *  Segue a gramática unificada de banners da home: contexto no topo, chamada
 *  orientada a ação (CTA), apoio curto, pílula CTA à esquerda e vitrine dos
 *  kits à direita; abre /jovem/campanha. */
export function CardCampanhaJovem({
  resumo,
  className,
}: {
  resumo: ResumoCampanhaJovemVM;
  className?: string;
}) {
  if (resumo.fase === "desligada") return null;

  const encerrada = resumo.fase === "encerrada";
  const rotuloCta = encerrada
    ? "Ver conquistas"
    : resumo.fase === "inelegivel"
      ? "Ver campanha"
      : "Abrir campanha";
  const ariaCard = `${resumo.tituloCampanha}: ${rotuloCta.toLowerCase()}`;

  if (resumo.fase === "inelegivel") {
    return (
      <article
        data-campanha-card="jovem"
        data-campanha-fase="inelegivel"
        className={cn(SHELL_CARD, "min-h-[172px] flex-col sm:min-h-[196px]", className)}
      >
        <Link href={resumo.hrefDetalhes} aria-label={ariaCard} className={LINK_COVER} />
        <div className="relative flex min-w-0 flex-1 flex-col sm:max-w-[66%]">
          <div className="flex flex-wrap items-center gap-2 text-xs text-white/80">
            <span aria-hidden className="size-2 shrink-0 rounded-full bg-[var(--destaque)]" />
            <span className="font-medium">{resumo.tituloCampanha}</span>
          </div>
          <h3 className="mt-2 text-lg font-semibold leading-snug tracking-[-0.02em] text-balance text-white sm:mt-2.5 sm:text-2xl sm:leading-[1.15]">
            Conheça a campanha {resumo.tituloCampanha}
          </h3>
          <p
            data-destaque-corpo=""
            className="mt-1.5 line-clamp-2 text-xs leading-snug text-white/80 sm:mt-2 sm:text-sm sm:leading-relaxed"
          >
            {resumo.motivoInelegivel ??
              "Esta edição não está aberta pro seu perfil."}
          </p>
          <div className="mt-auto pt-3">
            <PillCampanha rotulo={rotuloCta} />
          </div>
        </div>
      </article>
    );
  }

  const m = montarMarcosJovem(resumo);
  const chamada = chamadaCtaJovem(resumo, m);

  return (
    <article
      data-campanha-card="jovem"
      data-campanha-fase={resumo.fase}
      className={cn(SHELL_CARD, "min-h-[172px] sm:min-h-[196px]", className)}
    >
      <Link href={resumo.hrefDetalhes} aria-label={ariaCard} className={LINK_COVER} />

      <div className="relative grid w-full min-w-0 grid-cols-1 gap-4 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,0.85fr)] sm:items-center sm:gap-6">
        <div className="flex min-w-0 flex-col">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-white/80">
            <span aria-hidden className="size-2 shrink-0 rounded-full bg-[var(--destaque)]" />
            <span className="font-medium">{resumo.tituloCampanha}</span>
            <span aria-hidden className="text-white/40">·</span>
            <span className="font-mono text-[11px] tabular-nums text-white/75">
              {textoProgressoPontos(resumo.pontos.consolidados, resumo.pontos.teto)}
            </span>
          </div>

          <h3 className="mt-2 text-lg font-semibold leading-snug tracking-[-0.02em] text-balance text-white sm:mt-2.5 sm:text-2xl sm:leading-[1.15]">
            {chamada}
          </h3>

          <p
            data-destaque-corpo=""
            className="mt-1.5 line-clamp-2 text-xs leading-snug text-white/80 sm:mt-2 sm:text-sm sm:leading-relaxed"
          >
            {linhaEstadoJovem(resumo, m)}
          </p>

          <div className="mt-auto pt-3">
            <PillCampanha rotulo={rotuloCta} />
          </div>
        </div>

        <div className="hidden sm:block sm:border-l sm:border-white/10 sm:pl-6">
          <TrilhaMarcosMiniCampanha
            marcos={m.marcos}
            tom="destaque"
            conectorFracao={m.conectorFracao}
            conectorTom={m.conectorTom}
          />
        </div>
      </div>
    </article>
  );
}
