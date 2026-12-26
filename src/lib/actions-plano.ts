"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import {
  celulasDe,
  gradeCombinada,
  parseDisponibilidade,
  recessosAlterados,
  sessaoJaAplicada,
  toDateStr,
} from "./ciclo";
import { ocupadoEmChoque, partesSP } from "./sugestoes-encontro";
import { disponibilidadesDaDupla } from "./actions";
import { demoAtivo, demoRole } from "./demo/mode";
import { enviarEmailsIndividuais, SITE_URL } from "./email";
import {
  escopoDaProposta,
  fusaoPedeAvisoPratica,
  gruposDeSessao,
  montarPlanoEmDia,
  type EscopoProposta,
  type PlanoEmDia,
} from "./plano-em-dia";
import { sessoesDoEscopo } from "./plano-combinado";
import {
  comDecisoesRecesso,
  contextoPlano,
  type LadoPlano,
} from "./plano-servico";
import { emitirProdutoEvento } from "./produto-eventos-server";
import { getCicloEventos, getDupla } from "./queries";
import type {
  ChamadoCategoria,
  CicloEvento,
  Disponibilidade,
  DuplaPlanoEscopo,
} from "./types";

type Resultado =
  | { ok: true; demo?: boolean; status?: string; novaVersao?: boolean }
  | { error: string };

/** Lê o contrato {error} das RPCs definer do plano (0219/0220) — a
 *  mensagem pt-BR do banco sobe intacta; PostgREST vira genérica. O
 *  `status`/`versao` que a RPC devolve sobe junto no ok. */
function lerRpc(data: unknown, error: { message: string } | null): Resultado {
  if (error) {
    console.error("actions-plano:", error);
    return { error: "Não consegui concluir agora." };
  }
  const r = data as { error?: string; status?: string } | null;
  // as RPCs falam em minúscula ("já existe um plano aberto…"): na tela a
  // frase abre com maiúscula
  if (r?.error)
    return { error: r.error.charAt(0).toUpperCase() + r.error.slice(1) };
  return { ok: true, status: r?.status };
}

/** O plano mora nas duas homes (banner) além da ficha e da agenda do
 *  jovem — toda escrita do plano revalida as quatro. */
function revalidarPlano(duplaId?: string) {
  if (duplaId) revalidatePath(`/duplas/${duplaId}`);
  revalidatePath("/");
  revalidatePath("/jovem");
  revalidatePath("/jovem/agenda");
  revalidatePath("/agenda");
}

// ---------- aviso externo (518 FR-006) ----------
// E-mail, só texto de chamada + deep link — datas, passos e nomes de
// passos ficam no app. "Tem um plano pra você no Realiza" é o assunto;
// quem não tem e-mail cadastrado simplesmente não recebe (contato =
// opt-in do cadastro). Falha nunca derruba o gesto: complemento, não o
// canal.

async function avisoPlanoEmail(
  ctx: { emails: { mentor: string | null; jovem: string | null } },
  duplaId: string,
  /** 0245: a proposta da equipe pode nascer com suposição de recesso — o
   *  e-mail diz o que foi assumido (pausa ou seguir) e o CTA pede a
   *  revisão da dupla antes do aceite. */
  suposicao?: { pausa: boolean; mista?: boolean }
): Promise<{ enviados: number; falhas: string[] }> {
  const frase = suposicao?.mista
    ? "A proposta considera uma escolha para cada recesso; confirme ou troque antes de aceitar."
    : `A proposta considera ${suposicao?.pausa ? "pausa" : "seguir"} no recesso; confirme ou troque antes de aceitar.`;
  const aviso = suposicao ? `<p>${frase}</p>` : "";
  const cta = suposicao ? "Revisar o plano" : "Abrir o Realiza";
  const mensagens = [
    { to: ctx.emails.mentor, link: `/duplas/${duplaId}#plano-em-dia` },
    { to: ctx.emails.jovem, link: `/jovem/agenda#plano` },
  ]
    .filter((m): m is { to: string; link: string } => Boolean(m.to))
    .map((m) => ({
      to: m.to,
      subject: "Tem um plano pra você no Realiza",
      html: `<p>Tem um plano pra você no Realiza.</p>${aviso}<p><a href="${SITE_URL}${m.link}">${cta}</a></p>`,
    }));
  if (!mensagens.length) return { enviados: 0, falhas: [] };
  try {
    const r = await enviarEmailsIndividuais({ mensagens });
    return { enviados: r.enviados, falhas: r.falhas };
  } catch (e) {
    console.error("avisoPlanoEmail:", e);
    return { enviados: 0, falhas: mensagens.map((m) => m.to) };
  }
}

// ---------- a superfície "Combinar o plano" (518) ----------

export type DecisaoRecesso = {
  cicloEventoId: string;
  usa: boolean;
  /** Autoria da decisão (0245): "dupla" = a dupla respondeu e a action
   *  declarou de verdade; "proposta" = suposição da equipe que viaja no
   *  escopo e só vira decisão se a dupla confirmar no aceite. A action
   *  sempre marca — nunca confia na `origem` que a entrada trouxer. */
  origem?: "dupla" | "proposta";
};

/** Recessos oficiais que cruzam a janela do plano — o único recorte em
 *  que suposição/aceite pode virar decisão (0246). */
function idsRecessosNaJanela(
  eventos: readonly CicloEvento[],
  janela: { inicio: string; fim: string },
  cronogramaId: string | null
): Set<string> {
  return new Set(
    eventos
      .filter(
        (e) =>
          e.cronograma_id === cronogramaId &&
          e.tipo === "recesso" &&
          e.data != null &&
          e.data <= janela.fim &&
          (e.data_fim ?? e.data) >= janela.inicio
      )
      .map((e) => e.id)
  );
}

