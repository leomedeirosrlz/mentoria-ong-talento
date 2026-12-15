import { cache } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { comparaNome } from "./ciclo";
import { anexarOverlayOperacional } from "./queries-campanha";
import { demoRole, demoTermoSimulado } from "./demo/mode";
import {
  demoDevolutivas,
  demoTrilhaEsp,
  demoJovemAssinaturas,
  demoJovemColegas,
  demoJovemContatos,
  demoJovemDiretorio,
  demoJovemDuplas,
  demoJovemEncaminhamentos,
  demoJovemEncontros,
  demoJovemEspecialistas,
  demoJovemPerfil,
  demoJovemPlano,
  demoJovemRecessos,
} from "./demo/queries";
import { demoJovemJornada } from "./demo/forms-data";
import type { JovemJornadaDados } from "./jornada";
import { garantirDocumentosDoRequest } from "./documentos-devidos";
import { pedidoEmAberto } from "./jovem-especialista";
import {
  getPropostasMap,
  getSlotsLivres,
  getSolicitacoesVisiveis,
} from "./queries-especialista";
import type {
  ColegaTurma,
  Devolutiva,
  EncontroStatus,
  JovemAssinatura,
  JovemContato,
  JovemDiretorioEntry,
  JovemDiretorioTipo,
  JovemDupla,
  JovemEncaminhamento,
  JovemEspecialista,
  JovemPerfil,
  JovemPessoa,
  SolicitacaoEspecialista,
  SolicitacaoProposta,
} from "./types";

// Leituras do shell /jovem (REALIZA-108). Contrato do D2: tudo que é dado
// de domínio do próprio jovem vem das views definer `jovem_*` (0067/0070) —
// NUNCA de duplas/mentorados/profiles base (o papel não tem SELECT nelas e
// a projeção da view é a fronteira do que ele pode ver). As únicas tabelas
// lidas direto são as de policy aberta pra ele: encontros (branch
// exists(jovem_duplas) da 0068), materiais/comunicados audiencia='todos' e
// notificacoes (self). O ramo demo delega às demoJovem* — que projetam as
// mesmas colunas das views sobre o dataset em memória.
// 0239 estende o contrato: `jovem_diretorio` (o programa inteiro sem
// contato) e `mentorados_turma`/`jovem_contatos`/`jovem_especialistas`
// seguem as fontes da rede — "Sua rede" é a faceta marcada do diretório.

/** Ficha do próprio jovem (view jovem_perfil) — null quando o vínculo
 *  profiles↔mentorados ainda não foi feito pela coordenação. */
export const getJovemPerfil = cache(async (): Promise<JovemPerfil | null> => {
  const demo = await demoRole();
  if (demo) return demoJovemPerfil(demo);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("jovem_perfil")
    .select("*")
    .maybeSingle();
  if (error) {
    console.error("getJovemPerfil:", error);
    return null;
  }
  return data;
});

/** Duplas do jovem (view jovem_duplas) — normalmente 0-1 ativa; o histórico
 *  (concluida/encerrada) também vem, pra agenda e home saberem distinguir. */
export const getJovemDuplas = cache(
  async (cliente?: SupabaseClient): Promise<JovemDupla[]> => {
  if (!cliente) {
    const demo = await demoRole();
    if (demo) return demoJovemDuplas(demo);
  }
  const supabase = cliente ?? (await createClient());
  const { data, error } = await supabase
    .from("jovem_duplas")
    .select("*")
    .order("iniciada_em", { ascending: false });
  if (error) {
    console.error("getJovemDuplas:", error);
    return [];
  }
  const duplas = (data ?? []).filter((d): d is JovemDupla & { id: string } => d.id != null);
  return anexarOverlayOperacional(duplas, supabase);
});

/** Adultos alcançáveis (view jovem_contatos): mentor + supervisor das
 *  próprias duplas e a coordenação — os mesmos destinos que a policy de
 *  pedido_apoio valida (0069). */
export const getJovemContatos = cache(async (): Promise<JovemContato[]> => {
  const demo = await demoRole();
  if (demo) return demoJovemContatos(demo);
  const supabase = await createClient();
  const { data, error } = await supabase.from("jovem_contatos").select("*");
  if (error) {
    console.error("getJovemContatos:", error);
    return [];
  }
  return data ?? [];
});

/** Colegas de turma do jovem (view `mentorados_turma`, 0076 — definer,
 *  mentorado-only): só quem tem conta na plataforma e divide turma de
 *  dupla com ele; `whatsapp` chega null quando o colega não ligou o
 *  compartilhamento — a UI mostra o estado honesto, não um CTA quebrado. */
