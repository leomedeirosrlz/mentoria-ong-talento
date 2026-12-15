import { diffDias, formatDiaMes, semanaBounds, toDateStr } from "./ciclo";

/** Derivação única das pendências do jovem (REALIZA-493 / R1): responde
 *  "o que precisa de você agora?" numa lista só, ordenada por prioridade.
 *  A home e a agenda consomem a mesma fonte em vez de cada superfície
 *  derivar a sua. Pura e determinística: nada de relógio escondido — `hoje`
 *  (e o `agora` opcional, pra "hoje com hora passada") chegam por parâmetro;
 *  os arrays de entrada já vêm filtrados do servidor (RLS) e aqui só se
 *  projeta. Sem JSX, sem Supabase, sem efeitos. */

export type TipoPendencia =
  | "encontro_sem_desfecho"
  | "registro_retroativo"
  | "termo"
  | "combinado"
  | "avaliacao"
  | "especialista"
  | "aviso"
  | "chamado";

export type AcaoPendencia =
  | "responder_encontro"
  | "remarcar"
  | "registrar_retroativo"
  | "assinar"
  | "marcar_combinado"
  | "avaliar"
  | "ver_especialista"
  | "ler_aviso"
  | "abrir_chamado";

export type PendenciaJovem = {
  /** Estável e único: `${tipo}` + alvo — dois caminhos pro mesmo alvo não
   *  duplicam linha (a dedup é por id). */
  id: string;
  tipo: TipoPendencia;
  /** Maior primeiro — a ordem fixa das regras mora nos pesos abaixo. */
  prioridade: number;
  /** Frase curta, pt-BR, sem travessão. */
  titulo: string;
  contexto?: string;
  /** ISO ou YYYY-MM-DD pra ordenar/exibir; null ordena por último. */
  quando?: string | null;
  acao: {
    tipo: AcaoPendencia;
    rotulo: string;
    href?: string;
    /** O alvo da ação quando ela é um gesto na própria tela (dialog) e não
     *  uma navegação — encontro.id, combinado.id, nº do retroativo. */
    alvoId?: string;
  };
  acaoSecundaria?: {
    tipo: AcaoPendencia;
    rotulo: string;
    href?: string;
    alvoId?: string;
  };
  /** Só no primeiro item da lista ordenada — o gesto que ganha o botão
   *  preenchido. */
  destaque?: boolean;
};

// ---------- entradas (estruturais, fáceis de mapear das views do jovem) ----------

/** Encontro da dupla do jovem (JovemEncontro + o nome de quem conduz). */
export type EncontroPendencia = {
  id: string;
  /** Nº exibido: o número do encontro DPP ou o passo da sessão esp (o
   *  chamador resolve o rank via passoEsp quando `sessao` é true). */
  numero: number;
  status: string | null;
  /** ISO com hora ou YYYY-MM-DD — inválido/futuro não vira pendência. */
  dataHora: string | null;
  /** Trilha de especialista: "sessão" em vez de "encontro" no título. */
  sessao?: boolean;
  /** Quem conduz, já no formato do "com …" — primeiro nome OU a frase de
   *  fallback inteira ("seu mentor"); não truncar aqui. */
  comQuem?: string | null;
};

/** Passo oficial vencido e sem row — o retroativo elegível (0207/0208). O
 *  chamador cruza cronograma × encontros e manda só os nºs elegíveis. */
export type RetroPendencia = {
  numero: number;
  duplaId?: string | null;
  /** Data oficial do passo (YYYY-MM-DD) — ancora a "semana de dd/mm". */
  dataOficial?: string | null;
};

/** Documento do jovem_assinaturas: termo dele pra assinar ou a autorização
 *  que o responsável assina (o gesto dele é encaminhar o link). */
export type DocumentoPendencia = {
  id: string;
  slug?: string | null;
  titulo?: string | null;
  status: string | null;
  /** Token do link público /assinar/[token]; sem ele não há href. */
  token?: string | null;
  tokenExpiraEm?: string | null;
};

