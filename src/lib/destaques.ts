import type {
  LacunaCadastroItem,
  ResumoCadastroDinamico,
} from "@/lib/cadastro-lacunas";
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

export type DestaqueAcaoId = "abrir_modal_cadastro";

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
  acaoPrincipal?: {
    rotulo: string;
    href: string;
    acaoId?: DestaqueAcaoId;
  };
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

export type DestaqueRetrospectiva = {
  id: "retrospectiva";
  kind: "retrospectiva";
  titulo: string;
  acaoPrincipal: { href: string; rotulo: string };
};

export const CONVITE_RETROSPECTIVA: DestaqueRetrospectiva = {
  id: "retrospectiva",
  kind: "retrospectiva",
  titulo: "Tenho uma coisa pra você",
  acaoPrincipal: { href: "/jovem/materiais?retrospectiva=stories", rotulo: "Abrir minha retrospectiva" },
};

export type DestaqueItem = DestaqueCardItem | DestaqueSlotCampanha | DestaqueRetrospectiva;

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
  /** Documentos específicos representados pelo fluxo da campanha. Permite
   *  absorção parcial sem esconder documentos operacionais não relacionados. */
  documentosAbsorvidosIds?: readonly string[];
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
  cadastroDinamico?: ResumoCadastroDinamico | null;
  documentosPendentes?: DocumentoPendenteInput[];
  avisos?: AvisoDestaqueInput[];
  campanha?: CampanhaDestaqueInput | null;
  retrospectivaLiberada?: boolean;
  /** Mentor (equipe): existe edição publicada do leitor — a mesma fonte
   *  do gate de /minha-retrospectiva. Separada da liberada da jovem. */
  retrospectivaPublicada?: boolean;
  retrospectivaDemo?: boolean;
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
    requisitosLabel: `Passos do kit: ${requisitosConcluidos} de ${requisitosTotal}`,
    pontosLabel: `Jornada: ${pontosAtuais} de ${metaPontos} pts`,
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
      titulo: "Esse link venceu",
      corpo: "Peça um novo pra coordenação.",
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
      titulo: "Assinatura do responsável",
      corpo: "Envie este link para seu responsável assinar.",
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
        ? "Leva poucos minutos e deixa tudo certo."
        : "Leva poucos minutos e você assina por aqui mesmo.",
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

function hrefComAncoraEndereco(baseHref: string): string {
  return baseHref.includes("#") ? baseHref : `${baseHref}#endereco`;
}

/** Lista no máximo 3 rótulos de lacunas (prioritárias na frente), mantendo o
 *  banner curto e sem qualquer valor pessoal do usuário. */
function formatarListaLacunas(lacunas: LacunaCadastroItem[]): string {
  const ordenadas = [
    ...lacunas.filter((l) => l.prioritaria),
    ...lacunas.filter((l) => !l.prioritaria),
  ];
  const rotulos = ordenadas.map((l) => l.rotulo.trim()).filter(Boolean);
  const visiveis = rotulos.slice(0, 3);
  const extras = rotulos.length - visiveis.length;

  if (visiveis.length === 0) {
    return "Revise seus dados para deixar seu cadastro em dia.";
  }
  if (extras > 0) {
    return `Faltam: ${visiveis.join(", ")} e mais ${extras}.`;
  }
  if (visiveis.length === 1) {
    return `Falta: ${visiveis[0]}.`;
  }
  const ultimo = visiveis[visiveis.length - 1];
  return `Faltam: ${visiveis.slice(0, -1).join(", ")} e ${ultimo}.`;
}

