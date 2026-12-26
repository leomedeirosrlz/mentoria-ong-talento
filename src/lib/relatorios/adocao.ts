// REALIZA-417 fase 2 — fetchers da aba Adoção. Mesmo contrato de
// dados.ts: `dados*` batem nas RPCs de agregação (0198 — o evento bruto
// nunca desce pro client) e os gêmeos `*Demo` fabricam as mesmas formas
// a partir do dataset demo (determinístico — a demo não coleta eventos
// reais, mas a aba precisa viver na demo pra review e e2e).

import type { SupabaseClient } from "@supabase/supabase-js";
import { MARCOS_ROLAGEM } from "@/lib/produto-eventos";
import {
  PAPEIS_ADOCAO,
  SUPERFICIES,
  SUPERFICIE_GUIA,
  anteriorCompleta,
  poucasPessoas,
  projetaPapeis,
  type Caminho,
  type CelulaMatriz,
  type DiaSerie,
  type EventoCru,
  type EventoRecente,
  type LinhaCoorte,
  type LinhaEventoExport,
  type LinhaSuperficie,
  type ResumoAdocao,
} from "@/lib/adocao";
import type { DemoData } from "@/lib/demo/data";
import { registroTemConteudo } from "@/lib/ciclo";
import type { ClasseDispositivo } from "@/lib/dispositivo";
import { GUIAS, GUIA_IDS } from "@/lib/guia-liza";

type Supa = SupabaseClient;

// ---------- real ----------

export async function dadosAdocaoResumo(
  supabase: Supa,
  desde: Date,
  papel: string | null = null
): Promise<ResumoAdocao> {
  const { data, error } = await supabase.rpc("adocao_resumo", {
    p_desde: desde.toISOString(),
    p_papel: papel,
  });
  if (error) throw error;
  const resumo = data as ResumoAdocao;
  // a RPC conta o guia da Liza como uso; o desconto sai daqui. Se a
  // exclusão for para o SQL, este bloco precisa sair junto
  const agora = new Date();
  const antes = new Date(2 * desde.getTime() - agora.getTime());
  const completa = anteriorCompleta(resumo.coletando_desde, desde, agora);
  const [atual, anterior] = await Promise.all([
    contaEventosGuia(supabase, desde, agora, papel),
    completa ? contaEventosGuia(supabase, antes, desde, papel) : 0,
  ]);
  return {
    ...resumo,
    ativas_prev: completa ? resumo.ativas_prev : null,
    gestos: Math.max(0, resumo.gestos - atual),
    gestos_prev:
      completa && resumo.gestos_prev != null
        ? Math.max(0, resumo.gestos_prev - anterior)
        : null,
  };
}

async function contaEventosGuia(
  supabase: Supa,
  desde: Date,
  ate: Date,
  papel: string | null
): Promise<number> {
  let q = supabase
    .from("produto_eventos")
    .select("id", { count: "exact", head: true })
    .eq("superficie", SUPERFICIE_GUIA)
    .gte("created_at", desde.toISOString())
    .lt("created_at", ate.toISOString());
  if (papel) q = q.eq("papel", papel);
  const { count, error } = await q;
  if (error) throw error;
  return count ?? 0;
}

export async function dadosAdocaoMatriz(
  supabase: Supa,
  desde: Date,
  papel: string | null
): Promise<CelulaMatriz[]> {
  const { data, error } = await supabase.rpc("adocao_matriz", {
    p_desde: desde.toISOString(),
    p_papel: papel,
  });
  if (error) throw error;
  return ((data ?? []) as CelulaMatriz[]).filter(
    (c) => c.superficie !== SUPERFICIE_GUIA
  );
}

export async function dadosAdocaoSerieDia(
  supabase: Supa,
  desde: Date,
  papel: string | null,
  /** quem já lê o guia passa a leitura, pra não repetir a ida ao banco */
  guia: Promise<CruAdocao> = dadosEventosGuia(supabase, desde, papel)
): Promise<DiaSerie[]> {
  const { data, error } = await supabase.rpc("adocao_serie_dia", {
    p_desde: desde.toISOString(),
    p_papel: papel,
  });
  if (error) throw error;
  const serie = (data ?? []) as DiaSerie[];
  // a série não traz superfície: desconta o guia por dia (São Paulo) e papel
  return descontaGuiaDaSerie(serie, (await guia).eventos);
}

const FMT_DIA_SP = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Sao_Paulo",
});

/** `pessoas` fica como veio: quem vê o guia está numa tela e já conta. */
export function descontaGuiaDaSerie(
  serie: DiaSerie[],
  guia: EventoCru[]
): DiaSerie[] {
  const por = new Map<string, number>();
  for (const e of guia) {
    const k = `${FMT_DIA_SP.format(new Date(e.created_at))}|${e.papel}`;
    por.set(k, (por.get(k) ?? 0) + 1);
  }
  return serie
    .map((s) => ({
      ...s,
      gestos: s.gestos - (por.get(`${s.dia}|${s.papel}`) ?? 0),
    }))
    .filter((s) => s.gestos > 0);
}

export async function dadosAdocaoSuperficies(
  supabase: Supa,
  desde: Date,
  papel: string | null
): Promise<LinhaSuperficie[]> {
  const { data, error } = await supabase.rpc("adocao_superficies", {
    p_desde: desde.toISOString(),
    p_papel: papel,
  });
  if (error) throw error;
  return ((data ?? []) as LinhaSuperficie[]).filter(
    (l) => l.superficie !== SUPERFICIE_GUIA
  );
}

export async function dadosAdocaoCoorte(
  supabase: Supa,
  semanas = 10
): Promise<LinhaCoorte[]> {
  const { data, error } = await supabase.rpc("adocao_coorte", {
    p_semanas: semanas,
  });
  if (error) throw error;
  return (data ?? []) as LinhaCoorte[];
}

export async function dadosAdocaoCaminhos(
  supabase: Supa,
  desde: Date,
  top = 8,
  papel: string | null = null
): Promise<Caminho[]> {
  const { data, error } = await supabase.rpc("adocao_caminhos", {
    p_desde: desde.toISOString(),
    p_top: top,
    p_papel: papel,
  });
  if (error) throw error;
  return (data ?? []) as Caminho[];
}

export async function dadosAdocaoRecentes(
  supabase: Supa,
  limite = 30
): Promise<EventoRecente[]> {
  const { data, error } = await supabase.rpc("adocao_recentes", {
    // pede folga (teto da RPC é 100) porque o guia é filtrado aqui
    p_limite: Math.min(100, limite * 4),
  });
  if (error) throw error;
  return ((data ?? []) as EventoRecente[])
    .filter((e) => e.superficie !== SUPERFICIE_GUIA)
    .slice(0, limite);
}

