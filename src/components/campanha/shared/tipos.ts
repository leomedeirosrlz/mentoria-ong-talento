import type {
  AvaliacaoEsperaKit,
  CreditoExibicaoCampanha,
  EstadoKitCampanha,
  JanelaCampanha,
  ProgressoKitCompletoJovem,
  TrilhaAdultaCampanha,
  TrilhaCampanha,
} from "@/lib/campanha";

export type FaseCampanhaUI = "ativa" | "encerrada" | "desligada" | "inelegivel";

export type NivelKitCampanha = "nenhum" | "padrao" | "completo";

export type StatusEntregaKit =
  | "nao_aplicavel"
  | "aguardando_combinado"
  | "combinada"
  | "entregue"
  | "bloqueada_revisao";

export type EntregaKitVM = {
  status: StatusEntregaKit;
  /** Data curta em America/Sao_Paulo ou ISO; nunca incluir endereço. */
  dataEm?: string | null;
  registradaPor?: string | null;
  /** Observação operacional curta (ex.: "Retirada no encontro presencial"). Nunca endereço. */
  observacao?: string | null;
};

export type AcaoProximoPassoVM = {
  rotulo: string;
  href: string;
  /** Descrição curta do efeito do passo. */
  detalhe?: string | null;
};

export type ItemChecklistCampanhaVM = {
  chave: string;
  titulo: string;
  cumprido: boolean;
  /** Se true, o item faz parte do requisito binário do kit; se false, conta apenas como esforço na trilha. */
  obrigatorioKit: boolean;
  pontos?: number;
  estadoConsolidacao?: "consolidado" | "a_consolidar";
  acao?: AcaoProximoPassoVM | null;
  /** Nota neutra de contexto (ex.: autorização do responsável pendente para liberar o kit). */
  nota?: string | null;
  /** Condicional fora do denominador (ex.: avaliação sem encontro avaliável). */
  naoAplicavel?: boolean;
};

export type ResumoPontosVM = {
  total: number;
  consolidados: number;
  aConsolidar: number;
  teto: number;
  creditos?: readonly CreditoExibicaoCampanha[];
};

export type ResumoCampanhaAdultoVM = {
  tituloCampanha: string;
  fase: FaseCampanhaUI;
  janela: JanelaCampanha;
  trilha: TrilhaAdultaCampanha;
  pontos: ResumoPontosVM;
  kitPadrao: EstadoKitCampanha;
  kitCompleto: EstadoKitCampanha;
  esperaKitCompleto: AvaliacaoEsperaKit;
  /** FR-031: anulação após trava mantém pontos/kit_completo_em e marca revisão operacional. */
  revisaoPosTrava?: boolean;
  kitPadraoTravadoEm?: string | null;
  kitCompletoTravadoEm?: string | null;
  entrega: EntregaKitVM;
  proximoPasso?: AcaoProximoPassoVM | null;
  /** Ação secundária/atalho de regularização quando há passos S0 elegíveis. */
  acaoRegularizacao?: AcaoProximoPassoVM | null;
  hrefDetalhes: string;
  motivoInelegivel?: string | null;
  /** Indica se a campanha absorveu termo/disponibilidade pendentes no card âncora. */
  passosAbsorvidos?: readonly string[];
  /** Quantidade de duplas ativas da pessoa (usada para contexto calmo). */
  duplasAtivas?: number;
  /** Quantidade de passos pendentes no estoque S0 atual. */
  pendenciasS0Restantes?: number;
  /** Quantidade de passos com regularização viva. */
  passosRegularizados?: number;
};

export type ResumoCampanhaJovemVM = {
  tituloCampanha: string;
  fase: FaseCampanhaUI;
  janela: JanelaCampanha;
  pontos: ResumoPontosVM;
  temEncontroAvaliavel: boolean;
  kitPadrao: EstadoKitCampanha;
  kitCompleto: EstadoKitCampanha;
  esperaKitCompleto: AvaliacaoEsperaKit;
  /** Regra D2 em linguagem humana simples (ex.: "12 de 16 passos"). */
  progressoKitCompleto: ProgressoKitCompletoJovem;
  kitPadraoTravadoEm?: string | null;
  kitCompletoTravadoEm?: string | null;
  /** FR-031: anulação após trava mantém pontos/kit_completo_em e marca revisão operacional. */
  revisaoPosTrava?: boolean;
  /** Regra M-4: quando pendente, mantém os kits aguardando assinatura sem travar pontos. */
  autorizacaoResponsavelPendente?: boolean;
  entrega: EntregaKitVM;
  proximoPasso?: AcaoProximoPassoVM | null;
  hrefDetalhes: string;
  motivoInelegivel?: string | null;
};

export type PaginaCampanhaAdultoVM = {
  resumo: ResumoCampanhaAdultoVM;
  checklistBase: readonly ItemChecklistCampanhaVM[];
  checklistCompleto: readonly ItemChecklistCampanhaVM[];
  checklistHabito: readonly ItemChecklistCampanhaVM[];
  /** Passos separados factualmente (nunca misturar regularizado em realizado). */
  resumoEncontros?: {
    realizadosComRegistro: number;
    resolvidosPorPlano: number;
    regularizadosPorResumo: number;
  } | null;
  feedbackFinal?: {
    disponivel: boolean;
    enviado: boolean;
    pontos: number;
    href?: string;
  } | null;
  /** Nota sobre lote de brindes sem prometer estoque infinito (SC-008). */
  notaEstoque?: string;
};