function decisoesNaJanela(
  decisoes: readonly DecisaoRecesso[],
  eventos: readonly CicloEvento[],
  janela: { inicio: string; fim: string },
  cronogramaId: string | null
): DecisaoRecesso[] {
  const ids = idsRecessosNaJanela(eventos, janela, cronogramaId);
  const unicas = new Map(decisoes.map((d) => [d.cicloEventoId, d]));
  return [...unicas.values()].filter((d) => ids.has(d.cicloEventoId));
}

/** As decisões efetivas de uma proposta da EQUIPE (0245): staff nunca
 *  declara recesso — "propor não é decidir pela dupla". Entrada que
 *  repete a resposta vigente viaja como "dupla" (o snapshot ecoa a
 *  autoria real); entrada que diverge dela vira conflito pra checar na
 *  janela final (dentro dela é recusada, fora é descartada); entrada pra
 *  recesso ainda pendente e todo pendente que o input não cobriu viram
 *  suposição "proposta" — o default conservador é `usa: true` (pausa, o
 *  que o calendário já faz) e a RPC carimba `escopo.assumido` pra dupla
 *  revisar no aceite. `pendentes` vem da simulação com as entradas já
 *  aplicadas. */
function decisoesDaPropostaStaff(
  vigentes: readonly { ciclo_evento_id: string; usa: boolean }[],
  input: readonly DecisaoRecesso[] | undefined,
  pendentes: readonly { cicloEventoId: string }[]
): { decisoes: DecisaoRecesso[]; conflitos: string[] } {
  const decididos = new Map(
    vigentes.map((r) => [r.ciclo_evento_id, r.usa])
  );
  const decisoes: DecisaoRecesso[] = [];
  const conflitos: string[] = [];
  const cobertos = new Set<string>();
  for (const d of input ?? []) {
    if (cobertos.has(d.cicloEventoId)) continue;
    const atual = decididos.get(d.cicloEventoId);
    if (atual != null) {
      if (atual !== d.usa) {
        conflitos.push(d.cicloEventoId);
      } else {
        decisoes.push({
          cicloEventoId: d.cicloEventoId,
          usa: d.usa,
          origem: "dupla",
        });
      }
    } else {
      decisoes.push({
        cicloEventoId: d.cicloEventoId,
        usa: d.usa,
        origem: "proposta",
      });
    }
    cobertos.add(d.cicloEventoId);
  }
  for (const p of pendentes) {
    if (cobertos.has(p.cicloEventoId)) continue;
    decisoes.push({
      cicloEventoId: p.cicloEventoId,
      usa: true,
      origem: "proposta",
    });
    cobertos.add(p.cicloEventoId);
  }
  return { decisoes, conflitos };
}

/** Resultado da simulação sob demanda — o que a superfície mostra enquanto
 *  a dupla responde. O PlanoEmDia é serializável (só dados). */
export type SimulacaoPlano =
  | {
      ok: true;
      demo?: boolean;
      lado: LadoPlano;
      plano: PlanoEmDia;
      /** Recessos do cronograma que cruzam a janela com a decisão atual —
       *  usa null = pendente (sem row). Titulo/datas pra superfície
       *  nomear o que pergunta. */
      recessos: {
        cicloEventoId: string;
        titulo: string;
        inicio: string;
        fim: string;
        usa: boolean | null;
      }[];
      grade: {
        mentor: boolean;
        jovem: boolean;
        diasComuns: number;
      };
      /** id do combinado aberto, se existir — a RPC recusa proposta dupla */
      planoVivo: string | null;
    }
  | { error: string };

/** Simula o plano com as respostas em edição — chamada a cada resposta da
 *  superfície ("a projeção muda conforme as respostas"). Leitura de
 *  referência via serviço depois da autorização por RPC; nada grava. */
