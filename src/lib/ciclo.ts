import type {
  AppRole,
  CelulaDisponibilidade,
  ChamadoCategoria,
  ChamadoStatus,
  CicloEvento,
  CorRaca,
  Cronograma,
  DiaSemana,
  Dificuldade,
  Disponibilidade,
  DocumentoPessoa,
  Dupla,
  DuplaStatus,
  Encontro,
  EncontroStatus,
  Escolaridade,
  EspecialistaEvento,
  Genero,
  Periodo,
  PrefGeneroPar,
  Registro,
  SituacaoMentorado,
  Trilha,
} from "./types";
import { temPapel } from "./types";
import { turmaLonga } from "./turma";
import {
  JANELA_CHAMADA_DEPOIS_MS,
  encontrosPrevistos,
  type Previsto,
} from "./proximo-encontro";

export type Semaforo = "ok" | "atencao" | "risco";

// ---------- trilhas (0027) ----------

/** Encontros por trilha: DPP = 16 (calendário oficial), especialista
 *  = 5 (até 3 meses, sem datas fixas — o especialista agenda). */
export const TRILHA_LEN: Record<Trilha, number> = { dpp: 16, especialista: 5 };

/** Teto de encontros da dupla — null/undefined cai em DPP (todas as duplas
 *  anteriores à 0027 são DPP). */
export function maxEncontros(trilha: Trilha | null | undefined): number {
  return TRILHA_LEN[trilha ?? "dpp"];
}

export const TRILHA_LABEL: Record<Trilha, string> = {
  dpp: "DPP",
  especialista: "Especialista",
};

/** Passo do guia de uma trilha — forma unificada do CicloEvento (DPP, com
 *  data oficial no calendário) e do EspecialistaEvento (sem data: a dupla
 *  combina os 5 encontros dentro dos 3 meses). É o que a jornada, a ficha e
 *  a "sugestão do guia" do registro consomem. */
export type PassoGuia = {
  id: string;
  numero: number;
  titulo: string;
  /** Data oficial do ciclo (YYYY-MM-DD) — null na trilha especialista. */
  data: string | null;
  fase: string | null;
  /** Instrumentos sugeridos pelo guia (DPP) — vazio na especialista. */
  instrumentos: string[];
  /** Foco do encontro (trilha especialista) — complementa a sugestão do guia. */
  foco?: string | null;
  /** Nota operacional do cronograma oficial (0062) — só DPP tem. */
  observacao?: string | null;
};

/** Normaliza os passos da trilha: DPP vem de `ciclo_eventos` (encontros
 *  numerados, com data); especialista vem de `especialista_eventos` (sempre
 *  sem data — nunca inventar uma). */
export function passosDaTrilha(
  trilha: Trilha | null | undefined,
  eventos: CicloEvento[],
  especialista: EspecialistaEvento[] = []
): PassoGuia[] {
  if (trilha === "especialista") {
    return [...especialista]
      .sort((a, b) => a.numero - b.numero)
      .map((e) => ({
        id: `esp-${e.numero}`,
        numero: e.numero,
        titulo: e.titulo,
        data: null,
        fase: null,
        instrumentos: [],
        foco: e.foco,
      }));
  }
  return eventos
    .filter((e) => e.tipo === "encontro" && e.numero != null)
    .sort((a, b) => a.numero! - b.numero!)
    .map((e) => ({
      id: e.id,
      numero: e.numero!,
      titulo: e.titulo,
      data: e.data,
      fase: e.fase,
      instrumentos: e.instrumentos,
      observacao: e.observacao,
    }));
}

/** Números cobertos por uma regularização viva da dupla (031). Anulação
 *  desfaz o overlay inteiro. A estrutura de origem já deve trazer só a
 *  interseção validada com o snapshot S0 (ver `DuplaRegularizacao`); o domínio
 *  puro não conhece o D0, então `numerosValidos` é a defesa disponível quando
 *  o chamador conhece os passos da trilha/calendário — número fora dele é
 *  ignorado em vez de marcar row, jornada ou fila por erro de integração. */
export function numerosRegularizadosDaDupla(
  dupla: Pick<Dupla, "regularizacao">,
  numerosValidos?: Iterable<number>
): Set<number> {
  const reg = dupla.regularizacao;
  if (!reg || reg.anulada_em) return new Set();
  const validos = numerosValidos == null ? null : new Set(numerosValidos);
  return new Set(
    reg.numeros.filter(
      (n) =>
        Number.isInteger(n) &&
        n > 0 &&
        (validos == null || validos.has(n))
    )
  );
}

/** Enriquecedor puro do overlay: devolve as rows da dupla com a marca
 *  `regularizado` quando o número está na regularização viva. Não cria row,
 *  registro, clone nem conteúdo — só anota o dado já recebido na `Dupla`.
 *  Consumidores operacionais de rows devem passar por aqui, nunca ler
 *  `dupla.encontros` cru quando a régua depende do overlay. */
export function encontrosComRegularizacao(
  dupla: Dupla,
  numerosValidos?: Iterable<number>
): Encontro[] {
  const numeros = numerosRegularizadosDaDupla(dupla, numerosValidos);
  if (numeros.size === 0) return dupla.encontros;
  return dupla.encontros.map((e) =>
    numeros.has(e.numero) ? { ...e, regularizado: true } : e
  );
}

/** Overlay dos leitores operacionais: a trilha de especialista fica fora
 *  porque seus números são ordinais de tentativa, não passos do calendário
 *  DPP congelados no S0. Se essa decisão de campanha mudar, muda aqui e na
 *  régua central junto. */
export function encontrosOperacionaisComRegularizacao(
  dupla: Dupla,
  numerosValidos?: Iterable<number>
): Encontro[] {
  return encontrosComRegularizacao(
    dupla,
    dupla.trilha === "especialista" ? [] : numerosValidos
  );
}

/** Passos do guia que a MESMA sessão física pode cobrir junto do registro
 *  atual ("cobriu mais de um encontro", 007 US11). A ficha e a action
 *  compartilham esta régua — o checkbox nunca oferece o que o servidor
 *  recusaria:
 *   - nem o próprio nº nem o último do ciclo: fechar a jornada segue gesto
 *     próprio do mentor (mesma fronteira do retroativo do jovem, 0207);
 *   - sem row: só passo oficial já vencido — nascer realizado antes da data
 *     do guia pularia o gating da jornada (régua da 0208);
 *   - com row: agendado/remarcado vencido confirma a sessão (futuro fica de
 *     fora — cobrir não é desmarcação silenciosa); realizado sem registro
 *     recebe só o follow-up; `nao_aconteceu`/`cancelado` são fatos que só o
 *     desfazer explícito reverte. */
export function passosCobertosCandidatos(
  passos: PassoGuia[],
  encontros: readonly {
    numero: number;
    status: EncontroStatus;
    data_hora: string | null;
    sessao_id?: string | null;
    registro?: ConteudoRegistro | null;
    regularizado?: boolean;
  }[],
  numeroAtual: number,
  agora: Date,
  /** sessao_id do encontro do registro (sessão planejada, 018): a sessão
   *  combinada é grupo fechado — row de OUTRO grupo não migra (o servidor
   *  recusa com aviso), então nem candidato ela é. */
  sessaoIdAtual?: string | null
): PassoGuia[] {
  const maxNumero = passos.reduce((m, p) => Math.max(m, p.numero), 0);
  const hoje = agora.toISOString().slice(0, 10);
  // passo já coberto pelo registro de uma sessão anterior está FEITO — não
  // volta como candidato de uma sessão nova
  const cobertos = cobertosDaDupla(encontros);
  return passos.filter((p) => {
    if (p.numero === numeroAtual || p.numero >= maxNumero) return false;
    if (cobertos.has(p.numero)) return false;
    const enc = encontros.find((e) => e.numero === p.numero);
    if (enc?.regularizado) return false;
    if (!enc) return p.data != null && p.data <= hoje;
    if (enc.sessao_id && enc.sessao_id !== (sessaoIdAtual ?? null))
      return false;
    if (enc.status === "agendado" || enc.status === "remarcado") {
      // "a combinar" (sem data) é compromisso aberto, não futuro firmado —
      // a sessão confirma ele também; agendado futuro fica de fora porque
      // cobrir não é desmarcação silenciosa
      return enc.data_hora == null || new Date(enc.data_hora) <= agora;
    }
    return enc.status === "realizado" && !encontroTemConteudo(enc, cobertos);
  });
}

/** Decisões de recesso que de fato MUDAM o vigente (519). A RPC
 *  `declarar_recesso` é upsert cego: regravar a mesma resposta
 *  sobrescreveria `declarado_por`/`declarado_em` e roubaria a autoria de
 *  quem decidiu antes. Ausente no vigente = nunca declarado → viaja. */
export function recessosAlterados<
  T extends { cicloEventoId: string; usa: boolean },
>(
  vigentes: readonly { ciclo_evento_id: string; usa: boolean }[],
  decisoes: readonly T[]
): T[] {
  const mapa = new Map(vigentes.map((r) => [r.ciclo_evento_id, r.usa]));
  return decisoes.filter((d) => mapa.get(d.cicloEventoId) !== d.usa);
}

/** A sessão do grupo já saiu marcada? (519 — guarda da aplicação
 *  idempotente por grupo): "mesma" = todos os números com um sessao_id
 *  só e a MESMA data pedida (retry puro, devolve a existente);
 *  "outra_data" = o grupo existe mas a data pedida difere (a RPC
 *  remintaria o sessao_id — remarcar é pela linha do encontro); null =
 *  ainda não aplicada ou aplicação parcial/inconsistente. */
export function sessaoJaAplicada(
  encontros: readonly {
    numero: number;
    sessao_id?: string | null;
    data_hora?: string | null;
  }[],
  numeros: readonly number[],
  dataHora: string
): "mesma" | "outra_data" | null {
  const membros = encontros.filter((e) => numeros.includes(e.numero));
  const comSessao = membros.filter((e) => e.sessao_id != null);
  const sessoes = new Set(comSessao.map((e) => e.sessao_id));
  if (sessoes.size !== 1 || comSessao.length !== numeros.length) return null;
  const pedida = new Date(dataHora).getTime();
  return comSessao.every(
    (e) => e.data_hora != null && new Date(e.data_hora).getTime() === pedida
  )
    ? "mesma"
    : "outra_data";
}

// opções do form "Avaliação de Encontro Semanal - Mentores"
export const ATIVIDADES_ENCONTRO = [
  "Conversa de acompanhamento",
  "Orientação individual",
  "Atividade prática",
  "Desenvolvimento de competência",
  "Acompanhamento de atividade/tarefa",
  "Identificação de dificuldades",
  "Orientação profissional",
] as const;

export const AVALIACAO_LABEL: Record<string, string> = {
  excelente: "Excelente",
  boa: "Boa",
  regular: "Regular",
  baixa: "Baixa",
};

export const DIFICULDADE_LABEL: Record<Dificuldade, string> = {
  nenhuma: "Nenhuma",
  aprendizagem: "aprendizagem",
  participacao: "participação",
  comportamental: "comportamental",
  organizacao: "organização/rotina",
  outro: "outra",
};

export const PROXIMO_PASSO_LABEL: Record<string, string> = {
  continuar: "Continuar o acompanhamento normalmente",
  reforcar: "Reforçar o conteúdo/atividade",
  novo_feedback: "Realizar novo feedback",
  acompanhar_de_perto: "Fazer um acompanhamento mais próximo",
  conversa_individual: "Conversar individualmente com o mentorado",
  outro: "Outro",
};

// ---------- avaliação estrela do jovem (0071 / D4) ----------
// Vocabulário do app — o banco guarda chaves estáveis (avancei tem CHECK;
// sentimento/temas são texto livre lá, mas a única escritora é a action,
// então fechar o léxico aqui mantém leitura e agregados consistentes).
// NÃO misturar com registros.avaliacao (4-pt do mentor) nem avaliacao_360.

/** "Como você se sentiu no encontro?" — escala de conforto, não de nota:
 *  a estrela já cobre o julgamento; aqui o jovem nomeia a sensação. */
export const SENTIMENTO_AVALIACAO = [
  { value: "muito_bem", label: "Muito bem" },
  { value: "bem", label: "Bem" },
  { value: "mais_ou_menos", label: "Mais ou menos" },
  { value: "desconfortavel", label: "Desconfortável" },
  { value: "mal", label: "Mal" },
] as const;

export const SENTIMENTO_AVALIACAO_LABEL: Record<string, string> =
  Object.fromEntries(SENTIMENTO_AVALIACAO.map((o) => [o.value, o.label]));

/** "Você sente que avançou no que combinou?" — os 3 valores são o CHECK
 *  avancei do banco (0071). */
export const AVANCEI_AVALIACAO = [
  { value: "sim", label: "Sim, avancei" },
  { value: "um_pouco", label: "Um pouco" },
  { value: "nao", label: "Ainda não" },
] as const;

export const AVANCEI_AVALIACAO_LABEL: Record<string, string> =
  Object.fromEntries(AVANCEI_AVALIACAO.map((o) => [o.value, o.label]));

/** "Sobre o que vocês conversaram?" — multiescolha dos temas do PDM e do
 *  cotidiano. `outro` cobre o que a lista não prevê (o comentário detalha). */
export const TEMAS_AVALIACAO = [
  { value: "pdm", label: "Projeto de vida (PDM)" },
  { value: "estudos", label: "Escola e estudos" },
  { value: "carreira", label: "Carreira e futuro" },
  { value: "familia", label: "Família" },
  { value: "relacionamentos", label: "Amizades e relacionamentos" },
  { value: "bem_estar", label: "Saúde e bem-estar" },
  { value: "dinheiro", label: "Dinheiro" },
  { value: "hobbies", label: "Tempo livre e hobbies" },
  { value: "outro", label: "Outro assunto" },
] as const;

export const TEMA_AVALIACAO_LABEL: Record<string, string> =
  Object.fromEntries(TEMAS_AVALIACAO.map((o) => [o.value, o.label]));

/** Traduz a chave técnica do tema (ex.: "pdm", "bem_estar") para o rótulo
 *  da avaliação; texto livre ou chave desconhecida volta como veio. */
export function rotuloTemaAvaliacao(tema: string): string {
  return TEMA_AVALIACAO_LABEL[tema] ?? tema;
}

/** Texto curto da nota em estrelas — aria-label e resumo pra quem lê a
 *  avaliação (coord, jovem, especialista). "3 de 5 estrelas". */
export const estrelasTexto = (n: number): string =>
  `${n} de 5 ${n === 1 ? "estrela" : "estrelas"}`;

/** Motivos de remarcação — `value` é a chave estável do form; `label` é o texto
 *  canônico gravado em encontros.motivo_reagendamento (auditável, sem enum no banco). */
export const MOTIVOS_REAGENDAMENTO = [
  { value: "ausencia_mentorado", label: "Ausência do mentorado" },
  { value: "ausencia_mentor", label: "Ausência do mentor" },
  { value: "conflito", label: "Conflito de agenda" },
  { value: "imprevisto", label: "Doença ou imprevisto" },
  { value: "outro", label: "Outro motivo" },
] as const;

// ---------- remanejamento de dupla (0063/0064) ----------

/** Lado da dupla que sai no remanejo — o mesmo vocabulário do RPC
 *  rematch_dupla (0064). A action valida antes de chamar. */
export type LadoRemanejo = "mentor" | "mentorado";

/** Categorias de motivo do select do dialog — "outro" exige o detalhe
 *  (uma categoria vazia não diz nada na ficha de quem sai). O texto que vai
 *  pro banco é composto por `motivoRemanejo`, não pelo value. */
export const MOTIVOS_REMANEJO = [
  { value: "desistencia", label: "Desistência" },
  { value: "remanejo", label: "Remanejo pra outra dupla" },
  { value: "realinhamento", label: "Realinhamento do programa" },
  { value: "outro", label: "Outro motivo" },
] as const;

/** Texto do motivo gravado na nota de saída (o RPC prefixa data +
 *  "remanejamento"). Categoria conhecida vira "Rótulo — detalhe" (ou só o
 *  rótulo sem detalhe); "outro" e categoria desconhecida mandam o texto
 *  livre — vazio devolve null, que o dialog/action tratam como "falta o
 *  porquê". */
export function motivoRemanejo(
  categoria: string,
  detalhe: string
): string | null {
  const texto = detalhe.trim();
  const cat = MOTIVOS_REMANEJO.find((m) => m.value === categoria);
  if (!cat || cat.value === "outro") return texto || null;
  return texto ? `${cat.label}: ${texto}` : cat.label;
}

/** Resumo do que o remanejo faz — "Ana + Bia → Ana + Célia" — exibido no
 *  dialog ANTES de confirmar (a troca é irreversível: a dupla antiga
 *  encerra). Null até o novo membro estar escolhido. */
export function resumoRemanejo(
  nomes: { mentor: string; mentorado: string },
  lado: LadoRemanejo,
  novoNome: string | null | undefined
): { antes: string; depois: string } | null {
  if (!novoNome) return null;
  const antes = `${nomes.mentor} + ${nomes.mentorado}`;
  const depois =
    lado === "mentor"
      ? `${novoNome} + ${nomes.mentorado}`
      : `${nomes.mentor} + ${novoNome}`;
  return { antes, depois };
}

// ---------- saída de mentorado (0077) ----------

/** Rótulo da situação do cadastro. 'ativo' quase nunca é exibido (é o
 *  normal); os chips/badges usam os outros dois valores. */
