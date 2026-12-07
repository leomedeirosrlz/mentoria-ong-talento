import {
  FUSO_CAMPANHA,
  HORA_MS,
  formatarDataCurta,
  type TrilhaCampanha,
} from "@/lib/campanha";
import type {
  NivelKitCampanha,
  SituacaoPassoS0,
  StatusEntregaKit,
  StatusRevisaoRegularizacao,
} from "./tipos";

export const ROTULO_TRILHA: Record<TrilhaCampanha, string> = {
  mentor_com_dupla: "Mentor com dupla",
  mentor_sem_dupla: "Mentor sem dupla",
  especialista: "Mentor especialista",
  hibrido_com_dupla: "Híbrido com dupla",
  jovem: "Jovem mentorado",
};

export const ROTULO_NIVEL_KIT: Record<NivelKitCampanha, string> = {
  nenhum: "Em andamento",
  padrao: "Kit padrão",
  completo: "Kit completo",
};

export const ROTULO_ENTREGA: Record<StatusEntregaKit, string> = {
  nao_aplicavel: "A desbloquear",
  aguardando_combinado: "Preparando envio",
  combinada: "Envio combinado",
  entregue: "Entregue",
  bloqueada_revisao: "Envio pausado",
};

/** Rótulos curtos dos três fatos operacionais de SC-004. */
export const ROTULO_CONTADORES_ENCONTROS = {
  realizadosComRegistro: "Realizados com registro",
  resolvidosPorPlano: "Por plano",
  regularizadosPorResumo: "Regularizados",
} as const;

export const ROTULO_SITUACAO_PASSO: Record<SituacaoPassoS0, string> = {
  sem_registro: "Realizado sem registro",
  agendado_vencido: "Agendado vencido",
  nao_aconteceu: "Não aconteceu",
  agendado: "Agendado",
  sem_agendamento: "Sem agendamento",
};

export const ROTULO_STATUS_REVISAO: Record<StatusRevisaoRegularizacao, string> = {
  em_janela_sem_contestacao: "Em janela de 72h",
  contestacao_pendente: "Contestação pendente",
  contestacao_rejeitada: "Contestação rejeitada",
  anulada_procedente: "Anulada (procedente)",
  anulada_sem_contestacao: "Anulada pela coordenação",
  janela_encerrada: "Janela de 72h encerrada",
};

export const ITENS_FISICOS_KIT: Record<
  Exclude<NivelKitCampanha, "nenhum">,
  readonly { id: string; nome: string; material: string }[]
> = {
  padrao: [
    { id: "caderneta", nome: "Caderneta capa dura", material: "Papel kraft com logo Realiza.vc" },
    { id: "canetas", nome: "Estojo com 2 canetas", material: "Envelope kraft com clipe verde" },
  ],
  completo: [
    { id: "caderneta", nome: "Caderneta capa dura", material: "Papel kraft com logo Realiza.vc" },
    { id: "canetas", nome: "Estojo com 2 canetas", material: "Envelope kraft com clipe verde" },
    { id: "copo", nome: "Copo com tampa e alça", material: "Fibra de bambu bege" },
  ],
};

export const NOTA_ESTOQUE_PADRAO =
  "Brindes sujeitos ao estoque desta edição. O envio usa o endereço do seu perfil.";

export const AVISO_PRIVACIDADE_REGULARIZACAO =
  "Escreva um resumo objetivo da conversa. Não inclua dados sensíveis, endereços, documentos pessoais ou relatos confidenciais de terceiros.";

export function calcularFracao(atual: number, total: number): number {
  if (total <= 0) return 0;
  return Math.max(0, Math.min(1, atual / total));
}

export function formatarDataCivilCurta(isoOuYmd: string | null | undefined): string {
  if (!isoOuYmd) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(isoOuYmd)) {
    const [, mes, dia] = isoOuYmd.split("-");
    return `${dia}/${mes}`;
  }
  const d = new Date(isoOuYmd);
  if (Number.isNaN(d.getTime())) return isoOuYmd;
  return formatarDataCurta(d);
}

export function formatarDataHoraCurta(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: FUSO_CAMPANHA,
  }).format(d);
}

export function formatarIntervaloJanela(inicio: string, fim: string): string {
  return `${formatarDataCivilCurta(inicio)} a ${formatarDataCivilCurta(fim)}`;
}

/** Contagem regressiva determinística até âncora + 72h (T039 / FR-034). */
export function formatarContagemRegressiva72h(
  prazoIso: string,
  agoraIso: string
): {
  expirada: boolean;
  urgente: boolean;
  msRestantes: number;
  rotulo: string;
} {
  const prazoMs = new Date(prazoIso).getTime();
  const agoraMs = new Date(agoraIso).getTime();
  if (Number.isNaN(prazoMs) || Number.isNaN(agoraMs)) {
    return { expirada: false, urgente: false, msRestantes: 0, rotulo: "Prazo indisponível" };
  }
  const diff = prazoMs - agoraMs;
  if (diff <= 0) {
    return {
      expirada: true,
      urgente: false,
      msRestantes: 0,
      rotulo: `Encerrada em ${formatarDataHoraCurta(prazoIso)}`,
    };
  }
  const totalMin = Math.ceil(diff / 60_000);
  const horas = Math.floor(totalMin / 60);
  const mins = totalMin % 60;
  const urgente = diff <= 12 * HORA_MS;

  if (horas >= 24) {
    const dias = Math.floor(horas / 24);
    const horasRest = horas % 24;
    const texto = horasRest > 0 ? `Faltam ${dias}d ${horasRest}h` : `Faltam ${dias}d`;
    return { expirada: false, urgente, msRestantes: diff, rotulo: texto };
  }
  if (horas > 0) {
    const texto = mins > 0 ? `Faltam ${horas}h ${mins}min` : `Faltam ${horas}h`;
    return { expirada: false, urgente, msRestantes: diff, rotulo: texto };
  }
  return { expirada: false, urgente: true, msRestantes: diff, rotulo: `Faltam ${totalMin}min` };
}

export function formatarListaPassos(numeros: readonly number[]): string {
  if (numeros.length === 0) return "Nenhum passo";
  const ordenados = [...numeros].sort((a, b) => a - b);
  const itens = ordenados.map((n) => `${n}º`);
  if (itens.length === 1) return itens[0];
  if (itens.length === 2) return `${itens[0]} e ${itens[1]}`;
  return `${itens.slice(0, -1).join(", ")} e ${itens[itens.length - 1]}`;
}

export function pluralizar(n: number, singular: string, plural: string): string {
  return `${n} ${n === 1 ? singular : plural}`;
}