export async function simularPlano(
  duplaId: string,
  input?: {
    ritmo?: number;
    decisoes?: DecisaoRecesso[];
    /** "combinar sem a grade" — a dupla respondeu explicitamente */
    semGrade?: boolean;
    /** Sessões combinadas (018): grupos de números a marcar na
     *  simulação — a prévia já mostra "na mesma sessão". */
    fusao?: number[][];
  }
): Promise<SimulacaoPlano> {
  const eventos = await getCicloEventos();
  if (await demoAtivo()) {
    const dupla = await getDupla(duplaId);
    if (!dupla) return { error: "Não encontrei essa dupla." };
    // mesmo recorte da real: o lado é o da persona demo e as grades são
    // as do dataset — a superfície ensaia o gesto de verdade, só a
    // escrita que é simulada
    const papel = await demoRole();
    const lado: LadoPlano =
      papel === "mentor_dpp"
        ? "mentor"
        : papel === "mentorado"
          ? "mentorado"
          : "staff";
    const { mentor: gradeMentor, jovem: gradeJovem } =
      await disponibilidadesDaDupla(duplaId);
    const celM = celulasDe(gradeMentor);
    const celJ = celulasDe(gradeJovem);
    // mesma régua do contextoPlano (519): um lado só não é "em comum" —
    // a simulação demo também roda sem grade nesse caso
    const comuns = gradeCombinada(gradeMentor, gradeJovem)?.celulas ?? [];
    const simulada = comDecisoesRecesso(dupla, input?.decisoes);
    const plano = montarPlanoEmDia({
      dupla: simulada,
      eventos,
      ritmo: input?.ritmo,
      disponibilidade: input?.semGrade
        ? null
        : comuns.length
          ? { celulas: comuns }
          : null,
      fusao: input?.fusao,
      hoje: new Date(),
    });
    const pendentes = plano.aplicavel ? plano.recessosPendentes : [];
    const pendenteIds = new Set(pendentes.map((p) => p.cicloEventoId));
    const hojeStr = toDateStr(new Date());
    const evPorId = new Map(eventos.map((e) => [e.id, e]));
    const decididos = (simulada.recessos ?? [])
      .filter((r) => {
        if (pendenteIds.has(r.ciclo_evento_id)) return false;
        const ev = evPorId.get(r.ciclo_evento_id);
        return ev != null && (ev.data_fim ?? ev.data ?? "") >= hojeStr;
      })
      .map((r) => {
        const ev = evPorId.get(r.ciclo_evento_id)!;
        return {
          cicloEventoId: r.ciclo_evento_id,
          titulo: ev.titulo,
          inicio: ev.data!,
          fim: ev.data_fim ?? ev.data!,
          usa: r.usa as boolean | null,
        };
      });
    return {
      ok: true,
      demo: true,
      lado,
      plano,
      recessos: [
        ...pendentes.map((p) => ({
          cicloEventoId: p.cicloEventoId,
          titulo: p.titulo,
          inicio: p.inicio,
          fim: p.fim,
          usa: null as boolean | null,
        })),
        ...decididos,
      ].sort((a, b) => a.inicio.localeCompare(b.inicio)),
      grade: {
        mentor: celM.length > 0,
        jovem: celJ.length > 0,
        diasComuns: new Set(comuns.map((c) => c.dia)).size,
      },
      planoVivo:
        (dupla.planos ?? []).find((p) =>
          ["proposto", "aceito", "ativo"].includes(p.status)
        )?.id ?? null,
    };
  }
  const ctx = await contextoPlano(duplaId, eventos);
  if ("error" in ctx) return ctx;
  const dupla = comDecisoesRecesso(ctx.dupla, input?.decisoes);
  const plano = montarPlanoEmDia({
    dupla,
    eventos,
    ritmo: input?.ritmo,
    disponibilidade: input?.semGrade ? null : ctx.combinada,
    fusao: input?.fusao,
    hoje: new Date(),
  });
  const pendentes = plano.aplicavel ? plano.recessosPendentes : [];
  const pendenteIds = new Set(pendentes.map((p) => p.cicloEventoId));
  const hojeStr = toDateStr(new Date());
  const evPorId = new Map(eventos.map((e) => [e.id, e]));
  const decididos = (dupla.recessos ?? [])
    .filter((r) => {
      if (pendenteIds.has(r.ciclo_evento_id)) return false;
      // só o que ainda importa pra janela — recesso encerrado não é
      // pergunta da superfície
      const ev = evPorId.get(r.ciclo_evento_id);
      return ev != null && (ev.data_fim ?? ev.data ?? "") >= hojeStr;
    })
    .map((r) => {
      const ev = evPorId.get(r.ciclo_evento_id)!;
      return {
        cicloEventoId: r.ciclo_evento_id,
        titulo: ev.titulo,
        inicio: ev.data!,
        fim: ev.data_fim ?? ev.data!,
        usa: r.usa as boolean | null,
      };
    });
  return {
    ok: true,
    lado: ctx.lado,
    plano,
    recessos: [
      ...pendentes.map((p) => ({
        cicloEventoId: p.cicloEventoId,
        titulo: p.titulo,
        inicio: p.inicio,
        fim: p.fim,
        usa: null as boolean | null,
      })),
      // recessos já decididos também voltam, inclusive o respondido nesta
      // simulação: a superfície mostra a resposta e deixa repensar
      ...decididos,
    ].sort((a, b) => a.inicio.localeCompare(b.inicio)),
    grade: {
      mentor: Boolean(ctx.gradeMentor?.celulas?.length),
      jovem: Boolean(ctx.gradeJovem?.celulas?.length),
      diasComuns: ctx.diasComuns,
    },
    planoVivo:
      (ctx.dupla.planos ?? []).find((p) =>
        ["proposto", "aceito", "ativo"].includes(p.status)
      )?.id ?? null,
  };
}

/** O gesto único do "Combinar o plano" (518): declara os recessos que a
 *  superfície respondeu (só a dupla declara — a RPC revalida), simula o
 *  escopo final e propõe na mesma chamada. Proposta de lado da dupla já
 *  nasce aceita; a da equipe nasce `proposto` esperando um aceite. */
