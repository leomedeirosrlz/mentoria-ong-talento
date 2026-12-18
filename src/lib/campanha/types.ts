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

/** Evento da pessoa cuja trilha está sendo derivada. A lista enviada a
 *  `derivarCreditosHabito` nunca pode misturar pessoas, porque o cap semanal
 *  é por pessoa. */
export type EventoHabitoCampanha = {
  encontroId: string;
  duplaId: string;
  /** Fato já confirmado pelo adaptador: status realizado, não agendado/cancelado. */
  encontroRealizado: boolean;
  /** Existe registro próprio elegível, criado para esse encontro; não basta cobertura/visão agregada. */
  registroProprioElegivel: boolean;
  /** Evento coberto/criado por regularização nunca pontua hábito. */
  deRegularizacao: boolean;
  /** Instante real do encontro. */
  realizadoEm: Date;
  /** Instante em que a linha do encontro foi agendada/criada. */
  agendadoEm: Date;
  /** Instante de criação do registro. */
  registradoEm: Date;
};

type EstadoKitCompletoAdultoInputBase = {
  base: BaseAdultaCampanha;
  gradeEspecialistaPreenchida?: boolean;
  /** Exceção auditada já concedida pela coordenação; nunca dispensa base nem dívida atual. */
  excecaoConcedida?: boolean;
};

/** Entrada do kit completo adulto. Para trilhas com dupla, `estoque` e
 *  `temDividaAtual` são fatos obrigatórios: omitir dívida nunca pode ser
 *  interpretado como ausência de dívida. */
export type EstadoKitCompletoAdultoInput =
  | (EstadoKitCompletoAdultoInputBase & {
      trilha: "mentor_com_dupla" | "hibrido_com_dupla";
      estoque: EstoqueS0Campanha;
      /** Dívida operacional atual fora do S0 congelado, inclusive dívida nova pós-D0. */
      temDividaAtual: boolean;
    })
  | (EstadoKitCompletoAdultoInputBase & {
      trilha: "mentor_sem_dupla" | "especialista";
    });

export type FatosPapelCampanha = {
  disponibilidadePreenchida?: boolean;
  gradeEspecialistaPreenchida?: boolean;
  feedbackEnviado?: boolean;
};

export type FatosJovemCampanha = {
  onboardingConcluido: boolean;
  disponibilidadePreenchida: boolean;
  termoProprioAssinado: boolean;
  /** Pendência legal/operacional calculada pelo adaptador. Nunca altera
   *  pontos nem participação; quando true, bloqueia apenas a liberação física
   *  dos kits do jovem. */
  autorizacaoResponsavelPendente?: boolean;
  existeEncontroAvaliavel: boolean;
  avaliacaoEnviada: boolean;
  feedbackEnviado: boolean;
};

/** Conjuntos de números da trilha da dupla do jovem. O adaptador envia a
 *  união entre dupla original e sucessoras; o domínio deduplica e separa
 *  regularizados já realizados para evitar contagem dupla em rematch. */
export type ProgressoEncontrosJovemCampanha = {
  /** Encontros oficiais já vencidos na régua da pessoa, sem os descontos do semáforo. */
  esperados: number;
  /** R: números com fato real (encontro realizado ou coberto por fusão realizada). */
  numerosRealizados: readonly number[];
  /** A: números com regularização viva, ainda sem subtrair os realizados. */
  numerosRegularizados: readonly number[];
};

export type EstadoKitCompletoJovemInput = {
  fatos: FatosJovemCampanha;
  encontros: ProgressoEncontrosJovemCampanha;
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