export const SITUACAO_MENTORADO_LABEL: Record<SituacaoMentorado, string> = {
  ativo: "No programa",
  desistente: "Desistente",
  concluido: "Concluiu o programa",
};

/** Fora do programa = saiu antes do fim ou concluiu a jornada (0077).
 *  Tolerante a campo ausente — select parcial/persona demo sem a coluna
 *  lê como 'ativo'. */
export const foraDoPrograma = (m: {
  situacao?: SituacaoMentorado | null;
}): boolean => m.situacao != null && m.situacao !== "ativo";

/** Motivos de saída do select do dialog — `value` é a chave estável do
 *  form; `label` é o texto canônico gravado em mentorados.motivo_saida
 *  (auditável, sem enum no banco — mesmo esquema do motivoRemanejo).
 *  'concluido' não tem preset: a conclusão se explica sozinha, o campo
 *  vira detalhe livre opcional. */
export const MOTIVOS_SAIDA = [
  { value: "desistencia", label: "Desistiu do programa" },
  { value: "mudou_cidade", label: "Mudou de cidade" },
  { value: "sem_contato", label: "Perdemos o contato" },
  { value: "pessoal_familiar", label: "Motivos pessoais ou familiares" },
  { value: "outro", label: "Outro motivo" },
] as const;

/** Texto gravado em motivo_saida. Categoria conhecida vira "Rótulo —
 *  detalhe" (ou só o rótulo sem detalhe); "outro" e categoria desconhecida
 *  mandam o texto livre — vazio devolve null, que o dialog trata como
 *  "falta o porquê" (desistente exige motivo; concluído não). */
export function motivoSaida(
  categoria: string,
  detalhe: string
): string | null {
  const texto = detalhe.trim();
  const cat = MOTIVOS_SAIDA.find((m) => m.value === categoria);
  if (!cat || cat.value === "outro") return texto || null;
  return texto ? `${cat.label}: ${texto}` : cat.label;
}

// ---------- matching/cadastro (0034) ----------
// labels dos enums novos — espelham os CHECKs da migration 0034

/** Vocabulário fechado dos CHECKs da 0034 — a mesma lista serve pra validar
 *  no server action antes de gravar (erro claro em vez de 23514). */
export const GENEROS = [
  "feminino", "masculino", "nao_binario", "outro", "prefiro_nao_dizer",
] as const satisfies readonly Genero[];
export const PREF_GENEROS = ["feminino", "masculino", "indiferente"] as const satisfies readonly PrefGeneroPar[];
export const ESCOLARIDADES = [
  "fundamental", "medio", "tecnico", "superior_incompleto", "superior", "pos",
] as const satisfies readonly Escolaridade[];
export const COR_RACAS = [
  "branca", "negra", "parda", "amarela", "indigena", "outro",
  "prefiro_nao_dizer",
] as const satisfies readonly CorRaca[];
export const DIAS_SEMANA = ["seg", "ter", "qua", "qui", "sex", "sab", "dom"] as const satisfies readonly DiaSemana[];
export const PERIODOS = ["manha", "tarde", "noite"] as const satisfies readonly Periodo[];

/** Sentinela dos Selects opcionais ("Não informado") — a action trata como
 *  vazio (mesmo contrato do `__nenhum` de supervisor nos dialogs de dupla).
 *  Mora no domínio porque server actions também leem (campos-pessoais
 *  reexporta pros forms de client). */
export const SENTINEL_VAZIO = "__nenhum";

export const GENERO_LABELS: Record<Genero, string> = {
  feminino: "Feminino",
  masculino: "Masculino",
  nao_binario: "Não-binário",
  outro: "Outro",
  prefiro_nao_dizer: "Prefiro não dizer",
};

/** Preferência de gênero do par — "indiferente" vira "Sem preferência" na UI. */
export const PREF_GENERO_LABELS: Record<PrefGeneroPar, string> = {
  feminino: "Feminino",
  masculino: "Masculino",
  indiferente: "Sem preferência",
};

export const ESCOLARIDADE_LABELS: Record<Escolaridade, string> = {
  fundamental: "Ensino fundamental",
  medio: "Ensino médio",
  tecnico: "Ensino técnico",
  superior_incompleto: "Superior incompleto",
  superior: "Superior completo",
  pos: "Pós-graduação",
};

export const COR_RACA_LABELS: Record<CorRaca, string> = {
  branca: "Branca",
  negra: "Negra",
  parda: "Parda",
  amarela: "Amarela",
  indigena: "Indígena",
  outro: "Outro",
  prefiro_nao_dizer: "Prefiro não dizer",
};

/** Tipos de documento do intake (documentos_pessoa, 0054). */
export const DOCUMENTO_PESSOA_TIPOS = [
  "rg", "cpf", "comprovante_residencia", "comprovante_bancario",
  "curriculo", "outro",
] as const satisfies readonly DocumentoPessoa["tipo"][];

export const DOCUMENTO_PESSOA_TIPO_LABELS: Record<DocumentoPessoa["tipo"], string> = {
  rg: "RG / CNH",
  cpf: "CPF",
  comprovante_residencia: "Comprovante de residência",
  comprovante_bancario: "Comprovante bancário",
  curriculo: "Currículo",
  outro: "Outro",
};

/** Grade de disponibilidade (mentor_profiles.disponibilidade) — dias na
 *  ordem seg→dom pra iterar direto no checkbox/grade semanal. */
export const DIAS_SEMANA_LABELS: Record<DiaSemana, string> = {
  seg: "Segunda",
  ter: "Terça",
  qua: "Quarta",
  qui: "Quinta",
  sex: "Sexta",
  sab: "Sábado",
  dom: "Domingo",
};

export const PERIODOS_LABELS: Record<Periodo, string> = {
  manha: "Manhã",
  tarde: "Tarde",
  noite: "Noite",
};

/** Sigla do dia pros headers da matriz de disponibilidade — a forma longa
 *  é dos textos/aria-labels; na coluna da grade só cabe a curta. */
export const DIAS_SEMANA_CURTOS: Record<DiaSemana, string> = {
  seg: "Seg",
  ter: "Ter",
  qua: "Qua",
  qui: "Qui",
  sex: "Sex",
  sab: "Sáb",
  dom: "Dom",
};

/** Siglas pra select de UF — o banco guarda char(2) maiúsculo (CHECK). */
export const UFS = [
  "AC", "AL", "AM", "AP", "BA", "CE", "DF", "ES", "GO", "MA", "MG", "MS",
  "MT", "PA", "PB", "PE", "PI", "PR", "RJ", "RN", "RO", "RR", "RS", "SC",
  "SE", "SP", "TO",
] as const;

/** Sugestões do TagInput de interesses (ficha da coordenação, onboarding e
 *  /perfil) — mistura de temas de jovem e de mentor, o campo aceita digitação
 *  livre. O teto (20 itens / 60 chars por tag) é o CHECK interesses_ok (0034). */
export const INTERESSES_SUGESTOES = [
  "esportes",
  "música",
  "leitura",
  "jogos e games",
  "tecnologia",
  "arte e desenho",
  "empreendedorismo",
  "finanças pessoais",
  "educação",
  "carreira",
  "idiomas",
  "escrita",
  "voluntariado",
  "ciência",
  "culinária",
];

/** A forma de conjuntos (legada, pré-0100) expandida pra células —
 *  {"dias":["seg"],"periodos":["noite"]} vira (seg,noite). `periodos`
 *  vazio/ausente vale "o dia inteiro": a régua histórica era dia marcado
 *  sem recorte = qualquer horário, então expande pras 3 células do dia.
 *  Entradas fora do vocabulário são descartadas; sem célula nenhuma,
 *  devolve null ("não informado"), nunca esqueleto vazio. */
export function disponibilidadeDeConjuntos(
  dias: readonly DiaSemana[],
  periodos: readonly Periodo[]
): Disponibilidade | null {
  const celulas: CelulaDisponibilidade[] = [];
  const vistos = new Set<string>();
  const ps = periodos.length ? periodos : PERIODOS;
  for (const dia of dias) {
    if (!(DIAS_SEMANA as readonly string[]).includes(dia)) continue;
    for (const periodo of ps) {
      if (!(PERIODOS as readonly string[]).includes(periodo)) continue;
      const chave = `${dia}:${periodo}`;
      if (vistos.has(chave)) continue;
      vistos.add(chave);
      celulas.push({ dia, periodo });
    }
  }
  return celulas.length ? { celulas } : null;
}

/** Células de uma grade, tolerante às duas formas — a coluna é jsonb e a
 *  janela de deploy pode misturar {dias,periodos} (legada) com {celulas}
 *  (canônica): ler o legado sem normalizar devolveria "sem grade". */
export function celulasDe(
  d: Disponibilidade | null | undefined
): CelulaDisponibilidade[] {
  if (!d) return [];
  const cel = (d as { celulas?: unknown }).celulas;
  if (Array.isArray(cel)) {
    const out: CelulaDisponibilidade[] = [];
    const vistos = new Set<string>();
    for (const c of cel) {
      const dia = String((c as CelulaDisponibilidade | null)?.dia ?? "");
      const periodo = String(
        (c as CelulaDisponibilidade | null)?.periodo ?? ""
      );
      if (
        !(DIAS_SEMANA as readonly string[]).includes(dia) ||
        !(PERIODOS as readonly string[]).includes(periodo)
      )
        continue;
      const chave = `${dia}:${periodo}`;
      if (vistos.has(chave)) continue;
      vistos.add(chave);
      out.push({ dia: dia as DiaSemana, periodo: periodo as Periodo });
    }
    return out;
  }
  const legado = d as { dias?: DiaSemana[]; periodos?: Periodo[] };
  return (
    disponibilidadeDeConjuntos(legado.dias ?? [], legado.periodos ?? [])
      ?.celulas ?? []
  );
}

/** Grade semanal — JSON {"celulas":[{"dia":"seg","periodo":"manha"}]}
 *  (canônica, 0100) ou a forma legada {"dias":[],"periodos":[]}, que
 *  expande pelo disponibilidadeDeConjuntos. Valida contra o mesmo
 *  vocabulário do CHECK disponibilidade_ok; vazio ou grade sem nada
 *  marcado vira null ("não informado"), nunca esqueleto vazio. */
export function parseDisponibilidade(
  raw: string
): Disponibilidade | null | { error: string } {
  const v = raw.trim();
  if (!v) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(v);
  } catch {
    return { error: "A disponibilidade chegou num formato inválido." };
  }
  const d = parsed as {
    celulas?: unknown;
    dias?: unknown;
    periodos?: unknown;
  } | null;
  if (Array.isArray(d?.celulas)) {
    const celulas: CelulaDisponibilidade[] = [];
    const vistos = new Set<string>();
    for (const c of d.celulas) {
      const dia = String((c as CelulaDisponibilidade | null)?.dia ?? "");
      const periodo = String(
        (c as CelulaDisponibilidade | null)?.periodo ?? ""
      );
      if (
        !(DIAS_SEMANA as readonly string[]).includes(dia) ||
        !(PERIODOS as readonly string[]).includes(periodo)
      )
        continue;
      const chave = `${dia}:${periodo}`;
      if (vistos.has(chave)) continue;
      vistos.add(chave);
      celulas.push({ dia: dia as DiaSemana, periodo: periodo as Periodo });
    }
    return celulas.length ? { celulas } : null;
  }
  const dias = (Array.isArray(d?.dias) ? d.dias.map(String) : []).filter(
    (x): x is DiaSemana => (DIAS_SEMANA as readonly string[]).includes(x)
  );
  const periodos = (
    Array.isArray(d?.periodos) ? d.periodos.map(String) : []
  ).filter((x): x is Periodo =>
    (PERIODOS as readonly string[]).includes(x)
  );
  return disponibilidadeDeConjuntos(dias, periodos);
}

/** Junta lista em pt-BR: "a", "a e b", "a, b e c". */
function juntaLista(l: string[]): string {
  return l.length <= 1
    ? (l[0] ?? "")
    : `${l.slice(0, -1).join(", ")} e ${l.at(-1)}`;
}

/** "Segunda a Sexta" pra faixas contíguas de 3+ dias; os soltos e pares
 *  listam por extenso ("Terça e Quinta"). `dias` na ordem seg→dom. */
function textoDias(dias: DiaSemana[]): string {
  const partes: string[] = [];
  let i = 0;
  while (i < dias.length) {
    let j = i;
    while (
      j + 1 < dias.length &&
      DIAS_SEMANA.indexOf(dias[j + 1]) === DIAS_SEMANA.indexOf(dias[j]) + 1
    )
      j++;
    if (j - i >= 2) {
      partes.push(
        `${DIAS_SEMANA_LABELS[dias[i]]} a ${DIAS_SEMANA_LABELS[dias[j]]}`
      );
    } else {
      partes.push(DIAS_SEMANA_LABELS[dias[i]]);
      if (j === i + 1) partes.push(DIAS_SEMANA_LABELS[dias[j]]);
    }
    i = j + 1;
  }
  return juntaLista(partes);
}

/** "à noite" / "às manhãs e tardes" / "o dia inteiro" — o recorte de
 *  períodos de um grupo de dias. */
function textoPeriodos(periodos: Periodo[]): string {
  if (periodos.length >= PERIODOS.length) return "o dia inteiro";
  const labels = periodos.map(
    (p) => PERIODOS_LABELS[p]?.toLocaleLowerCase("pt-BR") ?? p
  );
  if (periodos.length === 1) return `à ${labels[0]}`;
  // plural de cada período: "às tardes e noites" (não "às tarde e noite")
  const PLURAL: Record<string, string> = {
    manhã: "manhãs",
    tarde: "tardes",
    noite: "noites",
  };
  return `às ${juntaLista(labels.map((x) => PLURAL[x] ?? x))}`;
}

/** "Terça e Quinta à noite" — a grade semanal em frase curta (ficha de
 *  pessoa, board de matching). Dias que dividem a mesma combinação de
 *  períodos saem juntos: "Segunda a Sexta às manhãs e tardes · Sábado à
 *  manhã". Grade vazia/ausente devolve null. */
export function disponibilidadeTexto(
  d: Disponibilidade | null | undefined
): string | null {
  const celulas = celulasDe(d);
  if (!celulas.length) return null;
  const porDia = new Map<DiaSemana, Set<Periodo>>();
  for (const c of celulas) {
    const s = porDia.get(c.dia) ?? new Set<Periodo>();
    s.add(c.periodo);
    porDia.set(c.dia, s);
  }
  // um grupo por combinação de períodos — a forma comum (mesmos períodos
  // em todos os dias) continua compacta como antes
  const grupos = new Map<string, { periodos: Periodo[]; dias: DiaSemana[] }>();
  for (const dia of DIAS_SEMANA) {
    const set = porDia.get(dia);
    if (!set) continue;
    const periodos = PERIODOS.filter((p) => set.has(p));
    const chave = periodos.join("+");
    const g = grupos.get(chave) ?? { periodos, dias: [] };
    g.dias.push(dia);
    grupos.set(chave, g);
  }
  return [...grupos.values()]
    .map((g) => `${textoDias(g.dias)} ${textoPeriodos(g.periodos)}`)
    .join(" · ");
}

/** "seg".."dom" de uma data "YYYY-MM-DD" — o DiaSemana da grade de
 *  disponibilidade. Âncora no meio-dia, mesma regra de paraData: sem ela o
 *  fuso podia devolver o dia anterior. */
export function diaSemanaDe(iso: string): DiaSemana {
  // getDay() 0=dom — DIAS_SEMANA é seg=0, então +6 % 7 realinha (sem o mapa
  // paralelo "dom" caía fora do enum)
  return DIAS_SEMANA[(new Date(`${iso}T12:00:00`).getDay() + 6) % 7];
}

/** O dia da semana tem alguma célula marcada? Grade nula/sem célula no
 *  dia = não livre. */
export function disponibilidadeNoDia(
  d: Disponibilidade | null | undefined,
  dow: DiaSemana
): boolean {
  return celulasDe(d).some((c) => c.dia === dow);
}

/** A célula (dia, período) está marcada? — a leitura fina pro editor da
 *  grade e pros cruzamentos que o dia inteiro não resolve. */
export function disponibilidadeNoPeriodo(
  d: Disponibilidade | null | undefined,
  dia: DiaSemana,
  periodo: Periodo
): boolean {
  return celulasDe(d).some((c) => c.dia === dia && c.periodo === periodo);
}

/** Períodos marcados num dia, na ordem manhã→noite — a agenda usa o
 *  primeiro pra sugerir o horário padrão do encontro. */
export function periodosNoDia(
  d: Disponibilidade | null | undefined,
  dow: DiaSemana
): Periodo[] {
  const marcados = new Set(
    celulasDe(d).flatMap((c) => (c.dia === dow ? [c.periodo] : []))
  );
  return PERIODOS.filter((p) => marcados.has(p));
}

/** A grade não serve pro cruzamento? (REALIZA-114) — vazia = null ou sem
 *  nenhuma célula: a agenda cai em "nenhum horário em comum" como se ela
 *  não existisse. É a régua do lembrete permanente no /jovem e do badge
 *  "pendente" do /jovem/perfil. */
export function disponibilidadeVazia(
  d: Disponibilidade | null | undefined
): boolean {
  return !celulasDe(d).length;
}

/** Células idênticas nas duas grades (mesmo dia E mesmo período) — o
 *  cruzamento honesto do modelo de células: "ele ter de manhã, ela ter à
 *  noite" não encaixa. Devolvidas na ordem canônica (seg→dom, manhã→noite)
 *  pro motivo do matching e o "coincidem em" do AfinidadePar. */
