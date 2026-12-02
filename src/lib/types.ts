export type AppRole =
  | "coordenacao"
  | "supervisor"
  | "mentor_dpp"
  | "mentor_especialista"
  | "mentorado";

/** Papéis efetivos (WP0b · profile_papeis): `role` é só o primário — o
 *  híbrido DPP+especialista tem o segundo papel numa linha extra. `getMe`
 *  carrega `papeis` via my_papeis(); embeds/personas trazem só o primário,
 *  então o campo é opcional e o fallback cobre os dois mundos. */
export function temPapel(
  p: { role: AppRole | null; papeis?: AppRole[] | null } | null | undefined,
  papel: AppRole
): boolean {
  if (!p) return false;
  return p.role === papel || (p.papeis?.includes(papel) ?? false);
}

/** A voz do módulo de chamados por papel (R15): o jovem "pede ajuda", o
 *  mentor "pede apoio" e a equipe fala "chamado". Recebe o role cru (as
 *  superfícies de chamado passam a string direta) — "mentorado" precisa
 *  sair antes do prefixo "mentor" que ele mesmo carrega. */
export type VozChamado = "jovem" | "mentor" | "equipe";
export function vozChamado(papel: string | null | undefined): VozChamado {
  if (papel === "mentorado") return "jovem";
  return papel?.startsWith("mentor") ? "mentor" : "equipe";
}
/** 'concluida' (0037) = jornada percorrida até o fim; 'encerrada' = fechamento
 *  antecipado. Ambas liberam a vaga e congelam a trilha como a encerrada. */
export type DuplaStatus = "ativa" | "pausada" | "concluida" | "encerrada";
export type Trilha = "dpp" | "especialista";
// remarcado/cancelado são legados do enum — nenhum writer os grava mais
// (remarcação grava "agendado"; nao_aconteceu é reversível e cobre o cancel);
// ficam no union porque rows antigas podem carregá-los e o read path trata.
export type EncontroStatus = "agendado" | "realizado" | "remarcado" | "nao_aconteceu" | "cancelado";
// idem 'atrasado' — valor-fantasma: o prazo vencido deriva de data, não se grava.
export type EncaminhamentoStatus = "pendente" | "feito" | "atrasado";
export type AvaliacaoJovem = "excelente" | "boa" | "regular" | "baixa";
export type Dificuldade =
  | "nenhuma"
  | "aprendizagem"
  | "participacao"
  | "comportamental"
  | "organizacao"
  | "outro";
export type ProximoPasso =
  | "continuar"
  | "reforcar"
  | "novo_feedback"
  | "acompanhar_de_perto"
  | "conversa_individual"
  | "outro";

// ---------- matching/cadastro (0034) ----------

export type Genero =
  | "feminino"
  | "masculino"
  | "nao_binario"
  | "outro"
  | "prefiro_nao_dizer";
export type PrefGeneroPar = "feminino" | "masculino" | "indiferente";
export type Escolaridade =
  | "fundamental"
  | "medio"
  | "tecnico"
  | "superior_incompleto"
  | "superior"
  | "pos";
/** Autodeclaração de cor/raça (0054) — vocabulário do CHECK cor_raca_check.
 *  Sensível: coord-only via *_pessoal, fora do grant de authenticated. */
export type CorRaca =
  | "branca"
  | "negra"
  | "parda"
  | "amarela"
  | "indigena"
  | "outro"
  | "prefiro_nao_dizer";
export type DiaSemana = "seg" | "ter" | "qua" | "qui" | "sex" | "sab" | "dom";
export type Periodo = "manha" | "tarde" | "noite";

/** Uma célula da grade semanal — (dia, período) marcado como livre. A
 *  disponibilidade é a lista delas (≤21), não o produto dias×períodos:
 *  "ter de manhã, qui à noite" só se expressa por célula (0100). */
export type CelulaDisponibilidade = { dia: DiaSemana; periodo: Periodo };

/** Grade semanal do mentor — mentor_profiles.disponibilidade e
 *  mentorados.disponibilidade (jsonb com CHECK no banco: só a chave
 *  `celulas` e vocabulário fechado; a 0100 aceita e normaliza a forma
 *  legada {"dias","periodos"} pra esta). O jsonb gravado carrega também
 *  `dias`/`periodos` derivados das células — superset pra leitura do app
 *  antigo; o tipo expõe só a canônica. */
export type Disponibilidade = { celulas: CelulaDisponibilidade[] };

export type Profile = {
  id: string;
  user_id: string | null;
  nome: string;
  email: string;
  whatsapp: string | null;
  role: AppRole | null;
  /** Papéis efetivos (0085) — só o getMe/self carrega; embeds ficam sem. */
  papeis?: AppRole[];
  ativo: boolean;
  /** Carimbo de criação do cadastro — vem em PROFILE_COLS_PUBLICAS; opcional
   *  porque fontes sem a coluna existem (personas demo, selects parciais). */
  created_at?: string;
  /** Foto no bucket público `avatares` (<profile_id>/<arquivo>.<ext>) — fallback de exibição: Gravatar do e-mail → iniciais. */
  avatar_path?: string | null;
  /** URL do Gravatar já confirmada no server (check cacheado em
   *  lib/gravatar) — preenchida pelas queries de lista/ficha; ausente, o
   *  Avatar pula o fallback e cai direto nas iniciais sem request condenado. */
  gravatar_url?: string | null;
  /** Documento oficial no bucket `documentos` (termo de responsabilidade) — só a coordenação vê e gerencia. */
  documento_path?: string | null;
  /** Apresentação profissional (0030) — legível por qualquer autenticado,
   *  editável pelo próprio dono e pela coordenação. */
  bio: string | null;
  linkedin: string | null;
  areas: string[] | null;
  voluntariado: string | null;
  /** Se a pessoa atua como voluntária. Quando false, o termo de adesão ao
   *  trabalho voluntário não se aplica. Default true em dados existentes;
   *  novos cadastros começam desmarcado. */
  voluntario?: boolean | null;
  /** Marca do onboarding por papel (0031) — null = ainda não viu o wizard;
   *  o gate no layout do app lê este campo. */
  onboarded_em: string | null;
  // ---------- matching/cadastro (0034) ----------
  // opcionais como avatar_path/documento_path: selects parciais ainda não
  // trazem essas colunas (a 0026 restringe SELECT por grant de coluna)
  /** Nome social — quando presente é o nome de uso; `nome` segue o civil. */
  nome_social?: string | null;
  /** "YYYY-MM-DD". Sensível: fora do grant de authenticated — coordenação lê
   *  pela view profiles_pessoal. */
  data_nascimento?: string | null;
  /** Sensível (profiles_pessoal). */
  genero?: Genero | null;
  cidade?: string | null;
  /** Sigla maiúscula ("SP") — CHECK no banco. */
  uf?: string | null;
  interesses?: string[];
  /** Sensível (profiles_pessoal). */
  motivacao?: string | null;
  /** Preferência de gênero do par. Sensível (profiles_pessoal). */
  pref_genero_par?: PrefGeneroPar | null;
  cargo?: string | null;
  empresa?: string | null;
  /** Como a pessoa chegou ao programa (texto livre — sem enum). */
  origem?: string | null;
  /** Carimbo do consentimento LGPD no cadastro. */
  consent_lgpd_em?: string | null;
  /** Carimbo da conferência dos dados pré-preenchidos pela coordenação.
   *  Escrita exclusiva da RPC da Spec 035; ausente em bases antigas. */
  cadastro_confirmado_em?: string | null;
  /** Dados civis pra documentos (0046): RG/CPF/endereço extraídos uma vez —
   *  planilha ou cadastro — e o termo preenche sozinho. Sensível: fora do
   *  grant de SELECT — coordenação lê/edita por profiles_pessoal, o próprio
   *  signatário lê via RPC meus_dados_civis. */
  dados_civis?: DadosCivis | null;
  /** Autodeclaração de cor/raça do intake (0054). Sensível (profiles_pessoal). */
  cor_raca?: CorRaca | null;
  /** Payload integral da resposta do form de inscrição (0054) — arquivo
   *  morto do intake; nem o dono edita (guard_profiles_self_columns).
   *  Sensível (profiles_pessoal). */
  form_bruto?: Record<string, unknown> | null;
};