export const getJovemColegas = cache(async (): Promise<ColegaTurma[]> => {
  const demo = await demoRole();
  if (demo) return demoJovemColegas(demo);
  const supabase = await createClient();
  const { data, error } = await supabase.from("mentorados_turma").select("*");
  if (error) {
    console.error("getJovemColegas:", error);
    return [];
  }
  // pt-BR no app — a collation do banco ordena acentos depois de Z
  return (data ?? []).sort((a, b) =>
    comparaNome(a.nome_social || a.nome || "", b.nome_social || b.nome || "")
  );
});

/** O diretório do programa pro jovem (view `jovem_diretorio`, 0239 —
 *  definer, escopada a my_role()='mentorado'): adultos ativos com papel,
 *  todos os jovens com conta (exceto o próprio) e o catálogo de
 *  especialistas, dedup por id com a linha de catálogo vencendo. Sem
 *  contato direto — whatsapp/e-mail continuam saindo da jovem_contatos.
 *  A página repara o minha_rede pela rede resolvida (lib/jovem-diretorio). */
export const getJovemDiretorio = cache(
  async (): Promise<JovemDiretorioEntry[]> => {
    const demo = await demoRole();
    if (demo) return demoJovemDiretorio(demo);
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("jovem_diretorio")
      .select("*");
    if (error) {
      console.error("getJovemDiretorio:", error);
      return [];
    }
    type Row = Omit<JovemDiretorioEntry, "id" | "nome" | "tipo" | "minha_rede" | "minha_turma"> & {
      id: string | null;
      nome: string | null;
      tipo: string | null;
      minha_rede: boolean | null;
      minha_turma: boolean | null;
    };
    // pt-BR no app — a collation do banco ordena acentos depois de Z
    return ((data ?? []) as Row[])
      .filter(
        (e): e is Row & { id: string; nome: string } =>
          e.id != null && e.nome != null
      )
      .map((e) => ({
        ...e,
        tipo: (e.tipo ?? "adulto") as JovemDiretorioTipo,
        minha_rede: e.minha_rede ?? false,
        minha_turma: e.minha_turma ?? false,
      }))
      .sort((a, b) =>
        comparaNome(a.nome_social || a.nome, b.nome_social || b.nome)
      );
  }
);

/** A pessoa por trás de um card de /jovem/pessoas — primeiro a existência
 *  no diretório (o recorte seguro da 0239; fora dele cai no mesmo null de
 *  quem não existe e a página 404 não vaza nem a existência do profile),
 *  depois o detalhe pela fonte mais rica: contato de dupla/coord → colega
 *  de turma → catálogo de especialista → projeção pública do diretório. */
export const getJovemPessoa = cache(
  async (id: string): Promise<JovemPessoa | null> => {
    const [diretorio, contatos, colegas, especialistas] = await Promise.all([
      getJovemDiretorio(),
      getJovemContatos(),
      getJovemColegas(),
      getJovemEspecialistas(),
    ]);
    const entrada = diretorio.find((e) => e.id === id);
    if (!entrada) return null;
    const contato = contatos.find((c) => c.id === id);
    if (contato) return { tipo: "contato", contato };
    const colega = colegas.find((c) => c.id === id);
    if (colega) return { tipo: "colega", colega };
    const especialista = especialistas.find((e) => e.id === id);
    if (especialista) return { tipo: "especialista", especialista };
    return { tipo: "diretorio", entrada };
  }
);

/** Combinados do jovem (view jovem_encaminhamentos) — o que ele se
 *  comprometeu a fazer entre um encontro e outro. Escrita só via RPC
 *  marcar_combinado; aqui é leitura ordenada (pendente com prazo primeiro). */
export const getJovemEncaminhamentos = cache(
  async (cliente?: SupabaseClient): Promise<JovemEncaminhamento[]> => {
    if (!cliente) {
      const demo = await demoRole();
      if (demo) return demoJovemEncaminhamentos(demo);
    }
    const supabase = cliente ?? (await createClient());
    const { data, error } = await supabase
      .from("jovem_encaminhamentos")
      .select("*")
      .order("status", { ascending: true })
      .order("prazo", { ascending: true, nullsFirst: false })
      .order("created_at", { ascending: false });
    if (error) {
      console.error("getJovemEncaminhamentos:", error);
      return [];
    }
    return data ?? [];
  }
);

/** Documentos do jovem pra assinar/encaminhar (view jovem_assinaturas) —
 *  token exposto só pra montar o link /assinar/[token]; nunca renderizado. */