export type PaginaCampanhaJovemVM = {
  resumo: ResumoCampanhaJovemVM;
  checklistKitPadrao: readonly ItemChecklistCampanhaVM[];
  checklistKitCompleto: readonly ItemChecklistCampanhaVM[];
  checklistParticipacao: readonly ItemChecklistCampanhaVM[];
  /** Atalho para documentos quando a autorização do responsável estiver pendente (aguarda assinatura para liberar os kits, sem travar pontos). */
  hrefAutorizacaoResponsavel?: string | null;
  notaEstoque?: string;
};

// ---------- Wizard 2 etapas de regularização (T031) ----------

export type SituacaoPassoS0 = "sem_registro" | "agendado_vencido" | "nao_aconteceu" | "agendado" | "sem_agendamento";

export type PassoElegivelRegularizacao = {
  numero: number;
  tituloGuia: string;
  semanaSugerida: string;
  situacao: SituacaoPassoS0;
  /** Data/hora real do compromisso quando o passo segue agendado. */
  agendadoPara?: string | null;
  /** Se o passo já teve encontro realizado com registro factual, não pode ser regularizado (FR-014). */
  realizadoFactual?: boolean;
  /** Se o passo já está coberto por regularização viva. */
  jaRegularizado?: boolean;
  /** Instrumentos devidos ligados ao passo continuam devidos após regularização (FR-018). */
  instrumentosRelacionados?: readonly string[];
};

export type PayloadRegularizacao = {
  duplaId: string;
  numerosSelecionados: number[];
  quantidadeDeclarada: number | null;
  resumo: string;
  combinadoRetomada: string;
};

export type EstadoEnvioWizard =
  | { status: "ocioso" }
  | { status: "enviando" }
  | { status: "sucesso"; mensagem: string }
  | { status: "erro"; mensagem: string };

// ---------- Painel da coordenação (T037, T039, T041 — LGPD estrita) ----------

export type ParticipantePainelVM = {
  id: string;
  /** Nome de exibição (social ou primeiro + sobrenome). Nunca CPF, e-mail, telefone ou endereço. */
  nome: string;
  papelLabel: string;
  trilha: TrilhaCampanha;
  /** Rótulo de turma por extenso em texto corrido ("Turma 1"); sigla curta opcional só para chip ("T1"). */
  turmaNome: string;
  turmaSigla?: string | null;
  pontosConsolidados: number;
  pontosAConsolidar: number;
  tetoPontos: number;
  kitPadraoGarantido: boolean;
  kitPadraoEm?: string | null;
  kitCompletoEstado:
    | "nao_alcancado"
    | "em_espera_72h"
    | "em_revisao"
    | "travado"
    | "travado_via_excecao"
    | "revisao_pos_trava";
  kitCompletoEm?: string | null;
  /** 3 estados operacionais separados (SC-004 / T039). */
  realizadosComRegistro: number;
  resolvidosPorPlano: number;
  regularizadosPorResumo: number;
  entrega: EntregaKitVM;
  excecao?: {
    concedidaPor: string;
    concedidaEm: string;
    motivo: string;
  } | null;
};

export type StatusRevisaoRegularizacao =
  | "em_janela_sem_contestacao"
  | "contestacao_pendente"
  | "contestacao_rejeitada"
  | "anulada_procedente"
  | "anulada_sem_contestacao"
  | "janela_encerrada";

export type RevisaoRegularizacaoVM = {
  id: string;
  participanteId: string;
  participanteNome: string;
  duplaRotulo: string;
  turmaNome: string;
  turmaSigla?: string | null;
  numerosCobertos: readonly number[];
  quantidadeDeclarada: number | null;
  /** Texto restrito à coordenação (T041: nunca expor em superfícies do jovem). */
  resumoCurto: string;
  combinadoRetomada: string;
  enviadaEm: string;
  /** Âncora + 72h em ISO. */
  prazo72hEm: string;
  requisitosKitCumpridos: boolean;
  kitJaTravado: boolean;
  status: StatusRevisaoRegularizacao;
  contestacao?: {
    abertaEm: string;
    autoraNome: string;
    motivo: string;
    desfecho: "pendente" | "rejeitada" | "procedente";
    resolvidaEm?: string | null;
  } | null;
  anulacao?: {
    anuladaEm: string;
    autoraNome: string;
    motivo: string;
    posTrava: boolean;
  } | null;
};

export type SinalCuidadoVM = {
  id: string;
  participanteNome: string;
  duplaRotulo: string;
  turmaNome: string;
  turmaSigla?: string | null;
  /** Sinal calmo para conversa 1:1 — nunca punição automática nem rótulo acusatório. */
  categoria: "volume_alto" | "sem_registro_pos_d0" | "pos_anulacao" | "acompanhamento_dupla";
  descricao: string;
  sugestaoConversa: string;
  registradoEm: string;
};

export type PainelCoordenacaoVM = {
  tituloCampanha: string;
  janela: JanelaCampanha;
  /** Instante de referência determinístico (facilita SSR e testes com clock fixo). */
  agoraIso: string;
  /** Meta "duplas em dia" (FR-017): só conta dupla com ao menos 1 encontro registrado após D0. */
  duplasEmDiaPosD0: number;
  totalDuplasElegiveis: number;
  participantes: readonly ParticipantePainelVM[];
  revisoes: readonly RevisaoRegularizacaoVM[];
  sinaisCuidado: readonly SinalCuidadoVM[];
  /** Indica se os dados exibidos são fixtures ilustrativos. */
  exemplo?: boolean;
};