// ---------- cru paginado pros painéis ricos (REALIZA-454) ----------
// Sem RPC nova: a policy select de produto_eventos já dá o escopo honesto
// do caller (coord = tudo, self = próprio). A agregação fica em TS puro
// (lib/adocao.ts) — mesma régua dos presets do explorador. PostgREST
// corta em max_rows (1000): paginar sempre, como o /api/adocao/export.

const PAGINA_CRU = 1000;
// teto defensivo ~3x o volume esperado de 90d; truncado é declarado na
// UI (os gestos mantidos são os mais recentes — fetch desc, sort asc)
const TETO_CRU = 60_000;

export type CruAdocao = {
  eventos: EventoCru[];
  /** true quando o teto cortou a cauda antiga — o painel declara. */
  truncado: boolean;
  /** nomes resolvidos dos profile_id — demo traz junto; no real o
   *  fetcher de nomes cobre (select separado pra não repetir por linha) */
  nomes?: Map<string, string>;
};

export function dadosEventosRicos(
  supabase: Supa,
  desde: Date,
  papel: string | null
): Promise<CruAdocao> {
  return lerCru(supabase, desde, papel, false);
}

/** Só os eventos do guia da Liza, lidos à parte: o cru geral pode vir
 *  truncado e cortaria o guia junto. */
export function dadosEventosGuia(
  supabase: Supa,
  desde: Date,
  papel: string | null
): Promise<CruAdocao> {
  return lerCru(supabase, desde, papel, true);
}

async function lerCru(
  supabase: Supa,
  desde: Date,
  papel: string | null,
  soGuia: boolean
): Promise<CruAdocao> {
  const out: EventoCru[] = [];
  for (let i = 0; i < TETO_CRU; i += PAGINA_CRU) {
    let q = supabase
      .from("produto_eventos")
      .select("profile_id, papel, superficie, acao, meta, created_at")
      .gte("created_at", desde.toISOString())
      .order("created_at", { ascending: false })
      // o lote grava vários eventos no mesmo instante: sem o desempate a
      // paginação repete ou pula linha
      .order("id", { ascending: false })
      .range(i, i + PAGINA_CRU - 1);
    q = soGuia
      ? q.eq("superficie", SUPERFICIE_GUIA)
      : q.neq("superficie", SUPERFICIE_GUIA);
    if (papel) q = q.eq("papel", papel);
    const { data, error } = await q;
    if (error) throw error;
    out.push(...((data ?? []) as EventoCru[]));
    if ((data ?? []).length < PAGINA_CRU) {
      out.sort((a, b) => a.created_at.localeCompare(b.created_at));
      return { eventos: out, truncado: false };
    }
  }
  out.sort((a, b) => a.created_at.localeCompare(b.created_at));
  return { eventos: out, truncado: true };
}

/** Nomes das pessoas do cru pro drill da jornada — um select pontual
 *  sobre os ids que apareceram no período (RLS de profiles já limita ao
 *  escopo do caller). Sem nome a UI mostra o id curto, sem quebrar. */
export async function dadosNomesPerfis(
  supabase: Supa,
  ids: string[]
): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  const { data, error } = await supabase
    .from("profiles")
    .select("id, nome, nome_social")
    .in("id", ids.slice(0, 100));
  if (error) throw error;
  return new Map(
    (data ?? [])
      .filter(
        (p): p is { id: string; nome: string; nome_social: string | null } =>
          !!p.nome
      )
      .map((p) => [p.id, p.nome_social || p.nome])
  );
}

/** Gêmeo demo do cru rico: reaproveita o fabricante de eventos da aba
 *  (mesmo volume/distribuição dos outros painéis), só converte a forma
 *  LinhaEventoExport (meta unknown, created_at Date) pra EventoCru. */
export function dadosEventosRicosDemo(
  d: DemoData,
  janela: number,
  papel: string | null
): CruAdocao {
  const cru = dadosAdocaoEventosDemo(d, janela, 4000);
  const eventos = cru
    .filter((e) => !papel || e.papel === papel)
    .map((e) => ({
      profile_id: e.profile_id,
      papel: e.papel,
      superficie: e.superficie,
      acao: e.acao,
      meta:
        e.meta && typeof e.meta === "object"
          ? (e.meta as Record<string, unknown>)
          : null,
      created_at: e.created_at.toISOString(),
    }));
  const nomes = new Map(
    d.profiles
      .filter((p) => p.nome_social || p.nome)
      .map((p) => [p.id, (p.nome_social || p.nome) as string])
  );
  return { eventos, truncado: false, nomes };
}

// ---------- funil de instrumentos (emitido → respondido) ----------
// Matéria-prima real: avaliacao_links (status/respondido_em/expira_em)
// + formulario_links × formulario_respostas. "Aberto" não existe hoje
// (links anônimos não gravam abertura) — o funil é honesto em 2 etapas
// com pendente/expirado nomeados. Janela de conversão declarada: 14d.

export const FUNIL_JANELA_DIAS = 14;

export type FunilInstrumento = {
  instrumento: string;
  /** quem deve responder; null = sem separar (poucas pessoas ou campanha) */
  publico?: string | null;
  /** links criados no período (criado não quer dizer enviado) */
  emitidos: number;
  /** respondidos dentro do prazo de conversão */
  respondidos: number;
  /** respondidos depois do prazo de conversão */
  tardios: number;
  /** sem resposta e o prazo já passou */
  expirados: number;
  /** sem resposta, mas ainda dentro do prazo */
  pendentes: number;
  /** links que já tiveram o prazo inteiro: o denominador da taxa */
  maduros?: number;
  maduros_no_prazo?: number;
  poucas_pessoas?: boolean;
  /** campanha multi_uso: sem denominador observável (link aberto de
   *  divulgação — emitidos=respondidos por construção, % não informa). */
  campanha?: boolean;
};

/** Taxa de resposta no prazo, só sobre quem já teve o prazo inteiro: um
 *  link criado ontem não é falta de resposta. */
export function taxaResposta(funil: FunilInstrumento[]): {
  base: number;
  no_prazo: number;
  pct: number | null;
} {
  let base = 0;
  let noPrazo = 0;
  for (const f of funil) {
    if (f.campanha) continue;
    base += f.maduros ?? f.emitidos;
    noPrazo += f.maduros_no_prazo ?? f.respondidos;
  }
  return {
    base,
    no_prazo: noPrazo,
    pct: base > 0 ? Math.round((noPrazo / base) * 100) : null,
  };
}