/** Situação do cadastro do mentorado no programa (0077) — espelha o CHECK
 *  mentorados_situacao_check. 'desistente' = saiu antes do fim; 'concluido'
 *  = percorreu a jornada — a distinção separa evasão de formatura. */
export type SituacaoMentorado = "ativo" | "desistente" | "concluido";

export type Mentorado = {
  id: string;
  nome: string;
  email: string | null;
  whatsapp: string | null;
  ong_origem: string | null;
  notas: string | null;
  /** Foto no bucket público `avatares` — sem ela, Avatar cai nas iniciais amarelas. */
  avatar_path?: string | null;
  /** Documento oficial no bucket `documentos` (autorização do responsável) — só a coordenação vê e gerencia. */
  documento_path?: string | null;
  // ---------- matching/cadastro (0034) — mesma regra de opcionalidade do
  // Profile: selects parciais não trazem essas colunas ainda ----------
  nome_social?: string | null;
  /** "YYYY-MM-DD". Sensível: fora do grant de authenticated — coordenação lê
   *  pela view mentorados_pessoal. */
  data_nascimento?: string | null;
  /** Sensível (mentorados_pessoal). */
  genero?: Genero | null;
  cidade?: string | null;
  uf?: string | null;
  interesses?: string[];
  /** Sensível (mentorados_pessoal). */
  motivacao?: string | null;
  /** Sensível (mentorados_pessoal). */
  pref_genero_par?: PrefGeneroPar | null;
  objetivos?: string | null;
  escolaridade?: Escolaridade | null;
  origem?: string | null;
  /** Grade semanal {celulas:[{dia,periodo}]} (0038, forma de células desde
   *  a 0100) — insumo do matching, mesma forma da de mentor_profiles. */
  disponibilidade?: Disponibilidade | null;
  /** Dados civis do(a) jovem pro termo de participação (0046). Sensível —
   *  coordenação via mentorados_pessoal; signatário via token RPC. */
  dados_civis?: DadosCivis | null;
  /** Responsável legal do(a) menor — quem assina a autorização (0046).
   *  Sensível, mesma regra de dados_civis. */
  responsavel?: ResponsavelCivis | null;
  /** Autodeclaração de cor/raça do intake (0054). Sensível (mentorados_pessoal). */
  cor_raca?: CorRaca | null;
  /** Payload integral da resposta do form de inscrição (0054).
   *  Sensível (mentorados_pessoal). */
  form_bruto?: Record<string, unknown> | null;
  /** Carimbo de criação do cadastro — vem em MENTORADO_COLS_PUBLICAS;
   *  opcional como o de Profile (selects parciais/personas demo podem
   *  não trazer). Base da "espera" da fila quando o intake não tem carimbo. */
  created_at?: string;
  /** Vínculo com o login do jovem (0066) — `profiles.id` da conta com
   *  role='mentorado'. null = participante sem acesso à plataforma. */
  profile_id?: string | null;
  /** Embed do profile vinculado (0180) — só `onboarded_em`: a UI distingue
   *  "convite enviado" (conta sem onboarding) de "entrou". Só preenche
   *  onde MENTORADO_COLS_PUBLICAS carrega o embed. */
  conta?: { onboarded_em: string | null } | null;
  /** Opt-in colega↔colega (0076): ligado, o WhatsApp do cadastro aparece
   *  aos colegas de turma com conta (view mentorados_turma). O dono do
   *  toggle é o próprio jovem (RPC set_contato_compartilhado). */
  contato_compartilhado?: boolean;
  /** Situação no programa (0077) — NOT NULL com default 'ativo'; opcional
   *  aqui como as demais colunas pós-0034 (selects parciais/personas demo
   *  podem não trazer). ≠ 'ativo' tira o cadastro da fila e do board de
   *  pareamento e o manda pra seção "Fora do programa" da /pessoas. */
  situacao?: SituacaoMentorado;
  /** Carimbo da saída (0077) — preenchido só quando situacao ≠ 'ativo'. */
  saiu_em?: string | null;
  /** Motivo curto da saída (0077) — livre no banco, vocabulário guiado
   *  pelo dialog (MOTIVOS_SAIDA). Opcional só pra 'concluido'. */
  motivo_saida?: string | null;
  /** Currículo em arquivo no bucket `documentos` (0081). Confidencial:
   *  fora do grant de coluna — coordenação e auxiliar executivo (supervisor
   *  da dupla) leem pela view mentorados_curriculo; merge de getCurriculoMap
   *  na ficha. Mentor e jovem nunca recebem. */
  curriculo_path?: string | null;
  /** Currículo em link externo (Drive) — o que o form de matching coleta
   *  (0081). Mesma visibilidade de curriculo_path. */
  curriculo_url?: string | null;
};

/** O mentorado dentro de uma dupla (embed do DUPLA_SELECT) — só o que o
 *  par e a ficha consomem. O select completo (notas/documento_path/
 *  ficha de matching) é coord-only e segue em getMentorados/getPessoaPerfil. */
export type MentoradoPar = Pick<
  Mentorado,
  | "id"
  | "nome"
  | "nome_social"
  | "avatar_path"
  | "whatsapp"
  | "email"
  | "ong_origem"
  | "cidade"
  | "uf"
  | "interesses"
  // pública (não sensível) — entra pro overlay de disponibilidade da agenda
  // do mentor (REALIZA-24): cruzar a grade do jovem com a dele
  | "disponibilidade"
  // 0077 — badge "Desistente/Concluiu" no card do mentorado da dupla: quem
  // já lê a dupla encerrada merece saber por que ela não segue ativa
  | "situacao"
>;

/** mentor_profiles — ficha do mentor que alimenta o board de matching
 *  (tipo canônico; queries.ts ainda tem um local com o subconjunto do board). */
export type MentorProfile = {
  profile_id: string;
  tipo: "dpp" | "especialista";
  areas: string[];
  /** Pool da trilha DPP (0073 — antes era a única capacidade). */
  capacidade: number;
  /** Pool da trilha especialista — separado do DPP (0073). */
  capacidade_especialista?: number;
  termo_ok: boolean;
  formacao_ok: boolean;
  // ---------- matching (0034) — opcionais: o select do board ainda não
  // traz essas colunas ----------
  experiencia_previa?: string | null;
  formacao_externa?: string | null;
  disponibilidade?: Disponibilidade | null;
};

/** Nota individual no mural do perfil (/pessoas/[id]) — de profile OU mentorado. */
export type PessoaNota = {
  id: string;
  profile_id: string | null;
  mentorado_id: string | null;
  texto: string;
  created_by: string | null;
  created_at: string;
  autor?: { id: string; nome: string; avatar_path?: string | null; email?: string | null } | null;
};

/** Cronograma — o calendário oficial de uma turma (0061). Antes era o texto
 *  `ciclo` solto: com duas turmas ao mesmo tempo, o semáforo misturava os
 *  calendários. A identidade de um encontro oficial é (cronograma_id, numero). */
export type Cronograma = {
  id: string;
  nome: string;
  /** Label da turma ("2026/2027" até a entidade turma chegar na F3). */
  turma: string;
  trilha: "dpp";
  inicio_em: string | null;
  fim_em: string | null;
  encontros_esperados: number | null;
  status: "rascunho" | "ativo" | "encerrado";
  created_by: string | null;
  created_at: string;
};

/** Evento do cronograma oficial (0062) — não é mais "só data": o PDF tem 4
 *  seções (preparação, mentoria ativa, encerramento, observações) e a ordem
 *  canônica é `ordem`, não a data. `data` nullable: etapa de preparação
 *  entregue pela ONG parceira é "Concluída", sem dia (CHECK no banco só
 *  permite data null pra etapa_preparacao concluída). */