export const getJovemAssinaturas = cache(
  async (): Promise<JovemAssinatura[]> => {
    const demo = await demoRole();
    if (demo)
      return demoJovemAssinaturas(demo, await demoTermoSimulado());
    // a página e o layout renderizam em paralelo — sem esta dependência a
    // primeira query podia ficar memoizada antes da autoemissão e esconder
    // o termo do wizard no 1º login
    await garantirDocumentosDoRequest();
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("jovem_assinaturas")
      .select("*")
      .order("created_at", { ascending: false });
    if (error) {
      console.error("getJovemAssinaturas:", error);
      return [];
    }
    return data ?? [];
  }
);

/** Encontro do jovem — projeção explícita (D2: nada de `*`, os registros e
 *  notas do mentor ficam fora). `link` e `motivo_reagendamento` são as
 *  colunas "operacionais" que o jovem precisa pra entrar na chamada e saber
 *  por que a data mudou. */
export type JovemEncontro = {
  id: string;
  dupla_id: string;
  numero: number;
  data_hora: string | null;
  realizado_em: string | null;
  duracao_min: number | null;
  status: EncontroStatus;
  link: string | null;
  motivo_reagendamento: string | null;
  /** Autor da row (0207) — o realizado criado pelo próprio jovem é o
   *  retroativo editável enquanto o mentor não registra. Opcional: o
   *  dataset demo não carrega a coluna (vem undefined → sem affordance). */
  created_by?: string | null;
  /** Sessão combinada (0226): uuid compartilhado por todos os encontros
   *  que rolaram numa sessão física só — a avaliação é por grupo, não
   *  por row. null = encontro de sessão própria. */
  sessao_id?: string | null;
};

const JOVEM_ENCONTRO_COLS =
  "id, dupla_id, numero, data_hora, realizado_em, duracao_min, status, link, motivo_reagendamento, created_by, sessao_id";

/** Todos os encontros das duplas do jovem — a RLS (0068) já escopa às duplas
 *  dele via exists(jovem_duplas). Ordenação cronológica pra home e agenda. */
export const getJovemEncontros = cache(
  async (cliente?: SupabaseClient): Promise<JovemEncontro[]> => {
  if (!cliente) {
    const demo = await demoRole();
    if (demo) return demoJovemEncontros(demo);
  }
  const supabase = cliente ?? (await createClient());
  const { data, error } = await supabase
    .from("encontros")
    .select(JOVEM_ENCONTRO_COLS)
    .order("data_hora", { ascending: true, nullsFirst: false });
  if (error) {
    console.error("getJovemEncontros:", error);
    return [];
  }
  return (data ?? []) as JovemEncontro[];
});

/** Catálogo de especialistas pro pedido do jovem (view `jovem_especialistas`,
 *  0075 — definer, escopada a my_role()='mentorado'): nome/social/avatar/
 *  áreas de quem ele pode procurar. Contato direto não entra — o canal abre
 *  quando a dupla nasce, pelo jovem_contatos de sempre. A view ainda não
 *  está no database.types gerado — a projeção recebe cast local. */
export const getJovemEspecialistas = cache(
  async (): Promise<JovemEspecialista[]> => {
    const demo = await demoRole();
    if (demo) return demoJovemEspecialistas(demo);
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("jovem_especialistas")
      .select(
        "id, nome, nome_social, avatar_path, areas, bio, cargo, empresa, cidade, uf, voluntariado, experiencia_previa, formacao_externa, grade_resumo, vagas"
      )
      .order("nome");
    if (error) {
      console.error("getJovemEspecialistas:", error);
      return [];
    }
    type Row = Omit<JovemEspecialista, "id" | "nome" | "vagas"> & {
      id: string | null;
      nome: string | null;
      vagas: number | null;
    };
    // a collation do banco ordena acentos depois de Z — pt-BR no app
    return ((data ?? []) as Row[])
      .filter(
        (e): e is Row & { id: string; nome: string } =>
          e.id != null && e.nome != null
      )
      .map((e) => ({ ...e, vagas: e.vagas ?? 0 }))
      .sort((a, b) => comparaNome(a.nome, b.nome));
  }
);

/** Contexto do pedido de especialista do jovem (REALIZA-112): os pedidos
 *  DELE (a RLS de solicitacoes_mural já escopa), o catálogo, as threads
 *  das negociações abertas e a agenda livre de cada especialista na mesa.
 *  Os embeds de profiles não passam pela RLS do papel mentorado — o
 *  direcionado (`desejado`) e o autor especialista da thread voltam null
 *  e são costurados aqui pelo catálogo. */
