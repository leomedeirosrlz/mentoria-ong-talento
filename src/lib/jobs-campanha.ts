/* eslint-disable @typescript-eslint/no-explicit-any -- a camada admin usa rows dinâmicas por tabela; o contrato forte fica nas RPCs/types gerados */
// Jobs da campanha 031. As decisões de elegibilidade de kit moram nas RPCs
// SQL; aqui ficam orquestração, cutoff único, ordem determinística, créditos
// derivados e a prova de que consolidação nunca registra rodada parcial.

import { createAdminClient } from "@/lib/supabase/admin";
import {
  dataDentroDaJanela,
  derivarCreditosAdulto,
  derivarCreditosJovem,
  janelaAbertaEm,
  planejarCreditosNovos,
  type CreditoCampanha,
  type EventoHabitoCampanha,
  type JanelaCampanha,
  type TrilhaCampanha,
} from "@/lib/campanha";
import { devidosDaDupla } from "@/lib/ciclo";
import type { JobResult } from "@/lib/jobs";
import type { Dupla } from "@/lib/types";

const TAMANHO_BATCH = 50;

export type ParticipanteJobCampanha = {
  profile_id: string;
  trilha: TrilhaCampanha;
};

export type ItemCreditoJobCampanha = {
  profile_id: string;
  chave: string;
  pontos: number;
  origem: "derivado" | "excecao";
  fato_em: string;
};

type CallbacksRodada = {
  creditosPorParticipante: (p: ParticipanteJobCampanha) => ItemCreditoJobCampanha[];
  creditarLote: (itens: ItemCreditoJobCampanha[]) => Promise<number>;
  travarPadrao: (profileId: string, avaliadoEm: string) => Promise<boolean>;
  travarCompleto: (profileId: string, avaliadoEm: string) => Promise<boolean>;
  registrarConsolidacao: (avaliadoEm: string) => Promise<void>;
};