export type CicloEvento = {
  id: string;
  /** FK pro cronograma dono do evento (0061) — substitui o texto `ciclo`. */
  cronograma_id: string;
  tipo:
    | "etapa_preparacao"
    | "encontro"
    | "recesso"
    | "evento_encerramento"
    | "formacao";
  numero: number | null;
  /** "YYYY-MM-DD" ou null — só etapa_preparacao concluída fica sem data. */
  data: string | null;
  data_fim: string | null;
  /** Semântica viva só em etapa_preparacao; demais tipos ficam 'pendente'. */
  status: "pendente" | "concluida";
  /** Nota operacional do PDF ("Reposição na mesma semana", "Encontro duplo"). */
  observacao: string | null;
  /** Chave de ordenação única do cronograma — sequência do PDF, não da data. */
  ordem: number;
  titulo: string;
  fase: string | null;
  instrumentos: string[];
};

/** Chamada da coordenação num evento do ciclo (0040) — hoje só os encontros
 *  de formação usam. `presente=false` é ausência explícita, não falta de row;
 *  cobertura total nas 'formacao' do ciclo acende mentor_profiles.formacao_ok
 *  via trigger (só marca — exceção manual da coordenação nunca é desfeita). */
export type Presenca = {
  id: string;
  ciclo_evento_id: string;
  profile_id: string;
  presente: boolean;
  marcado_por: string | null;
  marcado_em: string | null;
};

export type Encaminhamento = {
  id: string;
  dupla_id: string;
  registro_id: string | null;
  descricao: string;
  responsavel: "mentor" | "mentorado";
  prazo: string | null;
  status: EncaminhamentoStatus;
  /** nº do passo do guia a que o combinado pertence (0157) — o do encontro
   *  do registro, ou o do card onde o mentor anotou no preparo. Null só em
   *  combinado antigo sem registro: fica na aba Combinados da ficha. */
  numero: number | null;
  feito_em: string | null;
  created_by: string | null;
  created_at: string;
};

export type Registro = {
  id: string;
  encontro_id: string;
  tema: string | null;
  ferramenta: string | null;
  reflexoes: string | null;
  observacoes: string | null;
  precisa_apoio: boolean;
  atividades: string[];
  avaliacao: AvaliacaoJovem | null;
  dificuldade: Dificuldade | null;
  dificuldade_detalhe: string | null;
  proximo_passo: ProximoPasso | null;
  proximo_passo_detalhe: string | null;
  /** Números dos outros encontros da MESMA sessão que este registro cobre
   *  (0226): sessão combinada grava um registro só na âncora e os números
   *  cobertos ficam aqui — a âncora em si não aparece. [] = sessão simples.
   *  Opcional: embeds que não pedem a coluna devolvem undefined. */
  cobertura?: number[];
  created_by: string | null;
  created_at: string;
  /** Autor do registro — só vem no embed `autor:profiles!registros_created_by_fkey(nome)` da dupla. */
  autor?: { nome: string; nome_social?: string | null } | null;
};

// ---------- avaliação do encontro FEITA PELO JOVEM (0071 / D4) ----------
// Não confundir: `registros.avaliacao` (4-pt, do mentor), `avaliacao_360`
// (forms engine) e esta (estrelas 1-5, do jovem) são três escalas que não
// se misturam — AvaliacaoJovem já era o nome da escala do mentor.

/** "Você sente que avançou?" — o CHECK do banco fecha o vocabulário. */
export type AvanceiAvaliacao = "sim" | "um_pouco" | "nao";

/** Linha de `avaliacoes_encontro` — a nota do jovem por encontro realizado.
 *  O que cada papel recebe é a RLS (0071): coord/sup lêem tudo da dupla,
 *  o jovem as próprias, o mentor DPP só as que ele autorizou ver. */
export type AvaliacaoEncontro = {
  id: string;
  dupla_id: string;
  encontro_id: string;
  estrelas: number;
  /** Chave do SENTIMENTO_AVALIACAO (ou texto legado) — opcional no form. */
  sentimento: string | null;
  avancei: AvanceiAvaliacao | null;
  /** Chaves do TEMA_AVALIACAO — o que a dupla conversou. */
  temas: string[] | null;
  comentario: string | null;
  /** Canal de segurança: coord+sup são notificados e só a coord resolve. */
  pedir_apoio: boolean;
  /** O jovem liberou o mentor DPP ler esta avaliação específica. */
  avaliacao_visivel_mentor: boolean;
  /** Sessão combinada: números de TODOS os encontros do grupo (inclui o da
   *  avaliação) — copiada do link pelo trigger 0228. null/[] = sessão
   *  simples (a coluna é jsonb, pode vir null). */
  cobertura?: number[] | null;
  /** null = resposta anônima por token (jovem sem login). */
  respondido_por_profile_id: string | null;
  created_at: string;
};

/** Link tokenizado do encontro — o canal do jovem sem login (WhatsApp via
 *  coord). A RLS expõe a tabela só pra coordenação. */
export type AvaliacaoLink = {
  id: string;
  token: string;
  encontro_id: string;
  dupla_id: string;
  status: "pendente" | "respondido" | "expirado";
  expira_em: string;
  respondido_em: string | null;
  /** Profile que respondeu por este link (null = jovem sem login — o
   *  token sozinho é a identidade). Trilha de auditoria da RPC. */
  respondido_por_profile_id: string | null;
  /** Sessão combinada: números de TODOS os encontros que este link cobre
   *  (inclui o âncora) — um link por sessão, mint só na âncora (0226). */
  cobertura?: number[];
  created_at: string;
};

/** Linha da view `especialista_avaliacoes` (0071): o especialista vê SÓ as
 *  estrelas das próprias sessões — nada de comentário/sentimento/temas
 *  (com 1 avaliador, conteúdo identifica → autocensura + retaliação). */
export type EspecialistaAvaliacao = {
  id: string;
  dupla_id: string;
  encontro_id: string;
  estrelas: number;
  numero: number;
  realizado_em: string | null;
  created_at: string;
};

/** Evidência anexada a um registro (foto do PDM, Roda da Vida) — arquivo no bucket `registro-anexos`. */
export type RegistroAnexo = {
  id: string;
  registro_id: string;
  path: string;
  nome: string;
  tamanho: number | null;
  mime: string | null;
  created_by: string | null;
  created_at: string;
  /** Autor do anexo — só vem no embed `autor:profiles!registro_anexos_created_by_fkey(nome)`. */
  autor?: { nome: string; nome_social?: string | null } | null;
};

/** Recorte mínimo da regularização de período (031) necessário ao overlay
 *  puro: os números copiados do snapshot D0 e a marca de anulação. Texto,
 *  métricas declaradas e auditoria ficam na estrutura própria da campanha —
 *  nunca viram encontro, registro nem cobertura.
 *
 *  Contrato de entrada: `numeros` já deve ser a interseção validada pela
 *  camada de dados com o S0 congelado no D0 — só passos devidos naquele
 *  snapshot. O domínio puro não conhece o D0 e não consegue reconstruir essa
 *  interseção; quando conhece os passos válidos da trilha/calendário, ele ainda
 *  descarta número fora desse conjunto como defesa, mas isso não substitui a
 *  validação temporal do snapshot. */
export type DuplaRegularizacao = {
  numeros: number[];
  anulada_em?: string | null;
};

export type Encontro = {
  id: string;
  dupla_id: string;
  numero: number;
  data_hora: string | null;
  /** Quando aconteceu de fato (registro retroativo); igual a data_hora quando coincidem. */
  realizado_em: string | null;
  duracao_min: number;
  status: EncontroStatus;
  origem: "plataforma" | "externo";
  link: string | null;
  /** Por que a dupla remarcou (label do preset ou texto livre) — só escrito quando a data muda. */
  motivo_reagendamento: string | null;
  /** Motivo do registro retroativo tardio (0242) — auditável; opcional até
   *  a migration aplicada regenerar o contrato de leitura. */
  motivo_retroativo?: string | null;
  /** true quando o registro retroativo passou de 7 dias do vencimento oficial. */
  retroativo_tardio?: boolean;
  /** Sessão combinada (0226): uuid compartilhado por todos os encontros que
   *  aconteceram numa sessão só — mesmo sessao_id = mesma sessão física.
   *  null = encontro de sessão própria (o comum). */
  sessao_id?: string | null;
  registro?: Registro | null;
  /** Estrela do JOVEM sobre este encontro (0071) — embed to-one no select da
   *  dupla. O RLS decide quem a vê: coord/sup sempre, mentor DPP só quando o
   *  jovem autorizou, especialista nunca por aqui (a view dele é estrelas). */
  avaliacao_jovem?: AvaliacaoEncontro | null;
  /** Trilha de remarcações deste encontro (0153) — embed to-many no select
   *  da dupla. Cada mudança de data_hora vira uma linha; o agendamento
   *  inicial não entra. */
  remarcacoes?: EncontroRemarcacao[];
  /** Overlay puro da regularização (031): o enriquecedor da dupla marca a
   *  row quando o número está coberto. Nunca significa sessão realizada. */
  regularizado?: boolean;
};