export async function combinarPlano(
  duplaId: string,
  input: {
    ritmo: number;
    decisoes?: DecisaoRecesso[];
    semGrade?: boolean;
    /** Sessões combinadas (018): grupos de números adjacentes que a
     *  dupla decidiu juntar — a marca viaja no escopo e o aceite do
     *  aviso de prática grava em `decisoes.fusao`. */
    fusao?: number[][];
  }
): Promise<Resultado> {
  if (await demoAtivo()) return { ok: true, demo: true };
  const supabase = await createClient();
  const eventos = await getCicloEventos();
  const ctx = await contextoPlano(duplaId, eventos);
  if ("error" in ctx) return ctx;
  const agora = new Date();
  const base = {
    eventos,
    ritmo: input.ritmo,
    disponibilidade: input.semGrade ? null : ctx.combinada,
    fusao: input.fusao,
    hoje: agora,
  };
  // a decisão de recesso é só da dupla (0245): a EQUIPE não chama
  // declarar_recesso — manda suposições no escopo (origem "proposta") e
  // todo pendente que o input não cobriu entra com o default conservador
  // "pausa"; a RPC carimba escopo.assumido e a dupla confirma ou troca no
  // aceite. A DUPLA declara o que mudou (a 0225 revalida) e a resposta
  // viaja com origem "dupla", sem suposição automática: pendência que
  // sobrar segue bloqueando a proposta.
  let decisoesEscopo: DecisaoRecesso[];
  let conflitosStaff: string[] = [];
  if (ctx.lado === "staff") {
    // a pendência real sai da simulação — o primeiro passe aplica só o
    // input compatível com a resposta vigente; divergência é conflito pra
    // janela final, não suposição simulada em nome da dupla
    const vigentes = new Map(
      (ctx.dupla.recessos ?? []).map((r) => [r.ciclo_evento_id, r.usa])
    );
    const inputSemConflito = (input.decisoes ?? []).filter((d) => {
      const atual = vigentes.get(d.cicloEventoId);
      return atual == null || atual === d.usa;
    });
    const pre = montarPlanoEmDia({
      dupla: comDecisoesRecesso(ctx.dupla, inputSemConflito),
      ...base,
    });
    if (!pre.aplicavel) return { error: pre.motivo };
    const mont = decisoesDaPropostaStaff(
      ctx.dupla.recessos ?? [],
      input.decisoes,
      pre.recessosPendentes
    );
    conflitosStaff = mont.conflitos;
    decisoesEscopo = mont.decisoes;
  } else {
    // 519: só o que MUDOU viaja — a RPC é upsert cego e regravar a mesma
    // resposta sobrescreveria declarado_por/em, roubando a autoria original
    const mudaram = recessosAlterados(
      ctx.dupla.recessos ?? [],
      input.decisoes ?? []
    );
    for (const d of mudaram) {
      const { data: rd, error: re } = await supabase.rpc(
        "declarar_recesso",
        {
          p_dupla: duplaId,
          p_evento: d.cicloEventoId,
          p_usa: d.usa,
        }
      );
      const r = lerRpc(rd, re);
      if ("error" in r) return r;
    }
    decisoesEscopo = (input.decisoes ?? []).map(
      (d): DecisaoRecesso => ({
        cicloEventoId: d.cicloEventoId,
        usa: d.usa,
        origem: "dupla",
      })
    );
  }
  // a simulação final aplica as decisões efetivas: suposição usa=false da
  // equipe destrava o recesso nas datas como a decisão da dupla faria
  const dupla = comDecisoesRecesso(ctx.dupla, decisoesEscopo);
  const plano = montarPlanoEmDia({ dupla, ...base });
  if (!plano.aplicavel) return { error: plano.motivo };
  // 018: a fusão só vale nos passos que o combinado controla (travado
  // não entra) — a marca é decisão da dupla e o aceite do aviso de
  // prática grava junto no escopo
  const gs = gruposDeSessao(
    input.fusao,
    plano.passos.filter((p) => p.acao !== "travado").map((p) => p.numero)
  );
  if ("erro" in gs) return { error: gs.erro };
  const e = escopoDaProposta(plano, toDateStr(agora));
  if ("erro" in e) return { error: e.erro };
  // 0246: a janela gravada define quais recessos o plano pode resolver.
  // Pendência fora dela não bloqueia e suposição fora dela não viaja no
  // escopo — a RPC canonicaliza de novo, então action e banco aplicam o
  // mesmo recorte.
  const idsJanela = idsRecessosNaJanela(
    eventos,
    e.escopo.janela,
    ctx.dupla.cronograma_id
  );
  if (plano.recessosPendentes.some((p) => idsJanela.has(p.cicloEventoId)))
    return { error: "Falta a dupla confirmar o recesso." };
  if (conflitosStaff.some((id) => idsJanela.has(id)))
    return {
      error: "A dupla já decidiu esse recesso. Só ela pode trocar a resposta.",
    };
  decisoesEscopo = decisoesNaJanela(
    decisoesEscopo,
    eventos,
    e.escopo.janela,
    ctx.dupla.cronograma_id
  );
  const escopo: EscopoProposta = {
    ...e.escopo,
    // 518: as decisões do gesto viajam no jsonb do escopo — snapshot que
    // o aceite compara pra detectar "a resposta mudou depois" (sem DDL)
    decisoes: {
      // 0245: o snapshot leva a autoria de cada resposta — "dupla" é o
      // que a dupla declarou, "proposta" é suposição da equipe que o
      // aceite confirma (a RPC usa pra carimbar escopo.assumido)
      recessos: decisoesEscopo,
      sem_grade: input.semGrade === true,
      ...(gs.grupos.length
        ? {
            fusao: {
              aceita: true,
              aviso_pratica: fusaoPedeAvisoPratica(gs.grupos),
              pares: gs.grupos,
            },
          }
        : {}),
    },
  };
  const { data, error } = await supabase.rpc("plano_propor", {
    p_dupla: duplaId,
    p_escopo: escopo,
    p_via: "app",
  });
  const r = lerRpc(data, error);
  if ("error" in r) return r;
  // proposta com suposição avisa no e-mail o que foi assumido — a dupla
  // revisa antes de aceitar ("seguir" só quando toda suposição usa=false)
  const suposicoes = decisoesEscopo.filter((d) => d.origem === "proposta");
  const aviso = await avisoPlanoEmail(
    ctx,
    duplaId,
    suposicoes.length
      ? {
          pausa: suposicoes.every((d) => d.usa),
          mista:
            suposicoes.some((d) => d.usa) && suposicoes.some((d) => !d.usa),
        }
      : undefined
  );
  await emitirProdutoEvento(supabase, {
    superficie: "ficha_dupla",
    acao: "plano_proposto",
    meta: {
      dupla_id: duplaId,
      ritmo: escopo.ritmo,
      nivel: plano.nivel,
      sem_grade: input.semGrade === true,
      assumido: suposicoes.length > 0,
      aviso_email: aviso.enviados,
    },
  });
  revalidarPlano(duplaId);
  return r;
}

/** Mesmas datas dos passos? — o comparador do "aceite que recalcula":
 *  o que o banco gravou vs. o que a decisão nova de recesso projeta. */
function mesmaDatas(a: DuplaPlanoEscopo, b: EscopoProposta): boolean {
  const mapaA = new Map((a.passos ?? []).map((p) => [p.numero, p.data]));
  const mapaB = new Map(b.passos.map((p) => [p.numero, p.data]));
  if (mapaA.size !== mapaB.size) return false;
  for (const [n, d] of mapaA) if (mapaB.get(n) !== d) return false;
  return true;
}