function montarCardCadastroDinamico(
  resumo: ResumoCadastroDinamico,
  input: MontarDestaquesInput,
  campanhaAbsorveDisp: boolean
): DestaqueCardItem | null {
  // Respeita a absorção de disponibilidade da campanha sem acoplar ao domínio da 031.
  const lacunasEfetivas = campanhaAbsorveDisp
    ? resumo.lacunas.filter((l) => l.id !== "disponibilidade")
    : resumo.lacunas;

  const perfilHref =
    input.perfilHref ??
    (input.superficie === "jovem" ? "/jovem/perfil" : "/perfil");
  const hrefEndereco = hrefComAncoraEndereco(perfilHref);
  const dispHref = input.disponibilidadeHref ?? perfilHref;

  if (lacunasEfetivas.length === 0) {
    if (!resumo.precisaConfirmar) return null;
    return {
      id: "cadastro-dinamico",
      kind: "pendencia_cadastro",
      tom: "info",
      eyebrow: "Seu cadastro",
      metaDireita: "Conferir",
      titulo: "Confirme seus dados",
      corpo: "Dê uma olhada rápida pra ver se está tudo certo.",
      icone: "user",
      acaoPrincipal: {
        rotulo: "Conferir dados",
        href: resumo.gruposParaConferir.includes("endereco")
          ? hrefEndereco
          : perfilHref,
        acaoId: "abrir_modal_cadastro",
      },
      permiteFaixaUnica: true,
    };
  }

  if (lacunasEfetivas.length === 1) {
    const unica = lacunasEfetivas[0];

    if (unica.id === "disponibilidade" && !resumo.precisaConfirmar) {
      return {
        id: "cadastro-dinamico",
        kind: "pendencia_cadastro",
        tom: "warn",
        eyebrow: "Agenda",
        titulo: "Marque seus horários livres",
        corpo: "Ajuda a combinar os encontros mais fácil.",
        icone: "calendar",
        acaoPrincipal: {
          rotulo: "Marcar horários",
          href: dispHref,
          acaoId: "abrir_modal_cadastro",
        },
        permiteFaixaUnica: true,
      };
    }

    if (unica.id === "endereco") {
      return {
        id: "cadastro-dinamico",
        kind: "pendencia_cadastro",
        tom: "warn",
        eyebrow: "Seu cadastro",
        titulo: "Complete seu endereço",
        corpo: "Informe seu endereço para receber os materiais da campanha.",
        icone: "user",
        acaoPrincipal: {
          rotulo: "Preencher agora",
          href: hrefEndereco,
          acaoId: "abrir_modal_cadastro",
        },
        permiteFaixaUnica: true,
      };
    }

    if (unica.id === "whatsapp") {
      return {
        id: "cadastro-dinamico",
        kind: "pendencia_cadastro",
        tom: "warn",
        eyebrow: "Seu cadastro",
        titulo: "Adicione seu WhatsApp",
        corpo: "Informe seu número para receber avisos do programa.",
        icone: "user",
        acaoPrincipal: {
          rotulo: "Adicionar WhatsApp",
          href: perfilHref,
          acaoId: "abrir_modal_cadastro",
        },
        permiteFaixaUnica: true,
      };
    }

    if (unica.id === "disponibilidade") {
      return {
        id: "cadastro-dinamico",
        kind: "pendencia_cadastro",
        tom: "warn",
        eyebrow: "Seu cadastro",
        titulo: "Marque seus horários livres",
        corpo: "Ajuda a combinar os encontros mais fácil.",
        icone: "calendar",
        acaoPrincipal: {
          rotulo: "Marcar horários",
          href: dispHref,
          acaoId: "abrir_modal_cadastro",
        },
        permiteFaixaUnica: true,
      };
    }

    if (unica.id === "foto") {
      return {
        id: "cadastro-dinamico",
        kind: "pendencia_cadastro",
        tom: "neutro",
        eyebrow: "Seu perfil",
        titulo: "Adicione uma foto",
        corpo:
          resumo.modo === "jovem"
            ? "Ajuda seu mentor a reconhecer você."
            : "Ajuda sua dupla a reconhecer você.",
        icone: "user",
        acaoPrincipal: {
          rotulo: "Adicionar foto",
          href: perfilHref,
          acaoId: "abrir_modal_cadastro",
        },
        permiteFaixaUnica: true,
      };
    }

    if (unica.id === "bio") {
      return {
        id: "cadastro-dinamico",
        kind: "pendencia_cadastro",
        tom: "neutro",
        eyebrow: "Seu perfil",
        titulo: "Escreva sobre você",
        corpo: "Adicione uma apresentação curta no seu perfil.",
        icone: "user",
        acaoPrincipal: {
          rotulo: "Escrever agora",
          href: perfilHref,
          acaoId: "abrir_modal_cadastro",
        },
        permiteFaixaUnica: true,
      };
    }

    return {
      id: "cadastro-dinamico",
      kind: "pendencia_cadastro",
      tom: "neutro",
      eyebrow: "Seu cadastro",
      titulo:
        resumo.modo === "jovem" ? "Complete sua ficha" : "Complete seus dados",
      corpo: "Faltam alguns dados no seu perfil.",
      icone: "user",
      acaoPrincipal: {
        rotulo: "Preencher agora",
        href: perfilHref,
        acaoId: "abrir_modal_cadastro",
      },
      permiteFaixaUnica: true,
    };
  }

  const temPrioritaria = lacunasEfetivas.some((l) => l.prioritaria);
  const temEndereco = lacunasEfetivas.some((l) => l.id === "endereco");

  return {
    id: "cadastro-dinamico",
    kind: "pendencia_cadastro",
    tom: temPrioritaria ? "warn" : "neutro",
    eyebrow: "Seu cadastro",
    metaDireita: `${lacunasEfetivas.length} pendentes`,
    titulo: "Complete seu cadastro",
    corpo: formatarListaLacunas(lacunasEfetivas),
    icone: "user",
    acaoPrincipal: {
      rotulo: "Completar agora",
      href: temEndereco ? hrefEndereco : perfilHref,
      acaoId: "abrir_modal_cadastro",
    },
    permiteFaixaUnica: true,
  };
}

