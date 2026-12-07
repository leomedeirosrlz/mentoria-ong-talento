// Liza → wizard "Regularizar o período" (campanha Deixa em dia, Wave B).
//
// A tool `regularizacao_periodo` só existe pra decidir, com o client da
// própria sessão, se o card de ação pode prometer o wizard. O gate é o
// MESMO do getDadosWizardRegularizacao (src/lib/dados-campanha.ts), que é
// quem dá 404 na página: campanha atual ativa, quem pergunta é o mentor da
// dupla ou tem papel primário coordenação, e a prévia autorizada do banco
// (campanha_anistia_previa) responde. Por cima dele, o card só sai com
// passo SELECIONÁVEL no wizard: número da prévia que não está realizado
// nem já coberto pelo overlay operacional (mesma régua do wizard, que
// desabilita realizadoFactual/jaRegularizado). Sem isso o card abriria um
// wizard sem nada pra marcar.
//
// Regularização já enviada na campanha (viva OU anulada) também derruba o
// card: campanha_anistia_registrar devolve a viva sem efeito novo e recusa
// reenvio de anulada, enquanto a prévia e anistia_cobertura ignoram
// anuladas e voltariam a oferecer os números. A prova vem da RPC
// campanha_anistia_existe (0253): campanha de envio resolvida no servidor,
// autorização do mentor ATUAL da dupla ou da coordenação (sobrevive à troca
// de mentor, que a view do participante não cobre) e retorno só booleano —
// nunca resumo/combinado/motivo nem se a linha foi anulada.
//
// Privacidade: só números e estados estruturados saem daqui. Texto livre
// de regularização anterior (resumo, combinado, motivo) nunca é lido.

import type { SupabaseClient } from "@supabase/supabase-js";

/** Teto do fan-out da prévia: mentor DPP tem poucas duplas; o corte só
 *  protege a rodada de RPCs de um escopo anômalo. */
export const MAX_DUPLAS_REGULARIZACAO = 10;

export type DuplaRegularizavel = {
  dupla_id: string;
  mentorado: string | null;
  turma: string | null;
  /** números do guia selecionáveis no wizard, em ordem crescente */
  passos: number[];
};

export type MotivoSemRegularizacao =
  | "campanha_inativa"
  | "sem_elegiveis"
  | "ja_enviada"
  | "informe_dupla";

export type ResultadoRegularizacao =
  | {
      disponivel: true;
      total_duplas: number;
      total_passos: number;
      duplas: DuplaRegularizavel[];
    }
  | {
      disponivel: false;
      motivo: MotivoSemRegularizacao;
      total_duplas: 0;
      total_passos: 0;
      duplas: [];
    };

const semCard = (motivo: MotivoSemRegularizacao): ResultadoRegularizacao => ({
  disponivel: false,
  motivo,
  total_duplas: 0,
  total_passos: 0,
  duplas: [],
});

type LinhaDupla = {
  id: string;
  mentor_id: string | null;
  turma: string | null;
  mentorado: { nome: string | null; nome_social: string | null } | null;
};

const nomeDe = (m: LinhaDupla["mentorado"]) => m?.nome_social || m?.nome || null;

const numeros = (v: unknown): number[] =>
  Array.isArray(v)
    ? v.map(Number).filter((n) => Number.isInteger(n) && n > 0)
    : [];

/** Dia de hoje no fuso da operação (AAAA-MM-DD), a mesma régua do
 *  campanha_resolver_envio: `ativa` e hoje dentro de [inicio, fim]. */
const hojeSp = (agora: Date) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(agora);

/** Já existe regularização (viva ou anulada) desta dupla na campanha de
 *  envio? Fail closed: erro da RPC ou resposta que não seja booleano
 *  propaga e a tool não devolve card. Só `false` explícito libera. */
async function jaEnviadaDe(supabase: SupabaseClient, duplaId: string): Promise<boolean> {
  const { data, error } = await supabase.rpc("campanha_anistia_existe", {
    p_dupla: duplaId,
  });
  if (error) throw error;
  if (typeof data !== "boolean") throw new Error("campanha_anistia_existe sem booleano");
  return data;
}

/** Prévia autorizada de uma dupla. Erro (fora da janela, sem permissão,
 *  sem estoque) vale como "não regularizável": o wizard daria 404. */
async function previaDe(
  supabase: SupabaseClient,
  duplaId: string
): Promise<number[] | null> {
  const { data, error } = await supabase.rpc("campanha_anistia_previa", {
    p_dupla: duplaId,
  });
  if (error) return null;
  const linha = Array.isArray(data) ? data[0] : null;
  if (!linha || typeof linha !== "object") return null;
  return numeros((linha as { numeros?: unknown }).numeros);
}

/** Números já cobertos pelo overlay operacional (anistia_cobertura, só
 *  números, sem texto). Falha propaga: sem ela o card poderia prometer
 *  passo que o wizard mostra como já regularizado. */