export function celulasComuns(
  a: Disponibilidade | null | undefined,
  b: Disponibilidade | null | undefined
): CelulaDisponibilidade[] {
  const setA = new Set(celulasDe(a).map((c) => `${c.dia}:${c.periodo}`));
  const setB = new Set(celulasDe(b).map((c) => `${c.dia}:${c.periodo}`));
  const comuns: CelulaDisponibilidade[] = [];
  for (const dia of DIAS_SEMANA) {
    for (const periodo of PERIODOS) {
      const chave = `${dia}:${periodo}`;
      if (setA.has(chave) && setB.has(chave)) comuns.push({ dia, periodo });
    }
  }
  return comuns;
}

/** Grade de preferência do plano (519): a interseção REAL — só existe
 *  quando os DOIS lados marcaram períodos livres. Um lado só não é "em
 *  comum": devolve null e a simulação roda sem grade até a outra chegar,
 *  em vez de sugerir dias sem o outro lado ter opinado. */
export function gradeCombinada(
  mentor: Disponibilidade | null | undefined,
  jovem: Disponibilidade | null | undefined
): Disponibilidade | null {
  const celM = celulasDe(mentor);
  const celJ = celulasDe(jovem);
  if (!celM.length || !celJ.length) return null;
  const comuns = celulasComuns(mentor, jovem);
  return comuns.length ? { celulas: comuns } : null;
}

/** As duas grades têm alguma célula em comum? — a régua do score de
 *  afinidade do remanejo sugerido (REALIZA-115), mesma do overlay da
 *  agenda. */
export function celulasCruzam(
  a: Disponibilidade | null | undefined,
  b: Disponibilidade | null | undefined
): boolean {
  return celulasComuns(a, b).length > 0;
}

/** Cruzamento das grades do mentor × mentorados num dia da semana — a regra
 *  do overlay da agenda (REALIZA-24). "ambos" exige célula em comum NO DIA:
 *  o mentor E algum jovem livres no mesmo (dia, período) — mentor livre
 *  qui de manhã e jovem livre qui à noite não se encontram. O jovem livre
 *  sem encaixe ainda conta como "jovem" (ele está livre, só incompatível).
 *  Ordem: ambos > mentor > jovem > nenhum. */
export function cruzamentoDisponibilidade(
  mentor: Disponibilidade | null | undefined,
  jovens: (Disponibilidade | null | undefined)[],
  dow: DiaSemana
): "nenhum" | "mentor" | "jovem" | "ambos" {
  const periodosMentor = new Set(periodosNoDia(mentor, dow));
  const jovensLivres = jovens.filter((j) => disponibilidadeNoDia(j, dow));
  if (
    periodosMentor.size > 0 &&
    jovensLivres.some((j) =>
      periodosNoDia(j, dow).some((p) => periodosMentor.has(p))
    )
  )
    return "ambos";
  if (periodosMentor.size > 0) return "mentor";
  if (jovensLivres.length > 0) return "jovem";
  return "nenhum";
}

/** Janela horária de cada período da grade — convenção do programa, não
 *  dado do banco: "manhã/tarde/noite" vira faixas fixas de hora pra visão de
 *  grade (REALIZA-25) pintar o cruzamento por horário, não só por dia.
 *  [início, fim) em horas — quem marca "noite" cobre 18h–21h59, não as 22h. */
export const JANELA_PERIODO: Record<Periodo, [number, number]> = {
  manha: [8, 12],
  tarde: [12, 18],
  noite: [18, 22],
};

/** O lado tá livre naquele dia da semana NAQUELA hora cheia? A célula é a
 *  unidade: (dia, período) marcado cobre a janela fixa do período — fora
 *  das três faixas (madrugada, por exemplo) nenhuma grade cobre.
 *  `hora` é a hora inteira local (0–23). */
export function disponibilidadeNaHora(
  d: Disponibilidade | null | undefined,
  dow: DiaSemana,
  hora: number
): boolean {
  return celulasDe(d).some((c) => {
    if (c.dia !== dow) return false;
    const [ini, fim] = JANELA_PERIODO[c.periodo];
    return hora >= ini && hora < fim;
  });
}

/** Cruzamento por HORA — a versão da grade horária (REALIZA-25) do
 *  cruzamentoDisponibilidade por dia. "ambos" exige os dois livres na mesma
 *  hora: mentor livre às 9h e jovem só à noite não se encontram — a janela
 *  resolve o encaixe que o dia inteiro não resolve. */
export function cruzamentoDisponibilidadeHora(
  mentor: Disponibilidade | null | undefined,
  jovens: (Disponibilidade | null | undefined)[],
  dow: DiaSemana,
  hora: number
): "nenhum" | "mentor" | "jovem" | "ambos" {
  const mentorLivre = disponibilidadeNaHora(mentor, dow, hora);
  const jovemLivre = jovens.some((j) => disponibilidadeNaHora(j, dow, hora));
  if (mentorLivre && jovemLivre) return "ambos";
  if (mentorLivre) return "mentor";
  if (jovemLivre) return "jovem";
  return "nenhum";
}

/** Quem NÃO cobre o horário escolhido — o insumo do aviso do dialog de
 *  agendar: o mentor vê antes de confirmar se a grade dele ou a do jovem
 *  não marca aquela célula. */
export type AvisoDisponibilidade = {
  mentorLivre: boolean;
  jovemLivre: boolean;
};

/** As grades dos dois lados cobrem o dia/hora LOCAIS de `quando` (o
 *  datetime-local do dialog é naïve, já no fuso de quem agenda)? Um lado
 *  sem grade — null/undefined ou zero células — conta como livre: não
 *  sabemos, não alertamos. Os dois livres → null, sem aviso. */
export function avisoDisponibilidade(
  mentor: Disponibilidade | null | undefined,
  jovem: Disponibilidade | null | undefined,
  quando: Date
): AvisoDisponibilidade | null {
  // getDay() 0=dom — DIAS_SEMANA é seg=0, mesma realinhação de diaSemanaDe
  const dow = DIAS_SEMANA[(quando.getDay() + 6) % 7];
  const hora = quando.getHours();
  const mentorLivre =
    disponibilidadeVazia(mentor) || disponibilidadeNaHora(mentor, dow, hora);
  const jovemLivre =
    disponibilidadeVazia(jovem) || disponibilidadeNaHora(jovem, dow, hora);
  return mentorLivre && jovemLivre ? null : { mentorLivre, jovemLivre };
}

/** Preposição que acompanha cada período — a manhã não leva crase no uso do
 *  programa ("de manhã", mas "à tarde", "à noite"). */
const PERIODO_COM_PREPOSICAO: Record<Periodo, string> = {
  manha: "de manhã",
  tarde: "à tarde",
  noite: "à noite",
};

/** "na quarta à tarde" / "no sábado de manhã" — dia por extenso minúsculo + período de `quando`.
 *  Hora fora das três faixas da grade (JANELA_PERIODO) vira "nesse horário":
 *  nenhuma célula cobre, então nomear um período seria mentira. */
function ondeNaGrade(quando: Date): string {
  const dow = DIAS_SEMANA[(quando.getDay() + 6) % 7];
  const hora = quando.getHours();
  const periodo = PERIODOS.find((p) => {
    const [ini, fim] = JANELA_PERIODO[p];
    return hora >= ini && hora < fim;
  });
  const dia = DIAS_SEMANA_LABELS[dow].toLocaleLowerCase("pt-BR");
  // sábado e domingo são masculinos: "no sábado", não "na sábado"
  const artigo = dow === "sab" || dow === "dom" ? "no" : "na";
  return `${artigo} ${dia} ${periodo ? PERIODO_COM_PREPOSICAO[periodo] : "nesse horário"}`;
}

/** A frase do aviso, lida pelo mentor — "Você não marcou…", "Ana não
 *  marcou…", "Nem você nem Ana marcaram…". `jovemNome` é o primeiro nome de
 *  uso; sem ele, o papel genérico ("o mentorado"). Aviso nulo ou os dois
 *  livres → "" (o caller só chama com aviso real). */
export function textoAvisoDisponibilidade(
  aviso: AvisoDisponibilidade | null,
  jovemNome: string | undefined,
  quando: Date
): string {
  if (!aviso || (aviso.mentorLivre && aviso.jovemLivre)) return "";
  const onde = ondeNaGrade(quando);
  const jovem = jovemNome?.trim() || "o mentorado";
  if (!aviso.mentorLivre && !aviso.jovemLivre) {
    return `Nem você nem ${jovem} marcaram disponibilidade ${onde}.`;
  }
  if (!aviso.mentorLivre) {
    return `Você não marcou disponibilidade ${onde}.`;
  }
  const nome = jovem.charAt(0).toUpperCase() + jovem.slice(1);
  return `${nome} não marcou disponibilidade ${onde}.`;
}

/** Idade em anos a partir de "YYYY-MM-DD" — âncora no meio-dia pra não voltar
 *  um dia no fuso; null quando a data é inválida. */
export function idade(iso: string | null | undefined): number | null {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const nasc = new Date(`${iso}T12:00:00`);
  if (isNaN(nasc.getTime())) return null;
  const hoje = new Date(`${toDateStr(new Date())}T12:00:00`);
  let anos = hoje.getFullYear() - nasc.getFullYear();
  const aniversarioPassou =
    hoje.getMonth() > nasc.getMonth() ||
    (hoje.getMonth() === nasc.getMonth() && hoje.getDate() >= nasc.getDate());
  if (!aniversarioPassou) anos--;
  return anos >= 0 ? anos : null;
}

/** Campos que provam que o registro tem conteúdo. Ferramenta, avaliação,
 *  dificuldade e próximos passos sozinhos não contam: um registro salvo com
 *  todos os defaults carrega esses eixos nulos/vazios — e não é entrega. */
export type ConteudoRegistro = {
  tema?: string | null;
  reflexoes?: string | null;
  observacoes?: string | null;
  atividades?: readonly string[] | null;
};

const temTexto = (v: string | null | undefined): boolean =>
  typeof v === "string" && v.trim().length > 0;

/** Registro entregue = ao menos um campo de conteúdo preenchido. Régua única
 *  da leitura do domínio (jornada, semáforo, resumos) e da escrita
 *  (salvarRegistro): registro vazio, inclusive o legado de defaults, segue
 *  pendente. `precisa_apoio` fica de fora — apoio é eixo próprio. */
export function registroTemConteudo(
  registro: ConteudoRegistro | null | undefined
): boolean {
  if (!registro) return false;
  return (
    temTexto(registro.tema) ||
    temTexto(registro.reflexoes) ||
    temTexto(registro.observacoes) ||
    (Array.isArray(registro.atividades) && registro.atividades.some(temTexto))
  );
}

/** Encontro cujo registro pode carregar `cobertura` — qualquer embed que
 *  ainda não traga a coluna trata como ausência (undefined → [] ). */
export type RegistroComCobertura = ConteudoRegistro & {
  cobertura?: number[] | null;
};

type EncontroCobertura = {
  numero: number;
  sessao_id?: string | null;
  registro?: RegistroComCobertura | null;
};

/** Mapa numero coberto → numero âncora, derivado uma vez da lista de
 *  encontros da dupla (018). A sessão combinada grava um registro só na
 *  âncora com os demais números na `cobertura` — o coberto não tem registro
 *  próprio, então todo leitor que perguntaria "tem registro com conteúdo?"
 *  precisa consultar este mapa, senão o passo coberto fica "falta registrar"
 *  pra sempre. */
export function cobertosDaDupla(
  encontros: readonly EncontroCobertura[]
): Map<number, number> {
  const mapa = new Map<number, number>();
  for (const e of encontros) {
    if (!registroTemConteudo(e.registro)) continue;
    for (const n of e.registro?.cobertura ?? []) {
      if (typeof n === "number" && n !== e.numero) mapa.set(n, e.numero);
    }
  }
  return mapa;
}

/** O encontro tem registro com conteúdo PRÓPRIO ou é coberto pela sessão
 *  combinada de outro encontro. A régua central do 018: passa a lista de
 *  encontros da dupla (ou o mapa de `cobertosDaDupla` quando ela já foi
 *  montada uma vez — loop de sinais, jornada, relatórios). */
export function encontroTemConteudo(
  e: EncontroCobertura,
  fonte?: readonly EncontroCobertura[] | Map<number, number>
): boolean {
  if (registroTemConteudo(e.registro)) return true;
  const mapa = fonte instanceof Map ? fonte : fonte ? cobertosDaDupla(fonte) : null;
  return mapa?.get(e.numero) != null;
}

/** Cobertura que o registro grava (519): deriva só das rows que a sessão
 *  efetivamente cobriu — o próprio encontro postado entra quando não é a
 *  âncora — deduplicada, ordenada e sem o nº da âncora, que é quem
 *  CARREGA o registro. Nunca do pedido: passo que falhou na preparação
 *  não vira promessa fantasma na cobertura. */
export function coberturaDoRegistro(
  ancoraNumero: number,
  numeroProprio: number,
  cobertos: readonly number[]
): number[] {
  return [...new Set([numeroProprio, ...cobertos])]
    .filter((n) => n !== ancoraNumero)
    .sort((a, b) => a - b);
}

/** Encontro âncora que cobre `e` pela sessão combinada (registro com
 *  cobertura contendo o número) — null quando `e` é âncora, sessão simples
 *  ou ainda sem registro. Serve pra UI dizer "o registro do encontro 5
 *  também vale por este". */
export function encontroAncoraDaCobertura(
  e: EncontroCobertura,
  encontros: readonly EncontroCobertura[]
): { numero: number; sessao_id?: string | null } | null {
  const anc = cobertosDaDupla(encontros).get(e.numero);
  if (anc == null) return null;
  return encontros.find((x) => x.numero === anc) ?? null;
}

/** Encontros que compõem a mesma sessão física (`sessao_id` compartilhado,
 *  0226). Sessão simples retorna só o próprio. Ordenado por número — o
 *  primeiro é a âncora, onde mora o registro e o link de avaliação. */
export function encontrosDaSessao<T extends EncontroCobertura>(
  e: T,
  encontros: readonly T[]
): T[] {
  if (!e.sessao_id) return [e];
  return encontros
    .filter((x) => x.sessao_id === e.sessao_id)
    .sort((a, b) => a.numero - b.numero);
}

/** Números cobertos pela avaliação do jovem — `avaliacoes_encontro.
 *  cobertura` (0228) traz TODOS os números da sessão, âncora inclusa. */
export function avaliacaoCobreNumero(
  avaliacao: { encontro_id: string; cobertura?: number[] | null } | null | undefined,
  e: { id: string; numero: number }
): boolean {
  if (!avaliacao) return false;
  if (avaliacao.encontro_id === e.id) return true;
  return (avaliacao.cobertura ?? []).includes(e.numero);
}

/** Pendência de avaliação do jovem por SESSÃO (018/0230): uma avaliação
 *  cobre o grupo inteiro — nenhum membro da sessão volta a pedir resposta,
 *  e a pendência aponta sempre a ÂNCORA (menor nº do grupo), onde mora o
 *  link mintado pelo trigger. As provas de "já avaliado" são três: a row
 *  avaliada, o `sessao_id` do grupo dela e os números que a `cobertura`
 *  diz cobrir. `sessao` na saída é a lista de nºs do grupo (>1 = sessão
 *  combinada — a UI mostra "a sessão cobre N passos"). */
export function avaliacoesPendentesPorSessao<
  T extends {
    id: string;
    dupla_id: string;
    numero: number;
    status: EncontroStatus;
    realizado_em: string | null;
    sessao_id?: string | null;
  },
>(
  encontros: readonly T[],
  avaliacoes: readonly {
    encontro_id: string;
    dupla_id: string;
    cobertura?: number[] | null;
  }[]
): { encontro: T; sessao: number[] }[] {
  const encPorId = new Map(encontros.map((e) => [e.id, e]));
  const avaliados = new Set<string>();
  const sessaoAvaliada = new Set<string>();
  const numeroCoberto = new Set<string>();
  for (const a of avaliacoes) {
    avaliados.add(a.encontro_id);
    const enc = encPorId.get(a.encontro_id);
    if (enc?.sessao_id)
      sessaoAvaliada.add(`${enc.dupla_id}:${enc.sessao_id}`);
    if (enc) numeroCoberto.add(`${a.dupla_id}:${enc.numero}`);
    for (const n of a.cobertura ?? [])
      numeroCoberto.add(`${a.dupla_id}:${n}`);
  }
  // a sessão é a unidade: agrupa por sessao_id (row avulsa é grupo de 1)
  const grupos = new Map<string, T[]>();
  for (const e of encontros) {
    const key = `${e.dupla_id}:${e.sessao_id ?? e.id}`;
    const g = grupos.get(key) ?? [];
    g.push(e);
    grupos.set(key, g);
  }
  const out: { encontro: T; sessao: number[] }[] = [];
  for (const [key, membros] of grupos) {
    const ordenados = [...membros].sort((a, b) => a.numero - b.numero);
    const alvo = ordenados.find((m) => m.status === "realizado");
    if (!alvo) continue;
    const feito =
      sessaoAvaliada.has(key) ||
      membros.some(
        (m) =>
          avaliados.has(m.id) ||
          numeroCoberto.has(`${m.dupla_id}:${m.numero}`)
      );
    if (feito) continue;
    out.push({ encontro: alvo, sessao: ordenados.map((m) => m.numero) });
  }
  return out;
}