/** Curadoria determinística dos destaques de home. Ordem fixa:
 *  1. Avisos urgentes (até teto global de 2 avisos);
 *  2. Retrospectiva liberada da jovem, depois o slot da campanha;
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
  const campanhaAbsorveDisp = Boolean(
    campanhaAtiva && input.campanha?.absorveDisponibilidade
  );
  const resumoCadastro = input.cadastroDinamico ?? null;
  const cardCadastroDinamico = resumoCadastro
    ? montarCardCadastroDinamico(resumoCadastro, input, campanhaAbsorveDisp)
    : null;
  const disponibilidadeEmCadastro = Boolean(
    resumoCadastro?.lacunas.some((l) => l.id === "disponibilidade")
  );
  const disponibilidadePendenteEfetiva = Boolean(
    input.disponibilidadePendente || disponibilidadeEmCadastro
  );
  // Quando o card dinâmico está presente, absorve a disponibilidade para
  // evitar dois cards sobre cadastro e horários lado a lado no carrossel.
  const disponibilidadeAbsorvida = Boolean(
    disponibilidadePendenteEfetiva &&
      (campanhaAbsorveDisp || cardCadastroDinamico !== null)
  );
  const documentosEntrada = input.documentosPendentes ?? [];
  const documentosAbsorvidosIds = new Set<string>();
  if (campanhaAtiva) {
    if (input.campanha?.absorveDocumentos) {
      for (const doc of documentosEntrada) documentosAbsorvidosIds.add(doc.id);
    }
    for (const id of input.campanha?.documentosAbsorvidosIds ?? []) {
      documentosAbsorvidosIds.add(id);
    }
  }
  const documentosVisiveis = documentosEntrada.filter(
    (doc) => !documentosAbsorvidosIds.has(doc.id)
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

  if (input.retrospectivaDemo && input.superficie !== "coordenacao") {
    candidatos.push({
      ...CONVITE_RETROSPECTIVA,
      acaoPrincipal: { ...CONVITE_RETROSPECTIVA.acaoPrincipal, href: "/demo/minha-retrospectiva" },
    });
  } else if (input.superficie === "jovem" && input.retrospectivaLiberada) {
    candidatos.push(CONVITE_RETROSPECTIVA);
  } else if (input.superficie === "equipe" && input.retrospectivaPublicada) {
    // Mentor: o destino é a retrospectiva agregada dele, não o convite
    // da jovem (href de materiais é inútil fora da home da jovem).
    candidatos.push({
      ...CONVITE_RETROSPECTIVA,
      acaoPrincipal: { ...CONVITE_RETROSPECTIVA.acaoPrincipal, href: "/minha-retrospectiva" },
    });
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
      corpo: "Falta sua assinatura para concluir o cadastro.",
      icone: "signature",
      acaoPrincipal: {
        rotulo: "Assinar termo",
        href: input.termoHref ?? "/assinar",
      },
      permiteFaixaUnica: true,
    });
  }

  if (documentosVisiveis.length > 0) {
    const docCard = consolidarDocumentos(
      documentosVisiveis,
      baseAnchor === "/" ? "" : baseAnchor
    );
    if (docCard) candidatos.push(docCard);
  }

  if (
    input.disponibilidadePendente &&
    !disponibilidadeAbsorvida &&
    !resumoCadastro?.gruposParaConferir.includes("disponibilidade")
  ) {
    candidatos.push({
      id: "disponibilidade-horarios",
      kind: "disponibilidade",
      tom: "warn",
      eyebrow: "Agenda",
      titulo: "Marque seus horários livres",
      corpo: "Ajuda a combinar os encontros mais fácil.",
      icone: "calendar",
      acaoPrincipal: {
        rotulo: "Marcar horários",
        href:
          input.disponibilidadeHref ??
          (input.superficie === "jovem" ? "/jovem/perfil" : "/perfil"),
      },
      permiteFaixaUnica: true,
    });
  }

  if (resumoCadastro) {
    if (cardCadastroDinamico) {
      candidatos.push(cardCadastroDinamico);
    }
  } else if (input.perfilIncompleto) {
    candidatos.push({
      id: "perfil-incompleto",
      kind: "pendencia_cadastro",
      tom: "neutro",
      eyebrow: "Seu perfil",
      titulo: "Complete seu perfil",
      corpo: "Preencha seus dados para concluir o cadastro.",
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
    if (item.kind === "campanha_slot" || item.kind === "retrospectiva") continue;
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

  for (const id of documentosAbsorvidosIds) {
    if (!omitirDocumentIds.includes(id)) omitirDocumentIds.push(id);
    const pendenciaId = `doc:${id}`;
    if (!omitirPendenciaIds.includes(pendenciaId)) {
      omitirPendenciaIds.push(pendenciaId);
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