async function cobertosDe(
  supabase: SupabaseClient,
  duplaIds: string[]
): Promise<Map<string, Set<number>>> {
  const { data, error } = await supabase.rpc("anistia_cobertura", {
    p_duplas: duplaIds,
  });
  if (error) throw error;
  const mapa = new Map<string, Set<number>>();
  for (const linha of (data ?? []) as { dupla_id?: unknown; numeros?: unknown }[]) {
    if (typeof linha.dupla_id !== "string") continue;
    mapa.set(linha.dupla_id, new Set(numeros(linha.numeros)));
  }
  return mapa;
}

async function realizadosDe(
  supabase: SupabaseClient,
  duplaId: string
): Promise<Set<number>> {
  const { data, error } = await supabase
    .from("encontros")
    .select("numero")
    .eq("dupla_id", duplaId)
    .eq("status", "realizado");
  if (error) throw error;
  return new Set(numeros(((data ?? []) as { numero: unknown }[]).map((e) => e.numero)));
}

/** Duplas com passo regularizável agora, no escopo de quem pergunta.
 *  `duplaId` ausente: o mentor recebe as DPP dele; a coordenação precisa
 *  nomear a dupla (o fan-out pelo programa todo não é gesto de chat). */
export async function regularizacoesDisponiveis(
  supabase: SupabaseClient,
  { duplaId, agora = new Date() }: { duplaId?: string; agora?: Date } = {}
): Promise<ResultadoRegularizacao> {
  const { data: campanhas, error: eCampanha } = await supabase
    .from("campanhas")
    .select("id, ativa, inicio, fim")
    .order("inicio", { ascending: false })
    .limit(1);
  if (eCampanha) throw eCampanha;
  const campanha = (campanhas ?? [])[0] as
    | { id?: unknown; ativa?: boolean; inicio?: unknown; fim?: unknown }
    | undefined;
  const hoje = hojeSp(agora);
  if (
    !campanha ||
    campanha.ativa !== true ||
    typeof campanha.id !== "string" ||
    typeof campanha.inicio !== "string" ||
    typeof campanha.fim !== "string" ||
    hoje < campanha.inicio.slice(0, 10) ||
    hoje > campanha.fim.slice(0, 10)
  )
    return semCard("campanha_inativa");

  const [pid, role] = await Promise.all([
    supabase.rpc("my_profile_id"),
    supabase.rpc("my_role"),
  ]);
  const meuId = (pid.data as string | null) ?? null;
  if (!meuId) throw new Error("sessão sem profile");
  // o wizard libera coordenação pelo papel PRIMÁRIO (me.role) — mesma régua
  const coordenacao = role.data === "coordenacao";

  // sem dupla nomeada o mentor recebe as DPP vivas dele; a coordenação
  // precisa dizer qual (resolve antes com duplas_do_usuario)
  if (!duplaId && coordenacao) return semCard("informe_dupla");

  let q = supabase
    .from("duplas")
    .select("id, mentor_id, turma, mentorado:mentorados(nome, nome_social)");
  q = duplaId
    ? q.eq("id", duplaId)
    : q.eq("mentor_id", meuId).eq("trilha", "dpp").in("status", ["ativa", "pausada"]);
  const { data: linhas, error: eDuplas } = await q.limit(MAX_DUPLAS_REGULARIZACAO);
  if (eDuplas) throw eDuplas;

  const candidatas = ((linhas ?? []) as unknown as LinhaDupla[]).filter(
    (d) => d.mentor_id === meuId || coordenacao
  );
  if (!candidatas.length) return semCard("sem_elegiveis");

  const enviadas = await Promise.all(
    candidatas.map(async (d) => ({ d, enviada: await jaEnviadaDe(supabase, d.id) }))
  );
  const abertas = enviadas.filter((x) => !x.enviada).map((x) => x.d);
  if (!abertas.length) return semCard("ja_enviada");

  const previas = await Promise.all(
    abertas.map(async (d) => ({ d, previa: await previaDe(supabase, d.id) }))
  );
  const comPrevia = previas.filter(
    (x): x is { d: LinhaDupla; previa: number[] } => (x.previa?.length ?? 0) > 0
  );
  if (!comPrevia.length) return semCard("sem_elegiveis");

  const cobertos = await cobertosDe(
    supabase,
    comPrevia.map((x) => x.d.id).sort()
  );
  const duplas: DuplaRegularizavel[] = [];
  for (const { d, previa } of comPrevia) {
    const realizados = await realizadosDe(supabase, d.id);
    const jaCobertos = cobertos.get(d.id) ?? new Set<number>();
    const passos = [...new Set(previa)]
      .filter((n) => !realizados.has(n) && !jaCobertos.has(n))
      .sort((a, b) => a - b);
    if (!passos.length) continue;
    duplas.push({
      dupla_id: d.id,
      mentorado: nomeDe(d.mentorado),
      turma: d.turma ?? null,
      passos,
    });
  }
  if (!duplas.length) return semCard("sem_elegiveis");

  // mais passos primeiro; empate pelo nome (ordem estável e previsível)
  duplas.sort(
    (a, b) =>
      b.passos.length - a.passos.length ||
      (a.mentorado ?? "").localeCompare(b.mentorado ?? "", "pt-BR")
  );
  return {
    disponivel: true,
    total_duplas: duplas.length,
    total_passos: duplas.reduce((s, d) => s + d.passos.length, 0),
    duplas,
  };
}