/** Registro mais recente da dupla (pelo número do encontro). */
export function ultimoRegistro(dupla: Dupla): Registro | null {
  return (
    dupla.encontros
      .filter((e) => registroTemConteudo(e.registro))
      .sort((a, b) => b.numero - a.numero)[0]?.registro ?? null
  );
}

/** Critério do semáforo que disparou — a fila que antes retornava no
 *  primeiro match agora acumula tudo que está aceso (WP2). A ordem dos
 *  tipos na fonte é a prioridade do motivo legado. */
export type SinalTipo =
  | "avaliacao_baixa_dificuldade"
  | "atraso"
  | "avaliacao_baixa"
  | "dificuldade"
  | "preventivo"
  | "limbo"
  | "registro_pendente"
  | "encaminhamento_vencido"
  | "estagnacao";

/** Um critério aceso: `texto` é o que a linha/o motivo mostra, `detalhe`
 *  é o complemento curto (números faltantes, recência "há N dias"). */
export type Sinal = {
  tipo: SinalTipo;
  tom: Exclude<Semaforo, "ok">;
  texto: string;
  detalhe?: string;
};

/** Quem pediu apoio — os dois canais existentes, nunca fundidos: o do
 *  mentor (`registros.precisa_apoio`) e o do jovem (`avaliacao_jovem.
 *  pedir_apoio`, 0071 — pode ser sobre o próprio mentor). */
export type ApoioOrigem = "mentor" | "mentorado" | "ambos";

export type DuplaSaude = {
  semaforo: Semaforo;
  /** Compat: primeiro item de `motivos` — o que um consumidor antigo lia. */
  motivo: string;
  /** Todos os critérios acesos, na ordem de prioridade (ou o rótulo único
   *  do estado: "Em dia", "Dupla pausada"…). */
  motivos: string[];
  /** Os sinais internos já calculados — vazios quando ok/congelada. */
  sinais: Sinal[];
  /** Pedido de apoio é TRABALHO a fazer (fila própria), não falha da
   *  dupla: desde o WP2 não entra no semáforo. `aberto` só vive em dupla
   *  ativa/pausada — concluída/encerrada é capítulo encerrado. */
  apoio: {
    aberto: boolean;
    origem?: ApoioOrigem;
  };
  esperado: number;
  feitos: number;
  proximo: Previsto<Encontro> | null;
  registroPendente: boolean;
  /** Pedido de apoio do MENTOR, marcado no registro do encontro. */
  pediuApoio: boolean;
  /** Pedido de ajuda do JOVEM, marcado na avaliação estrela (0071) — canal
   *  de segurança que pode ser sobre o próprio mentor: a resposta certa é
   *  chamar o jovem, nunca o mentor. Sinal separado de propósito. */
  apoioJovem: boolean;
  /** Realizados ainda sem a avaliação do jovem. Só significa algo pra
   *  coordenação/supervisão — o mentor DPP enxerga só as avaliações que o
   *  jovem autorizou, então pra ele este número mente (contaria invisíveis
   *  como "pendentes"). Nunca exibir fora do radar da equipe. */
  avaliacaoJovemPendente: number;
};

/** Total de encontros do ciclo — trilha DPP tem 16, especialista terá menos. */
export function totalEncontros(eventos: CicloEvento[]): number {
  return eventos.filter((e) => e.tipo === "encontro").length;
}

/** Maior nº de encontro entre os cronogramas (0061): `totalEncontros` conta
 *  LINHAS — com duas turmas daria 32; o teto de um seletor/filtro por nº é o
 *  maior numero existente, não a soma das listas. */
export function maxNumeroEncontro(eventos: CicloEvento[]): number {
  return eventos.reduce(
    (m, e) => (e.tipo === "encontro" && e.numero != null ? Math.max(m, e.numero) : m),
    0
  );
}

/** Teto da dupla pelo calendário DELA (0061): o nº de encontros do cronograma
 *  vinculado — duas turmas podem ter totais diferentes. `eventos` deve ser o
 *  recorte já feito por `eventosDoCronograma`; lista vazia (especialista ou
 *  DPP legada sem vínculo) cai no teto canônico da trilha. */
export function totalDaTrilha(
  trilha: Trilha | null | undefined,
  eventos: CicloEvento[]
): number {
  if (trilha === "especialista") return TRILHA_LEN.especialista;
  return totalEncontros(eventos) || TRILHA_LEN.dpp;
}

// ---------- cronogramas (0061) ----------
// O calendário oficial é POR cronograma: duas turmas com datas diferentes não
// podem se misturar no semáforo, na agenda ou na trilha. A identidade de um
// encontro oficial é (cronograma_id, numero) — numero solto não identifica.

/** Recorte do calendário oficial de uma dupla, na ordem do PDF (0062):
 *  `ordem` é a chave — etapas de preparação concluídas sem data vêm antes
 *  dos encontros, onde `data nulls last` as jogaria depois do encerramento.
 *  Sem cronograma (especialista, histórica antiga) devolve [] — trilha
 *  livre, nada vence "por data". */
export function eventosDoCronograma(
  eventos: CicloEvento[],
  cronogramaId: string | null | undefined
): CicloEvento[] {
  if (!cronogramaId) return [];
  return eventos
    .filter((e) => e.cronograma_id === cronogramaId)
    .sort((a, b) => a.ordem - b.ordem);
}

/** Encontro oficial com data garantida — o CHECK do banco exige data em todo
 *  tipo ≠ etapa_preparacao-concluída, então o filtro `data != null` refina o
 *  tipo sem custo. É o retorno dos helpers de semana: quem consome não
 *  precisa re-guardar `data`. */
export type EventoDatado = CicloEvento & { data: string };

/** Guard de tipo compartilhado: encontro oficial COM data. Etapas sem data,
 *  recessos, formações e o encerramento ficam fora de qualquer conta de
 *  encontro — o denominador do ciclo é só `tipo = 'encontro'`. */
function encontroDatado(e: CicloEvento): e is EventoDatado {
  return e.tipo === "encontro" && e.data != null;
}

/** Cronograma vigente pra abrir telas: ativo cuja faixa cobre hoje (dois
 *  ativos sobrepostos desempatam pelo início mais antigo, depois created_at,
 *  depois nome — determinístico); sem cobertura, o próximo a começar; sem
 *  futuro, o encerrado mais recente. Null sem cronogramas. */
export function cronogramaVigente(
  cronogramas: Cronograma[],
  hoje = new Date()
): Cronograma | null {
  if (!cronogramas.length) return null;
  const hojeStr = toDateStr(hoje);
  const porInicio = (a: Cronograma, b: Cronograma) =>
    (a.inicio_em ?? "").localeCompare(b.inicio_em ?? "") ||
    a.created_at.localeCompare(b.created_at) ||
    a.nome.localeCompare(b.nome, "pt-BR");
  const cobrindo = cronogramas
    .filter(
      (c) =>
        c.status === "ativo" &&
        (c.inicio_em == null || c.inicio_em <= hojeStr) &&
        (c.fim_em == null || c.fim_em >= hojeStr)
    )
    .sort(porInicio);
  if (cobrindo.length) return cobrindo[0];
  const futuros = cronogramas
    .filter((c) => c.inicio_em != null && c.inicio_em > hojeStr)
    .sort(porInicio);
  if (futuros.length) return futuros[0];
  return [...cronogramas].sort(
    (a, b) => (b.fim_em ?? "").localeCompare(a.fim_em ?? "") || porInicio(a, b)
  )[0];
}

/** Opções do seletor de cronograma — ordenadas por turma e nome. */
export function cronogramasOpcoes(cronogramas: Cronograma[]): Cronograma[] {
  return [...cronogramas].sort(
    (a, b) =>
      a.turma.localeCompare(b.turma, "pt-BR") ||
      a.nome.localeCompare(b.nome, "pt-BR")
  );
}

/** Label do cronograma em seletores e títulos: "Turma 1 · Calendário
 *  oficial" — a turma entra na forma narrativa canônica (turmaLonga) e o
 *  nome do calendário desambigua quando a mesma turma tem dois
 *  cronogramas. Exibição pura: `c.turma` segue sendo o valor cru. */
export function rotuloCronograma(c: Cronograma): string {
  return `${turmaLonga(c.turma)} · ${c.nome}`;
}

/** Encontros esperados = datas de encontro já passadas (ou hoje) desde o início da dupla. */
export function encontroEsperado(eventos: CicloEvento[], hoje: Date, desde?: string | null): number {
  const hojeStr = toDateStr(hoje);
  return eventos.filter(
    (e) => encontroDatado(e) && e.data <= hojeStr && (!desde || e.data >= desde)
  ).length;
}

/** Cadência de recuperação dos passos defasados — a dupla que entra depois
 *  do início do ciclo refaz os encontros oficiais anteriores à entrada em
 *  ritmo acelerado (~2-3 por semana) em vez de pulá-los. */
export const CATCHUP_POR_SEMANA = 2.5;

/** Passos oficiais anteriores à entrada da dupla cuja vez na fila de
 *  recuperação já venceu: o k-ésimo (0-based, em ordem de data) vence
 *  `iniciada_em + floor(k*7/2.5)` dias — os primeiros cobram rápido e o
 *  backlog escoa em ~N/2.5 semanas. */
export function defasadosVencidos(
  eventos: CicloEvento[],
  iniciadaEm: string,
  hojeStr: string
): EventoDatado[] {
  const fila = eventos
    .filter(
      (e): e is EventoDatado =>
        encontroDatado(e) && e.numero != null && e.data < iniciadaEm
    )
    .sort((a, b) => a.data.localeCompare(b.data));
  const inicio = new Date(`${iniciadaEm}T12:00:00`);
  return fila.filter((_, i) => {
    const venc = new Date(inicio);
    venc.setDate(venc.getDate() + Math.floor((i * 7) / CATCHUP_POR_SEMANA));
    return toDateStr(venc) <= hojeStr;
  });
}

/** Earliest expected official encounter without a matching `realizado` —
 *  the step that "ainda não aconteceu". `expected` is the enforced scope
 *  (the dupla's own window + due catch-up queue items — all already past
 *  their official date by construction): a pre-entry step still waiting
 *  its turn in the queue isn't owed yet, so it's not even a candidate.
 *  `limbo` numbers are excluded too — pending registration, not a
 *  confirmed miss. */
function primeiroEncontroFaltante(
  dupla: Dupla,
  eventos: CicloEvento[],
  expected: ReadonlySet<number>,
  limbo: ReadonlySet<number>
): EventoDatado | null {
  const feitos = new Set(
    dupla.encontros.filter((e) => e.status === "realizado").map((e) => e.numero)
  );
  return (
    eventos
      .filter(
        (e): e is EventoDatado =>
          encontroDatado(e) && e.numero != null && expected.has(e.numero)
      )
      .sort((a, b) => a.data.localeCompare(b.data))
      .find((e) => e.numero != null && !feitos.has(e.numero) && !limbo.has(e.numero)) ??
    null
  );
}

/** Bounds "YYYY-MM-DD" da semana calendário (seg–dom) que contém `hoje`.
 *  Âncora no meio-dia pra o dia da semana não depender do fuso do servidor. */
export function semanaBounds(hoje: Date): { seg: string; dom: string } {
  // date-only em espaço UTC — meio-dia local leria a data SP um dia antes em
  // máquinas UTC+10…+14 (local noon = SP do dia anterior)
  const hojeData = new Date(`${toDateStr(hoje)}T12:00:00Z`);
  const dow = (hojeData.getUTCDay() + 6) % 7; // seg=0 … dom=6
  const seg = new Date(hojeData.getTime() - dow * 86400000);
  const dom = new Date(seg.getTime() + 6 * 86400000);
  return {
    seg: seg.toISOString().slice(0, 10),
    dom: dom.toISOString().slice(0, 10),
  };
}

/** TODOS os encontros oficiais cuja data cai na semana calendário (seg–dom)
 *  de `hoje`, ordenados por numero — a semana pode ter dois (a quinta de
 *  encontro duplo da T2, 0062). Eventos sem data e de outros tipos nunca
 *  entram: etapa concluída, recesso, formação e encerramento não são
 *  encontro. */
export function encontrosDaSemana(
  eventos: CicloEvento[],
  hoje: Date
): EventoDatado[] {
  const { seg, dom } = semanaBounds(hoje);
  return eventos
    .filter(
      (e): e is EventoDatado =>
        encontroDatado(e) && e.data >= seg && e.data <= dom
    )
    .sort((a, b) => (a.numero ?? 0) - (b.numero ?? 0));
}

/** O encontro oficial da semana (singular) — com dois na mesma semana é o de
 *  MENOR numero: a regra é numero, não a coincidência data asc ≡ numero asc
 *  (0062). `encontrosDaSemana` devolve a lista completa pro board. */
export function eventoDaSemana(eventos: CicloEvento[], hoje: Date): EventoDatado | null {
  const ordenados = eventos
    .filter(encontroDatado)
    .sort((a, b) => a.data.localeCompare(b.data));
  // "semana do encontro N" = a semana calendário (seg–dom) que contém a data do
  // encontro — depois do dia do encontro (terça ou quinta) ainda é a semana
  // que rolou (janela de registro), não da próxima.
  const { dom } = semanaBounds(hoje);
  const daSemana = encontrosDaSemana(eventos, hoje)[0];
  if (daSemana) return daSemana;
  // semana sem encontro (recesso/gap): aponta o próximo; depois do ciclo, o último
  return ordenados.find((e) => e.data > dom) ?? ordenados.at(-1) ?? null;
}

export type ResumoSemana = {
  /** evento oficial da semana (o mesmo do chip da agenda) */
  evento: CicloEvento;
  /** duplas ativas — denominador da semana */
  total: number;
  /** duplas com encontro da semana realizado */
  realizaram: number;
  /** desses, com registro entregue */
  comRegistro: number;
  /** realizaram mas ainda não registraram */
  aguardandoRegistro: number;
  /** duplas ativas sem encontro realizado da semana */
  naoAconteceram: number;
  /** das que não fizeram o oficial, as que se encontraram mesmo assim —
   *  repuseram outro encontro dentro da semana calendário */
  reposicao: number;
};

/** O mesmo recorte do resumoSemana ancorado num evento específico — é o que o
 *  board da agenda usa pra semanas que não são a corrente. `semana` ({seg,
 *  dom}) define a janela da reposição; default = a semana calendário da data
 *  oficial do próprio evento. Null quando o evento não tem número. */
export function resumoSemanaDe(
  duplas: Dupla[],
  evento: CicloEvento,
  semana?: { seg: string; dom: string }
): ResumoSemana | null {
  if (evento.numero == null) return null;
  // sem `semana` explícita a janela deriva da data oficial — evento sem data
  // (etapa concluída) não tem semana pra medir
  if (evento.data == null && semana == null) return null;
  const { seg, dom } =
    // date-only vive em espaço UTC — meio-dia local andaria um dia em fusos
    // a frente de SP (mesma régua do semanaBounds)
    semana ?? semanaBounds(new Date(`${evento.data}T12:00:00Z`));
  // semana oficial é métrica da trilha DPP — duplas de especialista não seguem
  // o calendário oficial e ficariam sempre "sem encontro esta semana". O
  // denominador é SÓ do cronograma do evento (0061): com duas turmas ativas,
  // a semana de uma não conta as duplas da outra.
  const ativas = duplas.filter(
    (d) =>
      d.status === "ativa" &&
      d.trilha !== "especialista" &&
      d.cronograma_id === evento.cronograma_id
  );
  const oficialRealizado = (d: Dupla) =>
    d.encontros.find((e) => e.numero === evento.numero && e.status === "realizado");
  const feitos = ativas
    .map((d) => ({ d, e: oficialRealizado(d) }))
    .filter((x): x is { d: Dupla; e: Encontro } => !!x.e);
  // sessão combinada: o coberto conta como registrado — o conteúdo vive na
  // âncora e a cobertura liga os dois (018)
  const comRegistro = feitos.filter((x) => encontroTemConteudo(x.e, x.d.encontros)).length;
  // reposição: sem `realizado` do numero oficial, mas com algum encontro
  // realizado dentro da semana calendário — ex.: a dupla pulou a semana do
  // encontro 2 e repôs na semana do 3. Ela SE encontrou; contar como
  // "sem encontro" mentiria na faixa.
  const rolouNaSemana = (e: Encontro) => {
    if (e.status !== "realizado") return false;
    const quando = e.realizado_em ?? e.data_hora;
    if (!quando) return false;
    const dia = toDateStr(new Date(quando));
    return dia >= seg && dia <= dom;
  };
  const reposicao = ativas.filter(
    (d) => !oficialRealizado(d) && d.encontros.some(rolouNaSemana)
  ).length;
  return {
    evento,
    total: ativas.length,
    realizaram: feitos.length,
    comRegistro,
    aguardandoRegistro: feitos.length - comRegistro,
    naoAconteceram: ativas.length - feitos.length,
    reposicao,
  };
}

/** Conta-gotas da semana pra faixa do dashboard — só duplas ativas entram na conta.
 *  Null quando não há evento da semana (fora de janela) ou o evento não tem número. */
export function resumoSemana(
  duplas: Dupla[],
  eventos: CicloEvento[],
  agora: Date
): ResumoSemana | null {
  const evento = eventoDaSemana(eventos, agora);
  if (!evento) return null;
  return resumoSemanaDe(duplas, evento, semanaBounds(agora));
}

/** Par encontro↔dupla achatado — a unidade que os boards/buckets da agenda
 *  consomem (um encontro pertence a uma dupla, mas a leitura é por encontro). */
export type ItemEncontroDupla = { encontro: Encontro; dupla: Dupla };