export const getJovemPedidosEspecialista = cache(
  async (): Promise<{
    catalogo: JovemEspecialista[];
    solicitacoes: SolicitacaoEspecialista[];
    propostas: Record<string, SolicitacaoProposta[]>;
    slotsPorEsp: Record<string, string[]>;
  }> => {
    const [catalogo, solicitacoes, contatos] = await Promise.all([
      getJovemEspecialistas(),
      getSolicitacoesVisiveis(),
      getJovemContatos(),
    ]);
    const nomePorId = new Map(
      catalogo.map((e) => [e.id, e.nome_social || e.nome] as const)
    );
    // o autor de uma sugestão/pedido staff é adulto alcançável do jovem —
    // a jovem_contatos já o expõe com nome (mentor das próprias duplas,
    // supervisor, coordenação), então o mentorado vê "Otávio sugeriu" em
    // vez do fallback "Seu mentor" — sem abrir leitura em profiles
    const nomeContato = new Map(
      contatos
        .filter((c) => c.id != null && (c.nome_social || c.nome) != null)
        .map((c) => [c.id!, (c.nome_social || c.nome)!] as const)
    );

    // o nome do direcionado entra como embed `desejado` — o que o rail e as
    // frases de estado já consomem pro staff
    const sols = solicitacoes.map((s) => ({
      ...s,
      desejado:
        s.desejado ??
        (s.especialista_desejado_id &&
        nomePorId.has(s.especialista_desejado_id)
          ? { nome: nomePorId.get(s.especialista_desejado_id)! }
          : null),
      solicitante:
        s.solicitante ??
        (s.created_by && nomeContato.has(s.created_by)
          ? { nome: nomeContato.get(s.created_by)! }
          : null),
    }));

    const emAberto = sols.filter(pedidoEmAberto);
    const propostas: Record<string, SolicitacaoProposta[]> = {};
    if (emAberto.length) {
      const mapa = await getPropostasMap(emAberto.map((s) => s.id));
      // o autor de proposta que não é o jovem também sai da RLS — costura o
      // nome do catálogo; fora dele (staff), "a equipe"
      for (const [sid, lista] of Object.entries(mapa)) {
        propostas[sid] = lista.map((p) => ({
          ...p,
          autor:
            p.autor ??
            (nomePorId.has(p.autor_id)
              ? { nome: nomePorId.get(p.autor_id)! }
              : { nome: "a equipe" }),
        }));
      }
    }

    // a contra-proposta do jovem sai da grade real do especialista — dos
    // dois lados da mesa (a RPC revalida); um mapa por id, sem N+1
    const espIds = [
      ...new Set(
        emAberto
          .map((s) => s.especialista_id ?? s.especialista_desejado_id)
          .filter((id): id is string => id != null)
      ),
    ];
    const slotsPorEsp = Object.fromEntries(
      await Promise.all(
        espIds.map(
          async (id) => [id, await getSlotsLivres(id)] as const
        )
      )
    );

    return { catalogo, solicitacoes: sols, propostas, slotsPorEsp };
  }
);

/** Devolutivas das trilhas do jovem (0086 — feed datado por dupla esp). A
 *  RLS da tabela base escopa às duplas dele; aqui o caller passa os ids
 *  das trilhas que já carregou, e o nome do autor vem do mentor da dupla
 *  (mentorado não tem SELECT em profiles — se quem escreveu foi a
 *  coordenação, cai no fallback "Equipe"). */
export const getDevolutivas = cache(
  async (duplaIds: string[]): Promise<Devolutiva[]> => {
    if (duplaIds.length === 0) return [];
    const demo = await demoRole();
    if (demo) return demoDevolutivas(demo, duplaIds);
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("devolutivas")
      .select("id, dupla_id, autor_id, texto, created_at")
      .in("dupla_id", duplaIds)
      .order("created_at", { ascending: true });
    if (error) {
      console.error("getDevolutivas:", error);
      return [];
    }
    return (data ?? []) as Devolutiva[];
  }
);

/** Os 5 passos do guia da trilha de especialista, projetados pro jovem pela
 *  view definer 0088 (a tabela base não abre pro papel mentorado — 0065). */
