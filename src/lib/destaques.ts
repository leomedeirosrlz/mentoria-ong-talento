import type { Comunicado } from "@/lib/types";

export const LIMITE_CARDS_DESTAQUE = 5;
export const LIMITE_AVISOS_DESTAQUE = 2;

export type SuperficieDestaques = "equipe" | "coordenacao" | "jovem";

export type DestaqueTom =
  | "neutro"
  | "destaque"
  | "ok"
  | "warn"
  | "danger"
  | "info";

export type DestaqueIcone =
  | "signature"
  | "calendar"
  | "share"
  | "hourglass"
  | "user";

export type DestaqueCardTipo =
  | "aviso_urgente"
  | "aviso_importante"
  | "termo"
  | "documentos"
  | "disponibilidade"
  | "pendencia_cadastro";

export type DestaqueCardItem = {
  id: string;
  kind: DestaqueCardTipo;
  tom: DestaqueTom;
  eyebrow: string;
  metaDireita?: string;
  metaDireitaCurta?: string;
  titulo: string;
  corpo: string;
  icone: DestaqueIcone | null;
  acaoPrincipal?: { rotulo: string; href: string };
  acaoSecundaria?: { rotulo: string; href: string };
  permiteFaixaUnica: boolean;
  origemAvisoId?: string;
  origemDocumentoIds?: string[];
};

export type DestaqueSlotCampanha = {
  id: "campanha-slot";
  kind: "campanha_slot";
  tituloAcessivel: string;
};

export type DestaqueItem = DestaqueCardItem | DestaqueSlotCampanha;

export type DocumentoPendenteInput = {
  id: string;
  slug: string | null;
  titulo: string | null;
  token: string | null;
  expirado?: boolean;
};

export type AvisoDestaqueInput = Pick<
  Comunicado,
  "id" | "titulo" | "corpo" | "prioridade" | "created_at"
>;

export type CampanhaDestaqueInput = {
  ativa: boolean;
  absorveTermo?: boolean;
  absorveDisponibilidade?: boolean;
  absorveDocumentos?: boolean;
  tituloAcessivel?: string;
};

/** Itens estruturais das homes que nunca entram na curadoria do carrossel. */
export const ITENS_ESTRUTURAIS_FORA_DESTAQUES = [
  "duplas",
  "sua_semana",
  "chamados",
  "demandas_especialista",
  "proximo_encontro",
  "pedir_ajuda",
  "setup_checklist",
  "saude_programa",
  "precisa_de_voce",
] as const;

export type MontarDestaquesInput = {
  superficie: SuperficieDestaques;
  termoPendente?: boolean;
  termoHref?: string;
  disponibilidadePendente?: boolean;
  disponibilidadeHref?: string;
  perfilIncompleto?: boolean;
  perfilHref?: string;
  documentosPendentes?: DocumentoPendenteInput[];
  avisos?: AvisoDestaqueInput[];
  campanha?: CampanhaDestaqueInput | null;
  maxCards?: number;
};

export type ResultadoDestaques = {
  itens: DestaqueItem[];
  omitirAvisoIds: string[];
  omitirDocumentIds: string[];
  omitirPendenciaIds: string[];
  termoAbsorvido: boolean;
  disponibilidadeAbsorvida: boolean;
  temCampanha: boolean;
};

/** Formata data ISO para dd/MM curto no fuso do programa sem depender de ano. */
export function formatarDataCurtaAviso(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    timeZone: "America/Sao_Paulo",
  }).format(d);
}

/** Separa explicitamente requisitos binários do kit e pontuação da trilha,
 *  sem acoplar a denominador fixo (ex.: 70/60 ou adulto). */
export function formatarResumoCampanha({
  requisitosConcluidos,
  requisitosTotal,
  pontosAtuais,
  metaPontos,
}: {
  requisitosConcluidos: number;
  requisitosTotal: number;
  pontosAtuais: number;
  metaPontos: number;
}): { requisitosLabel: string; pontosLabel: string } {
  return {
    requisitosLabel: `Requisitos do kit: ${requisitosConcluidos} de ${requisitosTotal}`,
    pontosLabel: `Pontos na trilha: ${pontosAtuais} de ${metaPontos} pts`,
  };
}

function adaptarAviso(
  aviso: AvisoDestaqueInput,
  basePath: string
): DestaqueCardItem | null {
  if (aviso.prioridade !== "urgente" && aviso.prioridade !== "importante") {
    return null;
  }
  const urgente = aviso.prioridade === "urgente";
  return {
    id: `aviso-${aviso.id}`,
    kind: urgente ? "aviso_urgente" : "aviso_importante",
    tom: urgente ? "danger" : "warn",
    eyebrow: urgente ? "Urgente" : "Importante",
    metaDireita: formatarDataCurtaAviso(aviso.created_at),
    titulo: aviso.titulo.trim(),
    corpo: aviso.corpo.trim(),
    icone: null,
    acaoPrincipal: {
      rotulo: "Ler aviso completo",
      href: `${basePath}#aviso-${aviso.id}`,
    },
    permiteFaixaUnica: true,
    origemAvisoId: aviso.id,
  };
}