/** Linha de `encontro_remarcacoes` (REALIZA-341, migration 0153) — uma
 *  remarcação do encontro: de quando pra quando a data andou + o motivo
 *  declarado na hora. Só o trigger escreve; o app lê pelo embed do
 *  encontro (que traz o subset id, datas, motivo e created_at — os demais
 *  campos ficam undefined fora de selects que os peçam). */
export type EncontroRemarcacao = {
  id: string;
  encontro_id: string;
  dupla_id: string;
  numero: number;
  data_anterior: string;
  data_nova: string;
  motivo: string | null;
  created_by: string | null;
  created_at: string;
};

/** Anotação/plano de aula do mentor — chave (dupla_id, numero), não FK de
 *  encontros: existe antes do agendamento e segue o nº na remarcação. */
export type EncontroNota = {
  id: string;
  dupla_id: string;
  numero: number;
  texto: string;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

/** Intenção do mentor pro encontro N (REALIZA-21) — chave (dupla_id, numero)
 *  como a nota: precede o agendamento e segue o nº do guia na remarcação.
 *  Pendente = feito=false; feito_em é carimbo de trigger, nunca do caller. */
/** Decisão declarada da dupla sobre um recesso do cronograma (REALIZA-462,
 *  0218): usa=true = os encontros pausam no período (default implícito
 *  quando não há linha pra esse evento); usa=false = a dupla segue se
 *  encontrando — o planner pode sugerir datas dentro da janela. Amarrada
 *  ao ID do evento
 *  (não à data): se a janela anda no cronograma, a decisão segue junto. */
export type DuplaRecesso = {
  id: string;
  dupla_id: string;
  ciclo_evento_id: string;
  usa: boolean;
  declarado_por: string | null;
  declarado_em: string;
  /** Autor da última declaração — só vem no embed da ficha. */
  autor?: { nome: string; nome_social: string | null } | null;
};

/** Plano "ficar em dia" persistido (0219): overlay sobre o calendário —
 *  encontros/ciclo_eventos não mudam; o combinado vive aqui. `contestado`
 *  é terminal: acordo novo = plano novo (versao+1). */
export type DuplaPlanoStatus =
  | "proposto"
  | "aceito"
  | "ativo"
  | "concluido"
  | "expirado"
  | "contestado";

/** Escopo gravado no plano: encontros cobertos, ritmo combinado por
 *  semana, a janela e os passos sugeridos na proposta. */
export type DuplaPlanoEscopo = {
  numeros: number[];
  ritmo?: number;
  janela?: { inicio: string; fim: string };
  nivel?:
    | "ritmo_normal"
    | "semana_dupla"
    | "semana_tripla"
    | "um_por_dia"
    | "conversa_coord";
  passos?: {
    numero: number;
    data: string;
    acao: string;
    /** Nome do encontro no guia (526) — ausente nos planos antigos. */
    titulo?: string;
    /** Marca da sessão combinada (018): passos com o mesmo valor foram
     *  fundidos pela dupla numa sessão só — a plano_aplicar_sessao
     *  carimba data_hora/duracao/sessao_id do grupo de uma vez. */
    sessao?: string;
    /** Duração da sessão combinada em min — 120 (2h) é o padrão. */
    duracao_min?: number;
  }[];
  /** Carimbo da RPC (0245): a proposta carregava suposição de recesso da
   *  equipe — quem aceita confirma ou troca antes de o plano valer. */
  assumido?: boolean;
  /** Snapshot das decisões do gesto (518: recessos e grade; 018:
   *  fusão) — viaja no jsonb do escopo sem DDL. `fusao` registra o
   *  aceite consciente do aviso de prática (avisa sempre, bloqueia
   *  nunca). */
  decisoes?: {
    recessos?: {
      cicloEventoId: string;
      usa: boolean;
      /** Autoria da decisão (0245): "dupla" = a dupla respondeu;
       *  "proposta" = suposição da equipe que espera confirmação no
       *  aceite. Ausente em escopos antigos, todos "dupla". */
      origem?: "dupla" | "proposta";
    }[];
    sem_grade?: boolean;
    ajuste_no_aceite?: boolean;
    fusao?: {
      aceita?: boolean;
      aviso_pratica?: boolean;
      pares?: number[][];
    };
    [k: string]: unknown;
  };
};

export type DuplaPlano = {
  id: string;
  dupla_id: string;
  status: DuplaPlanoStatus;
  escopo: DuplaPlanoEscopo;
  versao: number;
  proposto_por: string | null;
  proposto_via: "app" | "liza";
  aprovado_por: string | null;
  aprovado_lado: "mentor" | "mentorado" | null;
  aprovado_em: string | null;
  /** Ciência de cada lado (0225 — aceite ÚNICO): um carimbo da dupla já
   *  põe o plano pra valer; `aprovado_*` grava quem aceitou primeiro. */
  aceito_mentor_em?: string | null;
  aceito_mentorado_em?: string | null;
  contestado_por: string | null;
  contestado_motivo: string | null;
  contestado_em: string | null;
  expira_em: string;
  concluido_em: string | null;
  created_at: string;
  updated_at: string;
  /** Passos já aplicados (embed da ficha) — data nova combinada por
   *  encontro, com autoria e motivo. */
  passos?: DuplaPlanoPasso[];
  /** Linha do tempo do plano (embed da ficha) — proposto/aceito/
   *  contestado/passo_aplicado/concluido/expirado. */
  eventos?: DuplaPlanoEvento[];
};

export type DuplaPlanoPasso = {
  id: string;
  plano_id: string;
  dupla_id: string;
  numero: number;
  encontro_id: string | null;
  data_anterior: string | null;
  data_nova: string;
  motivo: string | null;
  aplicado_por: string | null;
  aplicado_via: "app" | "liza";
  aplicado_em: string;
};

export type DuplaPlanoEvento = {
  id: string;
  plano_id: string;
  dupla_id: string;
  tipo:
    | "proposto"
    | "aceito"
    | "contestado"
    | "passo_aplicado"
    | "concluido"
    | "expirado";
  de: string | null;
  para: string | null;
  motivo: string | null;
  por: string | null;
  meta: Record<string, unknown>;
  em: string;
};

/** Intervenção estruturada sugerida pela Liza (0220) — a saída real é
 *  humana (chamado ou mensagem); a Liza nunca executa rematch/encerrar. */
export type DuplaIntervencao = {
  id: string;
  dupla_id: string;
  plano_id: string | null;
  tipo:
    | "troca_mentor"
    | "troca_mentorado"
    | "pausa"
    | "dpp_para_esp"
    | "encerramento";
  evidencias: unknown[];
  destino: "auxiliar" | "coordenacao";
  status: "sugerida" | "encaminhada" | "descartada";
  saida: "chamado" | "mensagem" | null;
  chamado_id: string | null;
  motivo: string | null;
  sugerida_por: string | null;
  sugerida_via: "app" | "liza";
  created_at: string;
  destinada_em: string | null;
};

/** Ajuste do guia de um encontro da dupla (0220) — ancora no guia base
 *  (cada item leva sugestão + justificativa); apagar volta ao guia. */
export type EncontroGuiaAjuste = {
  id: string;
  dupla_id: string;
  numero: number;
  ajustes: { sugestao: string; justificativa: string }[];
  criado_por: string | null;
  via: "app" | "liza";
  created_at: string;
  updated_at: string;
};

/** Roteiro semanal persistido do plano (0231 — REALIZA-521): montagem
 *  determinística do corpus + ajustes da dupla, um por (plano, numero,
 *  versao); o vigente publicado é único por (plano, numero). `substituido`
 *  segue legível pra trilha. */
export type DuplaPlanoRoteiro = {
  id: string;
  dupla_id: string;
  plano_id: string;
  numero: number;
  versao: number;
  /** versao do dupla_planos quando o conteúdo foi gerado — divergência
   *  marca "versão anterior do plano" (o UPDATE da RPC não a recarimba). */
  plano_versao: number;
  conteudo: unknown;
  status: "rascunho" | "publicado" | "substituido";
  gerado_por: string | null;
  gerado_via: "app" | "liza" | "job";
  gerado_em: string;
  editado_por: string | null;
  publicado_por: string | null;
  publicado_em: string | null;
  updated_at: string;
};

export type Dupla = {
  id: string;
  /** Label da turma (ex-coluna `ciclo`, renomeada na 0061) — derivada do
   *  cronograma no cadastro; mantida na row pra leitura barata e legado. */
  turma: string;
  /** O calendário oficial contra o qual a dupla corre (0061). Null =
   *  especialista (trilha livre, sem calendário) ou histórica antiga. */
  cronograma_id: string | null;
  status: DuplaStatus;
  iniciada_em: string | null;
  /** "dpp" = trilha de 16 encontros; "especialista" = trilha de 5 (sem datas fixas). */
  trilha: Trilha;
  /** Demanda registrada pelo mentor DPP que originou a dupla de especialista. */
  demanda: string | null;
  /** Solicitação que originou a dupla de especialista (null nas DPP). */
  solicitacao_id: string | null;
  /** Dupla encerrada que esta substituiu num remanejamento (0063) —
   *  null = dupla original, sem linhagem. */
  remanejada_de?: string | null;
  // ---------- fechamento da trilha especialista (0037) — só trilha =
  // 'especialista' carrega esses campos (CHECK duplas_encerramento_esp) ----------
  /** Carimbo do fechamento da trilha — null enquanto a trilha não fechou. */
  encerrada_em?: string | null;
  /** Por que a trilha fechou (obrigatório junto com encerrada_em). */
  motivo_encerramento?: string | null;
  /** Desfecho estruturado da dupla (0140): concluida | desistencia_jovem |
   *  desistencia_mentor | remanejada | outro. null = ainda em curso. */
  desfecho?: DuplaDesfecho | null;
  /** Motivo estruturado ligado ao desfecho (obrigatório quando não é
   *  'concluida'). */
  desfecho_motivo?: string | null;
  /** Observação livre da coordenação — sempre opcional (a obrigatoriedade
   *  de 'outro' migrou pro motivo em texto livre, REALIZA-392). */
  desfecho_obs?: string | null;
  /** Quando o desfecho foi registrado. */
  desfecho_em?: string | null;
  /** Quem registrou. */
  desfecho_por?: string | null;
  /** O que a trilha devolve pro PDM — chega ao mentor DPP via solicitacoes_mural. */
  devolutiva_pdm?: string | null;
  mentor: Profile;
  mentorado: MentoradoPar;
  supervisor: Profile | null;
  encontros: Encontro[];
  encaminhamentos: Encaminhamento[];
  notas?: EncontroNota[];
  /** Recessos com decisão declarada (0218/0225) — tri-estado da 518:
   *  ausência da linha = pendente (a simulação conta conservador como
   *  "pausa no período" até a dupla responder); usa=true bloqueia a
   *  janela, usa=false libera datas dentro dela. */
  recessos?: DuplaRecesso[];
  /** Planos "ficar em dia" da dupla (0219) — o vivo é único por
   *  índice parcial (proposto/aceito/ativo); o histórico convive. */
  planos?: DuplaPlano[];
  /** Intervenções sugeridas (0220) — visíveis pra staff + mentor. */
  intervencoes?: DuplaIntervencao[];
  /** Ajustes de guia por encontro (0220) — jovem fora da policy nesta
   *  fatia, então o embed não chega a ele. */
  guia_ajustes?: EncontroGuiaAjuste[];
  /** Regularização viva/anulada da campanha (031) já recortada pra esta
   *  dupla. O overlay lê só os números e `anulada_em`; a persistência e o
   *  snapshot D0 ficam na frente de dados da campanha. */
  regularizacao?: DuplaRegularizacao | null;
};

/** Versão enxuta de Dupla — só os ids de vínculo + turma (a filiação da
 *  pessoa à turma deriva daqui, REALIZA-39), sem a árvore de encontros.
 *  Os carimbos de fechamento vêm só no resumo "todas" (fila de espera
 *  deriva a disponibilidade deles, REALIZA-393); o resumo das vivas não
 *  os seleciona — por isso opcionais. */
export type DuplaResumo = {
  id: string;
  mentor_id: string;
  mentorado_id: string;
  supervisor_id: string | null;
  trilha: Trilha;
  /** selo gravado no pareamento — o rótulo vivo resolve por
   *  turmaDaDupla(cronograma_id, cronogramas) (REALIZA-223) */
  turma: string | null;
  cronograma_id: string | null;
  status?: string;
  created_at?: string;
  encerrada_em?: string | null;
  concluida_em?: string | null;
  desfecho_em?: string | null;
  remanejada_de?: string | null;
};

export type Material = {
  id: string;
  titulo: string;
  descricao: string | null;
  tipo: "guia" | "template" | "conteudo" | "link";
  url: string | null;
  /** Arquivo oficial no bucket `materiais` — quando presente, é o destino (a url não é usada). */
  path: string | null;
  /** Audiência legada de valor único — normalizada por `audienciasDe`
   *  (`src/lib/materiais.ts`). A coluna `audiencias` é a verdade. */
  audiencia: "todos" | "dpp" | "especialista" | "coordenacao";
  /** Público por papel (0139) — cumulativo; `todos` inclui o jovem. */
  audiencias?: string[] | null;
  encontro_num: number | null;
  ordem: number;
};

export type ComunicadoAudiencia =
  | "todos"
  | "dpp"
  | "especialista"
  | "coordenacao"
  | "equipe";

export type ComunicadoPrioridade = "normal" | "importante" | "urgente";

export type Comunicado = {
  id: string;
  titulo: string;
  corpo: string;
  audiencia: ComunicadoAudiencia;
  /** 'normal' some na lista; 'importante'/'urgente' ganham rail, ícone e badge. */
  prioridade: ComunicadoPrioridade;
  created_by: string;
  created_at: string;
  autor?: { nome: string; nome_social?: string | null } | null;
};

export type Notificacao = {
  id: string;
  /** Os 4 originais (0018) + os 4 do fluxo de especialista (0028) +
   *  trilha_encerrada (0037) +
   *  formulario_respondido (0042, inserido pela RPC de submit) +
   *  avaliacao_pendente/apoio_jovem (0071, trigger + RPC de avaliação) +
   *  os 3 de agenda bilateral (0072, trigger encontros_agenda_notify) —
   *  espelha o CHECK notificacoes_tipo_check. */
  tipo:
    | "comunicado"
    | "pedido_apoio"
    | "apoio_resolvido"
    | "dupla_formada"
    // 0102 — aviso "faltam 2 encontros" pra coord/supervisor no ciclo da dupla
    | "dupla_reta_final"
    | "demanda_especialista"
    | "solicitacao_registrada"
    | "especialista_aceitou"
    | "solicitacao_cancelada"
    | "trilha_encerrada"
    | "formulario_respondido"
    | "avaliacao_pendente"
    | "apoio_jovem"
    | "encontro_marcado"
    | "encontro_alterado"
    | "encontro_desfeito"
    | "solicitacao_triagem"
    | "solicitacao_proposta"
    | "solicitacao_recusada"
    // 0084 — chamados unificados (fila de atendimento + conversa)
    | "chamado_aberto"
    | "chamado_atribuido"
    | "chamado_atualizacao"
    | "chamado_resposta_autor"
    | "chamado_resolvido"
    | "chamado_reaberto"
    | "chamado_mencao"
    // 0093+ — sugestão/devolutiva de trilha esp e o lembrete D5 (0094)
    | "sugestao_especialista"
    | "devolutiva_especialista"
    | "lembrete"
    // 0103 — resposta da avaliação por terceiros chegou (submit público)
    | "terceiro_respondeu"
    // 0108 — lembretes do prazo de 3 meses da trilha esp (tick diário):
    // trilha_prazo → especialista (15d/7d/vencida); trilha_prazo_coord →
    // coordenação no escopo da turma (só vencida)
    | "trilha_prazo"
    | "trilha_prazo_coord"
    // 0225 — plano "ficar em dia": mintados dentro das RPCs definer
    // (plano_propor/plano_responder), a leitura reescreve a copy do
    // plano_proposto de membro (ver relerPlanoPropostoDeMembro)
    | "plano_proposto"
    | "plano_aceito"
    | "plano_contestado"
    // 0219/0220 — lembrete do plano + intervenção sugerida pela Liza
    | "plano_lembrete"
    | "plano_intervencao";
  titulo: string;
  corpo: string | null;
  href: string | null;
  lida_em: string | null;
  created_at: string;
  // profile do autor — a leitura usa pra reconhecer proposta de membro
  created_by?: string | null;
};

/** Contrato único do sino: itens paginados, contagem de chegadas desde a
 *  última abertura e a baseline persistida. `novas` não é sinônimo de não
 *  lidas — item antigo pode continuar não lido com badge zerado. */
export type NotificacoesEstado = {
  itens: Notificacao[];
  novas: number;
  baselineEm: string | null;
};

// ---------- chamados unificados (0084, WP1 telas finais) ----------

export type ChamadoCategoria =
  | "agenda"
  | "metodologia"
  | "plataforma"
  | "urgencia"
  | "outro";
export type ChamadoStatus = "aberto" | "em_atendimento" | "resolvido";
export type ChamadoOrigem = "manual" | "registro" | "avaliacao_jovem";

/** Row da tabela `chamados`. autor_id é null quando o autor é o jovem sem
 *  login (link da avaliação) — a ficha mora em autor_mentorado_id. */
export type Chamado = {
  id: string;
  numero: string;
  autor_id: string | null;
  autor_mentorado_id: string | null;
  dupla_id: string | null;
  categoria: ChamadoCategoria;
  descricao_outro: string | null;
  assunto: string;
  mensagem: string | null;
  status: ChamadoStatus;
  atribuido_a: string | null;
  origem: ChamadoOrigem;
  registro_id: string | null;
  avaliacao_id: string | null;
  created_at: string;
  updated_at: string;
  resolvido_em: string | null;
  resolvido_por: string | null;
  resolucao_resumo: string | null;
};

/** Linha da view `chamados_fila` (0084) — o staff vê a fila inteira; pro
 *  auxiliar executivo os chamados de plataforma chegam mascarados
 *  (restrito=true: protocolo, categoria, estado e idade — molde do mock). */
export type ChamadoFila = Omit<
  Chamado,
  | "autor_id" | "autor_mentorado_id" | "dupla_id" | "atribuido_a"
  | "resolvido_por" | "resolucao_resumo" | "assunto" | "mensagem"
  | "descricao_outro" | "registro_id" | "avaliacao_id"
> & {
  assunto: string | null;
  mensagem: string | null;
  descricao_outro: string | null;
  autor_id: string | null;
  autor_mentorado_id: string | null;
  dupla_id: string | null;
  atribuido_a: string | null;
  resolvido_por: string | null;
  resolucao_resumo: string | null;
  registro_id: string | null;
  avaliacao_id: string | null;
  restrito: boolean;
};

/** Item de fila/detalhe enriquecido pela query — nomes resolvidos pra não
 *  fazer N+1 na lista. */
export type ChamadoFilaItem = ChamadoFila & {
  autor_nome: string | null;
  autor_papel: string | null;
  atribuido_nome: string | null;
  contexto: string | null; // "Encontro 4 · Ana" — origem+dupla resumidos
  /** Nome do mentorado da dupla vinculada (chamados.dupla_id) — null sem
   *  dupla, quando restrito, ou quando a RLS não entrega a dupla. */
  mentorado_nome: string | null;
  /** Só o recorte do autor preenche (504): existe atualização pública da
   *  equipe na trilha — a prova real de "respondeu" (atribuição e status
   *  não são resposta). Staff e a leitura avulsa deixam undefined. */
  tem_resposta_equipe?: boolean;
};

export type ChamadoAtualizacao = {
  id: string;
  chamado_id: string;
  autor_id: string | null; // null = evento de sistema
  tipo: "publica" | "sistema";
  texto: string;
  created_at: string;
  autor_nome?: string | null;
};

export type ChamadoComentario = {
  id: string;
  chamado_id: string;
  autor_id: string;
  texto: string;
  created_at: string;
  autor_nome?: string | null;
};

export type ChamadoAnexo = {
  id: string;
  chamado_id: string;
  path: string;
  nome: string;
  tamanho: number | null;
  mime: string | null;
  interno: boolean;
  created_by: string | null;
  created_at: string;
  autor_nome?: string | null;
};

/** Entry do timeline renderizado — público (autor vê), interno (só equipe)
 *  ou anexo. */
export type ChamadoTimelineItem =
  | { tipo: "sistema" | "publica"; item: ChamadoAtualizacao }
  | { tipo: "interno"; item: ChamadoComentario }
  | { tipo: "anexo"; item: ChamadoAnexo };

// ---------- trilha de especialista (0027) ----------

/** Os 5 encontros do guia do especialista — sem data fixa, o especialista agenda. */
export type EspecialistaEvento = {
  numero: number;
  titulo: string;
  foco: string | null;
};

/** Máquina de estados da solicitação v2 (0074). "Em aberto" pra dedup e CTAs
 *  = as três primeiras — uma negociação em curso ainda ocupa o pedido. */
export type SolicitacaoEspecialistaStatus =
  | "sugerida"
  | "aberta"
  | "aguardando_coord"
  | "contra_proposta"
  | "aceita"
  | "recusada"
  | "cancelada"
  | "expirada";

/** Demanda de especialista — pedido por sessão (0074): nasce do mentor
 *  DPP/coord (`origem` staff) ou do próprio jovem, e vira um encontro quando
 *  um especialista aceita um horário. `dupla_id` aponta pra dupla já formada
 *  quando o pedido é de sessão seguinte. */
export type SolicitacaoEspecialista = {
  id: string;
  mentorado_id: string;
  /** Dupla DPP de origem — null no pedido que o jovem abre sem dupla DPP
   *  (nasce 'aberta' no mural desde a 0158; a turma fica null). */
  dupla_dpp_id: string | null;
  /** O porquê da trilha (gate) — null nos pedidos do jovem (que trazem
   *  `motivo`) e nos pedidos de sessão seguinte de dupla já formada. */
  demanda: string | null;
  /** Motivo curto do pedido do jovem (0074) — convive com `demanda`. */
  motivo: string | null;
  /** Horário proposto na mesa — o do pedido do jovem ou o da última
   *  contra-proposta; o histórico completo mora em solicitacao_propostas. */
  slot_proposto: string | null;
  /** Quem abriu o pedido: staff (coord), o próprio jovem ou o mentor DPP
   *  ('mentor' nasce 'sugerida' e só vira pedido real na confirmação dele,
   *  0086). */
  origem: "staff" | "jovem" | "mentor";
  /** Turma da sessão — a da dupla DPP; null no pedido sem dupla DPP. */
  turma: string | null;
  /** Por que o especialista recusou (0074) — obrigatória na recusa. */
  justificativa_recusa: string | null;
  especialista_desejado_id: string | null;
  especialista_id: string | null;
  dupla_id: string | null;
  status: SolicitacaoEspecialistaStatus;
  /** Status com a expiração lazy aplicada (view, 0074): pedido ou proposta
   *  pendente com o slot no passado lê 'expirada' sem writer rodando. */
  status_efetivo?: SolicitacaoEspecialistaStatus;
  created_by: string | null;
  created_at: string;
  respondida_em: string | null;
  // embeds quando selecionados:
  mentorado?: { nome: string; nome_social?: string | null } | null;
  solicitante?: { nome: string; nome_social?: string | null } | null;
  especialista?: { nome: string; nome_social?: string | null } | null;
  /** Nome de quem recebeu o pedido direcionado — embed de profiles via
   *  especialista_desejado_id (null = broadcast pra todo especialista). */
  desejado?: { nome: string; nome_social?: string | null } | null;
  /** Nome do especialista engajado — coluna plana da view (0074); fallback
   *  quando o embed de profiles não resolve. */
  especialista_nome?: string | null;
  // ---------- colunas do mural (0037) — vêm da dupla de especialista
  // via join na view; null enquanto a trilha não fechou ----------
  /** O que a trilha devolveu pro PDM do jovem — o mentor DPP lê aqui. */
  devolutiva_pdm?: string | null;
  /** Quando a trilha de especialista fechou (dupla.encerrada_em). */
  trilha_encerrada_em?: string | null;
};

/** Uma rodada da negociação de horário (0074) — append-only: as RPCs
 *  contra_propor/aceitar escrevem, as partes e a coordenação leem. */
export type SolicitacaoProposta = {
  id: string;
  solicitacao_id: string;
  autor_id: string;
  slot_proposto: string;
  mensagem: string | null;
  created_at: string;
  /** embed de profiles via autor_id — quem falou por último na negociação. */
  autor?: { nome: string; nome_social?: string | null } | null;
};

// ---------- agenda real do especialista (0073) ----------

/** Janela semanal recorrente da agenda do especialista — `dia_semana` é o
 *  dow do Postgres (0=domingo … 6=sábado) e as horas são `time` de
 *  Brasília ("HH:mm:ss" como o PostgREST devolve). */
export type GradeJanela = {
  id: string;
  dia_semana: number;
  hora_inicio: string;
  hora_fim: string;
};

/** Exceção datada da grade: `bloqueio` rasga a disponibilidade no dia
 *  (viagem, prova), `extra` abre uma janela fora dela (sábado avulso). */
export type ExcecaoEspecialista = {
  id: string;
  /** "YYYY-MM-DD" — dia de Brasília a que a exceção se aplica. */
  data: string;
  hora_inicio: string;
  hora_fim: string;
  tipo: "bloqueio" | "extra";
};

// ---------- fechamento do ciclo (0037) ----------

/** As 4 chaves do rito de fechamento (guia DPP) — vocabulário fechado,
 *  espelha o CHECK encerramento_checklist_ok. A autoavaliação do mentor saiu
 *  do rito na REALIZA-236 (a leitura do ciclo é a 360º). */
export type EncerramentoChecklist = {
  feedback_final?: boolean;
  feedback_mutuo?: boolean;
  revisao_pdm?: boolean;
  avaliacao_360_enviada?: boolean;
};

/** Fechamento de uma dupla DPP — a row nasce pendente quando o último
 *  encontro conclui a jornada (0102) e vira decisão quando a coordenação
 *  registra o rito. */
export type Encerramento = {
  id: string;
  dupla_id: string;
  /** 'concluida' = jornada completa · 'encerrada' = fechamento antecipado ·
   *  'pendente' = rito aberto (último encontro já concluiu, decisão pendente;
   *  0156 trocou o NULL por valor explícito). */
  tipo: "concluida" | "encerrada" | "pendente";
  checklist: EncerramentoChecklist;
  /** Snapshot gerado dos dados da jornada no momento do fechamento. */
  resumo_jornada: string | null;
  decidido_por: string | null;
  created_at: string;
  /** embed `decidido:profiles!encerramentos_decidido_por_fkey(nome)`. */
  decidido?: { nome: string; nome_social?: string | null } | null;
};

// ---------- documentos & assinaturas (0033) ----------

export type SignatarioTipo = "profile" | "mentorado";

export type AssinaturaStatus = "pendente" | "assinado" | "revogado" | "expirado";

/** Metadados do documento — o corpo é renderizado em código por slug. */
export type DocumentoTemplate = {
  id: string;
  slug: string;
  titulo: string;
  versao: number;
  signatario: SignatarioTipo;
  ativo: boolean;
  created_at: string;
};

export type Endereco = {
  logradouro: string | null;
  numero: string | null;
  complemento: string | null;
  bairro: string | null;
  cidade: string | null;
  uf: string | null;
  cep: string | null;
  /** Endereço fora do Brasil: dispensa CEP/UF brasileiros quando true. */
  sem_cep_br?: boolean;
};

/** Dados civis capturados no ato da assinatura — imutável, vive no snapshot
 *  (não em profiles, que é legível por qualquer autenticado). No prefill da
 *  ficha os campos podem ser null — o que falta é exigido na assinatura. */
export type DadosCivis = {
  nome_civil: string | null;
  rg: string | null;
  cpf: string | null;
  data_nascimento: string | null;
  endereco: Endereco;
};

/** Responsável legal no cadastro do mentorado (0046) — mesmo shape que o
 *  snapshot da autorização guarda. */
export type ResponsavelCivis = DadosCivis & { parentesco: string | null };

/** Snapshot da autorização: quem é o jovem + dados civis do responsável. */
export type DadosAutorizacao = {
  mentorado_nome: string;
  responsavel: ResponsavelCivis;
};

export type Assinatura = {
  id: string;
  template_id: string;
  profile_id: string | null;
  mentorado_id: string | null;
  status: AssinaturaStatus;
  dados_snapshot: DadosCivis | DadosAutorizacao | null;
  token: string;
  token_expira_em: string | null;
  assinatura_texto: string | null;
  assinado_em: string | null;
  ip: string | null;
  user_agent: string | null;
  hash_documento: string | null;
  created_by: string | null;
  created_at: string;
  // embed quando selecionado:
  template?: Pick<
    DocumentoTemplate,
    "slug" | "titulo" | "versao" | "signatario"
  > | null;
};

/** Via pública por token — a RPC assinatura_completa_por_token (0053)
 *  devolve só este recorte da row: o que o PDF de evidências renderiza.
 *  Token, ids internos e created_by não saem do banco. */
export type AssinaturaVia = Pick<
  Assinatura,
  | "id"
  | "status"
  | "dados_snapshot"
  | "assinatura_texto"
  | "assinado_em"
  | "ip"
  | "user_agent"
  | "hash_documento"
> & { template?: Assinatura["template"] };

/** Resumo leve de uma assinatura — status por documento/pessoa pra aba
 *  /pessoas (quem assinou vs. quem não) sem carregar snapshot nem token. */
export type AssinaturaResumo = {
  id: string;
  profile_id: string | null;
  mentorado_id: string | null;
  status: AssinaturaStatus;
  assinado_em: string | null;
  /** prazo do link pendente — sem ele "enviada" pode ser link morto */
  token_expira_em: string | null;
  slug: string;
};

/** Documento do intake (RG, comprovante, currículo...) — documentos_pessoa
 *  (0054): N por pessoa, arquivo no bucket privado `documentos`, coord-only
 *  ponta a ponta (RLS + policy de storage pelo path). */
export type DocumentoPessoa = {
  id: string;
  profile_id: string | null;
  mentorado_id: string | null;
  tipo:
    | "rg"
    | "cpf"
    | "comprovante_residencia"
    | "comprovante_bancario"
    | "curriculo"
    | "outro";
  path: string;
  /** Nome original do arquivo no upload. */
  nome: string | null;
  created_by: string | null;
  created_at: string;
};

// ---------- /jovem (REALIZA-107/108) ----------
// Rows das views definer do jovem (0067/0070) — as únicas leituras de
// domínio que o papel mentorado faz fora de tabelas abertas (encontros,
// materiais, comunicados, notificacoes). Espelho 1:1 das colunas geradas
// em database.types.ts: todas nullable porque a view não declara NOT NULL.

import type { Database } from "./database.types";
import type { DuplaDesfecho } from "./dupla-desfecho";

/** Ficha do próprio jovem (view `jovem_perfil`) — mentorados.* do registro
 *  dele: programa (objetivos/escolaridade/ong) e contato do cadastro. Pessoa
 *  canônica segue em profiles; dados sensíveis (dados_civis/responsavel)
 *  chegam por aqui porque a view é definer e self-scoped. */
export type JovemPerfil = Database["public"]["Views"]["jovem_perfil"]["Row"];

/** Dupla do jovem (view `jovem_duplas`) — sem devolutiva_pdm nem nada de
 *  staff; mentor/supervisor vêm denormalizados (nome/social/avatar). */
export type JovemDupla = Database["public"]["Views"]["jovem_duplas"]["Row"];

/** Adulto de contato do jovem (view `jovem_contatos`) — mentor/supervisor
 *  das próprias duplas + coordenação. `papel` é o rótulo de exibição. */
export type JovemContato = Database["public"]["Views"]["jovem_contatos"]["Row"];

/** Combinado do jovem (view `jovem_encaminhamentos`, 0070) — o
 *  encaminhamento onde ele é o responsável; escrita só via
 *  marcar_combinado (pendente↔feito). */
export type JovemEncaminhamento =
  Database["public"]["Views"]["jovem_encaminhamentos"]["Row"];

/** Documento do jovem pra assinar/encaminhar (view `jovem_assinaturas`,
 *  0070) — token só pra formar o link /assinar/[token]; evidências
 *  (ip/ua/hash/snapshot) ficam fora da view. */
export type JovemAssinatura =
  Database["public"]["Views"]["jovem_assinaturas"]["Row"];

/** Colega de turma do jovem (view `mentorados_turma`, 0076) — só colegas
 *  COM conta (profile_id) que dividem turma de dupla; `whatsapp` vem null
 *  salvo quando o colega ligou `contato_compartilhado`. */
export type ColegaTurma =
  Database["public"]["Views"]["mentorados_turma"]["Row"];

/** Linha da view `jovem_especialistas` (0075, enriquecida em 0086) — o
 *  cardápio que o jovem vê pra direcionar o pedido de especialista.
 *  Contato direto NÃO entra (whatsapp/email/linkedin ficam fora da view)
 *  — o canal abre quando a dupla nasce, pelo jovem_contatos de sempre.
 *  Agenda vira `grade_resumo` com rótulos "dia + período" ("seg à tarde")
 *  — nunca slot exato. `vagas` alimenta o estado do card, não um contador
 *  visível. Tipo local: database.types.ts ainda não foi regenerado com a
 *  view. */
export type JovemEspecialista = {
  id: string;
  nome: string;
  nome_social: string | null;
  avatar_path: string | null;
  areas: string[] | null;
  bio: string | null;
  cargo: string | null;
  empresa: string | null;
  cidade: string | null;
  uf: string | null;
  voluntariado: string | null;
  experiencia_previa: string | null;
  formacao_externa: string | null;
  /** Rótulos "dia + período" derivados da grade — nunca horário exato. */
  grade_resumo: string[] | null;
  /** Vagas livres derivadas (capacidade_especialista − trilhas vivas). */
  vagas: number;
};

/** Devolutiva datada da trilha de especialista (0086) — o feed que devolve
 *  pro jovem ao longo do percurso; a entrega final segue em
 *  duplas.devolutiva_pdm. */
export type Devolutiva = {
  id: string;
  dupla_id: string;
  autor_id: string;
  autor?: { nome: string; nome_social?: string | null } | null;
  texto: string;
  created_at: string;
};

/** Linha da view `jovem_diretorio` (0239) — o diretório do programa que o
 *  jovem navega: adultos ativos com papel no programa, TODOS os jovens
 *  com conta (inclusive menores, com foto — decisão do lead 24/11) e o
 *  catálogo de especialistas. Contato direto não entra: whatsapp/e-mail
 *  seguem vindo das views de rede (`jovem_contatos`). Tipo local
 *  normalizado (o Row gerado é todo nullable). */
export type JovemDiretorioTipo = "adulto" | "jovem" | "especialista";

export type JovemDiretorioEntry = {
  id: string;
  tipo: JovemDiretorioTipo;
  nome: string;
  nome_social: string | null;
  avatar_path: string | null;
  /** Rótulo de papel que a view projeta — 'mentorado' pros jovens,
   *  role/app_role pros adultos, 'mentor_especialista' no braço catálogo. */
  papel: string | null;
  cidade: string | null;
  uf: string | null;
  interesses: string[] | null;
  areas: string[] | null;
  bio: string | null;
  cargo: string | null;
  empresa: string | null;
  experiencia_previa: string | null;
  formacao_externa: string | null;
  voluntariado: string | null;
  /** Rótulos "dia + período" da grade — só no braço catálogo. */
  grade_resumo: string[] | null;
  vagas: number | null;
  /** Marca da view — a página ainda repara pela rede resolvida (o
   *  distinct on (id) prefere a linha de catálogo e perde o true do
   *  braço adulto; ver lib/jovem-diretorio.ts). */
  minha_rede: boolean;
  minha_turma: boolean;
};

/** A pessoa que /jovem/pessoas/[id] resolve — sempre de uma fonte já
 *  autorizada: primeiro a existência no diretório (senão 404 sem vazar),
 *  depois o detalhe pela fonte mais rica (contato de dupla/coord →
 *  colega da turma → catálogo de especialista → projeção pública do
 *  diretório). Cada ramo carrega a projeção segura da view dele. */
export type JovemPessoa =
  | { tipo: "contato"; contato: JovemContato }
  | { tipo: "colega"; colega: ColegaTurma }
  | { tipo: "especialista"; especialista: JovemEspecialista }
  | { tipo: "diretorio"; entrada: JovemDiretorioEntry };

/** Projeção da trilha de especialista do mentorado pro mentor DPP — saída da
 *  RPC `trilha_do_jovem` (0092). Visibilidade COMPLETA (decisão out/2026):
 *  datas/estados das sessões, registro integral do especialista, ★ do jovem
 *  por sessão e devolutivas. Não carrega `link` (o DPP acompanha, não
 *  participa) nem os campos de avaliação que identificam o jovem além da
 *  nota (sentimento/comentário/temas/avancei/pedir_apoio). */
export type TrilhaJovemRegistro = {
  id: string;
  tema: string | null;
  ferramenta: string | null;
  atividades: string[] | null;
  avaliacao: string | null;
  dificuldade: string | null;
  dificuldade_detalhe: string | null;
  reflexoes: string | null;
  observacoes: string | null;
  proximo_passo: string | null;
  proximo_passo_detalhe: string | null;
  precisa_apoio: boolean | null;
  created_at: string;
  anexos: { nome: string; tamanho: number | null; mime: string | null }[];
};

export type TrilhaJovemSessao = {
  id: string;
  numero: number;
  data_hora: string | null;
  realizado_em: string | null;
  status: EncontroStatus;
  duracao_min: number | null;
  /** Por que a sessão foi remarcada — o DPP lê na própria dupla; aqui é o
   *  texto do especialista (não identifica o jovem). */
  motivo_reagendamento: string | null;
  /** ★ que o jovem deu à sessão — sempre projetada (decisão explícita). */
  estrelas: number | null;
  registro: TrilhaJovemRegistro | null;
};

export type TrilhaJovemDevolutiva = {
  autor_nome: string | null;
  texto: string;
  created_at: string;
};

export type TrilhaJovem = {
  dupla_id: string;
  especialista_nome: string | null;
  demanda: string | null;
  status: DuplaStatus;
  iniciada_em: string | null;
  encerrada_em: string | null;
  motivo_encerramento: string | null;
  devolutiva_pdm: string | null;
  sessoes: TrilhaJovemSessao[];
  devolutivas: TrilhaJovemDevolutiva[];
};

/** turma_inscricoes (0111, REALIZA-167) — quem pertence à turma SEM estar em
 *  dupla: mentor importado aguardando vaga, jovem inscrito sem matching. XOR
 *  profile_id/mentorado_id é garantido por CHECK no banco; `papel_esperado`
 *  denormaliza o lado pra leitura rápida. Não confundir com profile_papeis.
 *  escopo_turma (papel de staff) nem duplas.turma (a dupla formada). */
export type TurmaInscricao = {
  id: string;
  turma: string;
  profile_id: string | null;
  mentorado_id: string | null;
  papel_esperado: "mentor" | "mentorado";
  /** aguardando = o que a fila do relatório mostra; formada = entrou em
   *  dupla (registro — a regra de exibição continua sendo "tem dupla ativa
   *  → some"); desistiu = sai da fila mas fica no histórico. */
  status: "aguardando" | "formada" | "desistiu";
  nota: string | null;
  created_by: string | null;
  created_at: string;
};
