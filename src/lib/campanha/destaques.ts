import type {
  CampanhaDestaqueInput,
  DocumentoPendenteInput,
} from "@/lib/destaques";
import type { EstadoKitCampanha } from "@/lib/campanha/kits";
import type {
  ResumoCampanhaAdultoVM,
  ResumoCampanhaJovemVM,
} from "@/components/campanha/shared/tipos";

/** Adaptador puro entre o resumo real da campanha e a curadoria editorial das
 *  homes. Ele não recalcula kit nem pontos: só declara quais pendências o
 *  card/rota da campanha já representam, evitando banner duplicado. */

function requisitoPendente(estado: EstadoKitCampanha, chave: string): boolean {
  return estado.requisitos.some((r) => r.chave === chave && !r.cumprido);
}

function campanhaIncentivaPassos(resumo: { fase: string }): boolean {
  return resumo.fase === "ativa";
}

function slotVisivel(resumo: { fase: string }): boolean {
  return resumo.fase === "ativa" || resumo.fase === "encerrada";
}

export function metaDestaquesCampanhaAdulto(
  resumo: ResumoCampanhaAdultoVM | null | undefined
): CampanhaDestaqueInput | null {
  if (!resumo || !slotVisivel(resumo)) return null;
  const incentiva = campanhaIncentivaPassos(resumo);
  return {
    ativa: true,
    absorveTermo:
      incentiva && requisitoPendente(resumo.kitPadrao, "base:termo"),
    absorveDisponibilidade: false,
    absorveDocumentos: false,
    tituloAcessivel: `Campanha ${resumo.tituloCampanha}`,
  };
}

const SLUGS_DOCUMENTOS_CAMPANHA_JOVEM = new Set([
  "termo-mentorando",
  "autorizacao-responsavel",
]);

/** IDs de documentos que a campanha realmente representa. Documentos
 *  expirados ou fora da trilha continuam no card operacional consolidado. */
export function documentosAbsorvidosCampanhaJovem(
  resumo: ResumoCampanhaJovemVM,
  documentos: readonly DocumentoPendenteInput[]
): string[] {
  if (!campanhaIncentivaPassos(resumo)) return [];
  const termoRepresentado = requisitoPendente(
    resumo.kitPadrao,
    "jovem:documento_proprio"
  );
  const responsavelRepresentado = resumo.autorizacaoResponsavelPendente === true;

  return documentos
    .filter((doc) => {
      if (doc.expirado || !SLUGS_DOCUMENTOS_CAMPANHA_JOVEM.has(doc.slug ?? "")) {
        return false;
      }
      if (doc.slug === "termo-mentorando") return termoRepresentado;
      if (doc.slug === "autorizacao-responsavel") return responsavelRepresentado;
      return false;
    })
    .map((doc) => doc.id);
}

export function metaDestaquesCampanhaJovem(
  resumo: ResumoCampanhaJovemVM | null | undefined,
  documentos: readonly DocumentoPendenteInput[] = []
): CampanhaDestaqueInput | null {
  if (!resumo || !slotVisivel(resumo)) return null;
  const incentiva = campanhaIncentivaPassos(resumo);
  return {
    ativa: true,
    absorveTermo: false,
    absorveDisponibilidade:
      incentiva && requisitoPendente(resumo.kitPadrao, "jovem:disponibilidade"),
    absorveDocumentos: false,
    documentosAbsorvidosIds: incentiva
      ? documentosAbsorvidosCampanhaJovem(resumo, documentos)
      : [],
    tituloAcessivel: `Campanha ${resumo.tituloCampanha}`,
  };
}