function consolidarDocumentos(
  docs: DocumentoPendenteInput[],
  basePath: string
): DestaqueCardItem | null {
  if (docs.length === 0) return null;

  const validos = docs.filter((d) => !d.expirado);
  const principal =
    validos.find((d) => d.slug === "termo-mentorando") ??
    validos.find((d) => d.slug !== "autorizacao-responsavel") ??
    validos[0] ??
    docs[0];

  const apenasExpirados = validos.length === 0;
  const apenasResp =
    !apenasExpirados && principal.slug === "autorizacao-responsavel";
  const extras = docs.length - 1;
  const metaDireita =
    extras > 0
      ? `+${extras} ${extras === 1 ? "pendente" : "pendentes"}`
      : undefined;

  if (apenasExpirados) {
    return {
      id: "documentos-expirados",
      kind: "documentos",
      tom: "neutro",
      eyebrow: "Documentos",
      metaDireita,
      titulo: "Link de documento expirado",
      corpo: "Peça um novo link de assinatura para a coordenação.",
      icone: "hourglass",
      acaoSecundaria: {
        rotulo: "Ver documentos",
        href: `${basePath}#docs-titulo`,
      },
      permiteFaixaUnica: true,
      origemDocumentoIds: docs.map((d) => d.id),
    };
  }

  if (apenasResp) {
    return {
      id: "documentos-responsavel",
      kind: "documentos",
      tom: "info",
      eyebrow: "Para seu responsável",
      metaDireita,
      titulo: "Autorização do responsável pendente",
      corpo:
        "Esse documento depende da assinatura do seu responsável. Você pode encaminhar o link.",
      icone: "share",
      acaoPrincipal: {
        rotulo: "Encaminhar link",
        href: principal.token
          ? `/assinar/${principal.token}`
          : `${basePath}#docs-titulo`,
      },
      acaoSecundaria:
        extras > 0
          ? { rotulo: "Ver todos", href: `${basePath}#docs-titulo` }
          : undefined,
      permiteFaixaUnica: true,
      origemDocumentoIds: docs.map((d) => d.id),
    };
  }

  return {
    id: "documentos-pendentes",
    kind: "documentos",
    tom: "warn",
    eyebrow: "Documentos",
    metaDireita,
    titulo:
      principal.slug === "termo-mentorando" || !principal.titulo?.trim()
        ? "Assine o termo de participação"
        : principal.titulo.trim(),
    corpo:
      extras > 0
        ? "Conclua seu documento pendente e acompanhe o restante da lista."
        : "Conclua a assinatura deste documento na plataforma.",
    icone: "signature",
    acaoPrincipal: {
      rotulo: "Assinar termo",
      href: principal.token
        ? `/assinar/${principal.token}`
        : `${basePath}#docs-titulo`,
    },
    acaoSecundaria:
      extras > 0
        ? { rotulo: "Ver todos", href: `${basePath}#docs-titulo` }
        : undefined,
    permiteFaixaUnica: extras === 0,
    origemDocumentoIds: docs.map((d) => d.id),
  };
}

/** Curadoria determinística dos destaques de home. Ordem fixa:
 *  1. Avisos urgentes (até teto global de 2 avisos);
 *  2. Slot da campanha (exceto coordenação/supervisão pura);
 *  3. Pendências operacionais autônomas não absorvidas (termo, documentos,
 *     disponibilidade, perfil);
 *  4. Avisos importantes (completando o teto de 2 avisos).
 *  Plantão só entra se publicado como aviso editorial, sem tipo dedicado. */