type Contagem = Required<
  Pick<
    FunilInstrumento,
    | "emitidos"
    | "respondidos"
    | "tardios"
    | "expirados"
    | "pendentes"
    | "maduros"
    | "maduros_no_prazo"
  >
>;

const contagemVazia = (): Contagem => ({
  emitidos: 0,
  respondidos: 0,
  tardios: 0,
  expirados: 0,
  pendentes: 0,
  maduros: 0,
  maduros_no_prazo: 0,
});

function contaLink(
  c: Contagem,
  link: { criado: string; respondido: string | null; expirado: boolean },
  agora: number
) {
  const prazo = FUNIL_JANELA_DIAS * 86400000;
  const criado = new Date(link.criado).getTime();
  // link que já venceu teve o prazo que ia ter, respondido ou não
  const maduro = agora - criado >= prazo || link.expirado;
  c.emitidos++;
  if (link.respondido != null) {
    const noPrazo = new Date(link.respondido).getTime() - criado <= prazo;
    if (noPrazo) c.respondidos++;
    else c.tardios++;
    if (maduro) {
      c.maduros++;
      if (noPrazo) c.maduros_no_prazo++;
    }
  } else if (maduro) {
    c.expirados++;
    c.maduros++;
  } else c.pendentes++;
}

type Grupos = Map<
  string,
  { pessoas: Set<string>; contagem: Contagem; publico: string }
>;

/** Separa por quem responde só quando todo grupo tem gente suficiente. */
function linhasDoInstrumento(
  instrumento: string,
  grupos: Grupos
): FunilInstrumento[] {
  const lista = [...grupos.values()];
  const pequeno = lista.some((g) => poucasPessoas(g.pessoas.size));
  if (!pequeno)
    return lista.map((g) => ({
      instrumento,
      publico: g.publico,
      ...g.contagem,
    }));
  const soma = contagemVazia();
  for (const g of lista)
    for (const k of Object.keys(soma) as (keyof Contagem)[])
      soma[k] += g.contagem[k];
  return [{ instrumento, publico: null, poucas_pessoas: true, ...soma }];
}

const PUBLICO_POR_PAPEL: Record<string, string> = {
  mentor_dpp: "Mentor",
  mentor_especialista: "Mentor",
  coordenacao: "Equipe",
  supervisor: "Equipe",
  mentorado: "Jovem",
};

/** O embed do PostgREST vem objeto ou array conforme a leitura. */
function um<T>(v: T | T[] | null | undefined): T | null {
  return (Array.isArray(v) ? v[0] : v) ?? null;
}

export async function dadosFunilInstrumentos(
  supabase: Supa,
  desde: Date
): Promise<FunilInstrumento[]> {
  const iso = desde.toISOString();
  const [aRes, fRes, cRes] = await Promise.all([
    supabase
      .from("avaliacao_links")
      .select("status, respondido_em, expira_em, created_at")
      .gte("created_at", iso),
    // link manual (uso único) entra pela emissão na janela — a resposta
    // é 1:1, então o embed fica barato
    supabase
      .from("formulario_links")
      .select(
        `usado_em, expira_em, created_at, dest_mentorado_id, dest_profile_id,
         destinatario:profiles!formulario_links_dest_profile_id_fkey(role),
         formularios(titulo)`
      )
      .eq("multi_uso", false)
      .gte("created_at", iso),
    // o de campanha (multi_uso) é mintado uma vez e segue colhendo
    // respostas — entra sempre e a janela recorta as respostas, não o
    // link. SEM o embed: com ele cada linha arrastava TODAS as respostas
    // históricas da campanha — a contagem vai na query recortada abaixo
    supabase
      .from("formulario_links")
      .select("id, formularios(titulo)")
      .eq("multi_uso", true),
  ]);
  if (aRes.error) throw aRes.error;
  if (fRes.error) throw fRes.error;
  if (cRes.error) throw cRes.error;

  // respostas da janela por link de campanha — o SQL já recorta por
  // respondido_em, então aqui só sobra o group-by por link
  const idsCampanha = (cRes.data ?? []).map((l) => l.id);
  const { data: respCampanha, error: errResp } = idsCampanha.length
    ? await supabase
        .from("formulario_respostas")
        .select("link_id, respondido_em")
        .in("link_id", idsCampanha)
        .gte("respondido_em", iso)
    : { data: [] as { link_id: string; respondido_em: string }[], error: null };
  if (errResp) throw errResp;
  const respPorLink = new Map<string, number>();
  for (const r of respCampanha ?? [])
    respPorLink.set(r.link_id, (respPorLink.get(r.link_id) ?? 0) + 1);

  const agora = Date.now();
  const vencido = (iso: string | null) =>
    iso != null && new Date(iso).getTime() < agora;
  const tituloDe = (l: unknown): string =>
    um(
      (l as { formularios?: { titulo?: string } | { titulo?: string }[] | null })
        .formularios
    )?.titulo ?? "Formulário";

  // a avaliação é sempre do jovem: não há o que separar
  const avaliacao = contagemVazia();
  for (const l of aRes.data ?? [])
    contaLink(
      avaliacao,
      {
        criado: l.created_at,
        respondido: l.status === "respondido" ? l.respondido_em : null,
        expirado: l.status === "expirado" || vencido(l.expira_em),
      },
      agora
    );

  const porTitulo = new Map<string, Grupos>();
  (fRes.data ?? []).forEach((l, i) => {
    const link = l as typeof l & {
      dest_mentorado_id?: string | null;
      dest_profile_id?: string | null;
      destinatario?: { role?: string } | { role?: string }[] | null;
    };
    const publico = link.dest_mentorado_id
      ? "Jovem"
      : link.dest_profile_id
        ? (PUBLICO_POR_PAPEL[um(link.destinatario)?.role ?? ""] ??
          "Mentor ou equipe")
        : "Sem destinatário";
    const titulo = tituloDe(l);
    const grupos: Grupos = porTitulo.get(titulo) ?? new Map();
    porTitulo.set(titulo, grupos);
    const g = grupos.get(publico) ?? {
      publico,
      pessoas: new Set<string>(),
      contagem: contagemVazia(),
    };
    grupos.set(publico, g);
    // link sem destinatário não aponta para ninguém: conta como um cada
    g.pessoas.add(
      link.dest_mentorado_id ??
        link.dest_profile_id ??
        (publico === "Sem destinatário" ? `link-${i}` : publico)
    );
    contaLink(
      g.contagem,
      {
        criado: l.created_at,
        respondido: l.usado_em,
        expirado: vencido(l.expira_em),
      },
      agora
    );
  });

  const out: FunilInstrumento[] = [];
  if (avaliacao.emitidos > 0)
    out.push({
      instrumento: "Avaliação do encontro",
      publico: "Jovem",
      ...avaliacao,
    });
  for (const [titulo, grupos] of porTitulo)
    out.push(...linhasDoInstrumento(titulo, grupos));

  // campanha (origem='intake'): 1 link, N respostas anônimas e nunca
  // carimba usado_em (0115) — contar pelo link deixaria o intake
  // "pendente" pra sempre. Cada resposta na janela é um instrumento
  // respondido; não há pool de pendentes observável em divulgação.
  const campanhas = new Map<string, number>();
  for (const l of cRes.data ?? []) {
    const n = respPorLink.get(l.id) ?? 0;
    if (n > 0) campanhas.set(tituloDe(l), (campanhas.get(tituloDe(l)) ?? 0) + n);
  }
  for (const [instrumento, n] of campanhas)
    out.push({
      instrumento,
      ...contagemVazia(),
      campanha: true,
      emitidos: n,
      respondidos: n,
    });
  return out.sort((a, b) => b.emitidos - a.emitidos);
}