/** Encaminhamento onde o jovem é o responsável (jovem_encaminhamentos). */
export type CombinadoPendencia = {
  id: string;
  descricao: string | null;
  /** Prazo YYYY-MM-DD — sem prazo nunca "vence", então não entra. */
  prazo: string | null;
  status: string | null;
};

/** Encontro realizado ainda sem a estrela do jovem. */
export type AvaliacaoPendencia = {
  /** id do encontro — alvoId da sequência de avaliação (a âncora da
   *  sessão quando ela cobre um grupo, 018). */
  id: string;
  rotulo?: string | null;
  realizadoEm?: string | null;
  /** Trilha de especialista — "sessão" na contagem agrupada. */
  sessao?: boolean;
  /** Sessão combinada DPP: nº de passos que a resposta única cobre
   *  (>1 vira "a sessão cobre N passos" no contexto). */
  cobre?: number;
};

/** Solicitação 'sugerida': o mentor indicou um especialista e o jovem decide. */
export type SugestaoPendencia = {
  id: string;
  /** Quem sugeriu (mentor/coord) — o primeiro nome entra no título. */
  sugeridoPor?: string | null;
  especialistaNome?: string | null;
  criadoEm?: string | null;
};

/** Comunicado da coordenação — só urgente/importante viram pendência. */
export type AvisoPendencia = {
  id: string;
  titulo: string | null;
  prioridade: string | null;
  criadoEm?: string | null;
};

/** Chamado do jovem — entra quando a equipe respondeu na trilha pública
 *  ou já está cuidando (o chamador sabe pela projeção; a row sozinha não
 *  diz se a resposta é nova). */
export type ChamadoPendencia = {
  id: string;
  assunto?: string | null;
  /** "resposta": existe atualização pública da equipe na trilha — a única
   *  prova honesta de "respondeu". "cuidando": tem dono ou está em
   *  atendimento sem resposta pública ainda — estado neutro, não promessa.
   *  null: espera (aberto sem dono) ou desfecho (resolvido/cancelado) —
   *  não entra na lista. */
  andamento?: "resposta" | "cuidando" | null;
  /** Nome de quem respondeu ("Marina") — só preenchido com resposta; o
   *  primeiro nome entra no título. */
  respondeuNome?: string | null;
  atualizadoEm?: string | null;
};

/** Projeção linha do chamado → entrada de pendência (489/504). "A equipe
 *  respondeu" só quando `tem_resposta_equipe` marca uma atualização
 *  pública de quem não é o autor — atribuição e status provam interesse,
 *  não resposta. Atribuído/em atendimento sem resposta vira "cuidando".
 *  Resolvido nunca entra: a notificação chamado_resolvido já carrega o
 *  desfecho, e uma pendência sem gesto novo só eternizaria a linha.
 *  Status fora do enum conhecido (ex.: um futuro 'cancelado') também não
 *  acorda o jovem. Qualquer ChamadoFilaItem satisfaz a forma. */
export function chamadoPendencia(c: {
  id: string;
  assunto?: string | null;
  status?: string | null;
  atribuido_a?: string | null;
  atribuido_nome?: string | null;
  tem_resposta_equipe?: boolean | null;
  updated_at?: string | null;
}): ChamadoPendencia {
  const andamento =
    c.status !== "aberto" && c.status !== "em_atendimento"
      ? null
      : c.tem_resposta_equipe
        ? "resposta"
        : c.status === "em_atendimento" || c.atribuido_a != null
          ? "cuidando"
          : null;
  return {
    id: c.id,
    assunto: c.assunto ?? null,
    andamento,
    respondeuNome:
      andamento === "resposta" ? (c.atribuido_nome ?? null) : null,
    atualizadoEm: c.updated_at ?? null,
  };
}