/** Aceite com decisão de recesso no mesmo gesto (518, US3.5): a dupla
 *  pode repensar a resposta ao aceitar — a action declara, re-simula e,
 *  se a data mudou, fecha a versão velha (contestação registrada com o
 *  motivo) e propõe a recalculada já aceita pelo lado que responde. Sem
 *  divergência, é um aceite normal. */
export async function responderPlanoComRecesso(
  planoId: string,
  acao: "aceitar" | "contestar",
  decisoes?: DecisaoRecesso[],
  duplaId?: string
): Promise<Resultado> {
  if (await demoAtivo()) return { ok: true, demo: true };
  const supabase = await createClient();
  // 519: contestar não declara recesso nenhum — a recusa do combinado não
  // pode escrever decisão autoral no ledger da dupla
  if (acao === "contestar")
    return responderPlano(planoId, acao, undefined, duplaId);
  // sem duplaId não dá pra re-simular — mas as respostas ainda valem no
  // aceite: a RPC persiste as pendentes com a autoria de quem respondeu
  if (!duplaId || !decisoes?.length)
    return responderPlano(planoId, acao, undefined, duplaId, decisoes);

  const eventos = await getCicloEventos();
  const ctx = await contextoPlano(duplaId, eventos);
  if ("error" in ctx) return ctx;
  const planoAtual = (ctx.dupla.planos ?? []).find((p) => p.id === planoId);
  if (!planoAtual?.escopo)
    return responderPlano(planoId, acao, undefined, duplaId, decisoes);
  // 0246: o aceite só resolve recesso que cruza a janela gravada. Mudança
  // fora dela é gesto independente (pelo card de recesso), nunca efeito
  // colateral do aceite do plano. Escopo antigo sem janela não prova o
  // recorte, então nenhuma decisão viaja pelo aceite.
  const janelaAtual = planoAtual.escopo.janela;
  if (!janelaAtual)
    return responderPlano(planoId, acao, undefined, duplaId);
  const decisoesJanela = decisoesNaJanela(
    decisoes,
    eventos,
    janelaAtual,
    ctx.dupla.cronograma_id
  );
  if (!decisoesJanela.length)
    return responderPlano(planoId, acao, undefined, duplaId);
  const agora = new Date();
  // 018: a recalculada herda as sessões combinadas do escopo vigente —
  // a fusão é decisão da dupla e não se perde numa versão nova
  const fusaoAnterior = [
    ...sessoesDoEscopo(planoAtual.escopo.passos ?? []).values(),
  ];
  // 518: o "combinar sem a grade" também é decisão do escopo vigente —
  // viaja na recalculada em vez de voltar a grade que a dupla desligou
  const semGradeAnterior =
    planoAtual.escopo.decisoes?.sem_grade === true;
  // re-simula com o MESMO ritmo do combinado — o que muda é só a decisão
  // de recesso nova. 0245: ela aplica EM MEMÓRIA — ctx.dupla é leitura
  // anterior ao gesto e ainda não a carrega; a decisão só grava quando o
  // desfecho pede (a plano_responder no aceite, ou declarar_recesso na
  // recalculada que já nasce aceita)
  const plano = montarPlanoEmDia({
    dupla: comDecisoesRecesso(ctx.dupla, decisoesJanela),
    eventos,
    ritmo: Number(planoAtual.escopo.ritmo) || undefined,
    disponibilidade: semGradeAnterior ? null : ctx.combinada,
    fusao: fusaoAnterior.length ? fusaoAnterior : undefined,
    hoje: agora,
  });
  if (!plano.aplicavel || plano.dataRecuperacao == null)
    return responderPlano(planoId, acao, undefined, duplaId, decisoesJanela);
  const e = escopoDaProposta(plano, toDateStr(agora));
  if ("erro" in e)
    return responderPlano(planoId, acao, undefined, duplaId, decisoesJanela);
  // a decisão nova não muda nenhuma data — aceite normal, sem versão
  // nova: as respostas viajam no p_decisoes e a RPC as persiste com a
  // autoria de quem aceitou (nada de declarar_recesso antes)
  if (mesmaDatas(planoAtual.escopo, e.escopo))
    return responderPlano(planoId, acao, undefined, duplaId, decisoesJanela);

  // a 0225 só admite UM plano aberto por dupla — fechar a antiga é a
  // única porta pra versão nova. Então TODA recusa que a RPC daria é
  // provada antes de contestar: se qualquer uma falha, cai no aceite
  // normal e a vigente continua de pé (antes desta revisão a dupla
  // podia ficar sem plano nenhum quando a proposta quebrava)
  if (plano.recessosPendentes.length)
    return responderPlano(planoId, acao, undefined, duplaId, decisoesJanela);
  const numerosNovos = new Set(e.escopo.numeros);
  if (
    (ctx.dupla.encontros ?? []).some(
      (enc) => enc.status === "realizado" && numerosNovos.has(enc.numero)
    )
  )
    return responderPlano(planoId, acao, undefined, duplaId, decisoesJanela);

  // mudou: a recalculada nasce aceita pelo lado que responde e a decisão
  // é autoral da dupla — declara de verdade ANTES de substituir (519: só
  // o que mudou viaja, o upsert cego não rouba declarado_por/em de quem
  // decidiu antes)
  const mudaram = recessosAlterados(ctx.dupla.recessos ?? [], decisoesJanela);
  for (const d of mudaram) {
    const { data: rd, error: re } = await supabase.rpc("declarar_recesso", {
      p_dupla: duplaId,
      p_evento: d.cicloEventoId,
      p_usa: d.usa,
    });
    const r = lerRpc(rd, re);
    if ("error" in r) return r;
  }

  const escopo: EscopoProposta = {
    ...e.escopo,
    decisoes: {
      recessos: decisoesJanela.map((d) => ({
        cicloEventoId: d.cicloEventoId,
        usa: d.usa,
        origem: "dupla" as const,
      })),
      sem_grade: semGradeAnterior,
      ajuste_no_aceite: true,
      ...(fusaoAnterior.length
        ? {
            fusao: {
              aceita: true,
              aviso_pratica: fusaoPedeAvisoPratica(fusaoAnterior),
              pares: fusaoAnterior,
            },
          }
        : {}),
    },
  };

  // fecha a versão antiga e propõe a recalculada na MESMA transação
  // (0236) — se a proposta falhar, o fechamento desfaz e a versão
  // vigente continua de pé. Proposta de lado nasce aceita: é o
  // "aprovar no mesmo gesto" da spec.
  const { data, error } = await supabase.rpc("plano_substituir", {
    p_plano: planoId,
    p_dupla: duplaId,
    p_escopo: escopo,
    p_motivo: "A decisão de recesso mudou no aceite — versão recalculada.",
    p_via: "app",
  });
  const r = lerRpc(data, error);
  if ("error" in r) return r;
  const aviso = await avisoPlanoEmail(ctx, duplaId);
  await emitirProdutoEvento(supabase, {
    superficie: "ficha_dupla",
    acao: "plano_proposto",
    meta: {
      plano_id: planoId,
      dupla_id: duplaId,
      ajuste_no_aceite: true,
      aviso_email: aviso.enviados,
    },
  });
  revalidarPlano(duplaId);
  return { ok: true, novaVersao: true, status: r.status };
}