function erroTexto(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

/** Primeira avaliação de encontro com data de fato dentro da janela da
 *  campanha, por jovem. A RPC de crédito rejeita fato fora de [inicio, fim]
 *  e derrubaria a rodada inteira; avaliação antiga não pontua. */
export function avaliacaoJovemElegivel(
  avaliacoes: { respondido_por_profile_id: string; created_at: string | null }[],
  janela: JanelaCampanha
): Map<string, string> {
  const porProfile = new Map<string, string>();
  for (const avaliacao of avaliacoes) {
    if (!avaliacao.created_at) continue;
    const quando = new Date(avaliacao.created_at);
    if (Number.isNaN(quando.getTime())) continue;
    if (!dataDentroDaJanela(quando, janela)) continue;
    if (!porProfile.has(avaliacao.respondido_por_profile_id)) {
      porProfile.set(avaliacao.respondido_por_profile_id, avaliacao.created_at);
    }
  }
  return porProfile;
}

/** Núcleo puro da rodada: nenhum catch por participante. Qualquer falha sobe
 *  para o catch único da rodada e impede a consolidação. */
export async function processarRodadaCampanha(input: {
  participantes: ParticipanteJobCampanha[];
  avaliadoEm: string;
  tamanhoBatch?: number;
  callbacks: CallbacksRodada;
}): Promise<JobResult> {
  const tamanhoBatch = input.tamanhoBatch ?? TAMANHO_BATCH;
  const participantes = [...input.participantes].sort((a, b) =>
    a.profile_id.localeCompare(b.profile_id)
  );
  const cb = input.callbacks;
  let creditos = 0;
  let travasPadrao = 0;
  let travasCompleto = 0;
  let batches = 0;
  try {
    for (let inicio = 0; inicio < participantes.length; inicio += tamanhoBatch) {
      const batch = participantes.slice(inicio, inicio + tamanhoBatch);
      batches += 1;
      const itens = batch.flatMap((p) => cb.creditosPorParticipante(p));
      if (itens.length > 0) creditos += await cb.creditarLote(itens);
      for (const participante of batch) {
        if (await cb.travarPadrao(participante.profile_id, input.avaliadoEm)) {
          travasPadrao += 1;
        }
        if (await cb.travarCompleto(participante.profile_id, input.avaliadoEm)) {
          travasCompleto += 1;
        }
      }
    }
    await cb.registrarConsolidacao(input.avaliadoEm);
    return {
      ok: true,
      participantes: participantes.length,
      batches,
      creditos,
      travas_padrao: travasPadrao,
      travas_completo: travasCompleto,
    };
  } catch (e) {
    return {
      ok: false,
      error: erroTexto(e),
      participantes: participantes.length,
      batches,
      creditos,
      travas_padrao: travasPadrao,
      travas_completo: travasCompleto,
    };
  }
}

function fatoAgregado(avaliadoEm: Date, janela: JanelaCampanha): string {
  const fim = new Date(`${janela.fim}T23:59:59.999-03:00`);
  return (avaliadoEm.getTime() > fim.getTime() ? fim : avaliadoEm).toISOString();
}

function dataIso(valor: string | null | undefined, fallback: Date): Date {
  const d = valor ? new Date(valor) : fallback;
  return Number.isNaN(d.getTime()) ? fallback : d;
}

function jsonTemCelulas(valor: unknown): boolean {
  if (!valor || typeof valor !== "object") return false;
  const celulas = (valor as { celulas?: unknown }).celulas;
  return Array.isArray(celulas) && celulas.length > 0;
}

function marcoInferidoDoLedger(chaves: Set<string>, s0: number): number {
  if (s0 <= 0) return 0;
  if (chaves.has("regularizacao:zero")) return s0;
  for (const marco of [100, 75, 50, 25]) {
    if (chaves.has(`regularizacao:${marco}`)) {
      return Math.ceil((marco * s0) / 100);
    }
  }
  return chaves.has("regularizacao:primeiro") ? 1 : 0;
}

async function selectTudo(
  admin: ReturnType<typeof createAdminClient>,
  tabela: string,
  colunas: string,
  montar?: (q: any) => any
): Promise<any[]> {
  let q = admin.from(tabela as never).select(colunas) as any;
  if (montar) q = montar(q);
  const { data, error } = await q;
  if (error) throw error;
  return (data ?? []) as any[];
}

async function carregarCampanhasCreditos(admin: ReturnType<typeof createAdminClient>) {
  return selectTudo(
    admin,
    "campanhas",
    "id,inicio,fim,d0_em,entrega_liberada_em",
    (q) => q.not("d0_em", "is", null).is("entrega_liberada_em", null).order("inicio")
  );
}

async function montarCreditosDaCampanha(input: {
  admin: ReturnType<typeof createAdminClient>;
  campanha: { id: string; inicio: string; fim: string };
  participantes: (ParticipanteJobCampanha & { s0: number })[];
  avaliadoEm: Date;
}): Promise<Map<string, ItemCreditoJobCampanha[]>> {
  const { admin, campanha, participantes, avaliadoEm } = input;
  const ids = participantes.map((p) => p.profile_id);
  const janela = { inicio: campanha.inicio, fim: campanha.fim };
  const vazio = new Map<string, ItemCreditoJobCampanha[]>();
  if (!janelaAbertaEm(avaliadoEm, janela)) return vazio;

  const [profiles, mentorProfiles, assinaturas, ledger, estoque, anistias, grades, respostas] =
    await Promise.all([
      selectTudo(admin, "profiles", "id,onboarded_em,cadastro_confirmado_em", (q) => q.in("id", ids)),
      selectTudo(admin, "mentor_profiles", "profile_id,disponibilidade", (q) => q.in("profile_id", ids)),
      selectTudo(admin, "assinaturas", "profile_id,mentorado_id,status,assinado_em", (q) => q.in("profile_id", ids).eq("status", "assinado")),
      selectTudo(admin, "campanha_pontos", "profile_id,chave", (q) => q.eq("campanha_id", campanha.id).in("profile_id", ids)),
      selectTudo(admin, "campanha_estoque", "profile_id,dupla_id,numero", (q) => q.eq("campanha_id", campanha.id).in("profile_id", ids)),
      selectTudo(admin, "campanha_anistias", "dupla_id,numeros,anulada_em", (q) => q.eq("campanha_id", campanha.id)),
      selectTudo(admin, "especialista_grade", "profile_id", (q) => q.in("profile_id", ids)),
      selectTudo(admin, "formulario_respostas", "promovido_profile_id,promovido_mentorado_id,respondido_em", (q) => q.in("promovido_profile_id", ids)),
    ]);

  const mentorados = await selectTudo(admin, "mentorados", "id,profile_id,disponibilidade,situacao", (q) =>
    q.in("profile_id", ids)
  );
  const mentoradoPorProfile = new Map(mentorados.map((m) => [m.profile_id, m]));
  const mentoradoIds = mentorados.map((m) => m.id);
  const assinaturasJovem = mentoradoIds.length
    ? await selectTudo(admin, "assinaturas", "mentorado_id,status,assinado_em", (q) =>
        q.in("mentorado_id", mentoradoIds).eq("status", "assinado")
      )
    : [];
  const duplasParticipantes = await selectTudo(
    admin,
    "duplas",
    "id,mentor_id,mentorado_id,status",
    (q) => q.in("status", ["ativa", "pausada"])
  );
  const mentoradoIdsSet = new Set(mentoradoIds);
  const duplaIds = [...new Set([
    ...estoque.map((e: any) => e.dupla_id),
    ...duplasParticipantes
      .filter((d: any) => ids.includes(d.mentor_id) || mentoradoIdsSet.has(d.mentorado_id))
      .map((d: any) => d.id),
  ])] as string[];
  const encontros = duplaIds.length
    ? await selectTudo(
        admin,
        "encontros",
        "id,dupla_id,numero,status,data_hora,realizado_em,created_at,registro:registros(id,created_at,created_by)",
        (q) => q.in("dupla_id", duplaIds)
      )
    : [];
  const avaliacoes = await selectTudo(
    admin,
    "avaliacoes_encontro",
    "respondido_por_profile_id,created_at",
    (q) => q.in("respondido_por_profile_id", ids)
  );

  const profilePorId = new Map(profiles.map((p: any) => [p.id, p]));
  const mentorPorId = new Map(mentorProfiles.map((p: any) => [p.profile_id, p]));
  const ledgerPorProfile = new Map<string, CreditoCampanha[]>();
  for (const row of ledger) {
    const arr = ledgerPorProfile.get(row.profile_id) ?? [];
    arr.push({ chave: row.chave, pontos: 1, origem: "derivado" });
    ledgerPorProfile.set(row.profile_id, arr);
  }
  const cobertosPorDupla = new Map<string, Set<number>>();
  for (const a of anistias) {
    if (a.anulada_em) continue;
    const atual = cobertosPorDupla.get(a.dupla_id) ?? new Set<number>();
    for (const n of a.numeros ?? []) atual.add(Number(n));
    cobertosPorDupla.set(a.dupla_id, atual);
  }
  const realizadosPorDupla = new Map<string, Set<number>>();
  for (const e of encontros) {
    if (e.status !== "realizado") continue;
    const atual = realizadosPorDupla.get(e.dupla_id) ?? new Set<number>();
    atual.add(Number(e.numero));
    realizadosPorDupla.set(e.dupla_id, atual);
  }

  const fallback = avaliadoEm;
  const agregado = fatoAgregado(avaliadoEm, janela);
  const avaliacaoElegivelPorProfile = avaliacaoJovemElegivel(avaliacoes, janela);
  const porParticipante = new Map<string, ItemCreditoJobCampanha[]>();
  for (const participante of participantes) {
    const id = participante.profile_id;
    const profile = profilePorId.get(id);
    const mentorProfile = mentorPorId.get(id);
    const mentorado = mentoradoPorProfile.get(id);
    const ledgerRows = ledgerPorProfile.get(id) ?? [];
    const chavesLedger = new Set(ledgerRows.map((c) => c.chave));
    const linhasEstoque = estoque.filter((e: any) => e.profile_id === id);
    const resolvidosAtual = linhasEstoque.filter((e: any) =>
      realizadosPorDupla.get(e.dupla_id)?.has(Number(e.numero)) ||
      cobertosPorDupla.get(e.dupla_id)?.has(Number(e.numero))
    ).length;
    const estoqueDominio = {
      s0: participante.s0,
      resolvidosAtual,
      maiorResolvidos: Math.max(
        resolvidosAtual,
        marcoInferidoDoLedger(chavesLedger, participante.s0)
      ),
    };

    const eventosHabito: EventoHabitoCampanha[] = encontros
      .filter((e: any) => {
        const dupla = duplasParticipantes.find((d: any) => d.id === e.dupla_id);
        return dupla?.mentor_id === id || linhasEstoque.some((s: any) => s.dupla_id === e.dupla_id);
      })
      .map((e: any) => {
        const registros = Array.isArray(e.registro) ? e.registro : e.registro ? [e.registro] : [];
        const proprio = registros.find((r: any) => r.created_by === id);
        const realizadoEm = dataIso(e.realizado_em ?? e.data_hora, fallback);
        return {
          encontroId: e.id,
          duplaId: e.dupla_id,
          encontroRealizado: e.status === "realizado",
          registroProprioElegivel: Boolean(proprio),
          deRegularizacao: cobertosPorDupla.get(e.dupla_id)?.has(Number(e.numero)) === true,
          realizadoEm,
          agendadoEm: dataIso(e.created_at, realizadoEm),
          registradoEm: dataIso(proprio?.created_at, realizadoEm),
        };
      });

    const base = {
      acessoOnboarding: Boolean(profile?.onboarded_em),
      termoAssinado: assinaturas.some((a: any) => a.profile_id === id),
      perfilCompleto: Boolean(profile?.cadastro_confirmado_em),
    };
    const feedbackAdulto = respostas.find((r: any) => r.promovido_profile_id === id);
    let derivados: CreditoCampanha[];
    if (participante.trilha === "jovem") {
      const assinadoJovem = mentorado
        ? assinaturasJovem.some((a: any) => a.mentorado_id === mentorado.id)
        : false;
      const avaliacaoEm = avaliacaoElegivelPorProfile.get(id);
      derivados = derivarCreditosJovem({
        onboardingConcluido: Boolean(profile?.onboarded_em),
        disponibilidadePreenchida: jsonTemCelulas(mentorado?.disponibilidade),
        termoProprioAssinado: assinadoJovem,
        existeEncontroAvaliavel: encontros.some((e: any) => {
          const dupla = duplasParticipantes.find((d: any) => d.id === e.dupla_id);
          if (e.status !== "realizado" || dupla?.mentorado_id !== mentorado?.id) return false;
          return dataDentroDaJanela(dataIso(e.realizado_em ?? e.data_hora, avaliadoEm), janela);
        }),
        avaliacaoEnviada: Boolean(avaliacaoEm),
        feedbackEnviado: Boolean(feedbackAdulto),
      });
    } else {
      derivados = derivarCreditosAdulto({
        trilha: participante.trilha,
        base,
        estoque: estoqueDominio,
        eventosHabito,
        papel: {
          disponibilidadePreenchida: jsonTemCelulas(mentorProfile?.disponibilidade),
          gradeEspecialistaPreenchida: grades.some((g: any) => g.profile_id === id),
          feedbackEnviado: Boolean(feedbackAdulto),
        },
        janela,
      });
    }

    const itens = planejarCreditosNovos(derivados, ledgerRows)
      .map((credito): ItemCreditoJobCampanha | null => {
        let fato = agregado;
        if (credito.chave.startsWith("habito:")) {
          const evento = eventosHabito.find((e) => `habito:${e.encontroId}` === credito.chave);
          if (evento) fato = evento.realizadoEm.toISOString();
        } else if (
          (credito.chave === "fechamento:feedback" || credito.chave === "jovem:feedback") &&
          feedbackAdulto?.respondido_em
        ) {
          fato = dataIso(feedbackAdulto.respondido_em, avaliadoEm).toISOString();
        } else if (credito.chave === "jovem:avaliacao_encontro") {
          const avaliacaoEm = avaliacaoElegivelPorProfile.get(id);
          if (avaliacaoEm) fato = dataIso(avaliacaoEm, avaliadoEm).toISOString();
        }
        const quando = new Date(fato);
        // Fato fora da janela não vira crédito: a RPC rejeita o lote inteiro.
        if (Number.isNaN(quando.getTime()) || !dataDentroDaJanela(quando, janela)) {
          return null;
        }
        return {
          profile_id: id,
          chave: credito.chave,
          pontos: credito.pontos,
          origem: credito.origem === "excecao" ? "excecao" : "derivado",
          fato_em: fato,
        } satisfies ItemCreditoJobCampanha;
      })
      .filter((item): item is ItemCreditoJobCampanha => item !== null);
    porParticipante.set(id, itens);
  }
  return porParticipante;
}

export async function rodarCampanhaCreditos(): Promise<JobResult> {
  const inicioJob = Date.now();
  const avaliadoEm = new Date();
  const avaliadoEmIso = avaliadoEm.toISOString();
  try {
    const admin = createAdminClient();
    const campanhas = await carregarCampanhasCreditos(admin);
    const resultados: Record<string, unknown> = {};
    for (const campanha of campanhas) {
      const participantes = await selectTudo(
        admin,
        "campanha_participantes",
        "profile_id,trilha,s0",
        (q) => q.eq("campanha_id", campanha.id).order("profile_id")
      );
      const creditos = await montarCreditosDaCampanha({
        admin,
        campanha,
        participantes: participantes as (ParticipanteJobCampanha & { s0: number })[],
        avaliadoEm,
      });
      const resultado = await processarRodadaCampanha({
        participantes: participantes as ParticipanteJobCampanha[],
        avaliadoEm: avaliadoEmIso,
        callbacks: {
          creditosPorParticipante: (p) => creditos.get(p.profile_id) ?? [],
          creditarLote: async (itens) => {
            const { data, error } = await admin.rpc("campanha_pontos_creditar_lote", {
              p_campanha: campanha.id,
              p_itens: itens as never,
            });
            if (error) throw error;
            return data ?? 0;
          },
          travarPadrao: async (profileId, cutoff) => {
            const { data, error } = await admin.rpc("campanha_kit_padrao_travar", {
              p_campanha: campanha.id,
              p_profile: profileId,
              p_avaliado_em: cutoff,
            });
            if (error) throw error;
            return data === true;
          },
          travarCompleto: async (profileId, cutoff) => {
            const { data, error } = await admin.rpc("campanha_kit_travar_regra", {
              p_campanha: campanha.id,
              p_profile: profileId,
              p_avaliado_em: cutoff,
            });
            if (error) throw error;
            return data === true;
          },
          registrarConsolidacao: async (cutoff) => {
            const { error } = await admin.rpc("campanha_consolidacao_registrar", {
              p_campanha: campanha.id,
              p_avaliado_em: cutoff,
            });
            if (error) throw error;
          },
        },
      });
      resultados[campanha.id] = resultado;
      if (!resultado.ok) {
        return {
          ok: false,
          error: `campanha ${campanha.id}: ${resultado.error}`,
          avaliadoEm: avaliadoEmIso,
          campanhas: resultados,
          dur_ms: Date.now() - inicioJob,
        };
      }
    }
    return {
      ok: true,
      avaliadoEm: avaliadoEmIso,
      campanhas: resultados,
      dur_ms: Date.now() - inicioJob,
    };
  } catch (e) {
    return { ok: false, error: erroTexto(e), avaliadoEm: avaliadoEmIso, dur_ms: Date.now() - inicioJob };
  }
}

function normalizarNumeros(numeros: Iterable<number>): number[] {
  return [...new Set([...numeros].filter((n) => Number.isInteger(n) && n >= 1 && n <= 24))].sort(
    (a, b) => a - b
  );
}

/** Monta o snapshot já sem números cobertos naquele instante. A forma é a
 *  única aceita por campanha_d0_congelar e é determinística para idempotência. */
export function montarSnapshotD0(input: {
  participantes: {
    profileId: string;
    trilha: TrilhaCampanha;
    estoque: { duplaId: string; numeros: number[] }[];
  }[];
}) {
  return {
    participantes: [...input.participantes]
      .sort((a, b) => a.profileId.localeCompare(b.profileId))
      .map((p) => ({
        profile_id: p.profileId,
        trilha: p.trilha,
        estoque: [...p.estoque]
          .map((e) => ({ dupla_id: e.duplaId, numeros: normalizarNumeros(e.numeros) }))
          .filter((e) => e.numeros.length > 0)
          .sort((a, b) => a.dupla_id.localeCompare(b.dupla_id)),
      })),
  };
}

export async function rodarCampanhaD0(): Promise<JobResult> {
  const inicioJob = Date.now();
  try {
    const admin = createAdminClient();
    const campanhas = await selectTudo(admin, "campanhas", "id,inicio,fim,d0_em", (q) =>
      q.is("d0_em", null).order("inicio")
    );
    if (campanhas.length === 0) return { ok: true, campanhas: 0, dur_ms: Date.now() - inicioJob };

    const [profiles, papeis, mentorados, duplas, eventos] = await Promise.all([
      selectTudo(admin, "profiles", "id,role,ativo", (q) => q.eq("ativo", true)),
      selectTudo(admin, "profile_papeis", "profile_id,papel"),
      selectTudo(admin, "mentorados", "id,profile_id,situacao", (q) => q.not("profile_id", "is", null)),
      selectTudo(
        admin,
        "duplas",
        "id,mentor_id,mentorado_id,trilha,status,iniciada_em,cronograma_id,encontros(*,registro:registros(*)),planos:dupla_planos(*,passos:dupla_plano_passos(*))",
        (q) => q.in("status", ["ativa", "pausada"])
      ),
      selectTudo(admin, "ciclo_eventos", "*"),
    ]);
    const coberturas = duplas.length
      ? await admin.rpc("anistia_cobertura", { p_duplas: duplas.map((d: any) => d.id) } as never)
      : { data: [], error: null };
    if (coberturas.error) throw coberturas.error;
    const overlay = new Map(
      ((coberturas.data ?? []) as any[]).map((r) => [r.dupla_id, new Set((r.numeros ?? []).map(Number))])
    );
    const papeisPorProfile = new Map<string, Set<string>>();
    for (const row of papeis) {
      const atual = papeisPorProfile.get(row.profile_id) ?? new Set<string>();
      atual.add(row.papel);
      papeisPorProfile.set(row.profile_id, atual);
    }
    const mentoradoPorId = new Map(mentorados.map((m: any) => [m.id, m]));
    const participantes = new Map<string, { profileId: string; trilha: TrilhaCampanha; estoque: { duplaId: string; numeros: number[] }[] }>();
    const agora = new Date();

    const garantir = (profileId: string, trilha: TrilhaCampanha) => {
      const atual = participantes.get(profileId) ?? { profileId, trilha, estoque: [] };
      if (atual.trilha === "mentor_com_dupla" && trilha === "hibrido_com_dupla") atual.trilha = trilha;
      if (atual.trilha === "mentor_sem_dupla" && trilha === "especialista") atual.trilha = trilha;
      participantes.set(profileId, atual);
      return atual;
    };

    for (const dupla of duplas as any[]) {
      const numerosCobertos = overlay.get(dupla.id) ?? new Set<number>();
      const comOverlay = {
        ...dupla,
        regularizacao: numerosCobertos.size ? { numeros: [...numerosCobertos] } : null,
      } as unknown as Dupla;
      const devidos = devidosDaDupla(comOverlay, eventos as never, agora)
        .map((d) => d.numero)
        .filter((n) => !numerosCobertos.has(n));
      const mentor = profiles.find((p: any) => p.id === dupla.mentor_id);
      if (mentor) {
        const roles = papeisPorProfile.get(mentor.id) ?? new Set([mentor.role].filter(Boolean));
        const hibrido = roles.has("mentor_especialista") && roles.has("mentor_dpp");
        const alvo = garantir(mentor.id, hibrido ? "hibrido_com_dupla" : "mentor_com_dupla");
        alvo.estoque.push({ duplaId: dupla.id, numeros: normalizarNumeros(devidos) });
      }
      const mentorado = mentoradoPorId.get(dupla.mentorado_id);
      if (mentorado?.profile_id) garantir(mentorado.profile_id, "jovem");
    }

    for (const profile of profiles as any[]) {
      const roles = papeisPorProfile.get(profile.id) ?? new Set([profile.role].filter(Boolean));
      if (participantes.has(profile.id)) continue;
      if (roles.has("mentor_dpp")) garantir(profile.id, "mentor_sem_dupla");
      else if (roles.has("mentor_especialista")) garantir(profile.id, "especialista");
    }

    const resultados: Record<string, unknown> = {};
    const snapshot = montarSnapshotD0({ participantes: [...participantes.values()] });
    for (const campanha of campanhas) {
      const { error } = await admin.rpc("campanha_d0_congelar", {
        p_campanha: campanha.id,
        p_snapshot: snapshot as never,
      });
      if (error) throw error;
      resultados[campanha.id] = {
        participantes: snapshot.participantes.length,
        numeros: snapshot.participantes.reduce(
          (s, p) => s + p.estoque.reduce((x, e) => x + e.numeros.length, 0),
          0
        ),
      };
    }
    return { ok: true, campanhas: resultados, dur_ms: Date.now() - inicioJob };
  } catch (e) {
    return { ok: false, error: erroTexto(e), dur_ms: Date.now() - inicioJob };
  }
}