export type EntradaPendencias = {
  /** "YYYY-MM-DD" no fuso do programa — sem Date.now() interno. */
  hoje: string;
  /** ISO opcional: habilita "hoje com hora passada" (encontro das 19h vira
   *  pendência às 20h). Ausente, só dia estritamente anterior conta. */
  agora?: string | null;
  encontros: EncontroPendencia[];
  avaliacoes: AvaliacaoPendencia[];
  documentos: DocumentoPendencia[];
  combinados: CombinadoPendencia[];
  sugestoes: SugestaoPendencia[];
  avisos: AvisoPendencia[];
  retro: RetroPendencia[];
  chamados?: ChamadoPendencia[];
};

// ---------- constantes ----------

/** Combinado entra quando falta pouco pro prazo — a janela do "vencendo"
 *  (vencido sempre entra, a diferença fica negativa). */
const JANELA_COMBINADO_DIAS = 3;

const PRIO_AVISO: Record<string, { prioridade: number; contexto: string }> = {
  urgente: { prioridade: 55, contexto: "Urgente" },
  importante: { prioridade: 45, contexto: "Importante" },
};

// ---------- helpers de data/texto ----------

/** "YYYY-MM-DD" é dia de calendário, não instante — âncora no meio-dia
 *  (mesma convenção do ciclo) pra o fuso da máquina não virar o dia. ISO
 *  completo segue instante. Null/inválido → null. */
function instanteDe(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const t = /^\d{4}-\d{2}-\d{2}$/.test(iso)
    ? new Date(`${iso}T12:00:00-03:00`).getTime()
    : Date.parse(iso);
  return Number.isNaN(t) ? null : t;
}

/** Dia de calendário do ISO no fuso do programa; null quando não é data. */
function diaDe(iso: string | null | undefined): string | null {
  const t = instanteDe(iso);
  return t == null ? null : toDateStr(new Date(t));
}

/** "17/11" — dia/mês compacto; null quando a entrada não é data. */
function ddmm(iso: string | null | undefined): string | null {
  const dia = diaDe(iso);
  return dia == null ? null : formatDiaMes(dia).slice(0, 5);
}

/** "Já passou" na régua da entrada: com `agora` compara instante (o
 *  encontro das 19h vira pendência às 20h); sem ele só dia estritamente
 *  anterior — não acusar o que ainda pode acontecer hoje. */
function passou(
  iso: string | null | undefined,
  hoje: string,
  agoraMs: number | null
): boolean {
  const t = instanteDe(iso);
  if (t == null) return false;
  if (agoraMs != null) return t < agoraMs;
  return diaDe(iso)! < hoje;
}

function primeiroNome(nome: string | null | undefined): string {
  return nome?.trim().split(/\s+/)[0] ?? "";
}

function lcfirst(s: string): string {
  return s.charAt(0).toLowerCase() + s.slice(1);
}

// ---------- derivações por tipo ----------

/** 100 — agendado cujo horário já passou e ninguém contou como foi. Um item
 *  por encontro; o desfecho é do jovem ("aconteceu") ou remarcação. */
function encontrosSemDesfecho(
  encontros: EncontroPendencia[],
  hoje: string,
  agoraMs: number | null
): PendenciaJovem[] {
  const out: PendenciaJovem[] = [];
  for (const e of encontros) {
    if (e.id == null || e.status !== "agendado") continue;
    if (e.dataHora == null || instanteDe(e.dataHora) == null) continue;
    if (!passou(e.dataHora, hoje, agoraMs)) continue;
    const sujeito = e.sessao
      ? `A ${e.numero}ª sessão`
      : `O ${e.numero}º encontro`;
    const quem = e.comQuem?.trim();
    out.push({
      id: `encontro:${e.id}`,
      tipo: "encontro_sem_desfecho",
      prioridade: 100,
      titulo: `${sujeito} era em ${ddmm(e.dataHora)}. Aconteceu?`,
      contexto: quem ? `com ${quem}` : undefined,
      quando: e.dataHora,
      acao: { tipo: "responder_encontro", rotulo: "Aconteceu", alvoId: e.id },
      acaoSecundaria: {
        tipo: "remarcar",
        rotulo: "Remarcar",
        alvoId: e.id,
      },
    });
  }
  return out;
}