/** Resposta da dupla ao plano "ficar em dia" (0219/0225): o mentor e o
 *  jovem usam a MESMA RPC. Um aceite da dupla ativa o combinado e o outro
 *  lado é avisado; aceitar de novo carimba a ciência (idempotente).
 *  Quem contesta encerra o plano de vez e um acordo novo nasce por
 *  plano_propor como versão nova. */
export async function responderPlano(
  planoId: string,
  acao: "aceitar" | "contestar",
  motivo?: string,
  duplaId?: string,
  /** Respostas de recesso dadas no aceite (0245): a RPC persiste as que
   *  ainda estavam pendentes — suposições da equipe inclusas — com a
   *  autoria de quem aceitou. Só viaja quando presente: chamadas antigas
   *  mandam exatamente o payload de antes. */
  decisoes?: DecisaoRecesso[]
): Promise<Resultado> {
  if (await demoAtivo()) return { ok: true, demo: true };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("plano_responder", {
    p_plano: planoId,
    p_acao: acao,
    p_motivo: motivo ?? null,
    // `origem` é marca do escopo, não entra no payload da RPC
    ...(decisoes?.length
      ? {
          p_decisoes: decisoes.map((d) => ({
            cicloEventoId: d.cicloEventoId,
            usa: d.usa,
          })),
        }
      : {}),
  });
  const r = lerRpc(data, error);
  if ("error" in r) return r;
  // aviso externo: só com duplaId e sem expor dados do plano — "tem um
  // plano pra você" + deep link, nada mais. Quem contesta encerra o plano:
  // não há o que abrir
  if (duplaId && acao === "aceitar") {
    const ctx = await contextoPlano(duplaId, []).catch(() => null);
    if (ctx && "ok" in ctx) {
      await avisoPlanoEmail(ctx, duplaId);
    }
  }
  await emitirProdutoEvento(supabase, {
    superficie: "ficha_dupla",
    acao: acao === "aceitar" ? "plano_aceito" : "plano_contestado",
    meta: { plano_id: planoId, dupla_id: duplaId ?? null },
  });
  revalidarPlano(duplaId);
  return r;
}

const MOTIVO_PASSO = "Data nova combinada no plano pra ficar em dia";

/** Só repassa link que a RPC aceita: um antigo fora do formato recusaria a
 *  marcação, e o card não tem campo pra corrigir. */
const linkValido = (l: string | null | undefined) =>
  l && /^https?:\/\//.test(l) ? l : null;

const quandoTexto = (iso: string) => {
  const p = partesSP(new Date(iso));
  if (!p) return iso;
  const [, mes, dia] = p.data.split("-");
  return `${p.diaSemana} ${dia}/${mes} às ${p.horaMin}`;
};

/** O que já está na agenda antes de gravar a data de um passo. A tela pode
 *  estar velha (outra aba, o outro lado da dupla marcou), então a recusa
 *  mora aqui. Contam os encontros desta dupla e, pela RPC, os das outras
 *  duplas do jovem. */
async function conferirAgenda(
  supabase: Awaited<ReturnType<typeof createClient>>,
  planoId: string,
  duplaId: string | undefined,
  numeros: readonly number[],
  dataHora: string,
  duracaoMin: number
) {
  if (!duplaId) return { error: "Atualize a página e tente de novo." };
  const ctx = await contextoPlano(duplaId, []);
  if ("error" in ctx) return ctx;
  const plano = (ctx.dupla.planos ?? []).find((p) => p.id === planoId);
  if (!plano) return { error: "Esse plano mudou. Atualize a página." };
  const encontros = ctx.dupla.encontros ?? [];
  const agendados = encontros.filter(
    (e) =>
      (e.status === "agendado" || e.status === "remarcado") &&
      e.data_hora != null &&
      !numeros.includes(e.numero)
  );
  const inicio = new Date(dataHora).getTime();
  // mesma régua da tela: 60 min por encontro, a sessão combinada inteira
  const choque = agendados.find((e) =>
    ocupadoEmChoque(
      inicio,
      [e.data_hora!],
      duracaoMin,
      e.sessao_id ? (e.duracao_min ?? 120) : 60
    )
  );
  if (choque)
    return {
      error: `Nesse horário já está o ${choque.numero}º encontro (${quandoTexto(choque.data_hora!)}). Escolha outra data ou horário.`,
    };
  // a RPC olha 60 min em volta: a sessão longa pergunta também na 2ª hora
  const instantes = duracaoMin > 60 ? [0, 60] : [0];
  for (const min of instantes) {
    if (!Number.isFinite(inicio)) break;
    const { data, error } = await supabase.rpc("conflito_encontro", {
      p_dupla: duplaId,
      p_data_hora: new Date(inicio + min * 60_000).toISOString(),
    });
    // leitura de apoio, como no "agendar": falha dela não trava a marcação
    if (error) console.error("conferirAgenda:", error);
    else if (Array.isArray(data) && data.length)
      return {
        error:
          "Já existe outro encontro marcado nesse horário. Escolha outra data ou horário.",
      };
  }
  return { ok: true as const, plano, encontros };
}

