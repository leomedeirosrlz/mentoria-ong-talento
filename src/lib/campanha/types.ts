/** Tipos de entrada/saída do domínio puro da campanha. Nenhum tipo aqui
 *  pressupõe tabela, RPC, Next ou Supabase: a camada de dados traduz o mundo
 *  real para estes fatos. */

export type TrilhaCampanha =
  | "mentor_com_dupla"
  | "mentor_sem_dupla"
  | "especialista"
  | "hibrido_com_dupla"
  | "jovem";

export type TrilhaAdultaCampanha = Exclude<TrilhaCampanha, "jovem">;

/** Janela inclusiva em datas civis de America/Sao_Paulo. */
export type JanelaCampanha = {
  inicio: string;
  fim: string;
};

export type OrigemCreditoCampanha = "derivado" | "anistia" | "excecao";

export type CreditoCampanha = {
  chave: string;
  pontos: number;
  origem: OrigemCreditoCampanha;
};

export type CreditoExibicaoCampanha = CreditoCampanha & {
  estadoConsolidacao: "consolidado" | "a_consolidar";
  fonte: "ledger" | "derivado";
};

export type BaseAdultaCampanha = {
  acessoOnboarding: boolean;
  termoAssinado: boolean;
  perfilCompleto: boolean;
};

/**
 * Estoque congelado no D0. `resolvidosAtual` mede requisito binário agora;
 * `maiorResolvidos` é a marca alta histórica usada pelos pontos monotônicos.
 */
export type EstoqueS0Campanha = {
  s0: number;
  resolvidosAtual: number;
  maiorResolvidos: number;
};

export type EventoHabitoCampanha = {
  encontroId: string;
  duplaId: string;
  /** Instante real do encontro. */
  realizadoEm: Date;
  /** Instante em que a linha do encontro foi agendada/criada. */
  agendadoEm: Date;
  /** Instante de criação do registro. */
  registradoEm: Date;
};

export type FatosPapelCampanha = {
  disponibilidadePreenchida?: boolean;
  gradeEspecialistaPreenchida?: boolean;
  feedbackEnviado?: boolean;
};

export type FatosJovemCampanha = {
  onboardingConcluido: boolean;
  disponibilidadePreenchida: boolean;
  termoProprioAssinado: boolean;
  /** Entra só como fato informativo; nunca altera pontos nem requisito. */
  autorizacaoResponsavelPendente?: boolean;
  existeEncontroAvaliavel: boolean;
  avaliacaoEnviada: boolean;
  feedbackEnviado: boolean;
};

export type ContestacaoCampanha = {
  criadaEm: Date | null;
  desfecho: "rejeitada" | "procedente" | null;
};

export type EstadoEsperaCampanhaInput = {
  agora: Date;
  janela: JanelaCampanha;
  requisitosCumpridos: boolean;
  /** Valor congelado no fim da janela; usado quando a consolidação passa do fim. */
  requisitosCumpridosNoFim?: boolean;
  kitCompletoEm?: Date | null;
  /** Âncora da espera: maior criado_em das regularizações relevantes. */
  pendenteDesde?: Date | null;
  /** Sem regularização viva não há espera nem contestação elegível. */
  temRegularizacaoViva: boolean;
  contestacao?: ContestacaoCampanha | null;
};
