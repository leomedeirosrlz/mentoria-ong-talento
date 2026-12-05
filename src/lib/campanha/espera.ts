import type { ContestacaoCampanha, EstadoEsperaCampanhaInput, JanelaCampanha } from "./types";
import { adicionarHoras, dataSp, formatarDataCurta } from "./tempo";
import { COPY_KIT_EM_REVISAO, copyKitEmEspera } from "./textos";

export const HORAS_ESPERA_KIT = 72;

export type EstadoEsperaKit =
  | "travado"
  | "estado_invalido"
  | "pendente_requisitos"
  | "em_revisao"
  | "em_espera"
  | "pronto_para_travar"
  | "sem_espera";

export type AvaliacaoEsperaKit = {
  estado: EstadoEsperaKit;
  copy: string | null;
  prazoContestacao: Date | null;
  contestacaoPendente: boolean;
  requisitosAplicaveis: boolean;
};

function contestacaoPendente(contestacao?: ContestacaoCampanha | null): boolean {
  return contestacao?.criadaEm != null && contestacao.desfecho == null;
}

function ancoraEfetiva(input: EstadoEsperaCampanhaInput): Date | null {
  return input.temRegularizacaoViva ? input.pendenteDesde ?? null : null;
}

function regularizacaoSemAncora(input: EstadoEsperaCampanhaInput): boolean {
  return input.temRegularizacaoViva && !input.pendenteDesde;
}

function requisitosParaConsolidacao(input: EstadoEsperaCampanhaInput): boolean {
  const depoisDoFim = dataSp(input.agora) > input.janela.fim;
  if (!depoisDoFim) return input.requisitosCumpridos;
  return input.requisitosCumpridosNoFim === true;
}

/** Estado visível da espera. Antes dos requisitos não há copy de espera nem
 *  de revisão; contestação pendente nunca expõe motivo. */
export function avaliarEsperaKit(input: EstadoEsperaCampanhaInput): AvaliacaoEsperaKit {
  const requisitosAplicaveis = requisitosParaConsolidacao(input);
  const pendente = contestacaoPendente(input.contestacao);
  const ancora = ancoraEfetiva(input);
  const prazo = ancora ? adicionarHoras(ancora, HORAS_ESPERA_KIT) : null;

  if (input.kitCompletoEm) {
    return {
      estado: "travado",
      copy: null,
      prazoContestacao: prazo,
      contestacaoPendente: pendente,
      requisitosAplicaveis,
    };
  }
  if (regularizacaoSemAncora(input)) {
    return {
      estado: "estado_invalido",
      copy: null,
      prazoContestacao: null,
      contestacaoPendente: pendente,
      requisitosAplicaveis,
    };
  }
  if (!requisitosAplicaveis) {
    return {
      estado: "pendente_requisitos",
      copy: null,
      prazoContestacao: prazo,
      contestacaoPendente: pendente,
      requisitosAplicaveis,
    };
  }
  if (pendente) {
    return {
      estado: "em_revisao",
      copy: COPY_KIT_EM_REVISAO,
      prazoContestacao: prazo,
      contestacaoPendente: true,
      requisitosAplicaveis,
    };
  }
  if (ancora && prazo && input.agora.getTime() < prazo.getTime()) {
    return {
      estado: "em_espera",
      copy: copyKitEmEspera(formatarDataCurta(prazo)),
      prazoContestacao: prazo,
      contestacaoPendente: false,
      requisitosAplicaveis,
    };
  }
  return {
    estado: ancora ? "pronto_para_travar" : "sem_espera",
    copy: null,
    prazoContestacao: prazo,
    contestacaoPendente: false,
    requisitosAplicaveis,
  };
}

/** Contestação é única, nunca reabre e só vale antes de âncora + 72h; ela
 *  não depende dos demais requisitos do kit. */
export function podeAbrirContestacao(input: {
  agora: Date;
  pendenteDesde?: Date | null;
  temRegularizacaoViva: boolean;
  kitCompletoEm?: Date | null;
  contestacao?: ContestacaoCampanha | null;
  /** Campos aceitos para permitir passar o estado completo da espera sem
   *  narrowing manual; a decisão não usa requisitos nem janela. */
  requisitosCumpridos?: boolean;
  requisitosCumpridosNoFim?: boolean;
  janela?: JanelaCampanha;
}): boolean {
  if (!input.temRegularizacaoViva || !input.pendenteDesde) return false;
  if (input.kitCompletoEm) return false;
  if (input.contestacao?.criadaEm) return false;
  const prazo = adicionarHoras(input.pendenteDesde, HORAS_ESPERA_KIT);
  return input.agora.getTime() < prazo.getTime();
}

/** Decisão pura da consolidação de trava. A rejeição não altera a âncora:
 *  se ela acontece depois do prazo, a próxima consolidação já pode travar. */
export function planejarTravaKit(input: EstadoEsperaCampanhaInput): {
  deveTravar: boolean;
  motivo:
    | "ja_travado"
    | "requisitos_pendentes"
    | "contestacao_pendente"
    | "estado_invalido"
    | "aguardando_72h"
    | "prazo_atingido"
    | "sem_espera";
  prazoContestacao: Date | null;
} {
  const ancora = ancoraEfetiva(input);
  const prazo = ancora ? adicionarHoras(ancora, HORAS_ESPERA_KIT) : null;
  if (input.kitCompletoEm) {
    return { deveTravar: false, motivo: "ja_travado", prazoContestacao: prazo };
  }
  if (regularizacaoSemAncora(input)) {
    return { deveTravar: false, motivo: "estado_invalido", prazoContestacao: null };
  }
  if (!requisitosParaConsolidacao(input)) {
    return { deveTravar: false, motivo: "requisitos_pendentes", prazoContestacao: prazo };
  }
  if (contestacaoPendente(input.contestacao)) {
    return { deveTravar: false, motivo: "contestacao_pendente", prazoContestacao: prazo };
  }
  if (!ancora || !prazo) {
    return { deveTravar: true, motivo: "sem_espera", prazoContestacao: null };
  }
  if (input.agora.getTime() < prazo.getTime()) {
    return { deveTravar: false, motivo: "aguardando_72h", prazoContestacao: prazo };
  }
  return { deveTravar: true, motivo: "prazo_atingido", prazoContestacao: prazo };
}