/** "Limbo": encontro em aberto (agendado ou remarcado — status legado que
 *  nenhum fluxo grava mais, mas row importada existe) cuja data já passou e
 *  ainda não tem registro — pode ter rolado ou não; a ambiguidade exige ação
 *  do mentor (registrar, remarcar ou marcar não-aconteceu), então conta como
 *  pendência de registro, não atraso. Única definição — semáforo, trilha,
 *  agenda e ficha liam a mesma regra. */
export function emLimbo(
  e: Encontro,
  agoraMs: number,
  cobertos?: Map<number, number>
): boolean {
  return (
    !e.regularizado &&
    (e.status === "agendado" || e.status === "remarcado") &&
    !encontroTemConteudo(e, cobertos) &&
    e.data_hora != null &&
    new Date(e.data_hora).getTime() < agoraMs
  );
}

export type BucketsEncontro = {
  /** realizado sem registro + agendado vencido (limbo) — o que pede ação. */
  pendentes: ItemEncontroDupla[];
  /** agendados/remarcados ainda por vir. */
  agendados: ItemEncontroDupla[];
  /** realizados com registro entregue — fechados. */
  realizados: ItemEncontroDupla[];
  /** nao_aconteceu/cancelado — fechados sem encontro. */
  naoAconteceram: ItemEncontroDupla[];
};

/** Distribui os itens nos 4 buckets de status acionável — a mesma leitura da
 *  célula do mês (pendente = realizado sem registro OU limbo). */
export function bucketsDoEncontro(
  itens: ItemEncontroDupla[],
  agoraMs: number
): BucketsEncontro {
  const b: BucketsEncontro = {
    pendentes: [],
    agendados: [],
    realizados: [],
    naoAconteceram: [],
  };
  // um mapa de cobertura por dupla — montado na primeira vez que um encontro
  // dela aparece (a lista do board mistura duplas)
  const mapas = new Map<string, Map<number, number>>();
  const mapaDe = (d: Dupla) => {
    let m = mapas.get(d.id);
    if (!m) mapas.set(d.id, (m = cobertosDaDupla(d.encontros)));
    return m;
  };
  for (const item of itens) {
    const e = item.encontro;
    const cobertos = mapaDe(item.dupla);
    if (e.status === "realizado")
      (encontroTemConteudo(e, cobertos) ? b.realizados : b.pendentes).push(item);
    else if (e.status === "agendado" || e.status === "remarcado")
      (emLimbo(e, agoraMs, cobertos) ? b.pendentes : b.agendados).push(item);
    else b.naoAconteceram.push(item);
  }
  return b;
}

/** A "coorte invisível" do encontro oficial: duplas ativas da trilha DPP **do
 *  cronograma do evento** cuja janela já alcançou a data oficial
 *  (`iniciada_em` ausente ou <= data oficial) e que não têm nenhuma row do
 *  número — qualquer row (agendada, realizada, cancelada) já cobre o
 *  encontro, mesmo critério do preventivo do semáforo. */
export function duplasSemEncontroDoNumero(
  duplas: Dupla[],
  evento: CicloEvento,
  /** Superfícies de monitoramento (fila da coord/auxiliar) mostram TODAS as
   *  duplas sem row do vigente — a dupla formada depois da data oficial não
   *  "faltou", mas precisa do 1º agendamento e some do radar sem a flag. */
  incluirNovas = false
): Dupla[] {
  if (evento.numero == null || evento.data == null) return [];
  const numero = evento.numero;
  const dataOficial = evento.data;
  return duplas.filter(
    (d) =>
      d.status === "ativa" &&
      d.trilha !== "especialista" &&
      d.cronograma_id === evento.cronograma_id &&
      (incluirNovas || !d.iniciada_em || d.iniciada_em <= dataOficial) &&
      !d.encontros.some((e) => e.numero === numero)
  );
}

/** Cobertura de um encontro oficial entre as duplas **do cronograma do
 *  evento**: quantas têm o encontro `numero` realizado e com registro
 *  entregue. Antes do 0097 o denominador misturava turmas — "0 de 16"
 *  num cronograma de 3 duplas. Mesma régua do sibling acima: só duplas
 *  ativas (pausada não deve cobertura) da trilha DPP. */
export function coberturaEncontro(
  duplas: Dupla[],
  evento: CicloEvento
): { registraram: number; total: number } {
  const elegiveis = duplas.filter(
    (d) =>
      d.status === "ativa" &&
      d.trilha !== "especialista" &&
      d.cronograma_id === evento.cronograma_id
  );
  let registraram = 0;
  for (const d of elegiveis) {
    const cobertos = cobertosDaDupla(d.encontros);
    if (
      d.encontros.some(
        (e) =>
          e.numero === evento.numero &&
          e.status === "realizado" &&
          encontroTemConteudo(e, cobertos)
      )
    )
      registraram++;
  }
  return { registraram, total: elegiveis.length };
}

/** Texto da faixa "Esta semana" pronto pra WhatsApp da equipe.
 *  `emRisco` recebe strings prontas tipo "Ana & João (2 atrasos)"; `etiqueta`
 *  é o rótulo do cronograma — com duas turmas o número sozinho é ambíguo. */
export function textoResumoSemana(
  resumo: ResumoSemana,
  emRisco: string[] = [],
  etiqueta?: string
): string {
  const semEncontro = resumo.naoAconteceram - resumo.reposicao;
  const linhas = [
    `Semana do ${resumo.evento.numero}º encontro (${formatDiaMes(resumo.evento.data)}) · Mentoria Social` +
      (etiqueta ? ` · ${etiqueta}` : ""),
    `✔ ${resumo.realizaram} de ${resumo.total} ${resumo.total === 1 ? "dupla" : "duplas"} já realizaram`,
    `✎ ${resumo.comRegistro} ${resumo.comRegistro === 1 ? "registro entregue" : "registros entregues"} · ${resumo.aguardandoRegistro} aguardando`,
    `⚠ ${semEncontro} ${semEncontro === 1 ? "dupla" : "duplas"} sem encontro esta semana` +
      (resumo.reposicao > 0 ? ` · ↺ ${resumo.reposicao} em reposição` : ""),
  ];
  if (emRisco.length > 0) linhas.push(`Em risco: ${emRisco.join(" · ")}`);
  return linhas.join("\n");
}

export type DevidoDuplaTipo = "atraso" | "pendencia_registro" | "limbo";

export type DevidoDupla = {
  numero: number;
  /** Atraso = passo devido sem sessão realizada; pendência/limbo são trabalho
   *  de registro/confirmação, nunca a mesma coisa que atraso. */
  tipo: DevidoDuplaTipo;
  encontro: Encontro | null;
  oficialData: string | null;
};

/** Itens devidos da dupla num recorte temporal — base pura do snapshot S0 da
 *  campanha. Segue a mesma composição do semáforo para atraso e plano
 *  aceito/ativo, mas devolve cada item com a causa separada. Regularização
 *  viva tira do devido apenas passo sem encontro realizado; um realizado sem
 *  registro continua pendência de registro porque o fato real prevalece. */
export function devidosDaDupla(
  dupla: Dupla,
  eventos: CicloEvento[],
  hoje = new Date()
): DevidoDupla[] {
  if (dupla.trilha === "especialista") return [];
  eventos = eventosDoCronograma(eventos, dupla.cronograma_id);
  const hojeStr = toDateStr(hoje);
  const numerosDoCalendario = new Set(
    eventos.filter((e) => encontroDatado(e) && e.numero != null).map((e) => e.numero!)
  );
  const encontros = encontrosComRegularizacao(dupla, numerosDoCalendario);
  const cobertos = cobertosDaDupla(encontros);
  const regularizados = numerosRegularizadosDaDupla(dupla, numerosDoCalendario);
  const porNumero = new Map(encontros.map((e) => [e.numero, e]));
  const realizados = new Set(
    encontros.filter((e) => e.status === "realizado").map((e) => e.numero)
  );
  const defasados = dupla.iniciada_em
    ? defasadosVencidos(eventos, dupla.iniciada_em, hojeStr)
    : [];
  const numerosEsperados = new Set<number>([
    ...eventos
      .filter(
        (e) =>
          encontroDatado(e) &&
          e.numero != null &&
          e.data <= hojeStr &&
          (!dupla.iniciada_em || e.data >= dupla.iniciada_em)
      )
      .map((e) => e.numero!),
    ...defasados.map((e) => e.numero!),
  ]);

  // mesma régua do semáforo: data combinada futura só tira o passo do devido
  // quando há plano aceito/ativo cobrindo o número — agendamento solto não
  // resolve a dívida congelada (CHK-A04)
  for (const p of dupla.planos ?? []) {
    if (p.status !== "aceito" && p.status !== "ativo") continue;
    for (const n of p.escopo?.numeros ?? []) {
      if (
        numerosEsperados.has(n) &&
        encontros.some(
          (e) =>
            e.numero === n &&
            (e.status === "agendado" || e.status === "remarcado") &&
            e.data_hora != null &&
            new Date(e.data_hora).getTime() > hoje.getTime()
        )
      )
        numerosEsperados.delete(n);
    }
  }

  const oficialDataDe = new Map(
    eventos
      .filter((e) => encontroDatado(e) && e.numero != null)
      .map((e) => [e.numero!, e.data!] as const)
  );
  const devidos: DevidoDupla[] = [];
  for (const numero of [...numerosEsperados].sort((a, b) => a - b)) {
    const encontro = porNumero.get(numero) ?? null;
    // FR-014: fato real vence overlay. Regularizar um número que já tem
    // realizado não apaga a pendência de registro nem vira atraso coberto.
    if (!realizados.has(numero) && regularizados.has(numero)) continue;
    if (encontro?.status === "realizado") {
      if (!encontroTemConteudo(encontro, cobertos))
        devidos.push({
          numero,
          tipo: "pendencia_registro",
          encontro,
          oficialData: oficialDataDe.get(numero) ?? null,
        });
      continue;
    }
    if (encontro && emLimbo(encontro, hoje.getTime(), cobertos)) {
      devidos.push({
        numero,
        tipo: "limbo",
        encontro,
        oficialData: oficialDataDe.get(numero) ?? null,
      });
      continue;
    }
    devidos.push({
      numero,
      tipo: "atraso",
      encontro,
      oficialData: oficialDataDe.get(numero) ?? null,
    });
  }
  return devidos;
}