export const getJovemTrilhaEsp = cache(
  async (
    cliente?: SupabaseClient
  ): Promise<{ numero: number; titulo: string; foco: string | null }[]> => {
    if (!cliente) {
      const demo = await demoRole();
      if (demo) {
        if (demo !== "mentorado") return [];
        return demoTrilhaEsp();
      }
    }
    const supabase = cliente ?? (await createClient());
    const { data, error } = await supabase
      .from("jovem_trilha_esp")
      .select("numero, titulo, foco")
      .order("numero");
    if (error) {
      console.error("getJovemTrilhaEsp:", error);
      return [];
    }
    return (data ?? []).filter(
      (e): e is { numero: number; titulo: string; foco: string | null } =>
        e.numero != null && e.titulo != null
    );
  }
);

/** O contrato da "Minha jornada" (WP7 — RPC `jovem_jornada`, 0096): a dupla
 *  DPP mais recente do caller + cronograma da turma + os 4 instrumentos com
 *  entregas + o 360º dela. Self-scoped por my_mentorado_id() — o jovem só
 *  lê a própria jornada. Null (sem dupla DPP, erro de RPC) → a página cai
 *  na biblioteca plana, que é o fallback do plano. */
export const getJovemJornada = cache(
  async (cliente?: SupabaseClient): Promise<JovemJornadaDados | null> => {
    if (!cliente) {
      const demo = await demoRole();
      if (demo) return demoJovemJornada(demo);
    }
    const supabase = cliente ?? (await createClient());
    const { data, error } = await supabase.rpc("jovem_jornada");
    if (error) {
      console.error("getJovemJornada:", error);
      return null;
    }
    return (data ?? null) as JovemJornadaDados | null;
  }
);

/** Recessos vigentes/futuros do cronograma da dupla do jovem + a decisão
 *  declarada (462 — RPC `jovem_recessos`, 0218/0225): o papel mentorado
 *  não lê ciclo_eventos, então a janela chega por definer, no mesmo gate
 *  da jovem_jornada. A 0225 abriu o tri-estado: `usa` null = pendente
 *  (a dupla ainda não respondeu — left join sem row), true = os
 *  encontros pausam no período, false = a dupla segue se encontrando. */
export type JovemRecesso = {
  ciclo_evento_id: string;
  data: string;
  data_fim: string | null;
  usa: boolean | null;
  declarado_em: string | null;
};

export const getJovemRecessos = cache(
  async (): Promise<JovemRecesso[]> => {
    const demo = await demoRole();
    if (demo) return demoJovemRecessos(demo);
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("jovem_recessos");
    if (error) {
      console.error("getJovemRecessos:", error);
      return [];
    }
    return (data ?? []) as JovemRecesso[];
  }
);

/** O combinado do plano "ficar em dia" da dupla do jovem (459 — RPC
 *  `jovem_plano`, 0219): o mentorado não lê dupla_planos, então o
 *  recorte chega por definer no mesmo gate da jovem_jornada — sem
 *  semáforo nem motivos internos, só status/ritmo/datas. null sem
 *  plano. */
export type JovemPlano = {
  id: string;
  status: string;
  versao: number;
  ritmo: string | null;
  janela: { inicio: string; fim: string } | null;
  passos: {
    numero: number;
    data: string;
    acao: string;
    /** Nome do encontro no guia (526) — ausente nos planos antigos. */
    titulo?: string;
    /** Marca de sessão combinada (018) — vem verbatim do escopo. */
    sessao?: string;
    duracao_min?: number;
  }[];
  aprovado_lado: "mentor" | "mentorado" | null;
  /** Os dois aceites (0224) — ausentes num banco sem a migration. */
  aceito_mentor?: boolean;
  aceito_mentorado?: boolean;
  /** created_at da row (o banco não guarda "proposto_em" separado). */
  proposto_em?: string;
  /** Carimbo de ativação (0232) — a âncora real da janela de
   *  contestação: `aprovado_em ?? created_at`, a régua da RPC. */
  aprovado_em?: string | null;
  /** profile id de quem propôs — a copy "Fulano combinou" resolve ele
   *  pelos contatos; ausente num banco sem a 0225 reemitida. */
  proposto_por?: string | null;
  /** "app" | "liza" — quem pediu a proposta da equipe (0225). */
  proposto_via?: string | null;
  expira_em: string;
  concluido_em?: string | null;
  passos_aplicados: {
    numero: number;
    data_nova: string;
    aplicado_em: string;
  }[];
};

export const getJovemPlano = cache(
  async (): Promise<JovemPlano | null> => {
    const demo = await demoRole();
    if (demo) return demoJovemPlano(demo);
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("jovem_plano");
    if (error) {
      console.error("getJovemPlano:", error);
      return null;
    }
    return (data ?? null) as JovemPlano | null;
  }
);