// ---------- o que foi feito (tabelas do programa, não o uso do app) ----------

export type TarefasConcluidas = {
  encontros_realizados: number;
  registros_entregues: number;
  avaliacoes_respondidas: number;
  combinados_concluidos: number;
};

async function todasAsLinhas<T>(
  pagina: (
    de: number,
    ate: number
  ) => PromiseLike<{ data: unknown; error: unknown }>
): Promise<T[]> {
  const out: T[] = [];
  for (let i = 0; ; i += PAGINA_CRU) {
    const { data, error } = await pagina(i, i + PAGINA_CRU - 1);
    if (error) throw error;
    const linhas = (data ?? []) as T[];
    out.push(...linhas);
    if (linhas.length < PAGINA_CRU) return out;
  }
}

/** Dupla → a primeira da cadeia de remanejos. O remanejo copia encontros,
 *  registros e avaliações com a data original e deixa os antigos no lugar:
 *  sem voltar à origem, o mesmo encontro conta duas vezes. */
export function origemDasDuplas(
  duplas: { id: string; remanejada_de?: string | null }[]
): (id: string) => string {
  const pai = new Map(duplas.map((d) => [d.id, d.remanejada_de]));
  return (id) => {
    const vistas = new Set([id]);
    let atual = id;
    for (let p = pai.get(atual); p && !vistas.has(p); p = pai.get(p)) {
      vistas.add(p);
      atual = p;
    }
    return atual;
  };
}

type FeitoCru = { duplaId: string; numero: number; quando: string };

/** Quantos fatos distintos, sem repetir a cópia do remanejo. */
export function contaSemCopia(
  fatos: FeitoCru[],
  origem: (id: string) => string
): number {
  return new Set(
    fatos.map(
      (f) => `${origem(f.duplaId)}|${f.numero}|${new Date(f.quando).getTime()}`
    )
  ).size;
}

export async function dadosTarefas(
  supabase: Supa,
  desde: Date
): Promise<TarefasConcluidas> {
  const inicio = desde.toISOString();
  type Encontro = { dupla_id: string; numero: number };
  const [duplas, encontros, registros, avaliacoes, combinados] =
    await Promise.all([
      todasAsLinhas<{ id: string; remanejada_de: string | null }>((de, ate) =>
        supabase
          .from("duplas")
          .select("id, remanejada_de")
          .order("id")
          .range(de, ate)
      ),
      todasAsLinhas<Encontro & { realizado_em: string }>((de, ate) =>
        supabase
          .from("encontros")
          .select("dupla_id, numero, realizado_em")
          .eq("status", "realizado")
          .gte("realizado_em", inicio)
          .order("id")
          .range(de, ate)
      ),
      todasAsLinhas<
        Parameters<typeof registroTemConteudo>[0] & {
          created_at: string;
          encontro: Encontro;
        }
      >((de, ate) =>
        supabase
          .from("registros")
          .select(
            "tema, reflexoes, observacoes, atividades, created_at, encontro:encontros!inner(dupla_id, numero)"
          )
          .gte("created_at", inicio)
          .order("id")
          .range(de, ate)
      ),
      todasAsLinhas<{ created_at: string; encontro: Encontro }>((de, ate) =>
        supabase
          .from("avaliacoes_encontro")
          .select("created_at, encontro:encontros!inner(dupla_id, numero)")
          .gte("created_at", inicio)
          .order("id")
          .range(de, ate)
      ),
      supabase
        .from("encaminhamentos")
        .select("id", { count: "exact", head: true })
        .eq("status", "feito")
        .gte("feito_em", inicio),
    ]);
  if (combinados.error) throw combinados.error;

  const origem = origemDasDuplas(duplas);
  const doEncontro = (l: { created_at: string; encontro: Encontro }) => ({
    duplaId: l.encontro.dupla_id,
    numero: l.encontro.numero,
    quando: l.created_at,
  });
  return {
    encontros_realizados: contaSemCopia(
      encontros.map((e) => ({
        duplaId: e.dupla_id,
        numero: e.numero,
        quando: e.realizado_em,
      })),
      origem
    ),
    // só conta registro com algo escrito (mesma régua do resto do app)
    registros_entregues: contaSemCopia(
      registros.filter(registroTemConteudo).map(doEncontro),
      origem
    ),
    avaliacoes_respondidas: contaSemCopia(avaliacoes.map(doEncontro), origem),
    combinados_concluidos: combinados.count ?? 0,
  };
}

export type VerTocar = { telas_abertas: number; toques: number };

export async function dadosVerTocar(
  supabase: Supa,
  desde: Date,
  papel: string | null = null
): Promise<VerTocar> {
  const conta = async (acoes: string[]) => {
    let q = supabase
      .from("produto_eventos")
      .select("id", { count: "exact", head: true })
      .neq("superficie", SUPERFICIE_GUIA)
      .in("acao", acoes)
      .gte("created_at", desde.toISOString());
    if (papel) q = q.eq("papel", papel);
    const { count, error } = await q;
    if (error) throw error;
    return count ?? 0;
  };
  const [telas, toques] = await Promise.all([
    conta(["pageview"]),
    conta(["clique", "busca", "sort", "dialog"]),
  ]);
  return { telas_abertas: telas, toques };
}