export function saudadeDaDupla(dupla: Dupla, eventos: CicloEvento[], hoje = new Date()): DuplaSaude {
  // a dupla corre contra o calendário DELA (0061) — caller pode passar a lista
  // global que aqui vira o recorte do cronograma dela (especialista → [])
  eventos = eventosDoCronograma(eventos, dupla.cronograma_id);
  const hojeStr = toDateStr(hoje);
  // trilha especialista não tem calendário oficial: nada vence "por data", o
  // semáforo dela é feito só dos sinais que a própria dupla emite (pedido de
  // apoio, avaliação/dificuldade, registro pendente, agendado vencido,
  // combinado vencido, estagnação de 90 dias). "Esperado = feitos" mantém o
  // atraso zerado.
  const ehEspecialista = dupla.trilha === "especialista";
  // cobertura de sessão combinada (018) — um mapa por chamada alimenta todos
  // os sinais que perguntam "tem registro?" (limbo, pendência, jornada)
  const numerosDoCalendario = new Set(
    eventos.filter((e) => encontroDatado(e) && e.numero != null).map((e) => e.numero!)
  );
  const encontros = encontrosComRegularizacao(
    dupla,
    ehEspecialista ? [] : numerosDoCalendario
  );
  const cobertos = cobertosDaDupla(encontros);
  // limbo (agendado vencido sem registro) cobre o evento esperado do seu
  // número — sai da conta de atraso enquanto a pendência estiver aberta
  const limbo = new Set(
    encontros.filter((e) => emLimbo(e, hoje.getTime(), cobertos)).map((e) => e.numero)
  );
  const feitos = encontros.filter((e) => e.status === "realizado").length;
  // um encontro em limbo cobre o evento esperado do seu número — sai da conta
  // de atraso enquanto a pendência estiver aberta
  // passos oficiais anteriores à entrada da dupla: a trilha os refaz
  // retroativamente — entram no esperado quando a vez na fila de
  // recuperação vence (~2-3/semana desde a entrada)
  const defasados =
    ehEspecialista || !dupla.iniciada_em
      ? []
      : defasadosVencidos(eventos, dupla.iniciada_em, hojeStr);
  const numerosEsperados = ehEspecialista
    ? new Set<number>()
    : new Set([
        ...eventos
          .filter(
            (e) =>
              encontroDatado(e) &&
              e.numero != null &&
              e.data <= hojeStr &&
              (!dupla.iniciada_em || e.data >= dupla.iniciada_em)
          )
          .map((e) => e.numero!),
        ...defasados.map((e) => e.numero!),
      ]);
  // overlay do plano "ficar em dia" acordado (0219): encontro do escopo
  // com data combinada no futuro já tem dono — sai da conta de atraso
  // enquanto o plano vive. Plano só proposto ainda não é acordo; passo
  // aplicado move a row real, então o critério é a data combinada, não
  // o status do passo.
  const numerosAcordados = new Set<number>();
  for (const p of dupla.planos ?? []) {
    if (p.status !== "aceito" && p.status !== "ativo") continue;
    for (const n of p.escopo?.numeros ?? []) {
      if (
        numerosEsperados.has(n) &&
        encontros.some(
          (e) =>
            e.numero === n &&
            (e.status === "agendado" || e.status === "remarcado") &&
            e.data_hora != null &&
            new Date(e.data_hora).getTime() > hoje.getTime()
        )
      )
        numerosAcordados.add(n);
    }
  }
  for (const n of numerosAcordados) numerosEsperados.delete(n);
  // regularização viva cobre dívida sem encontro realizado: o passo sai do
  // atraso sem virar feito. Se já existe realizado no número, o fato real
  // prevalece e não há desconto duplo (ele já entra em `feitos`).
  const numerosRealizados = new Set(
    encontros.filter((e) => e.status === "realizado").map((e) => e.numero)
  );
  const regularizados = numerosRegularizadosDaDupla(
    dupla,
    ehEspecialista ? [] : numerosDoCalendario
  );
  let regularizadosNaEspera = 0;
  for (const n of regularizados) {
    if (numerosRealizados.has(n) || !numerosEsperados.has(n)) continue;
    numerosEsperados.delete(n);
    regularizadosNaEspera++;
  }
  const esperado = ehEspecialista
    ? feitos
    : encontroEsperado(eventos, hoje, dupla.iniciada_em) +
      defasados.length -
      [...limbo].filter((n) => numerosEsperados.has(n)).length -
      numerosAcordados.size -
      regularizadosNaEspera;
  // a régua única do "próximo" (QA 25/11): por data, com os passos
  // oficiais como pendência — um agendado de número maior marcado
  // antes de um menor sai com `adiantado`. O overlay entra na mesma fila:
  // regularizado não segura pendência, mas nenhuma row real é apagada.
  const proximo =
    encontrosPrevistos(encontros, hoje, {
      numerosOficiais: () =>
        ehEspecialista
          ? []
          : eventos
              .filter((e) => e.tipo === "encontro" && e.numero != null)
              .map((e) => e.numero!)
              .filter((n) => !regularizados.has(n)),
    })[0] ?? null;


  const pediuApoio = encontros.some((e) => e.registro?.precisa_apoio);
  // o "preciso de ajuda" da avaliação estrela (0071) é o outro canal de
  // segurança — vem do JOVEM e pode ser sobre o próprio mentor: nunca
  // fundir com pediuApoio (quem responde e pra quem é diferente)
  const apoioJovem = encontros.some(
    (e) => e.avaliacao_jovem?.pedir_apoio
  );
  // realizado sem a estrela do jovem — o link já nasce mintado pelo
  // trigger; a pendência é dele, não do mentor (não é registro pendente).
  // Sessão combinada (018): uma avaliação cobre o grupo — o coberto não tem
  // avaliacao_jovem própria e não conta como pendente
  const avaliacaoJovemPendente = encontros.filter(
    (e) =>
      e.status === "realizado" &&
      !dupla.encontros.some((x) => avaliacaoCobreNumero(x.avaliacao_jovem, e))
  ).length;
  // pendência de registro: realizado há >24h sem registro, ou agendado em
  // limbo — a de menor número vira o motivo e o alvo dos deep links.
  // Coberto pela sessão combinada já tem conteúdo (o da âncora) — não é
  // pendência nunca
  const pendencia =
    encontros
      .filter(
        (e) =>
          !encontroTemConteudo(e, cobertos) &&
          ((e.status === "realizado" &&
            hoje.getTime() - new Date(e.data_hora ?? 0).getTime() > 24 * 3600 * 1000) ||
            emLimbo(e, hoje.getTime(), cobertos))
      )
      .sort((a, b) => a.numero - b.numero)[0] ?? null;
  const registroPendente = pendencia != null;
  const atraso = esperado - feitos;
  const encaminhamentoVencido = dupla.encaminhamentos.some(
    (t) => t.status === "pendente" && t.prazo && t.prazo < toDateStr(hoje)
  );
  const ultimoReg = ultimoRegistro(dupla);
  const avaliacaoBaixa = ultimoReg?.avaliacao === "baixa";
  const comDificuldade = !!ultimoReg?.dificuldade && ultimoReg.dificuldade !== "nenhuma";

  // ---- apoio: eixo separado do semáforo (WP2) ----
  // Pedido de apoio é chamado à coordenação — trabalho a fazer, não falha da
  // jornada. Antes forçava risco; agora vive em `apoio` e nos flags de
  // compat (pediuApoio/apoioJovem), filtrado pelas mesmas regras de
  // visibilidade de sempre: ativa/pausada expõe, concluída/encerrada não.
  const apoioAberto =
    (pediuApoio || apoioJovem) &&
    (dupla.status === "ativa" || dupla.status === "pausada");
  const apoio: DuplaSaude["apoio"] = apoioAberto
    ? {
        aberto: true,
        origem:
          pediuApoio && apoioJovem
            ? "ambos"
            : apoioJovem
              ? "mentorado"
              : "mentor",
      }
    : { aberto: false };
  const pediuApoioFlag = apoioAberto && pediuApoio;
  const apoioJovemFlag = apoioAberto && apoioJovem;

  // campos comuns a todo retorno — os sinais novos (apoio, avaliações
  // pendentes) acompanham o objeto em qualquer faixa
  const base = {
    esperado,
    feitos,
    proximo,
    registroPendente,
    pediuApoio: pediuApoioFlag,
    apoioJovem: apoioJovemFlag,
    avaliacaoJovemPendente,
    apoio,
  };

  // ---- fora da régua: pausada/concluída/encerrada não correm o semáforo ----
  // A jornada congelada não acende critério nenhum (o "trabalho" do apoio
  // aberto segue visível no campo próprio, mas não compõe estado). motivos
  // carrega o rótulo único do status — é o que a linha exibe.
  if (dupla.status !== "ativa") {
    const motivo =
      dupla.status === "pausada"
        ? "Dupla pausada"
        : dupla.status === "concluida"
          ? "Jornada concluída"
          : "Dupla encerrada";
    return { semaforo: "ok", motivo, motivos: [motivo], sinais: [], ...base };
  }

  // ---- sinais: todo critério aceso, na ordem de prioridade histórica ----
  // Antes a fila retornava no primeiro match e os demais se perdiam; agora
  // cada um vira um Sinal. A ordem é a mesma dos early-returns antigos —
  // motivos[0] continua sendo o motivo que um consumidor legado lia.
  const sinais: Sinal[] = [];
  // recência do sinal em "há N dias" — data-pura passa direto (parsear
  // "YYYY-MM-DD" como UTC meia-noite voltaria um dia no fuso de SP)
  const haDias = (iso: string | null | undefined): string | undefined => {
    if (!iso) return undefined;
    const dia = /^\d{4}-\d{2}-\d{2}$/.test(iso)
      ? iso
      : toDateStr(new Date(iso));
    const d = diffDias(hojeStr, dia);
    return `há ${d} ${d === 1 ? "dia" : "dias"}`;
  };

  // combo do último registro consome os sinais individuais (é UM critério —
  // baixa+dificuldade juntas é risco; separadas seriam duas atenções)
  if (avaliacaoBaixa && comDificuldade)
    sinais.push({
      tipo: "avaliacao_baixa_dificuldade",
      tom: "risco",
      texto: `Avaliação baixa e dificuldade de ${DIFICULDADE_LABEL[ultimoReg!.dificuldade!] ?? ultimoReg!.dificuldade} no último encontro`,
    });

  // atraso só existe contra um calendário — na especialista esperado = feitos
  if (!ehEspecialista && atraso > 0) {
    // encontros oficiais já vencidos que nenhum realizado cobre — vira o
    // "6º e 7º" da linha; só sai no detalhe quando bate com a conta (um
    // realizado fora da janela pode cobrir outro número). Sorted by
    // numero: the set is born post-entry first and catch-up second,
    // which read "4º e 1º e 2º e 3º"
    const faltantes = [...numerosEsperados]
      .filter(
        (n) =>
          !dupla.encontros.some((e) => e.numero === n && e.status === "realizado")
      )
      .sort((a, b) => a - b);
    // the named step must be one that's actually due — naming a catch-up
    // item still waiting its turn in the queue would blame the dupla for a
    // miss the régua doesn't even count yet
    const faltante = primeiroEncontroFaltante(dupla, eventos, numerosEsperados, limbo);
    // a due catch-up step has no "same week" to make it up in — its official
    // week ended before the dupla existed. The truthful cadence is the
    // accelerated recovery queue (~2-3/week), not the weekly norm
    const catchupStep =
      faltante != null && defasados.some((e) => e.id === faltante.id);
    sinais.push(
      atraso >= 2
        ? {
            tipo: "atraso",
            tom: "risco",
            texto: `${atraso} encontros em atraso`,
            ...(faltantes.length === atraso
              ? { detalhe: faltantes.map((n) => `${n}º`).join(" e ") }
              : {}),
          }
        : {
            tipo: "atraso",
            tom: "atencao",
            texto: `Encontro ${faltante?.numero ?? esperado} ainda não aconteceu (${catchupStep ? "reposição em ritmo acelerado" : "reposição na mesma semana"})`,
          }
    );
  }
  if (avaliacaoBaixa && !comDificuldade)
    sinais.push({
      tipo: "avaliacao_baixa",
      tom: "atencao",
      texto: "Avaliação baixa no último encontro",
    });
  if (comDificuldade && !avaliacaoBaixa)
    sinais.push({
      tipo: "dificuldade",
      tom: "atencao",
      texto: `Dificuldade de ${DIFICULDADE_LABEL[ultimoReg!.dificuldade!] ?? ultimoReg!.dificuldade} identificada`,
    });
  // preventivo: encontro oficial da semana bate em ≤5 dias e a dupla ainda não marcou nada
  // (qualquer row com esse numero — agendada, realizada, cancelada — já cobre o encontro).
  // Só DPP: a especialista não tem data oficial — "ainda não agendou" não é sinal.
  if (!ehEspecialista) {
    const oficial = eventoDaSemana(eventos, hoje);
    const diasAteOficial = oficial ? diffDias(oficial.data, hojeStr) : null;
    const oficialNaDupla =
      oficial?.numero != null && dupla.encontros.some((e) => e.numero === oficial.numero);
    if (
      oficial?.numero != null &&
      diasAteOficial != null &&
      diasAteOficial >= 0 &&
      diasAteOficial <= 5 &&
      !proximo &&
      !oficialNaDupla
    )
      sinais.push({
        tipo: "preventivo",
        tom: "atencao",
        texto: `O ${oficial.numero}º encontro é ${formatDiaSemanaMes(oficial.data)} e ainda não foi agendado`,
      });
  }
  if (pendencia) {
    const quando = pendencia.realizado_em ?? pendencia.data_hora;
    sinais.push(
      pendencia.status === "agendado" || pendencia.status === "remarcado"
        ? {
            tipo: "limbo",
            tom: "atencao",
            texto: `${pendencia.numero}º encontro agendado já passou. Falta o registro`,
            ...(haDias(quando) ? { detalhe: haDias(quando) } : {}),
          }
        : {
            tipo: "registro_pendente",
            tom: "atencao",
            texto: "Encontro realizado sem registro",
            ...(haDias(quando) ? { detalhe: haDias(quando) } : {}),
          }
    );
  }
  if (encaminhamentoVencido) {
    // o combinado mais atrasado dita a recência do sinal
    const maisAntigo = dupla.encaminhamentos
      .filter((t) => t.status === "pendente" && t.prazo && t.prazo < hojeStr)
      .sort((a, b) => a.prazo!.localeCompare(b.prazo!))[0]?.prazo;
    sinais.push({
      tipo: "encaminhamento_vencido",
      tom: "atencao",
      texto: "Combinado com prazo vencido",
      ...(haDias(maisAntigo) ? { detalhe: haDias(maisAntigo) } : {}),
    });
  }
  // estagnação da trilha especialista (0073): sem calendário oficial, o
  // "parou no tempo" não aparece em atraso — 90 dias de trilha aberta sem
  // sessão recente nem agendada é o nudge do guia pra revisar o fit.
  const NOVENTA_DIAS = 90 * 86400000;
  if (
    ehEspecialista &&
    dupla.iniciada_em &&
    hoje.getTime() - new Date(`${dupla.iniciada_em}T12:00:00`).getTime() >= NOVENTA_DIAS &&
    !dupla.encontros.some((e) => {
      const quando = e.realizado_em ?? e.data_hora;
      return (
        e.status === "realizado" &&
        quando != null &&
        hoje.getTime() - new Date(quando).getTime() < NOVENTA_DIAS
      );
    }) &&
    !dupla.encontros.some(
      (e) =>
        (e.status === "agendado" || e.status === "remarcado") &&
        e.data_hora != null &&
        new Date(e.data_hora).getTime() >= hoje.getTime()
    )
  )
    sinais.push({
      tipo: "estagnacao",
      tom: "atencao",
      texto: "Trilha com 3 meses sem sessão nova. Vale checar se ainda faz sentido",
    });

  // o veredito é a pior faixa acesa — e o motivo o primeiro texto, como
  // sempre foi (o consumidor legado não nota a diferença)
  const semaforo: Semaforo = sinais.some((s) => s.tom === "risco")
    ? "risco"
    : sinais.length > 0
      ? "atencao"
      : "ok";
  const motivos =
    sinais.length > 0
      ? sinais.map((s) => s.texto)
      : [proximo ? `Próximo encontro ${formatDate(proximo.data_hora)}` : "Em dia"];
  return { semaforo, motivo: motivos[0], motivos, sinais, ...base };
}

/** Encontro da trilha ainda sem row em `encontros` — candidato a "aconteceu
 *  sem agendar" (registro retroativo). DPP: só oficiais já vencidos na janela
 *  da dupla, com a data oficial como sugestão. Especialista: qualquer passo
 *  ainda não coberto — sem data sugerida (não existe calendário pra sugerir). */
export type EncontroFaltante = { numero: number; dataSugerida: string | null };

// ---------- trilha especialista: numero = tentativa, passo = rank (0074) ----
// Desde a 0074 o `numero` do encontro numa dupla de especialista é o ORDINAL
// DA TENTATIVA (1, 2, 3… a cada pedido aceito) — um nao_aconteceu não queima
// passo do guia. O passo que cada sessão cobre é o rank dela entre os
// realizados; pra uma tentativa pendente/falha é onde ela cairia se rolasse.

/** Passo do guia (1..5) que uma tentativa cobre — `encontros` deve ser a
 *  lista da MESMA dupla. Clampa no teto da trilha: um hipotético 6º
 *  realizado continua contando o 5º (o budget do banco barra antes). */
export function passoEsp(
  encontro: Pick<Encontro, "numero" | "status">,
  encontros: Pick<Encontro, "numero" | "status">[]
): number {
  const realizadosAntes = encontros.filter(
    (e) => e.status === "realizado" && e.numero < encontro.numero
  ).length;
  return Math.min(
    Math.max(1 + realizadosAntes, 1),
    TRILHA_LEN.especialista
  );
}

/** O encontro que representa um passo do guia numa dupla de especialista:
 *  o realizado que o cobriu (rank único), senão a tentativa mais recente
 *  mirando nele — o nó mostra a última cartada, não o rastro de falhas. */
export function encontroDoPassoEsp(
  encontros: Encontro[],
  passo: number
): Encontro | null {
  let alvo: Encontro | null = null;
  for (const e of encontros) {
    if (passoEsp(e, encontros) !== passo) continue;
    if (
      !alvo ||
      e.status === "realizado" ||
      (alvo.status !== "realizado" && e.numero > alvo.numero)
    ) {
      alvo = e;
    }
  }
  return alvo;
}

/** "5º encontro com Ricardo" (DPP) / "Sessão 3 com Sofia" (trilha de
 *  especialista) — o rótulo canônico do passo, com o nome de quem conduz
 *  quando existe. `numero` é o nº de EXIBIÇÃO: no DPP é o próprio
 *  `encontro.numero`; na trilha esp é o passo do guia (`passoEsp`), nunca
 *  a tentativa da row. `com` entra INTEIRO depois de "com" — quem chama
 *  resolve o corte: primeiro nome de pessoa real ou a frase de fallback
 *  inteira ("seu especialista"); truncar aqui virava "com seu". */
export function rotuloPasso({
  esp,
  numero,
  com,
}: {
  esp: boolean;
  numero: number;
  com?: string | null;
}): string {
  const quem = com?.trim();
  const base = esp ? `Sessão ${numero}` : `${numero}º encontro`;
  return quem ? `${base} com ${quem}` : base;
}

/** O mesmo rótulo a partir da row: na trilha esp o `passoEsp` sobre os
 *  encontros da MESMA dupla resolve o nº de exibição — a tentativa nunca
 *  vira rótulo ("4º encontro" onde a régua diz "Sessão 3" era o bug). */
export function rotuloEncontro(
  encontro: Pick<Encontro, "numero" | "status">,
  encontros: Pick<Encontro, "numero" | "status">[],
  { esp, com }: { esp: boolean; com?: string | null }
): string {
  return rotuloPasso({
    esp,
    numero: esp ? passoEsp(encontro, encontros) : encontro.numero,
    com,
  });
}

/** Passos do guia já cobertos pelos realizados da dupla — o que alimenta
 *  contador, quadrados e aria-label de progresso. No DPP o nº oficial já é
 *  o passo; na trilha de especialista a tentativa vira rank entre os
 *  realizados via `passoEsp` (a 4ª tentativa pode ser a 3ª sessão) —
 *  `numero` cru nunca entra aqui (REALIZA-498). */
export function passosRealizadosDe(dupla: {
  trilha?: "dpp" | "especialista" | null;
  encontros: Pick<Encontro, "numero" | "status">[];
}): number[] {
  const ehEsp = dupla.trilha === "especialista";
  return dupla.encontros
    .filter((e) => e.status === "realizado")
    .map((e) => (ehEsp ? passoEsp(e, dupla.encontros) : e.numero));
}

/** "4 de 16 encontros feitos" (DPP) / "2 de 5 sessões feitas" (trilha de
 *  especialista) — a frase canônica de progresso de trilha (REALIZA-498).
 *  Uma régua só: o que já aconteceu de verdade sobre o total dela; quem
 *  quer a posição corrente usa "você está no N", não esta frase. `curta` é
 *  a forma apertada dos contadores densos ("4 de 16 encontros" / "2 de 5
 *  sessões") — o particípio sai, a unidade fica: "N de M" sem dizer DE QUÊ
 *  lia como contagem solta. Os números são capados no [0, total] — a frase
 *  não mente com realizados extras nem negativo. */
export function progressoTrilha({
  esp,
  feitos,
  total,
  curta = false,
}: {
  esp: boolean;
  feitos: number;
  total: number;
  curta?: boolean;
}): string {
  const t = Math.max(total, 0);
  const n = Math.min(Math.max(feitos, 0), t);
  const unidade = esp ? "sessões" : "encontros";
  return curta
    ? `${n} de ${t} ${unidade}`
    : `${n} de ${t} ${unidade} ${esp ? "feitas" : "feitos"}`;
}

/** O que a superfície de agendamento precisa saber da dupla — derivação única
 *  usada pela ficha, pela home do mentor e pela agenda (era copiada em cada). */
export type AlvoAgendamento = {
  /** saude.proximo?.numero ?? primeiro nº ainda não realizado (teto = total). */
  proximoNumero: number;
  /** A row real do nº alvo — agendada, não-aconteceu… — é o que o dialog edita. */
  encontroAlvo: Encontro | null;
  /** Data oficial do nº alvo no calendário do ciclo (YYYY-MM-DD). */
  sugeridoProximo?: string;
  /** Oficiais vencidos dentro da janela da dupla e sem row em encontros. */
  faltantes: EncontroFaltante[];
  /** Todos os encontros do ciclo realizados de fato. É factual: nunca inclui
   *  regularização e é o único booleano apto a copy de conclusão. */
  cicloCompleto: boolean;
  /** Não há alvo operacional de agendar/retroativo porque o ciclo acabou de
   *  fato ou o restante está coberto por regularização viva. Nunca usar para
   *  dizer que a jornada foi concluída ou que encontros aconteceram. */
  suprimirCtaOperacional: boolean;
  /** Subcaso de `suprimirCtaOperacional`: a supressão vem de regularização,
   *  não de realização factual. Serve para copy neutra/operacional. */
  operacaoRegularizadaSemCta: boolean;
};

