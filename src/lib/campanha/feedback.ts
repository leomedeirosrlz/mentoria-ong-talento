import type { JanelaCampanha } from "./types";
import { dataSp } from "./tempo";

/** Identidade lógica do participante da campanha. Adultos costumam bater por
 *  `profileId`; jovens podem ser nominados por `mentoradoId` em link manual. */
export type IdentidadeParticipanteCampanha = {
  profileId: string;
  mentoradoId?: string | null;
};

/** Campo de resposta já traduzido pelo adaptador. O domínio não conhece o
 *  builder nem o JSON bruto do formulário; só aceita tipos fechados. */
export type CampoFeedbackFinalCampanha = {
  id: string;
  tipo: string;
  valor: unknown;
};

export type FonteFeedbackFinalCampanha =
  | "resposta_autenticada"
  | "link_manual_nominado"
  | "fallback_aprovado";

export type EvidenciaFeedbackFinalCampanha =
  | {
      tipo: "resposta_autenticada";
      /** Autor autenticado da resposta, já resolvido pelo adaptador. */
      autorProfileId: string | null;
      campos?: CampoFeedbackFinalCampanha[];
    }
  | {
      tipo: "link_manual_nominado";
      /** Autor/confirmacao autenticada quando existir; em jovem sem login o
       *  destino nominado do link continua sendo a identidade admissível. */
      autorProfileId?: string | null;
      destProfileId?: string | null;
      destMentoradoId?: string | null;
      multiuso?: boolean;
      intake?: boolean;
      campos?: CampoFeedbackFinalCampanha[];
    }
  | {
      tipo: "fallback_aprovado";
      /** `campanha_feedback_enviar` é autenticada; o adaptador precisa manter
       *  o autor explícito para o detector não aceitar fallback de terceiro. */
      autorProfileId: string | null;
      aprovado: boolean;
      campos: CampoFeedbackFinalCampanha[];
    };

export type MotivoFeedbackFinalCampanha =
  | "elegivel"
  | "sem_evidencia"
  | "duplicado"
  | "campanha_inativa"
  | "fora_da_janela"
  | "outro_participante"
  | "link_nao_nominado"
  | "fallback_nao_aprovado"
  | "texto_livre_ou_pii";

export type DecisaoEvidenciaFeedbackFinal = {
  indice: number;
  fonte: FonteFeedbackFinalCampanha;
  elegivel: boolean;
  motivo: Exclude<MotivoFeedbackFinalCampanha, "sem_evidencia">;
};

export type ResultadoFeedbackFinalCampanha = {
  elegivel: boolean;
  fonte: FonteFeedbackFinalCampanha | null;
  motivo: MotivoFeedbackFinalCampanha;
  evidencias: DecisaoEvidenciaFeedbackFinal[];
};

const TIPOS_FECHADOS = new Set([
  "booleano",
  "escala",
  "multipla_escolha",
  "unica_escolha",
  "numero",
  "data",
]);

const CHAVE_PII_OU_TEXTO =
  /(?:^|[_\-.])(nome|email|e-mail|telefone|whatsapp|cpf|rg|endereco|logradouro|cep|comentario|observacao|obs|texto|descricao|livre|pii)(?:$|[_\-.])/i;

function normalizarTipo(tipo: string): string {
  return tipo.trim().toLowerCase().replace(/[\s-]+/g, "_");
}

function campoProibido(campo: CampoFeedbackFinalCampanha): boolean {
  if (!TIPOS_FECHADOS.has(normalizarTipo(campo.tipo))) return true;
  return CHAVE_PII_OU_TEXTO.test(campo.id);
}

function camposProibidos(campos?: CampoFeedbackFinalCampanha[]): boolean {
  return (campos ?? []).some(campoProibido);
}

function mesmoParticipante(
  participante: IdentidadeParticipanteCampanha,
  ids: Array<string | null | undefined>
): boolean {
  return ids.some(
    (id) =>
      id != null &&
      (id === participante.profileId ||
        (participante.mentoradoId != null && id === participante.mentoradoId))
  );
}

function identidadeCompativel(
  participante: IdentidadeParticipanteCampanha,
  evidencia: EvidenciaFeedbackFinalCampanha
): boolean {
  if (evidencia.tipo === "resposta_autenticada" || evidencia.tipo === "fallback_aprovado") {
    return evidencia.autorProfileId === participante.profileId;
  }
  if (evidencia.autorProfileId != null) {
    return evidencia.autorProfileId === participante.profileId;
  }
  return mesmoParticipante(participante, [evidencia.destProfileId, evidencia.destMentoradoId]);
}

function motivoGlobal(input: {
  feedbackEnviado?: boolean;
  campanhaAtiva?: boolean;
  agora?: Date;
  janela?: JanelaCampanha;
}): "duplicado" | "campanha_inativa" | "fora_da_janela" | null {
  if (input.feedbackEnviado === true) return "duplicado";
  if (input.campanhaAtiva === false) return "campanha_inativa";
  if (input.agora && input.janela) {
    const dia = dataSp(input.agora);
    if (dia < input.janela.inicio || dia > input.janela.fim) return "fora_da_janela";
  }
  return null;
}

function avaliarEvidencia(
  participante: IdentidadeParticipanteCampanha,
  evidencia: EvidenciaFeedbackFinalCampanha,
  global: ReturnType<typeof motivoGlobal>
): Exclude<MotivoFeedbackFinalCampanha, "sem_evidencia"> {
  if (global) return global;
  if (camposProibidos(evidencia.campos)) return "texto_livre_ou_pii";
  if (
    evidencia.tipo === "link_manual_nominado" &&
    (evidencia.multiuso === true || evidencia.intake === true)
  ) {
    return "link_nao_nominado";
  }
  if (!identidadeCompativel(participante, evidencia)) return "outro_participante";
  if (evidencia.tipo === "fallback_aprovado" && !evidencia.aprovado) {
    return "fallback_nao_aprovado";
  }
  return "elegivel";
}

/** Detecta se já existe feedback final elegível para o participante. A
 *  função é totalmente pura: não sabe ler banco nem decidir RPC; o adapter
 *  fornece evidências já traduzidas e o domínio aplica identidade, janela,
 *  idempotência e a proibição de texto livre/PII. */
export function avaliarFeedbackFinal(input: {
  participante: IdentidadeParticipanteCampanha;
  evidencias: EvidenciaFeedbackFinalCampanha[];
  /** Fato derivado/ledger: quando true, nenhuma evidência pode creditar de novo. */
  feedbackEnviado?: boolean;
  /** Omitido significa "não aplicável/não informado" nesta camada pura. */
  campanhaAtiva?: boolean;
  agora?: Date;
  janela?: JanelaCampanha;
}): ResultadoFeedbackFinalCampanha {
  const global = motivoGlobal(input);
  const evidencias = input.evidencias.map((evidencia, indice) => {
    const motivo = avaliarEvidencia(input.participante, evidencia, global);
    return {
      indice,
      fonte: evidencia.tipo,
      elegivel: motivo === "elegivel",
      motivo,
    };
  });
  const escolhida = evidencias.find((evidencia) => evidencia.elegivel) ?? null;
  if (escolhida) {
    return {
      elegivel: true,
      fonte: escolhida.fonte,
      motivo: "elegivel",
      evidencias,
    };
  }
  return {
    elegivel: false,
    fonte: null,
    motivo: input.evidencias.length === 0 ? "sem_evidencia" : evidencias[0]?.motivo ?? "sem_evidencia",
    evidencias,
  };
}