/** 90 — passo oficial vencido e sem row: a sessão pode ter rolado sem
 *  agendamento e o jovem mesmo registra (a RPC revalida a janela). */
function retroativos(retro: RetroPendencia[]): PendenciaJovem[] {
  const out: PendenciaJovem[] = [];
  for (const r of retro) {
    if (!Number.isInteger(r.numero) || r.numero < 1) continue;
    // a janela honesta é a semana do guia, não o dia exato — o passo vale
    // pela semana oficial inteira
    const dia = diaDe(r.dataOficial);
    const seg = dia
      ? ddmm(semanaBounds(new Date(`${dia}T12:00:00-03:00`)).seg)
      : null;
    out.push({
      id: `retro:${r.duplaId ?? "dpp"}:${r.numero}`,
      tipo: "registro_retroativo",
      prioridade: 90,
      titulo: seg
        ? `O ${r.numero}º encontro era na semana de ${seg} e não está na agenda. Vocês se encontraram?`
        : `O ${r.numero}º encontro não está na agenda. Vocês se encontraram?`,
      quando: r.dataOficial ?? null,
      acao: {
        tipo: "registrar_retroativo",
        rotulo: "Sim, registrar",
        alvoId: String(r.numero),
      },
    });
  }
  return out;
}

/** 85 — documento esperando a assinatura (ou o encaminhamento ao
 *  responsável). Link expirado conta como passado: a expiração é lazy no
 *  banco — quem abre o link carimba, a pendência já desce. */
function documentos(
  documentos: DocumentoPendencia[],
  hoje: string,
  agoraMs: number | null
): PendenciaJovem[] {
  const out: PendenciaJovem[] = [];
  for (const d of documentos) {
    if (d.id == null || d.status !== "pendente") continue;
    if (passou(d.tokenExpiraEm, hoje, agoraMs)) continue;
    const autorizacao = d.slug === "autorizacao-responsavel";
    const tituloDoc = d.titulo?.trim();
    const expira = d.tokenExpiraEm ? formatDiaMes(d.tokenExpiraEm) : null;
    out.push({
      id: `doc:${d.id}`,
      tipo: "termo",
      prioridade: 85,
      titulo: autorizacao
        ? "Encaminhe a autorização para seu responsável"
        : d.slug === "termo-mentorando" || !tituloDoc
          ? "Assine o termo de participação"
          : `Assine ${lcfirst(tituloDoc)}`,
      contexto:
        expira && expira !== "a definir" ? `vale até ${expira}` : undefined,
      quando: d.tokenExpiraEm ?? null,
      acao: {
        tipo: "assinar",
        rotulo: autorizacao ? "Encaminhar" : "Assinar",
        href: d.token ? `/assinar/${d.token}` : undefined,
        alvoId: d.id,
      },
    });
  }
  return out;
}

/** 80 — combinado aberto com prazo dentro da janela (ou já vencido).
 *  Sem prazo nunca vence, então não entra aqui — segue na lista normal. */
function combinados(
  combinados: CombinadoPendencia[],
  hoje: string
): PendenciaJovem[] {
  const out: PendenciaJovem[] = [];
  for (const c of combinados) {
    if (c.id == null || c.status === "feito") continue;
    const diaPrazo = diaDe(c.prazo);
    if (diaPrazo == null) continue;
    if (diffDias(diaPrazo, hoje) > JANELA_COMBINADO_DIAS) continue;
    const vencido = diaPrazo < hoje;
    const descricao = c.descricao?.trim();
    out.push({
      id: `combinado:${c.id}`,
      tipo: "combinado",
      prioridade: 80,
      titulo: `${descricao || "Combinado"} · até ${ddmm(diaPrazo)}`,
      contexto: vencido
        ? "passou do prazo, vale fazer mesmo assim"
        : undefined,
      quando: diaPrazo,
      acao: {
        tipo: "marcar_combinado",
        rotulo: "Marcar feito",
        href: "/jovem#combinados-titulo",
        alvoId: c.id,
      },
    });
  }
  return out;
}