export function alvoAgendamento(
  dupla: Dupla,
  eventos: CicloEvento[],
  hoje = new Date()
): AlvoAgendamento {
  // mesmo recorte do semáforo — os faltantes/sugestões saem do calendário dela
  eventos = eventosDoCronograma(eventos, dupla.cronograma_id);
  const saude = saudadeDaDupla(dupla, eventos, hoje);
  const ehEspecialista = dupla.trilha === "especialista";
  const encontroEventos = eventos.filter(encontroDatado);
  const numerosDoCalendario = new Set(
    encontroEventos.filter((e) => e.numero != null).map((e) => e.numero!)
  );
  // A fila só reconhece regularização de passo que existe no calendário da
  // trilha. A interseção temporal com o S0/D0 continua sendo contrato da
  // camada de dados — o domínio não tem a data do snapshot.
  const regularizados = numerosRegularizadosDaDupla(
    dupla,
    ehEspecialista ? [] : numerosDoCalendario
  );
  // DPP mede contra os encontros do ciclo; a especialista tem o teto próprio.
  // DPP sem cronograma (estado inválido — o CHECK do banco barra, mas dado
  // legado pode chegar): total 0 marcaria cicloCompleto e apagaria os CTAs;
  // o fallback pro teto canônico mantém a dupla agendável até a correção.
  const total = ehEspecialista
    ? TRILHA_LEN.especialista
    : encontroEventos.length
      ? encontroEventos.length
      : TRILHA_LEN.dpp;
  const numerosFeitos = new Set(
    dupla.encontros.filter((e) => e.status === "realizado").map((e) => e.numero)
  );
  let proximoNumero: number;
  let encontroAlvo: Encontro | null;
  if (ehEspecialista) {
    // numero é tentativa (0074): proximoNumero fala em PASSO — o do agendado
    // futuro se houver, senão o primeiro passo sem realizado que o cubra
    proximoNumero = saude.proximo
      ? passoEsp(saude.proximo, dupla.encontros)
      : Math.min(saude.feitos + 1, total);
    // a row alvo é a tentativa que representa o passo — com agendado futuro
    // é ele mesmo; senão, a última tentativa do passo (nao_aconteceu pode
    // ser remarcada — a action edita a row existente)
    encontroAlvo =
      saude.proximo ?? encontroDoPassoEsp(dupla.encontros, proximoNumero);
  } else {
    // primeiro número ainda não realizado — reposição deixa buracos na
    // sequência (ex.: fez o 4º antes do 3º), então "feitos + 1" podia cair
    // num realizado
    // regularizado não é feito, mas já não é alvo de agendamento: a fila
    // avança para o primeiro passo ainda não resolvido
    const numerosResolvidos = new Set([...numerosFeitos, ...regularizados]);
    // a fila recomeça no 1º passo oficial — os defasados anteriores à
    // entrada da dupla são os primeiros a entrar no catch-up retroativo
    let primeiroFaltante =
      encontroEventos
        .filter((e) => e.numero != null)
        .sort((a, b) => a.data.localeCompare(b.data))[0]?.numero ?? 1;
    while (numerosResolvidos.has(primeiroFaltante)) primeiroFaltante++;
    proximoNumero = saude.proximo?.numero ?? Math.min(primeiroFaltante, total);
    // a row real desse número é o que o dialog edita; saude.proximo só cobre
    // agendados futuros
    encontroAlvo = dupla.encontros.find((e) => e.numero === proximoNumero) ?? null;
  }
  // sem calendário oficial não há data a sugerir — o dialog abre em branco.
  // A data oficial é a do PDF como ela é — quinta-feira numa semana de
  // encontro duplo sugere quinta, não terça.
  const hojeStr = toDateStr(hoje);
  // defasado tem data oficial anterior à entrada da dupla — sugerir ela
  // agendaria no passado; o dialog abre em branco e a dupla escolhe a
  // reposição. Passo pós-entrada sugere a data oficial mesmo vencida:
  // é o caso do faltante retroativo ("rolou sem agendar").
  const sugeridoProximo = ehEspecialista
    ? undefined
    : (() => {
        const ev = encontroEventos.find((e) => e.numero === proximoNumero);
        return ev && (!dupla.iniciada_em || ev.data >= dupla.iniciada_em)
          ? ev.data
          : undefined;
      })();
  const comEncontro = new Set(dupla.encontros.map((e) => e.numero));
  // passo com tentativa ainda em aberto (agendada/remarcada) não é faltante:
  // "rolou mesmo assim" se resolve marcando ESSA row, não criando outra
  const passosEmAberto = ehEspecialista
    ? new Set(
        dupla.encontros
          .filter((e) => e.status === "agendado" || e.status === "remarcado")
          .map((e) => passoEsp(e, dupla.encontros))
      )
    : null;
  const faltantes: EncontroFaltante[] = ehEspecialista
    ? // passo ainda não coberto por um realizado nem mirado por uma
      // tentativa em aberto — "aconteceu sem agendar" registra a tentativa
      // nova; o passo é o rank, não o numero da row
      Array.from(
        { length: Math.max(0, total - saude.feitos) },
        (_, i) => saude.feitos + i + 1
      )
        .filter((p) => !passosEmAberto!.has(p))
        .map((numero) => ({ numero, dataSugerida: null }))
    : encontroEventos.flatMap((e) =>
        e.numero != null &&
        e.data <= hojeStr &&
        !comEncontro.has(e.numero) &&
        !regularizados.has(e.numero)
          ? [
              {
                numero: e.numero,
                // defasado: the official date predates the entry — the
                // raw suggestion fails server-side ("antes do início da
                // mentoria"), so it climbs to the dupla's piso
                dataSugerida:
                  dupla.iniciada_em != null && e.data < dupla.iniciada_em
                    ? dupla.iniciada_em
                    : e.data,
              },
            ]
          : []
      );

  const cicloCompleto = ehEspecialista
    ? saude.feitos >= total
    : numerosFeitos.size >= total;
  const resolvidosOperacionalmente = new Set([...numerosFeitos, ...regularizados]);
  const operacaoRegularizadaSemCta =
    !cicloCompleto &&
    regularizados.size > 0 &&
    !ehEspecialista &&
    resolvidosOperacionalmente.size >= total;

  return {
    proximoNumero,
    encontroAlvo,
    sugeridoProximo,
    faltantes,
    cicloCompleto,
    suprimirCtaOperacional: cicloCompleto || operacaoRegularizadaSemCta,
    operacaoRegularizadaSemCta,
  };
}

/** Situação de um passo na trilha de jornada — mesma gramática dos dots da
 *  agenda: fill = aconteceu (lime com registro, âmbar sem), anel = futuro ou
 *  incerteza, apagado = não rolou. */
export type EstadoNoJornada =
  | "realizado_completo"   // realizado + registro entregue
  | "pendente_registro"    // realizado sem registro — o âmbar que a coordenação monitora
  | "regularizado_anistia" // regularização viva — neutro, nunca realizado
  | "limbo"                // agendado vencido sem registro — pode ter rolado
  | "agendado"             // agendado/remarcado ainda por vir
  | "nao_aconteceu"        // nao_aconteceu/cancelado
  | "futuro";              // sem row — a caminho

export type MarcoJornada = "primeiro" | "metade" | "reta_final" | "completo";

export type NoJornada = {
  /** 1..total dentro da janela da dupla (não é o nº oficial do encontro). */
  posicao: number;
  numero: number;
  /** Passo do guia — data null na trilha especialista. */
  evento: PassoGuia;
  estado: EstadoNoJornada;
  encontro: Encontro | null;
  /** Marco cuja posição-limiar é este nó — só setado depois de atingido. */
  marco: MarcoJornada | null;
};

export type JornadaDupla = {
  nos: NoJornada[];
  /** Encontros oficiais na janela (pode ser < 16 em dupla de meio de ciclo). */
  total: number;
  feitos: number;
  comRegistro: number;
  /** pendente_registro + limbo — o que ainda pede confirmação. */
  pendentesRegistro: number;
  /** Nº oficial do 1º passo ainda não realizado — o "você está aqui" (anel na
   *  trilha). O estado do nó segue verdadeiro: um limbo ou nao_aconteceu como
   *  passo atual continua mostrando que pede ação. Null quando completa ou a
   *  dupla não está ativa (trilha congela — nada pede ação). */
  proximoNumero: number | null;
  faseAtual: { indice: number; total: number; nome: string } | null;
  completa: boolean;
};

/** Limiares dos marcos sobre `feitos` — por posição na janela, nunca por nº
 *  oficial (a jornada pode começar no meio do ciclo). `reta_final` se
 *  auto-exclui em trilhas curtas (na de 5, total−3 ≤ metade). Exportada pro
 *  card de conquistas datar o marco (o p-ésimo realizado) e achar o próximo. */
export function limiaresMarcos(total: number): [MarcoJornada, number][] {
  const metade = Math.ceil(total / 2);
  const l: [MarcoJornada, number][] = [["primeiro", 1], ["metade", metade]];
  if (total - 3 > metade) l.push(["reta_final", total - 3]);
  l.push(["completo", total]);
  return l;
}

/** Marcos cujo limiar foi cruzado entre `antes` e `depois` realizados — o
 *  notifier dispara só o que é novo (e só o mais alto da leva). */
export function marcosEntre(antes: number, depois: number, total: number): MarcoJornada[] {
  if (depois <= antes || total <= 0) return [];
  return limiaresMarcos(total)
    .filter(([, p]) => p > antes && p <= depois)
    .map(([m]) => m);
}

/** Mapa de progresso da dupla: os passos da trilha (`passosDaTrilha`) como
 *  nós numerados. Derivação pura — o estado já está gravado nas rows; nada
 *  aqui persiste. Passos oficiais anteriores ao início da dupla não entram:
 *  buraco no começo leria como perda, e a trilha é só-positiva. Na trilha
 *  especialista os passos não têm data — `janela` é sempre o guia inteiro. */
export function jornadaDaDupla(
  dupla: Dupla,
  passos: PassoGuia[],
  hoje = new Date()
): JornadaDupla {
  const oficiais = [...passos].sort((a, b) => a.numero - b.numero);
  // a trilha mostra o guia inteiro: passos anteriores à entrada da dupla
  // ficam visíveis como pendentes — são os defasados do catch-up
  // retroativo (~2-3/semana, ver defasadosVencidos)
  const janela = oficiais;
  const total = janela.length;
  // DPP: numero é a identidade do passo. Especialista (0074): numero é a
  // tentativa — o passo é o rank entre realizados; várias tentativas miram o
  // mesmo passo e o nó mostra a última (o realizado sempre vence).
  const ehEsp = dupla.trilha === "especialista";
  const numerosValidosRegularizacao = ehEsp
    ? []
    : janela.map((passo) => passo.numero);
  const encontros = encontrosComRegularizacao(dupla, numerosValidosRegularizacao);
  const regularizados = numerosRegularizadosDaDupla(dupla, numerosValidosRegularizacao);
  const porNumero = new Map(encontros.map((e) => [e.numero, e]));
  const cobertos = cobertosDaDupla(encontros);
  const encontroDoPasso = (numero: number): Encontro | null =>
    ehEsp
      ? encontroDoPassoEsp(encontros, numero)
      : (porNumero.get(numero) ?? null);

  const nos: NoJornada[] = janela.map((evento, i) => {
    const encontro = encontroDoPasso(evento.numero);
    let estado: EstadoNoJornada;
    if (!encontro)
      estado = regularizados.has(evento.numero) ? "regularizado_anistia" : "futuro";
    else if (encontro.status === "realizado")
      estado = encontroTemConteudo(encontro, cobertos)
        ? "realizado_completo"
        : "pendente_registro";
    else if (regularizados.has(evento.numero)) estado = "regularizado_anistia";
    else if (emLimbo(encontro, hoje.getTime(), cobertos))
      estado = "limbo";
    else if (encontro.status === "agendado" || encontro.status === "remarcado")
      estado = "agendado";
    else estado = "nao_aconteceu";
    return { posicao: i + 1, numero: evento.numero, evento, estado, encontro, marco: null };
  });

  const realizado = (n: NoJornada) =>
    n.estado === "realizado_completo" || n.estado === "pendente_registro";
  const feitos = nos.filter(realizado).length;
  const ativa = dupla.status === "ativa";

  // "você está aqui" = primeiro passo ainda não realizado — pode ser um atraso
  // a recuperar (limbo/nao_aconteceu), não só um futuro. O nó não muda de
  // estado: o anel marca posição, a cor segue dizendo o que falta.
  const resolvidoParaFluxo = (n: NoJornada) =>
    realizado(n) || n.estado === "regularizado_anistia";
  const noAtual = ativa && feitos < total ? (nos.find((n) => !resolvidoParaFluxo(n)) ?? null) : null;

  // o marco mora na posição do limiar e só aparece depois de cruzado — marco
  // futuro não vira cadeado ("locked" é framing de falta)
  for (const [marco, pos] of limiaresMarcos(total)) {
    const no = nos[pos - 1];
    if (no && feitos >= pos) no.marco = marco;
  }

  // fase corrente = a do passo atual; congelada/completa, a do último passo
  // não realizado (onde a trilha parou) ou do último nó
  const noFase = noAtual ?? nos.find((n) => !resolvidoParaFluxo(n)) ?? nos[total - 1] ?? null;
  const fases = [...new Set(janela.map((e) => e.fase).filter((f): f is string => !!f))];
  const nomeFase = noFase?.evento.fase ?? null;
  const faseAtual =
    nomeFase && fases.includes(nomeFase)
      ? { indice: fases.indexOf(nomeFase) + 1, total: fases.length, nome: nomeFase }
      : null;

  return {
    nos,
    total,
    feitos,
    comRegistro: nos.filter((n) => n.estado === "realizado_completo").length,
    pendentesRegistro: nos.filter(
      (n) => n.estado === "pendente_registro" || n.estado === "limbo"
    ).length,
    proximoNumero: noAtual?.numero ?? null,
    faseAtual,
    completa: total > 0 && feitos >= total,
  };
}

/** Default de `duplas.iniciada_em` quando a coordenação não informa: uma semana
 *  antes do 1º encontro oficial — a dupla nasce "antes do ciclo", então os
 *  encontros contam desde o 1º (inclusive) sem depender de default = hoje. */
export function inicioDefaultDupla(
  eventos: Pick<CicloEvento, "tipo" | "data">[]
): string | null {
  const primeiro = eventos
    .filter(
      (e): e is Pick<CicloEvento, "tipo"> & { data: string } =>
        e.tipo === "encontro" && e.data != null
    )
    .sort((a, b) => a.data.localeCompare(b.data))[0];
  if (!primeiro) return null;
  const d = new Date(`${primeiro.data}T12:00:00`);
  d.setDate(d.getDate() - 7);
  return toDateStr(d);
}



const TZ = "America/Sao_Paulo";

const fmtDia = new Intl.DateTimeFormat("en-CA", {
  timeZone: TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const fmtHoraInteira = new Intl.DateTimeFormat("pt-BR", {
  timeZone: TZ,
  hour: "2-digit",
  hourCycle: "h23",
});

/** "hoje" no fuso do programa — en-CA formata YYYY-MM-DD. */
export function toDateStr(d: Date): string {
  return fmtDia.format(d);
}

export function diffDias(a: string, b: string): number {
  return Math.round((new Date(a).getTime() - new Date(b).getTime()) / 86400000);
}

/** "YYYY-MM-DD" é dia de calendário, não instante · âncora no meio-dia pra não voltar um dia no fuso. */
function paraData(iso: string): Date {
  return /^\d{4}-\d{2}-\d{2}$/.test(iso) ? new Date(`${iso}T12:00:00`) : new Date(iso);
}

// o ciclo cruza a virada do ano ("2026/2027" = out→jun) — "15 de jan." sem
// ano é ambíguo em registro e log, então os formatos de prosa levam ano
// sempre; os compactos de grid/trilha (diaCompacto, formatDiaNum) ficam sem
// os labels de turma moram em ./turma (helper único — turmaCurta,
// turmaLonga, turmaAno, turmaNumero); partesTurma segue importável daqui
// por compat com quem já lia do ciclo
export { partesTurma } from "./turma";

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "a definir";
  const d = paraData(iso);
  if (isNaN(d.getTime())) return "a definir";
  return d.toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: TZ,
  });
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "a definir";
  const d = paraData(iso);
  if (isNaN(d.getTime())) return "a definir";
  return d.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: TZ,
  });
}

/** "15/10 às 19:00" — compacto sem ano; é o formato do corpo das
 *  notificações de agenda (0072) e do aviso de encontro sobreposto. */
export function formatDiaHora(iso: string | null | undefined): string {
  if (!iso) return "a definir";
  const d = paraData(iso);
  if (isNaN(d.getTime())) return "a definir";
  const dia = d.toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    timeZone: TZ,
  });
  const hora = d.toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: TZ,
  });
  return `${dia} às ${hora}`;
}

/** "06/10/2026" — dia, mês e ano numerados. */
export function formatDiaMes(iso: string | null | undefined): string {
  if (!iso) return "a definir";
  const d = paraData(iso);
  if (isNaN(d.getTime())) return "a definir";
  return d.toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: TZ,
  });
}