/** Aplica um passo do plano aceito (0219): grava a data combinada e o
 *  ledger atômico na mesma RPC — vale pra ficha do mentor e pra agenda
 *  do jovem, porque o combinado é dos dois. Repetir é idempotente. */
export async function aplicarPassoPlano(
  planoId: string,
  numero: number,
  dataHora: string,
  link?: string,
  motivo?: string,
  duplaId?: string
): Promise<Resultado> {
  if (await demoAtivo()) return { ok: true, demo: true };
  const supabase = await createClient();
  const agenda = await conferirAgenda(
    supabase,
    planoId,
    duplaId,
    [numero],
    dataHora,
    60
  );
  if ("error" in agenda) return agenda;
  const atual = agenda.encontros.find((e) => e.numero === numero);
  const mesmaData =
    atual?.data_hora != null &&
    Date.parse(atual.data_hora) === Date.parse(dataHora);
  // passo já aplicado: a RPC responde ok sem gravar nada, e a tela diria
  // "marcado" com a data que a pessoa escolheu agora
  if ((agenda.plano.passos ?? []).some((p) => p.numero === numero) && !mesmaData)
    return {
      error: atual?.data_hora
        ? `O ${numero}º encontro já está marcado pra ${quandoTexto(atual.data_hora)}. Pra mudar, remarque pelo encontro.`
        : `O ${numero}º encontro já foi marcado pelo plano. Atualize a página.`,
    };
  const { data, error } = await supabase.rpc("plano_aplicar_passo", {
    p_plano: planoId,
    p_numero: numero,
    p_data_hora: dataHora,
    // a RPC grava o link que recebe: sem repassar o atual, ele sumia
    p_link: link?.trim() || linkValido(atual?.link),
    // e exige motivo pra mudar a data de quem já tem encontro
    p_motivo: motivo ?? (atual && !mesmaData ? MOTIVO_PASSO : null),
    p_via: "app",
  });
  const r = lerRpc(data, error);
  if ("error" in r) return r;
  await emitirProdutoEvento(supabase, {
    superficie: "ficha_dupla",
    acao: "plano_passo",
    meta: { plano_id: planoId, dupla_id: duplaId ?? null, numero },
  });
  revalidarPlano(duplaId);
  return r;
}

/** Marca a sessão combinada de uma vez (018): todos os passos do grupo
 *  ganham a mesma data_hora/duracao e o mesmo `sessao_id` na RPC — um
 *  gesto só, porque a decisão foi da sessão, não de cada passo. O
 *  padrão do combinado é 2h; a RPC revalida números, janela e motivo
 *  (a data nova de um grupo já marcado pede o porquê). Idempotente por
 *  grupo no app: reaplicar na mesma data devolve a sessão existente em
 *  vez de remintar o sessao_id (519). */
export async function aplicarSessaoPlano(
  planoId: string,
  numeros: number[],
  dataHora: string,
  duracaoMin?: number,
  link?: string,
  motivo?: string,
  duplaId?: string
): Promise<Resultado> {
  if (await demoAtivo()) return { ok: true, demo: true };
  const supabase = await createClient();
  // 519: idempotência por grupo. A 0227 minta um sessao_id novo em TODA
  // chamada — reaplicar (retry, duplo clique, duas abas) trocava o id e
  // deixava a sessão velha órfã. Se os números já saíram marcados com um
  // sessao_id só, a sessão existe: devolve ela. Remarcar a sessão é pelo
  // encontro (mantém o id), nunca por aqui.
  const agenda = await conferirAgenda(
    supabase,
    planoId,
    duplaId,
    numeros,
    dataHora,
    duracaoMin ?? 120
  );
  if ("error" in agenda) return agenda;
  const membros = agenda.encontros.filter((e) => numeros.includes(e.numero));
  const ja = sessaoJaAplicada(membros, numeros, dataHora);
  if (ja === "mesma")
    // retry puro: a sessão existe e já é a pedida
    return { ok: true, status: "ativo" };
  if (ja === "outra_data")
    return {
      error:
        "Essa sessão já está marcada. Pra mudar a data, remarque pelo encontro.",
    };
  const { data, error } = await supabase.rpc("plano_aplicar_sessao", {
    p_plano: planoId,
    p_numeros: numeros,
    p_data_hora: dataHora,
    p_duracao_min: duracaoMin ?? 120,
    // link e motivo pela mesma razão do passo avulso
    p_link:
      link?.trim() ||
      linkValido(membros.find((e) => linkValido(e.link))?.link),
    p_motivo:
      motivo ??
      (membros.some(
        (e) =>
          e.data_hora == null ||
          Date.parse(e.data_hora) !== Date.parse(dataHora)
      )
        ? MOTIVO_PASSO
        : null),
    p_via: "app",
  });
  const r = lerRpc(data, error);
  if ("error" in r) return r;
  const sessaoId =
    (data as { sessao_id?: string } | null)?.sessao_id ?? null;
  await emitirProdutoEvento(supabase, {
    superficie: "ficha_dupla",
    acao: "plano_passo",
    meta: {
      plano_id: planoId,
      dupla_id: duplaId ?? null,
      numeros,
      sessao: true,
      sessao_id: sessaoId,
      duracao_min: duracaoMin ?? 120,
    },
  });
  revalidarPlano(duplaId);
  return r;
}