/** 70 — UMA linha agrupada por mais avaliações que haja: avaliar é gesto
 *  leve e em sequência, não N itens competindo com o encontro. O alvo é o
 *  encontro mais recente (o primeiro da sequência). */
function avaliacoes(lista: AvaliacaoPendencia[]): PendenciaJovem[] {
  const validas = lista.filter((a) => a.id != null);
  if (validas.length === 0) return [];
  const maisRecente = [...validas].sort(
    (a, b) =>
      (instanteDe(b.realizadoEm) ?? Number.NEGATIVE_INFINITY) -
      (instanteDe(a.realizadoEm) ?? Number.NEGATIVE_INFINITY)
  )[0];
  const n = validas.length;
  const algumaSessao = validas.some((a) => a.sessao);
  const todasSessao = validas.every((a) => a.sessao);
  // sessão combinada DPP (018): a resposta única cobre um grupo — o
  // contexto conta o alcance em vez de repetir "1 min"
  const coberturaUnica = n === 1 ? (validas[0].cobre ?? 0) : 0;
  const sujeito =
    n === 1
      ? todasSessao || coberturaUnica > 1
        ? "sessão esperando"
        : "encontro esperando"
      : todasSessao
        ? "sessões esperando"
        : algumaSessao
          ? "encontros e sessões esperando"
          : "encontros esperando";
  return [
    {
      id: "avaliacoes",
      tipo: "avaliacao",
      prioridade: 70,
      titulo: `${n} ${sujeito} sua avaliação`,
      contexto:
        coberturaUnica > 1
          ? `a sessão cobre ${coberturaUnica} passos · 1 min`
          : "1 min cada",
      quando: maisRecente.realizadoEm ?? null,
      acao: {
        tipo: "avaliar",
        rotulo: n === 1 ? "Avaliar" : "Avaliar em sequência",
        alvoId: maisRecente.id,
      },
    },
  ];
}

/** 60 — o mentor sugeriu um especialista; a decisão é do jovem e mora na
 *  página de especialistas. */
function sugestoes(lista: SugestaoPendencia[]): PendenciaJovem[] {
  const out: PendenciaJovem[] = [];
  for (const s of lista) {
    if (s.id == null) continue;
    out.push({
      id: `especialista:${s.id}`,
      tipo: "especialista",
      prioridade: 60,
      titulo: `${primeiroNome(s.sugeridoPor) || "Seu mentor"} sugeriu um especialista`,
      contexto: s.especialistaNome?.trim() || undefined,
      quando: s.criadoEm ?? null,
      acao: {
        tipo: "ver_especialista",
        rotulo: "Ver especialista",
        href: "/jovem/especialistas",
        alvoId: s.id,
      },
    });
  }
  return out;
}

/** 55 urgente / 45 importante — o comum segue recolhido na seção, não
 *  vira tarefa. */
function avisos(lista: AvisoPendencia[]): PendenciaJovem[] {
  const out: PendenciaJovem[] = [];
  for (const a of lista) {
    const prio = a.prioridade ? PRIO_AVISO[a.prioridade] : undefined;
    if (a.id == null || !prio || !a.titulo?.trim()) continue;
    out.push({
      id: `aviso:${a.id}`,
      tipo: "aviso",
      prioridade: prio.prioridade,
      titulo: a.titulo.trim(),
      contexto: prio.contexto,
      quando: a.criadoEm ?? null,
      acao: {
        tipo: "ler_aviso",
        rotulo: "Ler aviso",
        href: "/jovem#avisos",
        alvoId: a.id,
      },
    });
  }
  return out;
}

