import Link from "next/link";
import { ArrowRight } from "@phosphor-icons/react/dist/ssr";
import {
  COPY_KIT_EM_REVISAO,
  textoProgressoPontos,
} from "@/lib/campanha";
import { Badge } from "@/components/ui/badge";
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

export type MarcosAdultoResultado = {
  marcos: readonly [MarcoCampanhaItem, MarcoCampanhaItem];
  conectorFracao: number;
  conectorTom: TomConectorTrilha;
  kitPadraoDesbloqueado: boolean;
  kitCompletoDesbloqueado: boolean;
};

export function montarMarcosAdulto(
  resumo: ResumoCampanhaAdultoVM
): MarcosAdultoResultado {
  const padraoDesbloqueado =
    resumo.kitPadrao.completo || Boolean(resumo.kitPadraoTravadoEm);
  const completoCumprido = resumo.kitCompleto.completo;
  const completoTravado = Boolean(resumo.kitCompletoTravadoEm);
  const encerrada = resumo.fase === "encerrada";
  const completoDesbloqueado =
    completoTravado ||
    (completoCumprido &&
      resumo.esperaKitCompleto.estado !== "em_espera" &&
      resumo.esperaKitCompleto.estado !== "em_revisao" &&
      !resumo.revisaoPosTrava);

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
  } else if (completoDesbloqueado) {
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
    kitPadraoDesbloqueado: padraoDesbloqueado,
    kitCompletoDesbloqueado: completoDesbloqueado,
  };
}

/** Linha única de estado do card: responde "onde estou" sem ensinar a UI. */
function linhaEstadoAdulto(
  resumo: ResumoCampanhaAdultoVM,
  m: MarcosAdultoResultado
): string {
  if (resumo.fase === "encerrada") {
    const conquista = m.kitCompletoDesbloqueado
      ? "Kit completo desbloqueado"
      : m.kitPadraoDesbloqueado
        ? "Kit padrão desbloqueado"
        : "Campanha encerrada";
    return `${conquista} · ${resumoEntregaTexto(resumo)}`;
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

  if (m.kitCompletoDesbloqueado) {
    return resumoEntregaTexto(resumo);
  }

  if (!m.kitPadraoDesbloqueado) {
    const falta = resumo.kitPadrao.proximoPasso
      ? ` · Falta: ${resumo.kitPadrao.proximoPasso}`
      : "";
    return `Kit padrão: ${resumo.kitPadrao.cumpridos} de ${resumo.kitPadrao.total} passos${falta}`;
  }

  if (resumo.trilha === "mentor_sem_dupla") {
    return "Kit padrão desbloqueado. O kit completo depende de liberação pela coordenação.";
  }

  const falta = resumo.kitCompleto.proximoPasso
    ? ` · Falta: ${resumo.kitCompleto.proximoPasso}`
    : "";
  return `Kit completo: ${resumo.kitCompleto.cumpridos} de ${resumo.kitCompleto.total} passos${falta}`;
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

/** Card âncora da campanha na home do mentor/especialista (T028). Banner
 *  editorial mínimo: nome, pontos, trilha de marcos e uma linha de estado;
 *  abre /campanha. */
export function CardCampanhaAdulto({
  resumo,
  className,
}: {
  resumo: ResumoCampanhaAdultoVM;
  className?: string;
}) {
  if (resumo.fase === "desligada") return null;

  const encerrada = resumo.fase === "encerrada";
  const rotuloCta = encerrada ? "Ver conquistas" : "Ver mais";
  const ariaCard = `${resumo.tituloCampanha}: abrir a página da campanha`;

  if (resumo.fase === "inelegivel") {
    return (
      <article
        data-campanha-card="adulto"
        data-campanha-fase="inelegivel"
        className={cn(SHELL_CARD, "min-h-[120px]", className)}
      >
        <Link href={resumo.hrefDetalhes} aria-label={ariaCard} className={LINK_COVER} />
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold tracking-tight sm:text-base">
              {resumo.tituloCampanha}
            </h3>
            <Badge
              variant="outline"
              className="border-white/25 bg-white/10 text-white/85"
            >
              Participação
            </Badge>
          </div>
          <p className="line-clamp-2 text-xs leading-snug text-white/80 sm:text-sm">
            {resumo.motivoInelegivel ??
              "Você acompanha esta edição como apoio da equipe, sem trilha individual de kits."}
          </p>
        </div>
        <PillCampanha rotulo={rotuloCta} />
      </article>
    );
  }

  const m = montarMarcosAdulto(resumo);

  return (
    <article
      data-campanha-card="adulto"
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
          tom="lime"
          conectorFracao={m.conectorFracao}
          conectorTom={m.conectorTom}
        />
      </div>

      <div className="flex items-end justify-between gap-2.5">
        <p className="min-w-0 text-xs leading-snug text-white/85">
          {linhaEstadoAdulto(resumo, m)}
        </p>
        <PillCampanha rotulo={rotuloCta} />
      </div>
    </article>
  );
}