/** Ajuste do guia de um encontro (0220): substitui a lista inteira do
 *  número — cada ajuste ancora no guia base (sugestão + justificativa). */
export async function salvarGuiaAjuste(
  duplaId: string,
  numero: number,
  ajustes: { sugestao: string; justificativa: string }[]
): Promise<Resultado> {
  if (await demoAtivo()) return { ok: true, demo: true };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("guia_ajuste_salvar", {
    p_dupla: duplaId,
    p_numero: numero,
    p_ajustes: ajustes,
    p_via: "app",
  });
  const r = lerRpc(data, error);
  if ("error" in r) return r;
  await emitirProdutoEvento(supabase, {
    superficie: "ficha_dupla",
    acao: "plano_guia",
    meta: { dupla_id: duplaId, numero },
  });
  revalidatePath(`/duplas/${duplaId}`);
  return r;
}

/** "Voltar ao guia" (0220): apaga os ajustes do encontro — o oficial
 *  passa a valer sozinho de novo. */
export async function limparGuiaAjuste(
  duplaId: string,
  numero: number
): Promise<Resultado> {
  if (await demoAtivo()) return { ok: true, demo: true };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("guia_ajuste_limpar", {
    p_dupla: duplaId,
    p_numero: numero,
  });
  const r = lerRpc(data, error);
  if ("error" in r) return r;
  await emitirProdutoEvento(supabase, {
    superficie: "ficha_dupla",
    acao: "plano_guia",
    meta: { dupla_id: duplaId, numero, limpar: true },
  });
  revalidatePath(`/duplas/${duplaId}`);
  return r;
}

/** Encaminha ou descarta uma intervenção sugerida (0220): saida
 *  'mensagem' marca como tratada por conversa, 'descartada' arquiva com
 *  o motivo. A saída real é humana — a ação só fecha a sugestão. */
export async function fecharIntervencao(
  intervencaoId: string,
  duplaId: string,
  saida: "mensagem" | "descartada",
  motivo?: string
): Promise<Resultado> {
  if (await demoAtivo()) return { ok: true, demo: true };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("intervencao_fechar", {
    p_intervencao: intervencaoId,
    p_saida: saida,
    p_motivo: motivo ?? null,
  });
  const r = lerRpc(data, error);
  if ("error" in r) return r;
  await emitirProdutoEvento(supabase, {
    superficie: "ficha_dupla",
    acao: "plano_intervencao",
    meta: { dupla_id: duplaId, saida },
  });
  revalidatePath(`/duplas/${duplaId}`);
  return r;
}

/** Intervenção → chamado (0220): abre o chamado com origem 'liza' e já
 *  marca a intervenção como encaminhada — o mesmo movimento do card. */
export async function abrirChamadoIntervencao(
  intervencaoId: string,
  duplaId: string,
  categoria: ChamadoCategoria,
  assunto: string,
  mensagem?: string
): Promise<Resultado> {
  if (await demoAtivo()) return { ok: true, demo: true };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("intervencao_abrir_chamado", {
    p_intervencao: intervencaoId,
    p_categoria: categoria,
    p_assunto: assunto,
    p_mensagem: mensagem ?? null,
    p_descricao_outro: null,
  });
  const r = lerRpc(data, error);
  if ("error" in r) return r;
  await emitirProdutoEvento(supabase, {
    superficie: "ficha_dupla",
    acao: "plano_intervencao",
    meta: { dupla_id: duplaId, saida: "chamado" },
  });
  revalidatePath(`/duplas/${duplaId}`);
  return r;
}

/** A grade no "Combinar o plano" (518, US2.1): cada lado responde a sua
 *  ali mesmo na superfície, sem ejetar pro perfil — mentor grava em
 *  mentor_profiles pelo mesmo self-update do cadastro (a 0004 segue
 *  travando as colunas administrativas), jovem desce pela RPC do papel
 *  (set_disponibilidade_mentorado). Staff não edita grade de ninguém
 *  aqui. Grade vazia vira null, como no cadastro. */
export async function salvarDisponibilidadePlano(
  duplaId: string,
  grade: Disponibilidade | null
): Promise<Resultado> {
  if (await demoAtivo()) return { ok: true, demo: true };
  const supabase = await createClient();
  // round-trip pelo parser do domínio — a RPC/coluna revalida no banco
  const parsed = parseDisponibilidade(JSON.stringify(grade ?? null));
  if (parsed && "error" in parsed) return { error: parsed.error };
  const { data: role } = await supabase.rpc("my_role");
  if (role === "mentorado") {
    const { error } = await supabase.rpc("set_disponibilidade_mentorado", {
      p_grade: parsed,
    });
    if (error) {
      console.error("salvarDisponibilidadePlano:", error);
      return { error: "Não consegui salvar sua grade agora." };
    }
  } else if (role === "mentor_dpp" || role === "mentor_especialista") {
    const { data: pid } = await supabase.rpc("my_profile_id");
    const { error } = await supabase
      .from("mentor_profiles")
      .update({ disponibilidade: parsed })
      .eq("profile_id", pid);
    if (error) {
      console.error("salvarDisponibilidadePlano:", error);
      return { error: "Não consegui salvar sua grade agora." };
    }
  } else {
    return { error: "Só a dupla informa a própria grade." };
  }
  revalidarPlano(duplaId);
  return { ok: true };
}