/** 50 — o pedido de ajuda andou: resposta pública da equipe ("X respondeu
 *  seu pedido") ou alguém cuidando sem resposta ainda (estado neutro — a
 *  linha informa, não promete). A conversa mora na home, na âncora #apoio. */
function chamados(lista: ChamadoPendencia[]): PendenciaJovem[] {
  const out: PendenciaJovem[] = [];
  for (const c of lista) {
    if (c.id == null || c.andamento == null) continue;
    const respondeu = c.andamento === "resposta";
    out.push({
      id: `chamado:${c.id}`,
      tipo: "chamado",
      prioridade: 50,
      titulo: respondeu
        ? `${primeiroNome(c.respondeuNome) || "A equipe"} respondeu seu pedido`
        : "A equipe está cuidando do seu pedido",
      contexto: c.assunto?.trim() || undefined,
      quando: c.atualizadoEm ?? null,
      acao: {
        tipo: "abrir_chamado",
        rotulo: respondeu ? "Ver resposta" : "Ver andamento",
        href: `/jovem?c=${c.id}#apoio`,
        alvoId: c.id,
      },
    });
  }
  return out;
}

// ---------- derivação ----------

/** Lista única e ordenada das pendências do jovem. Determinística: mesma
 *  entrada, mesma saída — prioridade desc, `quando` asc (nulos por último),
 *  `id` asc. Dedup por id. `destaque` só no primeiro. */
export function derivarPendencias(
  input: EntradaPendencias
): PendenciaJovem[] {
  const hoje = input.hoje;
  const agoraMs = instanteDe(input.agora);

  const itens = [
    ...encontrosSemDesfecho(input.encontros ?? [], hoje, agoraMs),
    ...retroativos(input.retro ?? []),
    ...documentos(input.documentos ?? [], hoje, agoraMs),
    ...combinados(input.combinados ?? [], hoje),
    ...avaliacoes(input.avaliacoes ?? []),
    ...sugestoes(input.sugestoes ?? []),
    ...avisos(input.avisos ?? []),
    ...chamados(input.chamados ?? []),
  ];

  const unicos = new Map<string, PendenciaJovem>();
  for (const p of itens) if (!unicos.has(p.id)) unicos.set(p.id, p);

  const ordenadas = [...unicos.values()].sort((a, b) => {
    if (b.prioridade !== a.prioridade) return b.prioridade - a.prioridade;
    const ta = instanteDe(a.quando);
    const tb = instanteDe(b.quando);
    if (ta != null && tb == null) return -1;
    if (ta == null && tb != null) return 1;
    if (ta != null && tb != null && ta !== tb) return ta - tb;
    return a.id.localeCompare(b.id);
  });

  if (ordenadas.length > 0) ordenadas[0].destaque = true;
  return ordenadas;
}

const TIPOS_PROMOVIVEIS_HOME = new Set<TipoPendencia>(["termo", "aviso"]);

export type ResultadoFiltroPendenciasHome = {
  pendencias: PendenciaJovem[];
  totalAntes: number;
  omitidos: number;
};

/** Filtra na Home do jovem apenas pendências de `termo`/`aviso` promovidas
 *  para `HomeDestaques`, mantendo `/jovem/agenda` e os demais tipos
 *  intocados. Recalcula `destaque` para o novo primeiro item da lista. */
export function filtrarPendenciasPromovidasHome(
  pendencias: readonly PendenciaJovem[],
  omitirIds: Iterable<string>
): ResultadoFiltroPendenciasHome {
  const excluir = new Set(omitirIds);
  if (excluir.size === 0) {
    return {
      pendencias: [...pendencias],
      totalAntes: pendencias.length,
      omitidos: 0,
    };
  }

  const filtradas: PendenciaJovem[] = [];
  for (const p of pendencias) {
    if (TIPOS_PROMOVIVEIS_HOME.has(p.tipo) && excluir.has(p.id)) {
      continue;
    }
    const destaque = filtradas.length === 0 ? true : undefined;
    if (p.destaque === destaque) {
      filtradas.push(p);
    } else {
      filtradas.push({ ...p, destaque });
    }
  }

  return {
    pendencias: filtradas,
    totalAntes: pendencias.length,
    omitidos: pendencias.length - filtradas.length,
  };
}