/** "3,4 MB" / "218 KB" — pt-BR com vírgula decimal. */
export function formatTamanho(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    const mb = bytes / (1024 * 1024);
    return `${mb >= 10 ? Math.round(mb) : mb.toFixed(1).replace(".", ",")} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/** "15" — só o dia, pro nó da timeline de /registros. */
export function formatDiaNum(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = paraData(iso);
  if (isNaN(d.getTime())) return "";
  return d.toLocaleDateString("pt-BR", { day: "2-digit", timeZone: TZ });
}

/** "4 de nov." — dia + mês abreviado COM o ponto do Intl (a abreviação é
 *  parte do formato: "nov." não é pontuação da frase). Compacto pro
 *  summary do <details> das estações futuras e dos materiais trancados
 *  do acervo — saiu da página de materiais do jovem (spec 029) pra
 *  servir a trilha e a biblioteca. */
export function diaMesCurto(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = paraData(iso);
  if (isNaN(d.getTime())) return "";
  return d.toLocaleDateString("pt-BR", {
    day: "numeric",
    month: "short",
    timeZone: TZ,
  });
}

/** "set" — mês abreviado sem o ponto que o Intl pt-BR devolve ("set."). */
export function formatMesAbrev(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = paraData(iso);
  if (isNaN(d.getTime())) return "";
  return d
    .toLocaleDateString("pt-BR", { month: "short", timeZone: TZ })
    .replace(/\.$/, "");
}

/** "set de 2025" — mês abreviado sem ponto + ano ("no programa desde…"). */
export function formatMesAno(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = paraData(iso);
  if (isNaN(d.getTime())) return "";
  return d
    .toLocaleDateString("pt-BR", { month: "short", year: "numeric", timeZone: TZ })
    .replace(/\./, "");
}

/** "novembro de 2025" — mês por extenso + ano: o cabeçalho de grupo do
 *  histórico da agenda do jovem (o abreviado ler como etiqueta; o grupo
 *  de mês é título de seção e pede a forma cheia). */
export function formatMesAnoLongo(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = paraData(iso);
  if (isNaN(d.getTime())) return "";
  return d.toLocaleDateString("pt-BR", {
    month: "long",
    year: "numeric",
    timeZone: TZ,
  });
}

const TRES_DIAS_MS = 3 * 86400000;

/** Registro tardio: entregue mais de 3 dias depois de o encontro acontecer.
 *  Sem `realizado_em` cai na `data_hora` agendada; sem nenhuma das duas não dá
 *  pra atrasar → false. (Antes essa conta vivia duplicada em 3 componentes.) */
export function registroTardio(
  registro: { created_at: string },
  encontro?: { realizado_em: string | null; data_hora: string | null } | null
): boolean {
  const quando = encontro?.realizado_em ?? encontro?.data_hora;
  return (
    quando != null &&
    new Date(registro.created_at).getTime() - new Date(quando).getTime() >
      TRES_DIAS_MS
  );
}

/** Dias inteiros entre o encontro e a entrega do registro (0 quando não tardio). */
export function diasAtrasoRegistro(
  registro: { created_at: string },
  encontro?: { realizado_em: string | null; data_hora: string | null } | null
): number {
  const quando = encontro?.realizado_em ?? encontro?.data_hora;
  if (quando == null) return 0;
  const dias = Math.round(
    (new Date(registro.created_at).getTime() - new Date(quando).getTime()) /
      86400000
  );
  return Math.max(0, dias);
}

/** "terça-feira" — dia da semana por extenso; "" se a data for inválida. */
export function formatDiaSemana(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = paraData(iso);
  if (isNaN(d.getTime())) return "";
  return d.toLocaleDateString("pt-BR", { weekday: "long", timeZone: TZ });
}

/** "terça-feira (06/10)" — cai pra "06/10" se o dia da semana não resolver. */
export function formatDiaSemanaMes(iso: string | null | undefined): string {
  const dia = formatDiaSemana(iso);
  const dm = formatDiaMes(iso);
  return dia ? `${dia} (${dm})` : dm;
}

/** "terça 06/10 às 19:00" — o rótulo de um slot da agenda do especialista
 *  nos pickers de aceite/contra-proposta (mesma gramática do preview da
 *  grade em /agenda). */
export function rotuloSlot(iso: string): string {
  return `${formatDiaSemana(iso).replace("-feira", "")} ${formatDiaHora(iso)}`;
}

/** "terça-feira, 06/10 às 19:00" — dia da semana por extenso + data e hora:
 *  a linha de contexto do modal de avaliação (REALIZA-524) e do link
 *  público. Sem data legível devolve "data a confirmar", nunca inventa dia. */
export function formatDiaSemanaHora(iso: string | null | undefined): string {
  const dia = formatDiaSemana(iso);
  return dia ? `${dia}, ${formatDiaHora(iso)}` : "data a confirmar";
}

/** O slot proposto cai dentro da grade de disponibilidade? Recebe um
 *  timestamptz (o `inicio` da RPC slots_livres / slot_proposto da mesa) e
 *  cruza com as `celulas` da Disponibilidade — a régua pra destacar os
 *  horários do especialista que batem com a grade do jovem (WP6). O dia e a
 *  hora são lidos no fuso do programa: `new Date(iso).getHours()` daria a
 *  hora da máquina, que em UTC puxa o slot 3h pra frente — mesma razão pela
 *  qual a agenda usa Intl com timeZone e nunca getHours(). Slot inválido =
 *  incompatível (false), não erro. */
export function slotCompativel(
  d: Disponibilidade | null | undefined,
  iso: string
): boolean {
  const dt = new Date(iso);
  if (isNaN(dt.getTime())) return false;
  // formatToParts, não Number(format()) — se o CLDR passar a renderizar
  // "19h" em pt-BR, Number() devolvia NaN e todo slot virava incompatível
  const hora = Number(
    fmtHoraInteira.formatToParts(dt).find((p) => p.type === "hour")?.value
  );
  if (isNaN(hora)) return false;
  return disponibilidadeNaHora(d, diaSemanaDe(toDateStr(dt)), hora);
}

/** Sugestões do TagInput de áreas de atuação (onboarding + /perfil + ficha da
 *  coordenação) — o campo aceita digitação livre; a lista só acelera o toque.
 *  Teto de 10 itens / 40 chars por área é o CHECK profiles_areas_ok (0030). */
export const AREAS_SUGESTOES = [
  "tecnologia",
  "finanças",
  "carreira",
  "design",
  "marketing",
  "comunicação",
  "empreendedorismo",
  "educação",
  "dados",
  "direito",
  "saúde",
  "vendas",
  "produto",
  "RH",
  "projetos sociais",
];

/** Rótulo do papel — mora aqui (não em app-shell) pra server components poderem usar. */
export function papelLabel(role: string | null | undefined) {
  switch (role) {
    case "coordenacao": return "Coordenação";
    case "supervisor": return "Auxiliar executivo";
    case "mentor_dpp": return "Mentor DPP";
    case "mentor_especialista": return "Mentor especialista";
    case "mentorado": return "Mentorado";
    default: return "Sem papel definido";
  }
}

/** Papel COMPOSTO (REALIZA-262): quem acumula mentor_dpp + mentor_especialista
 *  é o híbrido — "Mentor DPP + especialista". Nos demais casos é o rótulo
 *  do primário. Pra badges/selects que mostram a pessoa como ela é. */
export function papelLabelComposto(
  p: { role: AppRole | null; papeis?: AppRole[] | null } | null | undefined
) {
  if (temPapel(p, "mentor_dpp") && temPapel(p, "mentor_especialista")) {
    return "Mentor DPP + especialista";
  }
  return papelLabel(p?.role);
}

/** Versão curta do papel — cabe nos ~80-140px da pill do header mobile e da
 *  DemoBar ("Auxiliar executivo" truncaria ali — sai só o núcleo). */
export function papelCurto(role: string | null | undefined) {
  switch (role) {
    case "coordenacao": return "Coordenação";
    case "supervisor": return "Auxiliar";
    case "mentor_dpp": return "Mentor DPP";
    case "mentor_especialista": return "Especialista";
    case "mentorado": return "Mentorado";
    case null:
    case undefined:
    case "": return "";
    default: return papelLabel(role);
  }
}

/** Quem pode ser `supervisor_id` de uma dupla: o papel supervisor e a
 *  coordenação — na operação real os supervisores ativos são da equipe
 *  executiva. Uma régua só pros selects de dupla e pras actions; o banco
 *  não olha papel (as policies trabalham com o vínculo supervisor_id). */
export function podeSupervisionar(role: string | null | undefined): boolean {
  return role === "supervisor" || role === "coordenacao";
}

/** D5 — no máximo 1 lembrete por dupla a cada 48h, qualquer autor, incluindo
 *  o WhatsApp manual (tipo `nudge` em `interacoes`). A RPC `enviar_lembrete`
 *  e a rota `/api/nudge` fazem cumprir; na UI o botão desabilita com a data. */
export const LEMBRETE_INTERVALO_MS = 48 * 3600 * 1000;

/** Até quando a dupla está bloqueada pra novo lembrete — null se livre. */
export function lembreteBloqueadoAte(
  ultimoNudge: { created_at: string } | null | undefined,
  agora: Date | number = new Date()
): Date | null {
  if (!ultimoNudge) return null;
  const fim = new Date(ultimoNudge.created_at).getTime() + LEMBRETE_INTERVALO_MS;
  return fim > +agora ? new Date(fim) : null;
}

/** Dígitos do telefone ou null — dado legado/edição manual pode ter
 *  caractere mas zero dígito ("-", "abc") e wa.me/ vazio abre a página de
 *  erro do WhatsApp, então falha aqui em vez de lá. */
function waDigitos(phone: string | null | undefined): string | null {
  const digits = phone?.replace(/\D/g, "") ?? "";
  return digits || null;
}

export function waLink(phone: string | null | undefined, mensagem: string): string | null {
  const digits = waDigitos(phone);
  // mensagem vazia emitia `?text=` (rascunho em branco — pra "só abrir a
  // conversa" existe o waChatLink, que não manda texto nenhum)
  if (!digits || !mensagem.trim()) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(mensagem)}`;
}

/** wa.me/<dígitos> puro — abre a conversa SEM texto pré-preenchido (o
 *  "só chamar": ícone da grade, ficha da pessoa, filtro de quem tem
 *  WhatsApp). Mensagem pronta é caso do waLink; mesma régua de dígitos. */
export function waChatLink(phone: string | null | undefined): string | null {
  const digits = waDigitos(phone);
  return digits ? `https://wa.me/${digits}` : null;
}

/** WhatsApp cru (`5511987654003`) → exibição `(11) 98765-4003`. Só mascara
 *  BR ("55" + 10/11 dígitos) — número estrangeiro volta cru, máscara errada
 *  é pior que nenhuma. Round-trip garantido: normWhatsapp re-normaliza. */
export function formatWhatsApp(d: string | null | undefined): string {
  if (!d) return "";
  const digits = d.replace(/\D/g, "");
  if (digits.startsWith("55") && (digits.length === 12 || digits.length === 13)) {
    const dd = digits.slice(2, 4);
    const rest = digits.slice(4);
    const split = rest.length === 9 ? 5 : 4;
    return `(${dd}) ${rest.slice(0, split)}-${rest.slice(split)}`;
  }
  return d;
}

/** href seguro: só http(s). O CHECK do banco (0023) barra a escrita; este
 *  guard cobre dado pré-constraint e qualquer escrita fora do app. */
export function linkSeguro(url: string | null | undefined): string | null {
  return url != null && /^https?:\/\//i.test(url) ? url : null;
}

/** Janela do "Entrar" na chamada (493/QW5): de 30 min antes a 2 h depois do
 *  horário marcado. Dentro dela a chamada é a ação primária; fora, o link
 *  segue acessível mas discreto — um "Entrar" preenchido o dia inteiro
 *  ensinava a ignorar o botão. Uma régua só pra home, agenda e ficha. */
const ENTRAR_ANTES_MS = 30 * 60 * 1000;
const ENTRAR_DEPOIS_MS = JANELA_CHAMADA_DEPOIS_MS;
const CHAMADA_EM_BREVE_MS = 24 * 3600 * 1000;

export function podeEntrarAgora(
  dataHora: string | null | undefined,
  agora: number | Date = Date.now()
): boolean {
  if (!dataHora) return false;
  const inicio = new Date(dataHora).getTime();
  if (Number.isNaN(inicio)) return false;
  const a = typeof agora === "number" ? agora : agora.getTime();
  return inicio - ENTRAR_ANTES_MS <= a && a <= inicio + ENTRAR_DEPOIS_MS;
}

/** Verdadeiro na janela da chamada (-30 min a +2 h) ou quando a sessão
 *  começa em até 24 h: define quando o card do próximo encontro segura o
 *  CTA preenchido na 1ª dobra da Home do jovem. */
export function sessaoNaJanelaOuEmBreve(
  dataHora: string | null | undefined,
  agora: number | Date = Date.now()
): boolean {
  if (!dataHora) return false;
  const inicio = new Date(dataHora).getTime();
  if (Number.isNaN(inicio)) return false;
  const a = typeof agora === "number" ? agora : agora.getTime();
  return inicio - CHAMADA_EM_BREVE_MS <= a && a <= inicio + ENTRAR_DEPOIS_MS;
}

export type NivelTemporalSessao =
  | "janela_aberta"
  | "em_breve"
  | "distante"
  | "passou";

/** Classificação determinística da distância até a próxima sessão:
 *  - `janela_aberta`: -30 min até +2 h (hora de entrar na chamada)
 *  - `em_breve`: > 30 min e <= 24 h (hoje/amanhã — chamada ganha destaque)
 *  - `distante`: > 24 h (calmo; cede destaque a pendência crítica)
 *  - `passou`: > +2 h (já saiu da janela; desfecho mora em JovemParaFazer) */
export function nivelTemporalSessao(
  dataHora: string | null | undefined,
  agora: number | Date = Date.now()
): NivelTemporalSessao | null {
  if (!dataHora) return null;
  const inicio = new Date(dataHora).getTime();
  if (Number.isNaN(inicio)) return null;
  const a = typeof agora === "number" ? agora : agora.getTime();
  if (a > inicio + ENTRAR_DEPOIS_MS) return "passou";
  if (a >= inicio - ENTRAR_ANTES_MS) return "janela_aberta";
  if (a >= inicio - CHAMADA_EM_BREVE_MS) return "em_breve";
  return "distante";
}

/** Verdadeiro quando o horário agendado já chegou e a sessão segue na janela (+2 h). */
export function sessaoEmAndamento(
  dataHora: string | null | undefined,
  agora: number | Date = Date.now()
): boolean {
  if (!dataHora) return false;
  const inicio = new Date(dataHora).getTime();
  if (Number.isNaN(inicio)) return false;
  const a = typeof agora === "number" ? agora : agora.getTime();
  return inicio <= a && a <= inicio + ENTRAR_DEPOIS_MS;
}

/** Link externo digitado/colado → URL http(s), teto de 300 chars. Sem
 *  scheme ganha https://; o que não virar URL com domínio volta null —
 *  mesma régua do normLinkedin do import (aqui sem acoplar ao módulo de
 *  planilha). Lado da escrita do linkSeguro: a ficha do mentorado usa pro
 *  currículo em link (0081). */
export function normLinkExterno(s: string): string | null {
  const v = s.trim();
  if (!v) return null;
  const com = /^https?:\/\//i.test(v) ? v : `https://${v.replace(/^\/+/, "")}`;
  try {
    const u = new URL(com);
    return u.hostname.includes(".") ? com.slice(0, 300) : null;
  } catch {
    return null;
  }
}

/** nomes pt-BR — cedilha/acento na ordem alfabética certa, case-insensitive.
 *  Mesma régua pra listas server e client (a collation do Postgres põe
 *  acentos depois de Z, então a ordenação final é sempre no app). */
export const comparaNome = (a: string, b: string) =>
  a.localeCompare(b, "pt-BR", { sensitivity: "base" });

/** Ordenação por urgência do semáforo — risco → atenção → ok. */
export const ORDEM_SEMAFORO: Record<Semaforo, number> = {
  risco: 0,
  atencao: 1,
  ok: 2,
} as const;

/** "há N min/h/d" — `agoraMs` vem congelado do chamador (useState(() =>
 *  Date.now()) no client ou Date.now() no server) pra não divergir entre
 *  SSR e hidratação. */
export function tempoRelativo(iso: string, agoraMs: number): string {
  const diff = agoraMs - new Date(iso).getTime();
  const min = Math.floor(diff / 60_000);
  if (min < 1) return "agora";
  if (min < 60) return `há ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `há ${h} h`;
  const d = Math.floor(h / 24);
  if (d === 1) return "ontem";
  if (d < 7) return `há ${d} d`;
  return formatDate(iso);
}

// ---------- chamados (0084) ----------
// Labels moram aqui (módulo puro, sem next/headers) porque quem renderiza
// é client component — queries-chamados é server-only.

export const CHAMADO_CATEGORIA_LABEL: Record<ChamadoCategoria, string> = {
  agenda: "Agenda",
  metodologia: "Metodologia",
  plataforma: "Plataforma",
  urgencia: "Urgência",
  outro: "Outro",
};

export const CHAMADO_STATUS_LABEL: Record<ChamadoStatus, string> = {
  aberto: "Aberto",
  em_atendimento: "Em atendimento",
  resolvido: "Resolvido",
};

export const CHAMADO_ORIGEM_LABEL: Record<string, string> = {
  manual: "Manual",
  registro: "Registro de encontro",
  avaliacao_jovem: "Avaliação do jovem",
};

/** Select "Dupla relacionada" do NovoChamadoDialog — só as duplas em que
 *  a pessoa é mentora, ativas ou pausadas. A home e a /chamados montam a
 *  lista pela mesma régua (getMinhasDuplas → este filtro); lista vazia
 *  esconde o campo. */
export function duplasOpcoesChamado(
  duplas: readonly {
    id: string;
    status: DuplaStatus;
    trilha: Trilha;
    mentor?: { id: string } | null;
    mentorado?: { nome: string | null } | null;
  }[],
  meuId: string
): { id: string; label: string }[] {
  return duplas
    .filter(
      (d) =>
        (d.status === "ativa" || d.status === "pausada") &&
        d.mentor?.id === meuId
    )
    .map((d) => ({
      id: d.id,
      label: `${d.mentorado?.nome ?? "Mentorado(a)"} · ${
        d.trilha === "especialista" ? "Especialista" : "DPP"
      }`,
    }));
}

/** Junta `mentorado_nome` aos chamados — o mapa vem duma leitura em lote
 *  (dupla_id → mentorado.nome), nunca N+1. Chamado sem dupla (ou cuja
 *  dupla a RLS não entrega) fica null e a interface omite o dado. */
export function anexarMentorado<T extends { dupla_id: string | null }>(
  itens: readonly T[],
  mentoradoPorDupla: ReadonlyMap<string, string | null>
): (T & { mentorado_nome: string | null })[] {
  return itens.map((c) => ({
    ...c,
    mentorado_nome: c.dupla_id
      ? (mentoradoPorDupla.get(c.dupla_id) ?? null)
      : null,
  }));
}