/** Pessoas distintas por papel no período; poucas pessoas saem sem número. */
export async function dadosAtivasPorPapel(supabase: Supa, desde: Date) {
  const papeis = PAPEIS_ADOCAO.filter((p) => p.id !== "desconhecido");
  return projetaPapeis(
    await Promise.all(
      papeis.map(async (p) => {
        const { data, error } = await supabase.rpc("adocao_resumo", {
          p_desde: desde.toISOString(),
          p_papel: p.id,
        });
        if (error) throw error;
        const n = (data as { ativas?: number } | null)?.ativas ?? 0;
        return { papel: p.id, pessoas: n };
      })
    )
  );
}

// =====================================================================
// demo — mesmas formas fabricadas deterministicamente. Escala = dataset
// demo real (profiles por papel) pra o mapa parecer o programa, não um
// punhado de zeros.
// =====================================================================

/** pseudo-aleatório determinístico por chave — a demo re-renderiza com
 *  os mesmos números (sem Math.random a cada render). */
function semeado(chave: string): number {
  let h = 2166136261;
  for (let i = 0; i < chave.length; i++) {
    h ^= chave.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

function pessoasDemo(d: DemoData, papel: string): number {
  const mapa: Record<string, string[]> = {
    mentor_dpp: ["mentor_dpp"],
    mentor_especialista: ["mentor_especialista"],
    supervisor: ["supervisor"],
    coordenacao: ["coordenacao"],
    mentorado: [],
  };
  if (papel === "mentorado") return d.mentorados.length;
  return d.profiles.filter((p) =>
    (mapa[papel] ?? []).includes(p.role ?? "")
  ).length;
}

/** Matriz demo: densidade por superfície × papel com assinatura própria
 *  (ficha_dupla+mentor alta, materiais+mentorado alta, chamados quase só
 *  coord) — uma história legível, não ruído uniforme. */
const PESO_SUP: Record<string, Record<string, number>> = {
  home: { todos: 0.9 },
  ficha_dupla: { mentor_dpp: 0.95, coordenacao: 0.8, supervisor: 0.7 },
  duplas: { mentor_dpp: 0.75, coordenacao: 0.85, supervisor: 0.6 },
  agenda: { mentor_dpp: 0.85, coordenacao: 0.7, supervisor: 0.5, mentorado: 0.3 },
  registros: { mentor_dpp: 0.8, coordenacao: 0.9, supervisor: 0.65 },
  materiais: { mentor_dpp: 0.6, mentorado: 0.85, coordenacao: 0.4 },
  jovem: { mentorado: 0.9 },
  relatorios: { coordenacao: 0.75, supervisor: 0.2 },
  formularios: { coordenacao: 0.6 },
  pessoas: { coordenacao: 0.8 },
  chamados: { coordenacao: 0.5, supervisor: 0.15 },
  turmas: { coordenacao: 0.7 },
  ia: { coordenacao: 0.65, mentor_dpp: 0.3 },
  perfil: { todos: 0.25 },
  ajuda: { todos: 0.2 },
  assinar: { coordenacao: 0.45, mentor_dpp: 0.3 },
};

export function dadosAdocaoMatrizDemo(
  d: DemoData,
  janela: number
): CelulaMatriz[] {
  // os gêmeos honram a janela como a RPC faria: gestos acumulam ~linear
  // com os dias (7d ≈ 1/4 de 30d, 90d ≈ 3×); pessoas únicas crescem
  // amortecidas — quem já usava volta, não entra gente nova na mesma
  // proporção — e nunca passam da população do papel
  const fatorGestos = janela / 30;
  const fatorPessoas = Math.pow(janela / 30, 0.45);
  const out: CelulaMatriz[] = [];
  for (const sup of SUPERFICIES) {
    for (const papel of PAPEIS_ADOCAO) {
      if (papel.id === "desconhecido") continue;
      const w = PESO_SUP[sup.id] ?? {};
      const peso = w[papel.id] ?? w.todos ?? 0;
      if (peso <= 0) continue;
      const base = pessoasDemo(d, papel.id);
      // jitter largo de propósito: 0,45–1,6 separa célula quente de cauda
      // longa — uniforme demais deixava o mapa pálido e sem história
      const jit = 0.45 + semeado(`${sup.id}:${papel.id}`) * 1.15;
      const pessoas30 = base * peso * jit;
      const pessoas = Math.min(base, Math.round(pessoas30 * fatorPessoas));
      if (pessoas <= 0) continue;
      const gestos = Math.round(
        pessoas30 *
          (3 + semeado(`g:${sup.id}:${papel.id}`) * 17) *
          fatorGestos
      );
      out.push({ superficie: sup.id, papel: papel.id, pessoas, gestos });
    }
  }
  return out;
}

export function dadosAdocaoResumoDemo(
  d: DemoData,
  janela: number,
  papel: string | null = null
): ResumoAdocao {
  const matriz = dadosAdocaoMatrizDemo(d, janela).filter(
    (c) => !papel || c.papel === papel
  );
  const ativas = new Map<string, number>();
  for (const c of matriz)
    ativas.set(c.papel, (ativas.get(c.papel) ?? 0) + c.pessoas);
  // união ≠ soma das colunas — desconto de sobreposição plausível
  const ativasTotal = Math.round(
    [...ativas.values()].reduce((s, v) => s + v, 0) * 0.55
  );
  // matriz já carrega o volume da janela inteira — somar de novo por
  // dias inflaria 30× (foi o "24.900 vs 830" que brigava com o mapa)
  const gestos = matriz.reduce((s, c) => s + c.gestos, 0);
  const vivas = new Set(matriz.map((c) => c.superficie)).size;
  const fatorPrev = 0.82 + semeado("prev") * 0.2;
  // 200 dias de coleta: a demo mostra a comparação em 7 e 30 dias e, em
  // 90, o aviso de período incompleto (o cru só vive 90 dias)
  const agora = new Date();
  const coletando = new Date(agora.getTime() - 200 * 86400000).toISOString();
  const completa = anteriorCompleta(
    coletando,
    new Date(agora.getTime() - janela * 86400000),
    agora
  );
  return {
    ativas: ativasTotal,
    ativas_prev: completa ? Math.round(ativasTotal * fatorPrev) : null,
    gestos,
    gestos_prev: completa ? Math.round(gestos * fatorPrev) : null,
    sups_vivas: vivas,
    coletando_desde: coletando,
  };
}

export function dadosAdocaoSerieDiaDemo(
  d: DemoData,
  janela: number,
  hoje = new Date()
): DiaSerie[] {
  const matriz = dadosAdocaoMatrizDemo(d, janela);
  const gestosDia = new Map<string, number>();
  for (const c of matriz)
    gestosDia.set(
      c.papel,
      // a célula carrega o total da janela — a taxa diária é a fração
      // dela, então a soma da série ≈ resumo.gestos (consistente com o
      // herói em qualquer janela)
      (gestosDia.get(c.papel) ?? 0) +
        Math.max(1, Math.round(c.gestos / janela))
    );
  const out: DiaSerie[] = [];
  for (let i = janela - 1; i >= 0; i--) {
    const dia = new Date(hoje.getTime() - i * 86400000)
      .toISOString()
      .slice(0, 10);
    // dia morto honesto (~5%): ninguém usou — a série precisa de buraco
    // pra contar a mesma história do dado real
    if (semeado(`morto:${dia}`) < 0.05 && i > 0) continue;
    const dow = new Date(`${dia}T12:00:00`).getDay();
    const fds = dow === 0 || dow === 6 ? 0.35 : 1;
    // tendência de crescimento: dias antigos ~62% dos recentes — o
    // gráfico lê "o uso vem crescendo", não ruído estacionário
    const tend = 0.62 + ((janela - 1 - i) / Math.max(1, janela - 1)) * 0.75;
    // pico esporádico (~8%): um dia de campanha/mutirão
    const pico = semeado(`pico:${dia}`) < 0.08 ? 1.9 : 1;
    for (const [papel, base] of gestosDia) {
      const gestos = Math.round(
        base * fds * tend * pico * (0.6 + semeado(`${dia}:${papel}`) * 0.8)
      );
      if (gestos <= 0) continue;
      out.push({
        dia,
        papel,
        gestos,
        pessoas: Math.max(1, Math.round(gestos * 0.3)),
      });
    }
  }
  return out;
}

export function dadosAdocaoSuperficiesDemo(
  d: DemoData,
  janela: number
): LinhaSuperficie[] {
  const porSup = new Map<string, LinhaSuperficie>();
  for (const c of dadosAdocaoMatrizDemo(d, janela)) {
    const l = porSup.get(c.superficie) ?? {
      superficie: c.superficie,
      gestos: 0,
      pessoas: 0,
      papeis: [] as string[],
      ultimo: "",
    };
    l.gestos += c.gestos;
    l.pessoas += c.pessoas;
    if (!l.papeis.includes(c.papel)) l.papeis.push(c.papel);
    porSup.set(c.superficie, l);
  }
  const agora = Date.now();
  return [...porSup.values()]
    .map((l) => ({
      ...l,
      ultimo: new Date(
        agora - semeado(`u:${l.superficie}`) * 86400000 * 3
      ).toISOString(),
      // a tendência cobre a janela inteira (a série fixa de 14 dias
      // deixava 2/3 do spark zerado em 90d)
      tendencia: Array.from({ length: janela }, (_, i) => ({
        d: new Date(agora - (janela - 1 - i) * 86400000)
          .toISOString()
          .slice(0, 10),
        g: Math.max(
          1,
          Math.round(
            (l.gestos / janela) * (0.5 + semeado(`t:${l.superficie}:${i}`))
          )
        ),
      })),
    }))
    .sort((a, b) => b.pessoas - a.pessoas);
}

export function dadosAdocaoCoorteDemo(semanas = 10): LinhaCoorte[] {
  const out: LinhaCoorte[] = [];
  const hoje = new Date();
  const segunda = new Date(hoje);
  segunda.setDate(hoje.getDate() - ((hoje.getDay() + 6) % 7));
  for (let c = semanas - 1; c >= 0; c--) {
    const c0 = new Date(segunda.getTime() - c * 7 * 86400000);
    const chave = c0.toISOString().slice(0, 10);
    // coortes com personalidade: tamanho 5–24 e força inicial 55%–100%
    // (uma semana de onboarding fraca fica visível na primeira coluna)
    const total = 5 + Math.round(semeado(`ct:${chave}`) * 19);
    const forca = 0.55 + semeado(`cf:${chave}`) * 0.45;
    const queda = 0.05 + semeado(`cq:${chave}`) * 0.1;
    for (let s = 0; s <= c; s++) {
      const decaimento =
        s === 0 ? forca : Math.max(0.12, forca - s * queda);
      // ativas nunca passa do total da coorte — o jitter até 1,15 na
      // semana 0 fabricava "108% de retenção"
      const ativas = Math.min(
        total,
        Math.max(
          1,
          Math.round(
            total * decaimento * (0.85 + semeado(`ct:${chave}:${s}`) * 0.3)
          )
        )
      );
      out.push({ coorte: chave, semana: s, ativas, total });
    }
  }
  return out;
}

export function dadosAdocaoCaminhosDemo(
  papel: string | null = null,
  janela: number
): Caminho[] {
  const pares: [string, string, string, number][] = [
    ["home", "agenda", "ficha_dupla", 41],
    ["home", "duplas", "ficha_dupla", 38],
    ["ficha_dupla", "registros", "ficha_dupla", 27],
    ["home", "registros", "agenda", 22],
    ["jovem", "materiais", "jovem", 19],
    ["home", "materiais", "ficha_dupla", 15],
    ["agenda", "ficha_dupla", "agenda", 12],
    ["duplas", "pessoas", "ficha_dupla", 9],
    ["ajuda", "ia", "home", 7],
    ["assinar", "home", "duplas", 5],
  ];
  // com recorte de papel a lista demo encolhe pelo peso de presença do
  // papel — caminho de coordenador some quando o filtro é mentorado
  const peso: Record<string, number> = {
    mentor_dpp: 0.8,
    coordenacao: 0.7,
    mentorado: 0.6,
    supervisor: 0.4,
    mentor_especialista: 0.35,
  };
  // a contagem do caminho também é acumulado de janela — sem o fator a
  // lista ficava igual em 7d e 90d
  const fator = janela / 30;
  return pares
    .map(([de, meio, para, pessoas]) => ({
      de,
      meio,
      para,
      pessoas: Math.round(
        pessoas * (papel ? (peso[papel] ?? 0.3) : 1) * fator
      ),
    }))
    .filter((c) => c.pessoas >= 1);
}

export function dadosAdocaoRecentesDemo(janela: number): EventoRecente[] {
  const agora = Date.now();
  // mistura de ações e superfícies — o feed com pageview atrás de
  // pageview lê como log, não como pulse do produto
  const base: [string, string, string][] = [
    ["ficha_dupla", "pageview", "mentor_dpp"],
    ["ia", "dialog", "coordenacao"],
    ["agenda", "pageview", "mentor_dpp"],
    ["materiais", "material_aberto", "mentorado"],
    ["registros", "busca", "coordenacao"],
    ["formularios", "form_emitido", "coordenacao"],
    ["jovem", "pageview", "mentorado"],
    ["duplas", "sort", "coordenacao"],
    ["home", "pageview", "supervisor"],
    ["ficha_dupla", "lembrete_whatsapp", "coordenacao"],
    ["registros", "pageview", "mentor_dpp"],
    ["pessoas", "busca", "coordenacao"],
    ["agenda", "pageview", "mentor_especialista"],
    ["ficha_dupla", "nudge", "coordenacao"],
    ["ajuda", "pageview", "mentor_dpp"],
    ["assinar", "pageview", "mentorado"],
  ];
  // janela menor = menos gesto acumulado pra exibir — o feed encolhe
  // junto em vez de repetir os mesmos 12 em qualquer recorte
  const n = Math.max(
    3,
    Math.min(base.length, Math.round((base.length * janela) / 30))
  );
  // espaçamento irregular (2–95min) — intervalo fixo lia como mock;
  // o topo fica quase sempre "há minutos", não já velho
  let atraso = 0;
  return base.slice(0, n).map(([superficie, acao, papel], i) => {
    atraso += 2 + Math.round(semeado(`gap:${superficie}:${i}`) * 93);
    return {
      superficie,
      acao,
      papel,
      criado_em: new Date(agora - atraso * 60000).toISOString(),
    };
  });
}

export function dadosFunilInstrumentosDemo(): FunilInstrumento[] {
  const linha = (
    instrumento: string,
    publico: string | null,
    [respondidos, tardios, expirados, pendentes]: number[]
  ): FunilInstrumento => {
    const emitidos = respondidos! + tardios! + expirados! + pendentes!;
    return {
      instrumento,
      publico,
      emitidos,
      respondidos: respondidos!,
      tardios: tardios!,
      expirados: expirados!,
      pendentes: pendentes!,
      maduros: emitidos - pendentes!,
      maduros_no_prazo: respondidos!,
    };
  };
  return [
    linha("Avaliação do encontro", "Jovem", [61, 8, 15, 12]),
    linha("Intake do mentor", "Mentor", [14, 3, 1, 0]),
    {
      ...linha("Intake da comunidade (campanha)", null, [23, 0, 0, 0]),
      campanha: true,
    },
    linha("Roda de conversa (presença)", "Mentor", [7, 1, 2, 2]),
    // instrumento fraco de propósito — o funil só conta história se houver
    // contraste: este converte 1 em 5
    linha("Guia de bolso (pulse)", "Jovem", [5, 2, 14, 3]),
  ];
}

export function dadosTarefasDemo(
  d: DemoData,
  janela: number
): TarefasConcluidas {
  const desde = Date.now() - janela * 86400000;
  const recente = (iso: string | null | undefined) =>
    !!iso && Date.parse(iso) >= desde && Date.parse(iso) <= Date.now();
  const encontros = d.duplas.flatMap((x) => x.encontros);
  return {
    encontros_realizados: encontros.filter(
      (e) => e.status === "realizado" && recente(e.realizado_em ?? e.data_hora)
    ).length,
    registros_entregues: encontros.filter(
      (e) =>
        registroTemConteudo(e.registro) && recente(e.registro?.created_at)
    ).length,
    avaliacoes_respondidas: d.avaliacoes.filter((a) => recente(a.created_at))
      .length,
    combinados_concluidos: d.duplas
      .flatMap((x) => x.encaminhamentos)
      .filter((c) => c.status === "feito" && recente(c.feito_em)).length,
  };
}

/** Exemplo do guia da Liza pra demo, na mesma forma do evento real. Fica
 *  fora da matriz e do cru demo, que medem uso das telas. */
export function dadosEventosGuiaDemo(
  d: DemoData,
  janela: number,
  papel: string | null
): CruAdocao {
  const eventos: EventoCru[] = [];
  const agora = Date.now();
  const porPapel = (r: string) =>
    d.profiles.filter((p) => p.role === r).map((p) => ({ id: p.id, papel: r }));
  const mentores = porPapel("mentor_dpp");
  const equipe = porPapel("coordenacao");
  const jovens = d.mentorados.map((m) => ({
    id: m.profile_id ?? m.id,
    papel: "mentorado",
  }));
  for (const guia of GUIA_IDS) {
    const paradas = GUIAS[guia].paradas.filter(
      (p) => !["vazio", "menu", "sem-dupla"].includes(p.chave)
    );
    const publico = guia.startsWith("jovem-")
      ? jovens
      : guia.startsWith("equipe-")
        ? equipe
        : mentores;
    for (const m of publico) {
      if (papel && m.papel !== papel) continue;
      const chave = `${guia}:${m.id}`;
      if (semeado(`guia:${chave}`) > 0.35 + janela / 180) continue;
      const fim = semeado(`fim:${chave}`);
      const concluiu = fim > 0.4;
      const ate = concluiu
        ? paradas.length
        : 1 + Math.floor((fim / 0.4) * (paradas.length - 1));
      const t0 = agora - semeado(`t:${chave}`) * janela * 86400000;
      const origem = semeado(`o:${chave}`) < 0.75 ? "auto" : "pedido";
      const emite = (ev: string, i: number) =>
        eventos.push({
          profile_id: m.id,
          papel: m.papel,
          superficie: SUPERFICIE_GUIA,
          acao: "dialog",
          meta: {
            guia,
            ev,
            passo: paradas[i]!.chave,
            n: i + 1,
            de: paradas.length,
            origem,
          },
          created_at: new Date(t0 + eventos.length).toISOString(),
        });
      emite("abriu", 0);
      for (let i = 1; i < ate; i++) emite("passo", i);
      if (concluiu) emite("concluiu", ate - 1);
    }
  }
  return { eventos, truncado: false };
}

/** Cru demo do export (fase B): a matriz agregada vira linhas de
 *  evento — o explorador da aba mastiga o mesmo parquet no modo demo.
 *  Distribuição determinística: gestos espalhados pela janela com
 *  jitter hash (mesma regra dos irmãos), ação pesada pra pageview,
 *  profile_id cíclico dentro do pool do papel. `limite` escala
 *  proporcionalmente — a forma do dataset se mantém em qualquer teto. */
const PAPEL_DEMO_ROLES: Record<string, string[]> = {
  coordenacao: ["coordenacao"],
  mentor_dpp: ["mentor_dpp"],
  mentor_especialista: ["mentor_especialista"],
  supervisor: ["supervisor"],
};

const ACOES_PESO: [string, number][] = [
  ["pageview", 30],
  ["clique", 11],
  // REALIZA-453 — os gestos ricos no mesmo cru demo: permanencia ≈
  // pageview (toda estadia fecha uma), rolagem só nas estadias roláveis
  ["permanencia", 26],
  ["rolagem", 18],
  ["busca", 6],
  ["sort", 4],
  ["dialog", 3],
  ["material_aberto", 1],
  ["nudge", 0.5],
  ["form_emitido", 0.25],
  ["lembrete_whatsapp", 0.25],
];

// o sorteio ponderado trabalha SOBRE o total — peso que soma mais que a
// faixa sorteada deixaria os últimos itens inatingíveis em silêncio
// (foi o que aconteceu quando rolagem entrou: a soma passou de 100 e o
// marco nunca saía)
const ACOES_PESO_TOTAL = ACOES_PESO.reduce((s, [, w]) => s + w, 0);

/** alvos nomeados da coleta rica — espelho dos data-telemetry-alvo
 *  marcados no JSX; ~1 em 5 cliques demo cai num alvo, como no real. */
const ALVOS_DEMO = [
  "agendar-encontro",
  "nova-dupla",
  "novo-chamado",
  "novo-formulario",
  "registrar-retroativo",
  "abrir-liza",
  "novo-link",
];

// REALIZA-433 — meta demo dos gestos ricos: os presets de viewport e
// heatmap do explorador precisam de vw/vh/dev/x/y pra falar na demo
// (dataset real sem eles = query vazia, que lê como quebra).
// Viewports plausíveis do parque — celular domina, tablet é raro.
const VIEWPORTS_DEMO: [number, number, ClasseDispositivo][] = [
  [390, 844, "mobile"],
  [360, 800, "mobile"],
  [412, 915, "mobile"],
  [768, 1024, "tablet"],
  [1366, 768, "desktop"],
  [1440, 900, "desktop"],
];

/** viewport determinístico por gesto — a demo repete os mesmos
 *  números entre renders (semeado, não Math.random). */
function viewportDemo(chave: string) {
  const v =
    VIEWPORTS_DEMO[
      Math.floor(semeado(`v:${chave}`) * VIEWPORTS_DEMO.length)
    ]!;
  return { vw: v[0], vh: v[1], dev: v[2] };
}

/** toque dentro da própria tela do gesto — x/y menores que vw/vh pro
 *  heatmap cair sempre na grade 10×10. */
function cliqueDemo(chave: string) {
  const vp = viewportDemo(chave);
  return {
    x: Math.round(semeado(`x:${chave}`) * vp.vw),
    y: Math.round(semeado(`y:${chave}`) * vp.vh),
    vw: vp.vw,
    vh: vp.vh,
  };
}

export function dadosAdocaoEventosDemo(
  d: DemoData,
  janela: number,
  limite: number
): LinhaEventoExport[] {
  const matriz = dadosAdocaoMatrizDemo(d, janela);
  const totalGestos = matriz.reduce((s, c) => s + c.gestos, 0);
  const fator = totalGestos > 0 ? Math.min(1, limite / totalGestos) : 0;

  // pools de pessoas por papel — mentorado usa profile_id quando há
  // (conta vinculada 0066) ou o próprio id da linha como identificador
  const poolPorPapel = new Map<string, string[]>();
  for (const [papel, roles] of Object.entries(PAPEL_DEMO_ROLES)) {
    poolPorPapel.set(
      papel,
      d.profiles.filter((p) => roles.includes(p.role ?? "")).map((p) => p.id)
    );
  }
  poolPorPapel.set(
    "mentorado",
    d.mentorados.map((m) => m.profile_id ?? m.id)
  );

  const agora = Date.now();
  const janelaMs = janela * 86400000;
  const out: LinhaEventoExport[] = [];
  let seq = 0;
  for (const c of matriz) {
    const n = Math.round(c.gestos * fator);
    const pool = poolPorPapel.get(c.papel) ?? [];
    if (n <= 0 || pool.length === 0) continue;
    for (let i = 0; i < n; i++) {
      const chave = `${c.superficie}:${c.papel}:${i}`;
      // espalha pela janela com jitter horário — sem o espalhamento o
      // histograma do explorador virava um bloco só
      const frac = (i + semeado(`e:${chave}`)) / n;
      const criado = new Date(agora - janelaMs * (1 - frac));
      const a = semeado(`a:${chave}`) * ACOES_PESO_TOTAL;
      let acao = "pageview";
      let acc = 0;
      for (const [nome, peso] of ACOES_PESO) {
        acc += peso;
        if (a <= acc) {
          acao = nome;
          break;
        }
      }
      const metaDemo: Record<string, unknown> =
        acao === "busca"
          ? { q: "exemplo" }
          : acao === "pageview"
            ? { path: `/${c.superficie}`, ...viewportDemo(chave) }
            : acao === "clique"
              ? {
                  ...cliqueDemo(chave),
                  // ~1 em 5 cliques cai num alvo nomeado, como no real
                  ...(semeado(`t:${chave}`) < 0.2
                    ? {
                        alvo: ALVOS_DEMO[
                          Math.floor(semeado(`tv:${chave}`) * ALVOS_DEMO.length)
                        ],
                      }
                    : {}),
                }
              : acao === "permanencia"
                ? // estadias plausíveis: 15s a ~7min — a mediana do painel
                  // fica na casa do minuto, como uso real de lista/ficha
                  { dur_ms: Math.round(15_000 + semeado(`d:${chave}`) * 400_000) }
                : acao === "rolagem"
                  ? // marcos válidos só (0 = rolável mas não chegou a 25%)
                    {
                      prof: MARCOS_ROLAGEM[
                        Math.floor(semeado(`r:${chave}`) * MARCOS_ROLAGEM.length)
                      ],
                    }
                  : {};
      out.push({
        id: `de000000-0000-4000-8000-${String(seq++).padStart(12, "0")}`,
        profile_id: pool[Math.floor(semeado(`p:${chave}`) * pool.length)]!,
        papel: c.papel,
        superficie: c.superficie,
        acao,
        meta: metaDemo,
        created_at: criado,
      });
    }
  }
  return out.sort((a, b) => a.created_at.getTime() - b.created_at.getTime());
}