const TIPOS_PENDENCIA_CRITICA: ReadonlySet<TipoPendencia> = new Set([
  "encontro_sem_desfecho",
  "registro_retroativo",
  "termo",
  "avaliacao",
]);

/** Pendências que justificam segurar o CTA preenchido da 1ª dobra quando
 *  não há chamada dentro da janela nem sessão nas próximas 24 h. */
export function ehPendenciaCritica(
  pendencia: Pick<PendenciaJovem, "tipo">
): boolean {
  return TIPOS_PENDENCIA_CRITICA.has(pendencia.tipo);
}

/** Informa se o item gera botão acionável em `JovemParaFazer` (para evitar
 *  que um aviso sem link ou encontro de dupla parada roube o CTA único). */
export function pendenciaTemAcao(
  p: PendenciaJovem,
  ctx: {
    encontroAtivo: (alvoId: string) => boolean;
    temRetroativo: boolean;
    temAvaliacao: (alvoId: string) => boolean;
  }
): boolean {
  switch (p.tipo) {
    case "encontro_sem_desfecho":
      return p.acao.alvoId != null && ctx.encontroAtivo(p.acao.alvoId);
    case "registro_retroativo":
      return ctx.temRetroativo;
    case "termo":
      return Boolean(p.acao.href);
    case "combinado":
      return true;
    case "avaliacao":
      return p.acao.alvoId != null && ctx.temAvaliacao(p.acao.alvoId);
    case "especialista":
    case "aviso":
    case "chamado":
      return Boolean(p.acao.href);
    default:
      return false;
  }
}

/** Garante no máximo e exatamente 1 botão preenchido entre ProximoEncontro e
 *  o 1º item de JovemParaFazer quando existir pelo menos uma ação. */
export function decidirCtaPrimeiraDobra({
  proximoTemCta,
  chamadaNaJanelaOu24h,
  pendenciasVisiveis,
}: {
  proximoTemCta: boolean;
  chamadaNaJanelaOu24h: boolean;
  pendenciasVisiveis: readonly Pick<PendenciaJovem, "tipo">[];
}): {
  proximoFilled: boolean;
  paraFazerFilled: boolean;
} {
  if (chamadaNaJanelaOu24h && proximoTemCta) {
    return { proximoFilled: true, paraFazerFilled: false };
  }
  if (pendenciasVisiveis.some(ehPendenciaCritica)) {
    return { proximoFilled: false, paraFazerFilled: true };
  }
  if (proximoTemCta) {
    return { proximoFilled: true, paraFazerFilled: false };
  }
  return {
    proximoFilled: false,
    paraFazerFilled: pendenciasVisiveis.length > 0,
  };
}

// ---------- dispensa temporária ("Agora não", 24h neste aparelho) ----------

export const ADIAR_PENDENCIA_MS = 24 * 3600 * 1000;
export const ADIAR_PENDENCIA_STORAGE_KEY =
  "realiza:jovem:pendencias-adiadas:v1";

/** Mapa `pendenciaId -> expiraEmMs` (epoch UTC) salvo no localStorage do aparelho. */
export type MapaAdiamentosPendencia = Record<string, number>;

const TIPOS_PENDENCIA_ADIAVEL: ReadonlySet<TipoPendencia> = new Set([
  "avaliacao",
  "especialista",
  "aviso",
  "chamado",
]);

/** Apenas sugestões/pendências não bloqueantes podem ter o destaque adiado por
 *  24h neste aparelho. Obrigações críticas de desfecho, retroativo, termo e
 *  combinado nunca ganham "Agora não" — e nenhum item jamais some da lista. */
