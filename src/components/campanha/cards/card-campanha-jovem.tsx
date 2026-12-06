import Link from "next/link";
import { ArrowRight } from "@phosphor-icons/react/dist/ssr";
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

  if (resumo.revisaoPosTrava) {
    return "Sua conquista está salva. O envio aguarda revisão da coordenação.";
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

function PillCampanha({ rotulo }: { rotulo: string }) {
  return (
    <span className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-full bg-white px-3 text-xs font-semibold text-[#323232] shadow-xs transition-colors group-hover/card:bg-white/90">
      {rotulo}
      <ArrowRight
        size={13}
        aria-hidden
        className="transition-transform duration-150 group-hover/card:translate-x-0.5"
      />
    </span>
  );
}

const SHELL_CARD =
  "group/card relative flex h-full w-full flex-col justify-between gap-2 overflow-hidden rounded-2xl bg-[#282925] p-3.5 text-white shadow-[var(--shadow-border)] sm:p-4";
const LINK_COVER =
  "absolute inset-0 z-10 rounded-2xl focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring";

/** Card âncora da campanha na home do jovem (T029). Banner editorial mínimo:
 *  nome, pontos, trilha de marcos e uma linha de estado; abre /jovem/campanha. */
export function CardCampanhaJovem({
  resumo,
  className,
}: {
  resumo: ResumoCampanhaJovemVM;
  className?: string;
}) {
  if (resumo.fase === "desligada") return null;

  const encerrada = resumo.fase === "encerrada";
  const rotuloCta = encerrada ? "Ver conquistas" : "Ver mais";
  const ariaCard = `${resumo.tituloCampanha}: abrir a página da campanha`;

  if (resumo.fase === "inelegivel") {
    return (
      <article
        data-campanha-card="jovem"
        data-campanha-fase="inelegivel"
        className={cn(SHELL_CARD, "min-h-[120px]", className)}
      >
        <Link href={resumo.hrefDetalhes} aria-label={ariaCard} className={LINK_COVER} />
        <div className="space-y-1.5">
          <h3 className="text-sm font-semibold tracking-tight sm:text-base">
            {resumo.tituloCampanha}
          </h3>
          <p className="line-clamp-2 text-xs leading-snug text-white/80 sm:text-sm">
            {resumo.motivoInelegivel ??
              "Esta edição não está disponível para sua conta."}
          </p>
        </div>
        <PillCampanha rotulo={rotuloCta} />
      </article>
    );
  }

  const m = montarMarcosJovem(resumo);

  return (
    <article
      data-campanha-card="jovem"
      data-campanha-fase={resumo.fase}
      className={cn(SHELL_CARD, "min-h-[172px] sm:min-h-[180px]", className)}
    >
      <Link href={resumo.hrefDetalhes} aria-label={ariaCard} className={LINK_COVER} />

      <div className="space-y-2">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="text-sm font-semibold tracking-tight sm:text-base">
            {resumo.tituloCampanha}
          </h3>
          <span className="font-mono text-[11px] tabular-nums text-white/70">
            {textoProgressoPontos(resumo.pontos.total, resumo.pontos.teto)}
          </span>
        </div>

        <TrilhaMarcosMiniCampanha
          marcos={m.marcos}
          tom="destaque"
          conectorFracao={m.conectorFracao}
          conectorTom={m.conectorTom}
        />
      </div>

      <div className="flex items-end justify-between gap-2.5">
        <p className="min-w-0 text-xs leading-snug text-white/85">
          {linhaEstadoJovem(resumo, m)}
        </p>
        <PillCampanha rotulo={rotuloCta} />
      </div>
    </article>
  );
}
