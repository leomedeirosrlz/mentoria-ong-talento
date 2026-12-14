import Link from "next/link";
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
import { PillCampanha } from "../shared/pill-campanha";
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

/** Regra única de desbloqueio do kit completo (adulto) — a mesma usada pelo
 *  rótulo do seletor na página e pelos marcos, para nunca divergirem. */
export function kitCompletoDesbloqueadoAdulto(
  resumo: ResumoCampanhaAdultoVM
): boolean {
  if (resumo.revisaoPosTrava) return false;
  return (
    resumo.esperaKitCompleto.estado === "travado" ||
    (resumo.kitCompleto.completo && resumo.kitCompletoTravadoEm != null)
  );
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
  const encerrada = resumo.fase === "encerrada";
  const completoDesbloqueado = kitCompletoDesbloqueadoAdulto(resumo);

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
  // Revisão pós-trava é o estado mais específico (mesma ordem dos marcos).
  if (resumo.revisaoPosTrava) {
    return "Sua conquista está salva. O envio aguarda revisão da coordenação.";
  }

  if (resumo.fase === "encerrada") {
    const conquista = m.kitCompletoDesbloqueado
      ? "Kit completo desbloqueado"
      : m.kitPadraoDesbloqueado
        ? "Kit padrão desbloqueado"
        : "Campanha encerrada";
    return `${conquista} · ${resumoEntregaTexto(resumo)}`;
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
    return "Kit padrão desbloqueado. A coordenação libera o kit completo.";
  }

  const falta = resumo.kitCompleto.proximoPasso
    ? ` · Falta: ${resumo.kitCompleto.proximoPasso}`
    : "";
  return `Kit completo: ${resumo.kitCompleto.cumpridos} de ${resumo.kitCompleto.total} passos${falta}`;
}

/** Chamada principal do banner da campanha: sempre ação (CTA), nunca status. */
function chamadaCtaAdulto(
  resumo: ResumoCampanhaAdultoVM,
  m: MarcosAdultoResultado
): string {
  if (resumo.fase === "encerrada") {
    return "Veja suas conquistas na campanha";
  }
  if (
    resumo.revisaoPosTrava ||
    m.kitCompletoDesbloqueado ||
    (resumo.kitCompleto.completo &&
      (resumo.esperaKitCompleto.estado === "em_espera" ||
        resumo.esperaKitCompleto.estado === "em_revisao"))
  ) {
    return "Acompanhe o seu kit completo";
  }
  if (!m.kitPadraoDesbloqueado) {
    return "Complete os passos e garanta seu kit";
  }
  if (resumo.trilha === "mentor_sem_dupla") {
    return "Confira seu kit padrão";
  }
  return "Falta pouco pro kit completo";
}

const SHELL_CARD =
  "squircle group/card relative flex h-full w-full overflow-hidden rounded-[var(--radius-banner)] bg-[radial-gradient(ellipse_at_84%_50%,hsl(78_36%_22%/0.95)_0%,#17231e_48%,#111918_82%)] p-4 text-white shadow-[var(--shadow-border)] transition-[box-shadow,background-color] duration-150 hover:shadow-[var(--shadow-border-hover)] sm:px-7 sm:py-5";
const LINK_COVER =
  "absolute inset-0 z-10 rounded-[var(--radius-banner)] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#f5d95a]";

/** Banner da campanha na home do mentor/especialista (T028).
 *  Segue a gramática unificada de banners da home: contexto no topo, chamada
 *  orientada a ação (CTA), apoio curto, pílula CTA à esquerda e vitrine dos
 *  kits à direita; abre /campanha. */
export function CardCampanhaAdulto({
  resumo,
  className,
}: {
  resumo: ResumoCampanhaAdultoVM;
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
        data-campanha-card="adulto"
        data-campanha-fase="inelegivel"
        className={cn(SHELL_CARD, "min-h-[172px] flex-col sm:min-h-[196px]", className)}
      >
        <Link href={resumo.hrefDetalhes} aria-label={ariaCard} className={LINK_COVER} />
        <div className="relative flex min-w-0 flex-1 flex-col sm:max-w-[66%]">
          <div className="flex flex-wrap items-center gap-2 text-xs text-white/80">
            <span aria-hidden className="size-2 shrink-0 rounded-full bg-[var(--brand-lime)]" />
            <span className="font-medium">{resumo.tituloCampanha}</span>
            <Badge
              variant="outline"
              className="border-white/25 bg-white/10 text-[11px] text-white/85"
            >
              Participação
            </Badge>
          </div>
          <h3 className="mt-2 text-lg font-semibold leading-snug tracking-[-0.02em] text-balance text-white sm:mt-2.5 sm:text-2xl sm:leading-[1.15]">
            Conheça a campanha {resumo.tituloCampanha}
          </h3>
          <p
            data-destaque-corpo=""
            className="mt-1.5 line-clamp-2 text-xs leading-snug text-white/80 sm:mt-2 sm:text-sm sm:leading-relaxed"
          >
            {resumo.motivoInelegivel ??
              "Você acompanha esta edição pela equipe, sem kit individual."}
          </p>
          <div className="mt-auto pt-3">
            <PillCampanha rotulo={rotuloCta} />
          </div>
        </div>
      </article>
    );
  }

  const m = montarMarcosAdulto(resumo);
  const chamada = chamadaCtaAdulto(resumo, m);

  return (
    <article
      data-campanha-card="adulto"
      data-campanha-fase={resumo.fase}
      className={cn(SHELL_CARD, "min-h-[172px] sm:min-h-[196px]", className)}
    >
      <Link href={resumo.hrefDetalhes} aria-label={ariaCard} className={LINK_COVER} />

      <div className="relative grid w-full min-w-0 grid-cols-1 gap-4 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,0.85fr)] sm:items-center sm:gap-6">
        <div className="flex min-w-0 flex-col">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-white/80">
            <span aria-hidden className="size-2 shrink-0 rounded-full bg-[var(--brand-lime)]" />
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
            {linhaEstadoAdulto(resumo, m)}
          </p>

          <div className="mt-auto pt-3">
            <PillCampanha rotulo={rotuloCta} />
          </div>
        </div>

        <div className="hidden sm:block sm:border-l sm:border-white/10 sm:pl-6">
          <TrilhaMarcosMiniCampanha
            marcos={m.marcos}
            tom="lime"
            conectorFracao={m.conectorFracao}
            conectorTom={m.conectorTom}
          />
        </div>
      </div>
    </article>
  );
}