export function ehPendenciaAdiavel(
  pendencia: Pick<PendenciaJovem, "tipo">
): boolean {
  return TIPOS_PENDENCIA_ADIAVEL.has(pendencia.tipo);
}

/** Remove entradas expiradas (`expiraEmMs <= agoraMs`) ou inválidas. */
export function limparAdiamentosExpirados(
  mapa: MapaAdiamentosPendencia,
  agoraMs: number
): MapaAdiamentosPendencia {
  const limpo: MapaAdiamentosPendencia = {};
  for (const [id, expiraEm] of Object.entries(mapa)) {
    if (
      typeof expiraEm === "number" &&
      Number.isFinite(expiraEm) &&
      expiraEm > agoraMs
    ) {
      limpo[id] = expiraEm;
    }
  }
  return limpo;
}

/** Verdadeiro enquanto `agoraMs < expiraEmMs` (na fronteira exata já expirou). */
export function pendenciaEstaAdiada(
  id: string,
  mapa: MapaAdiamentosPendencia,
  agoraMs: number
): boolean {
  const expiraEm = mapa[id];
  return (
    typeof expiraEm === "number" &&
    Number.isFinite(expiraEm) &&
    expiraEm > agoraMs
  );
}

/** Registra o adiamento por `duracaoMs` (padrão 24h) e limpa expirados. */
export function registrarAdiamento(
  mapa: MapaAdiamentosPendencia,
  id: string,
  agoraMs: number,
  duracaoMs = ADIAR_PENDENCIA_MS
): MapaAdiamentosPendencia {
  return {
    ...limparAdiamentosExpirados(mapa, agoraMs),
    [id]: agoraMs + duracaoMs,
  };
}

/** Remove um adiamento manualmente ("Voltar destaque"). */
export function removerAdiamento(
  mapa: MapaAdiamentosPendencia,
  id: string
): MapaAdiamentosPendencia {
  const copia: MapaAdiamentosPendencia = { ...mapa };
  delete copia[id];
  return copia;
}

/** Parse defensivo de JSON lido do localStorage (nunca lança). */
export function lerAdiamentosStorage(
  raw: string | null
): MapaAdiamentosPendencia {
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {};
    }
    const out: MapaAdiamentosPendencia = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof v === "number" && Number.isFinite(v)) out[k] = v;
    }
    return out;
  } catch {
    return {};
  }
}

/** Escolhe qual único item de `JovemParaFazer` recebe o botão preenchido lima,
 *  respeitando adiamentos válidos (24h neste aparelho). Se o item originalmente
 *  em destaque foi adiado, só transfere o preenchido para outra pendência
 *  crítica não adiada; sem ela, retorna null (calma visual, sem esconder nada). */
export function escolherIdEmDestaqueParaFazer(input: {
  pendencias: readonly PendenciaJovem[];
  acaoPrincipal: boolean;
  adiados: MapaAdiamentosPendencia;
  agoraMs: number;
  temBotao: (p: PendenciaJovem) => boolean;
}): string | null {
  const { pendencias, acaoPrincipal, adiados, agoraMs, temBotao } = input;
  if (!acaoPrincipal) return null;

  const estaAdiada = (p: PendenciaJovem) =>
    ehPendenciaAdiavel(p) && pendenciaEstaAdiada(p.id, adiados, agoraMs);

  const destaqueMotor = pendencias.find((p) => p.destaque && temBotao(p));
  if (destaqueMotor) {
    if (!estaAdiada(destaqueMotor)) return destaqueMotor.id;
    const criticaSubstituta = pendencias.find(
      (p) =>
        p.id !== destaqueMotor.id &&
        ehPendenciaCritica(p) &&
        temBotao(p) &&
        !estaAdiada(p)
    );
    return criticaSubstituta?.id ?? null;
  }

  const primeiraAcionavel = pendencias.find(
    (p) => temBotao(p) && !estaAdiada(p)
  );
  return primeiraAcionavel?.id ?? null;
}