export function montarDestaques(
  input: MontarDestaquesInput
): ResultadoDestaques {
  const maxCards = Math.max(
    0,
    Math.min(LIMITE_CARDS_DESTAQUE, input.maxCards ?? LIMITE_CARDS_DESTAQUE)
  );
  if (maxCards === 0) {
    return {
      itens: [],
      omitirAvisoIds: [],
      omitirDocumentIds: [],
      omitirPendenciaIds: [],
      termoAbsorvido: false,
      disponibilidadeAbsorvida: false,
      temCampanha: false,
    };
  }

  const basePath = input.superficie === "jovem" ? "/jovem" : "/";
  const baseAnchor = basePath === "/" ? "/" : basePath;
  const avisos = (input.avisos ?? []).filter(
    (a) => a.prioridade === "urgente" || a.prioridade === "importante"
  );
  const urgentes = avisos.filter((a) => a.prioridade === "urgente");
  const importantes = avisos.filter((a) => a.prioridade === "importante");

  const campanhaAtiva =
    Boolean(input.campanha?.ativa) && input.superficie !== "coordenacao";
  const termoAbsorvido = Boolean(
    input.termoPendente && campanhaAtiva && input.campanha?.absorveTermo
  );
  const disponibilidadeAbsorvida = Boolean(
    input.disponibilidadePendente &&
      campanhaAtiva &&
      input.campanha?.absorveDisponibilidade
  );
  const docsAbsorvidos = Boolean(
    campanhaAtiva && input.campanha?.absorveDocumentos
  );

  const candidatos: DestaqueItem[] = [];
  let avisosUsados = 0;

  // 1. Urgentes primeiro (respeitando o teto máximo de 2 avisos no carrossel)
  for (const a of urgentes) {
    if (avisosUsados >= LIMITE_AVISOS_DESTAQUE) break;
    const card = adaptarAviso(a, baseAnchor === "/" ? "" : baseAnchor);
    if (card) {
      candidatos.push(card);
      avisosUsados++;
    }
  }

  // 2. Slot da campanha (nunca entra em coordenação/supervisão pura)
  if (campanhaAtiva) {
    candidatos.push({
      id: "campanha-slot",
      kind: "campanha_slot",
      tituloAcessivel:
        input.campanha?.tituloAcessivel ?? "Campanha Deixa em dia",
    });
  }

  // 3. Pendências autônomas não absorvidas
  if (input.termoPendente && !termoAbsorvido) {
    candidatos.push({
      id: "termo-adesao",
      kind: "termo",
      tom: "warn",
      eyebrow: "Cadastro",
      titulo: "Assine o termo de adesão",
      corpo: "Pendente para completar o cadastro na plataforma.",
      icone: "signature",
      acaoPrincipal: {
        rotulo: "Assinar termo",
        href: input.termoHref ?? "/assinar",
      },
      permiteFaixaUnica: true,
    });
  }

  if (!docsAbsorvidos && (input.documentosPendentes?.length ?? 0) > 0) {
    const docCard = consolidarDocumentos(
      input.documentosPendentes ?? [],
      baseAnchor === "/" ? "" : baseAnchor
    );
    if (docCard) candidatos.push(docCard);
  }

  if (input.disponibilidadePendente && !disponibilidadeAbsorvida) {
    candidatos.push({
      id: "disponibilidade-horarios",
      kind: "disponibilidade",
      tom: "warn",
      eyebrow: "Agenda",
      titulo: "Conte quando você pode",
      corpo:
        "Seus dias e horários livres ajudam a encontrar horário em comum.",
      icone: "calendar",
      acaoPrincipal: {
        rotulo: "Informar horários",
        href:
          input.disponibilidadeHref ??
          (input.superficie === "jovem" ? "/jovem/perfil" : "/perfil"),
      },
      permiteFaixaUnica: true,
    });
  }

  if (input.perfilIncompleto) {
    candidatos.push({
      id: "perfil-incompleto",
      kind: "pendencia_cadastro",
      tom: "neutro",
      eyebrow: "Seu perfil",
      titulo: "Complete seu perfil",
      corpo: "Atualize seus dados para manter a dupla alinhada.",
      icone: "user",
      acaoPrincipal: {
        rotulo: "Completar perfil",
        href:
          input.perfilHref ??
          (input.superficie === "jovem" ? "/jovem/perfil" : "/perfil"),
      },
      permiteFaixaUnica: true,
    });
  }

  // 4. Avisos importantes completam o teto de 2 avisos
  for (const a of importantes) {
    if (avisosUsados >= LIMITE_AVISOS_DESTAQUE) break;
    const card = adaptarAviso(a, baseAnchor === "/" ? "" : baseAnchor);
    if (card) {
      candidatos.push(card);
      avisosUsados++;
    }
  }

  const itens = candidatos.slice(0, maxCards);
  const omitirAvisoIds: string[] = [];
  const omitirDocumentIds: string[] = [];
  const omitirPendenciaIds: string[] = [];

  for (const item of itens) {
    if (item.kind === "campanha_slot") continue;
    if (item.origemAvisoId) {
      omitirAvisoIds.push(item.origemAvisoId);
      omitirPendenciaIds.push(`aviso:${item.origemAvisoId}`);
    }
    if (item.origemDocumentoIds) {
      for (const id of item.origemDocumentoIds) {
        omitirDocumentIds.push(id);
        omitirPendenciaIds.push(`doc:${id}`);
      }
    }
  }

  return {
    itens,
    omitirAvisoIds,
    omitirDocumentIds,
    omitirPendenciaIds,
    termoAbsorvido,
    disponibilidadeAbsorvida,
    temCampanha: itens.some((i) => i.kind === "campanha_slot"),
  };
}
