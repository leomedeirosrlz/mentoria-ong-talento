import { cache } from "react";
import { unstable_cache } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { comparaNome, registroTardio } from "./ciclo";
import { anexarOverlayOperacional } from "./queries-campanha";

import { relerPlanoPropostoDeMembro } from "./notificar";
import { relerTitulosNotificacao } from "./notificacao-releitura";
import type { DuplaDesfecho } from "./dupla-desfecho";
import {
  audienciasDe,
  turmaDoMaterial,
  veMaterial,
  veMaterialDaTurma,
} from "./materiais";
import { turmaDaDupla, turmaNumero } from "./turma";
import { demoBaselineAvisos, demoLidas, demoLidosMateriais, demoOnboarded, demoRole } from "./demo/mode";
import {
  demoAlertasRegistros,
  demoCicloEventos,
  demoCronogramas,
  demoComunicados,
  demoContagemPessoas,
  demoContatosMap,
  demoCurriculoMap,
  demoDocumentosPessoa,
  demoDupla,
  demoDuplas,
  demoDuplasOpcoes,
  demoDuplasResumo,
  demoEncontrosPorDuplas,
  demoEspecialistaEventos,
  demoMateriais,
  demoBaseMateriaisLidos,
  demoMe,
  demoMentorados,
  demoMentorProfiles,
  demoMeuMentorProfile,
  demoMeusDadosPessoais,
  demoMinhasDuplas,
  demoNotificacoes,
  demoPessoalMap,
  demoPessoaPerfil,
  demoPapeisEscopo,
  demoMapaAcesso,
  demoPessoas,
  demoRegistros,
  demoRelatorioLinks,
  demoRoteirosResumo,
  demoTurmaInscricoesAguardando,
  demoTurmaInscricoesPessoas,
} from "./demo/queries";
import { getDemoData } from "./demo/data";
import { demoEncerramentos } from "./demo/encerramento-data";
import { demoPainelInstrumentosJornada } from "./demo/forms-data";
import type { PainelJornadaLinha } from "./jornada";
import type { InscricaoTurma, PapelEscopo } from "./pessoas-status";
import type { InscricaoFilaTurma, RelatorioLinkItem } from "./relatorio";
import {
  agregarTentativas,
  type MetricasRegistro,
} from "./metricas-registro";
import {
  panoramaRegistros,
  type PeriodoRegistros,
  type RegistrosPanorama,
} from "./registros";
import { temPapel } from "./types";
import { gravatarMapa, gravatarUrlDo } from "./gravatar";
import type { AppRole, AvaliacaoEncontro, AvaliacaoJovem, CicloEvento, Comunicado, CorRaca, Cronograma, DadosCivis, DocumentoPessoa, DocumentoTemplate, Dupla, DuplaPlanoRoteiro, DuplaResumo, DuplaStatus, Encontro, EncontroStatus, EspecialistaEvento, Genero, Material, Mentorado, MentorProfile, Notificacao, NotificacoesEstado, PessoaNota, PrefGeneroPar, Profile, Registro, ResponsavelCivis, Trilha } from "./types";

/** mentor_profiles — re-export do tipo canônico (types.ts): os callers da
 *  página de pessoas/board importam daqui historicamente. */
export type { MentorProfile } from "./types";

/** Colunas de profiles legíveis por qualquer autenticado — grant de coluna
 *  da 0026 (Postgres não tem RLS por coluna), ampliado pela 0030 com os
 *  campos de apresentação (bio/linkedin/areas/voluntariado), pela 0031 com
 *  a marca de onboarding (onboarded_em — o gate do wizard lê via getMe) e
 *  pela 0034 com a ficha interna de matching (nome_social/cidade/uf/
 *  interesses/cargo/empresa/origem/consent_lgpd_em).
 *  email/whatsapp/documento_path ficam de fora, assim como os sensíveis da
 *  0034 (data_nascimento/genero/pref_genero_par/motivacao): pedir qualquer
 *  um deles em profiles dá permission denied. */
// `voluntario` (0142) só virou legível na 0192 — o grant por coluna é o
// mesmo das vizinhas e o flag alimenta o status "termo pendente" do
// /pessoas (e acorda os checks `=== false` que liam undefined)
const PROFILE_COLS_PUBLICAS =
  "id, user_id, nome, role, ativo, avatar_path, created_at, bio, linkedin, areas, voluntariado, voluntario, onboarded_em, nome_social, cidade, uf, interesses, cargo, empresa, origem, consent_lgpd_em, cadastro_confirmado_em";

/** Versão com papéis efetivos embutidos (WP6b) — usada onde a lista decide
 *  por papel, não por role primário (fila, pools de dialog). A policy de
 *  profile_papeis devolve [] pra quem não pode ler a linha alheia — o
 *  consumidor cai no fallback do role, que é o comportamento antigo. */
const PROFILE_COLS_COM_PAPEIS = `${PROFILE_COLS_PUBLICAS}, profile_papeis(papel)`;

/** Normaliza o embed `profile_papeis` pro `papeis` do tipo Profile. A
 *  interseção evita o weak-type check: um objeto sem a chave do embed (ex.
 *  já normalizado) continua sendo um argumento válido — sai com []. */
const comPapeis = <T extends object>(
  p: T & { profile_papeis?: { papel: AppRole }[] | null }
): Omit<T, "profile_papeis"> & { papeis: AppRole[] } => {
  const { profile_papeis, ...rest } = p;
  return { ...rest, papeis: (profile_papeis ?? []).map((r) => r.papel) };
};

/** Colunas de mentorados legíveis por qualquer autenticado — a 0034 tirou o
 *  SELECT table-level e voltou grant por coluna (as sensíveis ficam de fora).
 *  `select("*")` expandiria pras colunas revogadas e derrubaria a query
 *  inteira com permission denied — a lista é sempre explícita. */
// profile_id (0066) ganhou grant só na 0112 — antes o select inteiro caía
// em permission denied; com o grant ele fecha a história do vínculo
// jovem↔conta na UI (promoção ex-mentorado → mentor)
// `notas` (resíduo de anamnese, REALIZA-384) ficou de fora: nada mais a lê
// e a coluna segue no banco só até o audit de dados permitir o drop
const MENTORADO_COLS_PUBLICAS =
  "id, nome, email, whatsapp, ong_origem, avatar_path, documento_path, created_at, nome_social, cidade, uf, interesses, objetivos, escolaridade, origem, disponibilidade, situacao, saiu_em, motivo_saida, profile_id, conta:profiles!mentorados_profile_id_fkey(onboarded_em)";

/** Subconjunto do mentorado que vai no embed da dupla (0076): o que o par
 *  e a ficha consomem — notas e documento_path do jovem não saem no select
 *  embutido, que qualquer leitor da dupla recebe. `disponibilidade` é
 *  coluna pública (não sensível) e alimenta o overlay da agenda do mentor
 *  (REALIZA-24). getMentorados e as queries de ficha/diretório seguem com
 *  MENTORADO_COLS_PUBLICAS. */
const MENTORADO_COLS_PAR =
  "id, nome, nome_social, avatar_path, whatsapp, email, ong_origem, cidade, uf, interesses, disponibilidade, situacao";

/** Os 4 sensíveis da 0034 + dados civis da 0046, idênticos em profiles e
 *  mentorados — fora do grant de coluna; só a coordenação os lê, pelas
 *  views *_pessoal. `responsavel` só existe em mentorados (null em
 *  profiles). Exportado como tipo: a camada demo espelha o mesmo shape. */
export type DadosPessoais = {
  data_nascimento: string | null;
  genero: Genero | null;
  cor_raca: CorRaca | null;
  pref_genero_par: PrefGeneroPar | null;
  motivacao: string | null;
  dados_civis: DadosCivis | null;
  responsavel: ResponsavelCivis | null;
  form_bruto: Record<string, unknown> | null;
};

/** id → dados sensíveis, como devolvido pelas views profiles_pessoal /
 *  mentorados_pessoal (0034): o WHERE da view devolve zero linhas pra
 *  qualquer papel ≠ coordenação — o gate por papel está no banco; aqui a
 *  query nem é disparada pra não-coord (getMe já está em cache). Falha de
 *  leitura degrada pra mapa vazio com log — a tela segue sem os campos.
 *  Exportado pro /perfil da coordenação, que pré-preenche os sensíveis do
 *  próprio cadastro (getMe nunca os traz — nem pra coord). */
export const getPessoalMap = cache(
  async (
    tabela: "profiles_pessoal" | "mentorados_pessoal"
  ): Promise<Map<string, DadosPessoais>> => {
    // modo demo: replica o WHERE da view — só a coordenação recebe linhas
    const demo = await demoRole();
    if (demo) return demoPessoalMap(demo, tabela);
    const me = await getMe();
    if (me?.role !== "coordenacao") return new Map();
    const supabase = await createClient();
    // responsavel só existe em mentorados — a select é por tabela pra não
    // pedir coluna que a view profiles_pessoal não expõe
    const cols =
      "id, data_nascimento, genero, cor_raca, pref_genero_par, motivacao, dados_civis, form_bruto" +
      (tabela === "mentorados_pessoal" ? ", responsavel" : "");
    const { data, error } = await supabase.from(tabela).select(cols);
    if (error) {
      console.error(`getPessoalMap(${tabela}):`, error);
      return new Map();
    }
    return new Map(
      ((data ?? []) as unknown as ({ id: string } & DadosPessoais)[]).map(
        (r) => [r.id, { ...r, responsavel: r.responsavel ?? null }]
      )
    );
  }
);

/** Merge dos sensíveis numa linha de profiles/mentorados, por id — fora da
 *  coordenação o mapa vem vazio e os campos ficam null (falsy), como a
 *  ausência de coluna no grant faria. */
function comPessoal<P extends { id: string }>(
  p: P,
  pessoal: Map<string, DadosPessoais>
): P & DadosPessoais {
  const d = pessoal.get(p.id);
  return {
    ...p,
    data_nascimento: d?.data_nascimento ?? null,
    genero: d?.genero ?? null,
    cor_raca: d?.cor_raca ?? null,
    pref_genero_par: d?.pref_genero_par ?? null,
    motivacao: d?.motivacao ?? null,
    dados_civis: d?.dados_civis ?? null,
    responsavel: d?.responsavel ?? null,
    form_bruto: d?.form_bruto ?? null,
  };
}

/** O par confidencial do currículo (0081) — arquivo no bucket `documentos`
 *  e/ou link externo vindo do form de matching. Exportado como tipo: a
 *  camada demo espelha o mesmo shape. */
export type CurriculoMentorado = {
  curriculo_path: string | null;
  curriculo_url: string | null;
};

/** id → currículo, como devolvido pela view mentorados_curriculo (0081): o
 *  WHERE da view entrega tudo pra coordenação e só os mentorados das duplas
 *  supervisionadas pro auxiliar executivo — o mesmo recorte em que a RLS
 *  deixa cada papel abrir a ficha. Mentor/jovem recebem mapa vazio (a query
 *  nem dispara: getMe já está em cache). Falha degrada pra mapa vazio com
 *  log — a ficha segue sem o bloco. */
export const getCurriculoMap = cache(
  async (): Promise<Map<string, CurriculoMentorado>> => {
    // modo demo: replica o WHERE da view sobre o dataset
    const demo = await demoRole();
    if (demo) return demoCurriculoMap(demo);
    const me = await getMe();
    if (me?.role !== "coordenacao" && me?.role !== "supervisor") {
      return new Map();
    }
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("mentorados_curriculo")
      .select("id, curriculo_path, curriculo_url");
    if (error) {
      console.error("getCurriculoMap:", error);
      return new Map();
    }
    return new Map(
      (data ?? []).map((r: { id: string } & CurriculoMentorado) => [r.id, r])
    );
  }
);

/** Merge do currículo numa linha de mentorados, por id — fora do staff o
 *  mapa vem vazio e os campos ficam null (falsy), como a ausência de coluna
 *  no grant faria. */
function comCurriculo<M extends { id: string }>(
  m: M,
  curriculo: Map<string, CurriculoMentorado>
): M & CurriculoMentorado {
  const c = curriculo.get(m.id);
  return {
    ...m,
    curriculo_path: c?.curriculo_path ?? null,
    curriculo_url: c?.curriculo_url ?? null,
  };
}

/** Contato de uma pessoa, como devolvido pela view profiles_contato. */
type Contato = {
  email: string | null;
  whatsapp: string | null;
  documento_path: string | null;
};

/** id → contato visível pro papel (view profiles_contato, 0026): coordenação
 *  vê todos (com documento_path), supervisor vê os mentores das duplas
 *  ativas/pausadas que supervisiona (nudge por WhatsApp), qualquer um vê a
 *  própria linha. Quem não está no mapa fica sem contato — nome e avatar
 *  seguem visíveis pelas colunas públicas. */
export const getContatos = cache(
  async (cliente?: SupabaseClient): Promise<Map<string, Contato>> => {
  // modo demo: o escopo da view profiles_contato é replicado sobre o dataset
  if (!cliente) {
    const demo = await demoRole();
    if (demo) return demoContatosMap(demo);
  }
  const supabase = cliente ?? (await createClient());
  const { data, error } = await supabase
    .from("profiles_contato")
    .select("id, email, whatsapp, documento_path");
  if (error) {
    // contato enriquece a tela — sem a view a página segue com os campos
    // vazios (gravatar cai nas iniciais), mas o erro não pode sumir
    console.error("getContatos:", error);
    return new Map();
  }
  return new Map(
    (data ?? []).map((c: { id: string } & Contato) => [c.id, c])
  );
});

/** Merge do contato da view numa linha de profiles, por id. Os campos
 *  sensíveis ficam ""/null quando o papel não os alcança: email "" e whatsapp
 *  null são falsy — o Avatar cai nas iniciais e o nudge fica desabilitado. */
function comContato<P extends { id: string }>(
  p: P,
  contatos: Map<string, Contato>
): P & { email: string; whatsapp: string | null; documento_path: string | null } {
  const c = contatos.get(p.id);
  return {
    ...p,
    email: c?.email ?? "",
    whatsapp: c?.whatsapp ?? null,
    documento_path: c?.documento_path ?? null,
  };
}

/** Documentos do intake da pessoa (documentos_pessoa, 0054) — RLS coord-only;
 *  pra qualquer outro papel a query nem dispara. Falha degrada pra [] com
 *  log — a ficha segue sem a lista. */
export const getDocumentosPessoa = cache(
  async (
    tipo: "profile" | "mentorado",
    id: string
  ): Promise<DocumentoPessoa[]> => {
    // modo demo: documentos do intake existem no dataset — coord-only, como a RLS
    const demo = await demoRole();
    if (demo) return demoDocumentosPessoa(demo, tipo, id);
    const me = await getMe();
    if (me?.role !== "coordenacao") return [];
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("documentos_pessoa")
      .select("id, profile_id, mentorado_id, tipo, path, nome, created_by, created_at")
      .eq(tipo === "mentorado" ? "mentorado_id" : "profile_id", id)
      .order("created_at", { ascending: true });
    if (error) {
      console.error("getDocumentosPessoa:", error);
      return [];
    }
    return (data ?? []) as DocumentoPessoa[];
  }
);

// getClaims valida o JWT localmente (sem round-trip); RLS segue valendo no banco.
// Sem cache() de propósito: o cache do React é por request e, num processo
// batch com vários leitores, devolveria a primeira pessoa para as demais.
export async function getMeComCliente(
  cliente: SupabaseClient
): Promise<Profile | null> {
  return buscarMe(cliente);
}

async function buscarMe(supabase: SupabaseClient): Promise<Profile | null> {
  const { data } = await supabase.auth.getClaims();
  const sub = data?.claims?.sub;
  if (!sub) return null;
  // maybeSingle: profile ainda não criado (ou removido) -> null -> layout manda pro login
  const [{ data: profile, error }, contatos, { data: papeis }] =
    await Promise.all([
      supabase
        .from("profiles")
        .select(PROFILE_COLS_PUBLICAS)
        .eq("user_id", sub)
        .maybeSingle(),
      // o self-scope da view garante a própria linha — email/whatsapp voltam
      // pro Gravatar do shell e pro form de /perfil
      getContatos(supabase),
      // papéis efetivos (0085) — o híbrido carrega a linha extra de
      // profile_papeis; as telas decidem por temPapel, não por role.
      supabase.rpc("my_papeis"),
    ]);
  if (error) throw error;
  return profile
    ? { ...comContato(profile, contatos), papeis: papeis ?? [] }
    : null;
}

export const getMe = cache(async (): Promise<Profile | null> => {
  // modo demo: persona do papel + "já vi o wizard" do cookie daquele papel
  const demo = await demoRole();
  if (demo) return demoMe(demo, await demoOnboarded(demo));
  return buscarMe(await createClient());
});

// Leituras de referência do programa com cache compartilhado entre
// requests/usuários (unstable_cache — o createClient de sessão é proibido
// lá dentro por ler cookies; quem escreve invalida via updateTag e o
// revalidate é só rede de segurança). Sem service key caem no caminho de
// sessão — mesmo SQL.
// INVARIANTE: as policies SELECT de ciclo_eventos, cronogramas e
// especialista_eventos (0065) restringem a papéis adultos — mentorado
// recebia [] sob sessão e pelo service-role passa a ver o catálogo. Não
// chamar estes getters em contexto de jovem (auditoria 2026-11: nenhum
// caller em (jovem)/, /f/, /t/ e afins). documento_templates é
// using(true) real; materiais é re-filtrado por veMaterial no getter.
async function buscaCicloEventos(db: SupabaseClient) {
  const { data, error } = await db
    .from("ciclo_eventos")
    .select("*")
    // a ordem canônica é `ordem` (0062) — data nullable jogaria etapas
    // concluídas pro fim da lista; quem precisa de data refiltra por tipo
    .order("ordem", { ascending: true });
  if (error) throw error;
  return (data ?? []) as CicloEvento[];
}

const cicloEventosDb = unstable_cache(
  () => buscaCicloEventos(createServiceClient()),
  ["ciclo-eventos"],
  { tags: ["ciclo-eventos"], revalidate: 3600 }
);

export const getCicloEventos = cache(
  async (cliente?: SupabaseClient): Promise<CicloEvento[]> => {
    if (!cliente) {
      const demo = await demoRole();
      if (demo) return demoCicloEventos();
    }
    if (process.env.SUPABASE_SERVICE_ROLE_KEY) return cicloEventosDb();
    return buscaCicloEventos(cliente ?? (await createClient()));
  }
);

/** Metas dos roteiros do plano num batch por plano (020): as homes trocam
 *  o link do roteiro do corpus pelo vigente da dupla na disclosure da
 *  SuaSemana — só leitura, nunca lazy (o nascimento mora na ficha/agenda
 *  e na rota da semana). `conteudo` não vem — a home só precisa de status. */
export const getRoteirosPlanos = cache(
  async (planoIds: string[]): Promise<DuplaPlanoRoteiro[]> => {
    const demo = await demoRole();
    if (demo) return demoRoteirosResumo(demo, planoIds);
    if (!planoIds.length) return [];
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("dupla_plano_roteiros")
      .select(
        "id, dupla_id, plano_id, numero, versao, plano_versao, status, gerado_por, gerado_via, gerado_em, editado_por, publicado_por, publicado_em, updated_at"
      )
      .in("plano_id", planoIds);
    if (error) {
      console.error("getRoteirosPlanos:", error);
      return [];
    }
    return (data ?? []).map((r) => ({
      ...(r as Omit<DuplaPlanoRoteiro, "conteudo">),
      conteudo: null,
    }));
  }
);

/** Todos os cronogramas (0061) — papéis adultos leem o catálogo inteiro; o
 *  seletor de turma/calendário é a régua que escopa o recorte. */
async function buscaCronogramas(db: SupabaseClient) {
  const { data, error } = await db
    .from("cronogramas")
    .select("*")
    .order("turma")
    .order("nome");
  if (error) throw error;
  return (data ?? []) as Cronograma[];
}

const cronogramasDb = unstable_cache(
  () => buscaCronogramas(createServiceClient()),
  ["cronogramas"],
  { tags: ["cronogramas"], revalidate: 3600 }
);

export const getCronogramas = cache(async (): Promise<Cronograma[]> => {
  const demo = await demoRole();
  if (demo) return demoCronogramas();
  if (process.env.SUPABASE_SERVICE_ROLE_KEY) return cronogramasDb();
  return buscaCronogramas(await createClient());
});

export const DUPLA_SELECT = `
  *,
  mentor:profiles!duplas_mentor_id_fkey(${PROFILE_COLS_COM_PAPEIS}),
  mentorado:mentorados(${MENTORADO_COLS_PAR}),
  supervisor:profiles!duplas_supervisor_id_fkey(${PROFILE_COLS_PUBLICAS}),
  encontros(*, registro:registros(id, encontro_id, tema, atividades, avaliacao, dificuldade, dificuldade_detalhe, precisa_apoio, proximo_passo, proximo_passo_detalhe, reflexoes, observacoes, ferramenta, cobertura, created_at, updated_at, created_by, autor:profiles!registros_created_by_fkey(nome, nome_social)),
    avaliacao_jovem:avaliacoes_encontro(*),
    remarcacoes:encontro_remarcacoes(id, data_anterior, data_nova, motivo, created_at)),
  encaminhamentos(*),
  notas:encontro_notas(*),
  recessos:dupla_recessos(*, autor:profiles!dupla_recessos_declarado_por_fkey(nome, nome_social)),
  planos:dupla_planos(*,
    passos:dupla_plano_passos(*),
    eventos:dupla_plano_eventos(*)),
  intervencoes:dupla_intervencoes(*),
  guia_ajustes:encontro_guia_ajustes(*)
`;
// avaliacao_jovem (0071): embed to-one (encontro_id é unique lá). O RLS da
// tabela faz o recorte por papel SOZINHO — coord/sup recebem todas as
// avaliações da dupla, mentor_dpp só as com avaliacao_visivel_mentor,
// mentor_especialista nenhuma (a estrela dele vem da view própria).

/** Contato da view mergeado em mentor/supervisor de cada dupla — o nudge por
 *  WhatsApp (coord/supervisor) e o Gravatar do mentor dependem disso. Quem o
 *  papel não alcança (ex.: supervisor de dupla encerrada) fica sem contato. */
function mergeContatoDuplas(
  duplas: Dupla[],
  contatos: Map<string, Contato>
): Dupla[] {
  return duplas.map((d) => ({
    ...d,
    // embed to-one pode vir null se a row referenciada sumir — preserva;
    // comPapeis desenrola o embed profile_papeis do select (BACKLOG: a
    // ficha avisa quando a dupla tem mentor "sem papel")
    mentor: d.mentor ? comPapeis(comContato(d.mentor, contatos)) : d.mentor,
    supervisor: d.supervisor ? comContato(d.supervisor, contatos) : null,
  }));
}

/** Gravatar do mentor resolvido no server, em lote: `gravatar_url` só viaja
 *  no objeto quando o HEAD cacheado (lib/gravatar, 24h) confirmou a foto —
 *  sem ela o Avatar pula o fallback e cai direto nas iniciais, sem queimar
 *  um /_next/image?d=404 por dupla na lista. Cobre Dupla e DuplaPerfil
 *  (mesmo formato de `mentor`). */
async function comGravatarMentores<
  T extends { mentor?: { email?: string | null } | null }
>(itens: T[]): Promise<T[]> {
  const mapa = await gravatarMapa(itens.map((d) => d.mentor?.email));
  if (mapa.size === 0) return itens;
  return itens.map((d) =>
    d.mentor?.email
      ? {
          ...d,
          mentor: {
            ...d.mentor,
            gravatar_url: gravatarUrlDo(mapa, d.mentor.email),
          },
        }
      : d
  ) as T[];
}

export const getDuplas = cache(async (): Promise<Dupla[]> => {
  const demo = await demoRole();
  if (demo) return demoDuplas(demo);
  const supabase = await createClient();
  const [{ data, error }, contatos] = await Promise.all([
    supabase
      .from("duplas")
      .select(DUPLA_SELECT)
      .order("created_at", { ascending: true }),
    getContatos(),
  ]);
  if (error) throw error;
  return comGravatarMentores(
    mergeContatoDuplas(await anexarOverlayOperacional((data as unknown as Dupla[]) ?? []), contatos)
  );
});

export const getDupla = cache(async (id: string): Promise<Dupla | null> => {
  // modo demo: id fora do escopo do papel -> null -> page chama notFound()
  const demo = await demoRole();
  if (demo) return demoDupla(demo, id);
  const supabase = await createClient();
  // maybeSingle: id inexistente -> null -> page chama notFound()
  const [{ data, error }, contatos] = await Promise.all([
    supabase
      .from("duplas")
      .select(DUPLA_SELECT)
      .eq("id", id)
      .maybeSingle(),
    getContatos(),
  ]);
  if (error) throw error;
  if (!data) return null;
  const [dupla] = await comGravatarMentores(
    mergeContatoDuplas(await anexarOverlayOperacional([data as unknown as Dupla]), contatos)
  );
  return dupla;
});

export const getMinhasDuplas = cache(
  async (cliente?: SupabaseClient): Promise<Dupla[]> => {
  if (!cliente) {
    const demo = await demoRole();
    if (demo) return demoMinhasDuplas(demo);
  }
  const me = cliente ? await getMeComCliente(cliente) : await getMe();
  if (!me) return [];
  // sem filtro TS: a RLS já devolve o escopo do papel — mentor as dele,
  // auxiliar as supervisionadas + as da turma do escopo dele (0125). Um
  // `.or(mentor_id|supervisor_id = me)` aqui esconderia a turma dele
  const supabase = cliente ?? (await createClient());
  const [{ data, error }, contatos] = await Promise.all([
    supabase
      .from("duplas")
      .select(DUPLA_SELECT)
      .order("created_at", { ascending: true }),
    getContatos(supabase),
  ]);
  if (error) throw error;
  return comGravatarMentores(
    mergeContatoDuplas(await anexarOverlayOperacional((data as unknown as Dupla[]) ?? [], supabase), contatos)
  );
});

/** Mínimo de uma dupla da linhagem de remanejo (0063) — id + nomes pro link
 *  discreto da ficha. */
export type DuplaVinculo = {
  id: string;
  mentor: { nome: string; nome_social?: string | null } | null;
  mentorado: { nome: string; nome_social?: string | null } | null;
};

const DUPLA_VINCULO_SELECT = `
  id,
  mentor:profiles!duplas_mentor_id_fkey(nome, nome_social),
  mentorado:mentorados(nome, nome_social)
`;

const vinculoDe = (d: Dupla | null | undefined): DuplaVinculo | null =>
  d
    ? {
        id: d.id,
        mentor: d.mentor
          ? { nome: d.mentor.nome, nome_social: d.mentor.nome_social }
          : null,
        mentorado: d.mentorado
          ? { nome: d.mentorado.nome, nome_social: d.mentorado.nome_social }
          : null,
      }
    : null;

/** A dupla de origem de um remanejo (ou qualquer dupla por id, nos mesmos
 *  moldes). maybeSingle: a antiga pode estar fora do escopo do papel (RLS —
 *  quem saiu não enxerga a ficha) e a linha discreta simplesmente não
 *  renderiza. */
export const getDuplaVinculo = cache(
  async (id: string): Promise<DuplaVinculo | null> => {
    const demo = await demoRole();
    if (demo) return vinculoDe(demoDupla(demo, id));
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("duplas")
      .select(DUPLA_VINCULO_SELECT)
      .eq("id", id)
      .maybeSingle();
    if (error) throw error;
    return (data as unknown as DuplaVinculo) ?? null;
  }
);

/** A dupla que nasceu do remanejo desta (`remanejada_de` aponta pra ela) —
 *  a encerrada mostra "Substituída por…". No máximo uma: o RPC só deixa
 *  remanejar dupla ativa/pausada, então a origem trava depois do 1º uso. */
export const getDuplaSucessora = cache(
  async (id: string): Promise<DuplaVinculo | null> => {
    const demo = await demoRole();
    if (demo)
      return vinculoDe(
        demoDuplas(demo).find((d) => d.remanejada_de === id) ?? null
      );
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("duplas")
      .select(DUPLA_VINCULO_SELECT)
      .eq("remanejada_de", id)
      .maybeSingle();
    if (error) throw error;
    return (data as unknown as DuplaVinculo) ?? null;
  }
);

/** Só os vínculos — pra checar "está em dupla" sem arrastar encontros/registros. */
export const getDuplasResumo = cache(async (): Promise<DuplaResumo[]> => {
  const demo = await demoRole();
  if (demo) return demoDuplasResumo(demo, false);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("duplas")
    .select("id,mentor_id,mentorado_id,supervisor_id,trilha,turma,cronograma_id")
    // "está em dupla" = ocupa vaga — concluída e encerrada já liberaram
    .in("status", ["ativa", "pausada"]);
  if (error) throw error;
  return data ?? [];
});

/** Vínculos de qualquer status (inclusive encerrada) — espelha a guarda de
 *  exclusão das actions, que bloqueia pessoa/mentorado com QUALQUER dupla.
 *  Traz também status + carimbos de fechamento: a fila "Aguardando par"
 *  deriva deles a disponibilidade de quem volta (REALIZA-393). */
export const getDuplasResumoTodas = cache(async (): Promise<DuplaResumo[]> => {
  const demo = await demoRole();
  if (demo) return demoDuplasResumo(demo, true);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("duplas")
    .select("id,mentor_id,mentorado_id,supervisor_id,trilha,turma,cronograma_id,status,created_at,encerrada_em,concluida_em,desfecho_em,remanejada_de");
  if (error) throw error;
  return data ?? [];
});

/** Carimbo do rito de encerramento por dupla (0037) — a "encerrada antes
 *  do fim" decidida pelo rito grava a data aqui, não na dupla. Insumo da
 *  disponibilidade da fila (REALIZA-393). Falha → [] com log, idem a
 *  vizinha de inscrições: a fila degrada pro carimbo seguinte, não quebra. */
export const getEncerramentosResumo = cache(
  async (): Promise<{ dupla_id: string; created_at: string | null }[]> => {
    const demo = await demoRole();
    if (demo) return demoEncerramentos(demo);
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("encerramentos")
      .select("dupla_id, created_at");
    if (error) {
      console.error("getEncerramentosResumo:", error);
      return [];
    }
    return data ?? [];
  }
);

/** Encontros mínimos de um conjunto de duplas — o passo do guia da trilha
 *  especialista é o rank entre realizados (0074), então derivá-lo exige o
 *  histórico todo da dupla, não só o encontro linkado ao registro. */
export const getEncontrosPorDuplas = cache(
  async (
    duplaIds: string[]
  ): Promise<Pick<Encontro, "id" | "dupla_id" | "numero" | "status">[]> => {
    if (!duplaIds.length) return [];
    const demo = await demoRole();
  if (demo) return demoEncontrosPorDuplas(demo, duplaIds);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("encontros")
    .select("id, dupla_id, numero, status")
    .in("dupla_id", duplaIds);
  if (error) {
    console.error("getEncontrosPorDuplas:", error);
    return [];
  }
  return (data ?? []) as Pick<
    Encontro,
    "id" | "dupla_id" | "numero" | "status"
  >[];
  }
);

/** Só a contagem (head: true, sem rows) — alimenta o checklist de setup da home. */
export const getContagemPessoas = cache(async (): Promise<number> => {
  const demo = await demoRole();
  if (demo) return demoContagemPessoas();
  const supabase = await createClient();
  const [profiles, mentorados] = await Promise.all([
    // select=* falharia até no head:true — o * expande pras colunas sem
    // grant (0026 em profiles, 0034 em mentorados) e a query inteira dá
    // permission denied; id basta pra contar
    // conta de jovem (role=mentorado) já entra pela tabela mentorados —
    // somar profiles contaria a mesma pessoa duas vezes
    supabase
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .or("role.is.null,role.neq.mentorado"),
    supabase.from("mentorados").select("id", { count: "exact", head: true }),
  ]);
  if (profiles.error) throw profiles.error;
  if (mentorados.error) throw mentorados.error;
  return (profiles.count ?? 0) + (mentorados.count ?? 0);
});

// a collation do banco ordena acentos depois de Z (Álvaro no fim da lista) —
// a ordenação final é sempre pt-BR no app, mesma régua das listas client
const porNome = (a: { nome: string }, b: { nome: string }) =>
  comparaNome(a.nome, b.nome);

export const getPessoas = cache(async (): Promise<Profile[]> => {
  const demo = await demoRole();
  if (demo) return demoPessoas(demo);
  const supabase = await createClient();
  const [{ data, error }, contatos, pessoal] = await Promise.all([
    supabase.from("profiles").select(PROFILE_COLS_COM_PAPEIS).order("nome"),
    getContatos(),
    getPessoalMap("profiles_pessoal"),
  ]);
  if (error) throw error;
  // /pessoas é diretório pra todos os papéis — o contato vem da view
  // escopada: coordenação recebe email/whatsapp/documento_path de todos,
  // supervisor só dos mentores que supervisiona, mentor só a própria linha
  // (o resto fica ""/null e os chips nem renderizam).
  // Os sensíveis (nascimento/gênero/pref./motivação) só preenchem pra coord.
  return ((data ?? []) as { id: string; nome: string }[])
    .map((p) => comPapeis(comPessoal(comContato(p, contatos), pessoal)))
    .sort(porNome) as unknown as Profile[];
});

export const getMentorados = cache(async (): Promise<Mentorado[]> => {
  const demo = await demoRole();
  if (demo) return demoMentorados(demo);
  const supabase = await createClient();
  const [{ data, error }, pessoal] = await Promise.all([
    supabase.from("mentorados").select(MENTORADO_COLS_PUBLICAS).order("nome"),
    getPessoalMap("mentorados_pessoal"),
  ]);
  if (error) throw error;
  return ((data ?? []) as { id: string; nome: string }[])
    .map((m) => comPessoal(m, pessoal))
    .sort(porNome) as unknown as Mentorado[];
});

/** Card de dupla na página de perfil — nomes e status, sem a árvore de encontros. */
export type DuplaPerfil = {
  id: string;
  status: DuplaStatus;
  /** Por que fechou — separa "Encerrada" (remanejada/outro) de
   *  "Desistente" (desistencia_*): a ficha lê a situação canônica. */
  desfecho?: DuplaDesfecho | null;
  iniciada_em: string | null;
  /** Trilha da dupla (WP6b) — a ficha do mentor híbrido conta vagas por
   *  pool (DPP × especialista), sem ela o X/Y misturava as duas. */
  trilha: Trilha;
  mentor: { id: string; nome: string; nome_social?: string | null; avatar_path?: string | null; email?: string | null; gravatar_url?: string | null } | null;
  mentorado: { id: string; nome: string; nome_social?: string | null; avatar_path?: string | null } | null;
};

export type PessoaPerfil =
  | { tipo: "profile"; pessoa: Profile; mentorProfile: MentorProfile | null }
  | { tipo: "mentorado"; pessoa: Mentorado };

/** Ficha de jovem alcançável quando o id é de uma CONTA de jovem (profile
 *  role='mentorado' vinculado por mentorados.profile_id) — a página mostra
 *  o atalho pra ficha canônica. RLS-scoped como o resto do perfil: volta
 *  null pra quem não lê a linha do mentorado. */
export type FichaJovemPerfil = {
  id: string;
  nome: string;
  nome_social: string | null;
  whatsapp: string | null;
} | null;

/** Perfil público interno (/pessoas/[id]) — resolve profile OU mentorado pelo
 *  id, traz as duplas da pessoa e o mural de notas. O RLS já limita: mentor
 *  que consulta mentorado fora da própria dupla recebe null → notFound. */
export const getPessoaPerfil = cache(async (id: string): Promise<
  (PessoaPerfil & {
    duplas: DuplaPerfil[];
    notas: PessoaNota[];
    fichaJovem: FichaJovemPerfil;
  }) | null
> => {
  // modo demo: fora do escopo do papel -> null -> a page dá notFound() igual
  const demo = await demoRole();
  if (demo) return demoPessoaPerfil(demo, id);
  const supabase = await createClient();
  // email não entra no embed de profiles (grant de coluna, 0026) — vem do
  // merge com a view quando o papel alcança; o gravatar cai nas iniciais senão
  const DUPLA_PERFIL_SELECT = `
    id, status, desfecho, iniciada_em, trilha,
    mentor:profiles!duplas_mentor_id_fkey(id, nome, nome_social, avatar_path),
    mentorado:mentorados(id, nome, nome_social, avatar_path)
  `;
  // notas são privadas do autor (0017) — só voltam as minhas; embed de autor
  // seria sempre eu mesmo, então não vale o join
  const NOTA_SELECT = `id, profile_id, mentorado_id, texto, created_by, created_at`;

  const [{ data: p }, { data: m }, { data: ficha }, contatos, pessoalProf, pessoalMent, curriculo] =
    await Promise.all([
      supabase.from("profiles").select(PROFILE_COLS_COM_PAPEIS).eq("id", id).maybeSingle(),
      supabase.from("mentorados").select(MENTORADO_COLS_PUBLICAS).eq("id", id).maybeSingle(),
      // conta de jovem → ficha canônica (o id aqui é de profile; pra ficha
      // direta o lookup acima já resolve e este volta null)
      supabase.from("mentorados").select("id, nome, nome_social, whatsapp").eq("profile_id", id).maybeSingle(),
      getContatos(),
      getPessoalMap("profiles_pessoal"),
      getPessoalMap("mentorados_pessoal"),
      // confidencial (0081): fora do grant — só a view escopada entrega, e
      // só coord/aux recebem linhas; pros demais o mapa sai vazio sem query
      getCurriculoMap(),
    ]);
  const comEmail = (d: DuplaPerfil): DuplaPerfil => ({
    ...d,
    mentor: d.mentor
      ? { ...d.mentor, email: contatos.get(d.mentor.id)?.email ?? null }
      : null,
  });
  if (p) {
    // mentor_profiles é legível por autenticado (grant table-level) — a ficha
    // de mentor (disponibilidade/experiência/formação) entra no perfil dele
    const perfil = comPapeis(p);
    const ehMentor =
      temPapel(perfil, "mentor_dpp") || temPapel(perfil, "mentor_especialista");
    const [{ data: duplas }, { data: notas }, { data: mp }] = await Promise.all([
      supabase.from("duplas").select(DUPLA_PERFIL_SELECT)
        .or(`mentor_id.eq.${id},supervisor_id.eq.${id}`)
        .order("created_at", { ascending: false }),
      supabase.from("pessoa_notas").select(NOTA_SELECT)
        .eq("profile_id", id).order("created_at", { ascending: false }),
      ehMentor
        ? supabase.from("mentor_profiles").select(MENTOR_PROFILE_COLS)
            .eq("profile_id", id).maybeSingle()
        : Promise.resolve({ data: null }),
    ]);
    return {
      tipo: "profile",
      pessoa: comPessoal(comContato(perfil, contatos), pessoalProf) as Profile,
      mentorProfile: (mp as MentorProfile | null) ?? null,
      duplas: await comGravatarMentores(
        ((duplas as unknown as DuplaPerfil[]) ?? []).map(comEmail)
      ),
      notas: (notas as unknown as PessoaNota[]) ?? [],
      fichaJovem: ficha as FichaJovemPerfil,
    };
  }
  if (m) {
    const [{ data: duplas }, { data: notas }] = await Promise.all([
      supabase.from("duplas").select(DUPLA_PERFIL_SELECT)
        .eq("mentorado_id", id)
        .order("created_at", { ascending: false }),
      supabase.from("pessoa_notas").select(NOTA_SELECT)
        .eq("mentorado_id", id).order("created_at", { ascending: false }),
    ]);
    return {
      tipo: "mentorado",
      // supabase-js tipa o embed conta como array (isOneToOne: false na FK,
      // mas a direção mentorado→profile devolve objeto ou null no runtime)
      pessoa: comCurriculo(comPessoal(m, pessoalMent), curriculo) as unknown as Mentorado,
      duplas: await comGravatarMentores(
        ((duplas as unknown as DuplaPerfil[]) ?? []).map(comEmail)
      ),
      notas: (notas as unknown as PessoaNota[]) ?? [],
      fichaJovem: null,
    };
  }
  return null;
});

async function buscaMateriais(db: SupabaseClient) {
  const { data, error } = await db
    .from("materiais")
    .select("*")
    .order("ordem", { ascending: true });
  if (error) throw error;
  return (data ?? []) as Material[];
}

const materiaisDb = unstable_cache(
  () => buscaMateriais(createServiceClient()),
  ["materiais"],
  { tags: ["materiais"], revalidate: 3600 }
);

// audiencias passou a filtrar por papel na RLS (0139) — com o cache de
// service role a lista crua vem completa pra qualquer papel, então o
// veMaterial roda AQUI e vale pra todos os callers de uma vez (antes as
// páginas do jovem não re-filtravam: metadado de material restrito vazava
// como card morto). Páginas que ainda re-filtram veMaterial: idempotente.
export const getMateriais = cache(async (): Promise<Material[]> => {
  const demo = await demoRole();
  if (demo) return demoMateriais(demo);
  const [todos, me] = await Promise.all([
    process.env.SUPABASE_SERVICE_ROLE_KEY
      ? materiaisDb()
      : buscaMateriais(await createClient()),
    getMe(),
  ]);
  const visiveis = todos.filter((m) => veMaterial(audienciasDe(m), me));
  // material de turma ("Cronograma do programa — Turma N") só vale pra quem
  // tem dupla nela: a RLS não tem coluna de turma, então o recorte é aqui.
  // Sem material amarrado a turma o catálogo passa intacto, sem query extra;
  // coordenação lê tudo sempre.
  if (!visiveis.some((m) => turmaDoMaterial(m.titulo) != null)) {
    return visiveis;
  }
  if (temPapel(me, "coordenacao")) return visiveis;
  const [duplas, cronogramas] = await Promise.all([
    getDuplasInfo(),
    getCronogramas(),
  ]);
  const turmas = new Set(
    duplas.map((d) => turmaNumero(turmaDaDupla(d, cronogramas) ?? ""))
  );
  return visiveis.filter((m) => veMaterialDaTurma(m, turmas));
});

/** Refs (0196 — doc:<slug> ou material.id) que a pessoa já abriu — alimenta
 *  o indicador de leitura dos cards de materiais. Falha degrada pra set
 *  vazio com log: os cards seguem sem marca, não a página inteira. */
export const getMateriaisLidos = cache(async (): Promise<Set<string>> => {
  const demo = await demoRole();
  if (demo) {
    const lidos = await demoLidosMateriais();
    for (const r of demoBaseMateriaisLidos(demo)) lidos.add(r);
    return lidos;
  }
  const me = await getMe();
  if (!me) return new Set();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("material_leituras")
    .select("ref")
    .eq("profile_id", me.id);
  if (error) {
    console.error("getMateriaisLidos:", error);
    return new Set();
  }
  return new Set((data ?? []).map((r) => r.ref as string));
});

/** mentor_profiles é table-level legível por autenticado (0001) — a lista
 *  completa inclui a ficha de matching da 0034 (disponibilidade jsonb,
 *  experiência prévia, formação externa); o tipo canônico é o de types.ts. */
const MENTOR_PROFILE_COLS =
  "profile_id, tipo, areas, capacidade, capacidade_especialista, termo_ok, formacao_ok, experiencia_previa, formacao_externa, disponibilidade";

export const getMentorProfiles = cache(async (): Promise<MentorProfile[]> => {
  const demo = await demoRole();
  if (demo) return demoMentorProfiles();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("mentor_profiles")
    .select(MENTOR_PROFILE_COLS);
  if (error) throw error;
  return (data as unknown as MentorProfile[]) ?? [];
});

/** mentor_profile do usuário logado — /perfil (o mentor edita a própria
 *  ficha: a self_update policy cobre as colunas novas; o guard da 0004 trava
 *  só termo_ok/formacao_ok/capacidade/tipo). null pra quem não é mentor. */
export const getMeuMentorProfile = cache(
  async (): Promise<MentorProfile | null> => {
    const demo = await demoRole();
    if (demo) return demoMeuMentorProfile(demo);
    const me = await getMe();
    // papel efetivo (WP6b): o híbrido tem mentor_profile igual a qualquer um
    if (
      !me ||
      (!temPapel(me, "mentor_dpp") && !temPapel(me, "mentor_especialista"))
    )
      return null;
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("mentor_profiles")
      .select(MENTOR_PROFILE_COLS)
      .eq("profile_id", me.id)
      .maybeSingle();
    if (error) {
      console.error("getMeuMentorProfile:", error);
      return null;
    }
    return (data as MentorProfile | null) ?? null;
  }
);

/** Os 4 sensíveis do PRÓPRIO cadastro (RPC meus_dados_pessoais, 0048) —
 *  alimenta o prefill do onboarding/perfil. A RPC é self-scoped por
 *  my_profile_id(): terceiros nunca entram na resposta. */
export const getMeusDadosPessoais = cache(
  async (): Promise<Pick<
    DadosPessoais,
    "data_nascimento" | "genero" | "pref_genero_par" | "motivacao"
  > | null> => {
    const demo = await demoRole();
    if (demo) return demoMeusDadosPessoais(demo);
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("meus_dados_pessoais");
    if (error) {
      console.error("getMeusDadosPessoais:", error);
      return null;
    }
    return data;
  }
);

/** Avisos do usuário logado — as 15 mais recentes, a baseline do painel e
 *  a contagem exata de chegadas desde ela (sem depender do limite da lista). */
export const getNotificacoes = cache(
  async (): Promise<NotificacoesEstado> => {
    const demo = await demoRole();
    if (demo) {
      return demoNotificacoes(
        demo,
        await demoLidas(),
        await demoBaselineAvisos(demo)
      );
    }
    const supabase = await createClient();
    const [{ data, error }, estado] = await Promise.all([
      supabase
        .from("notificacoes")
        .select("id, tipo, titulo, corpo, href, lida_em, created_at, created_by")
        .order("created_at", { ascending: false })
        .limit(15),
      supabase
        .from("notificacao_painel_estado")
        .select("ultima_abertura_em")
        .maybeSingle(),
    ]);
    // tabela ausente/falha de leitura degrada pra lista vazia em vez de
    // derrubar a página inteira — mas loga: erro silencioso esconde bug
    if (error || estado.error) {
      console.error("getNotificacoes:", error ?? estado.error);
      return { itens: [], novas: 0, baselineEm: null };
    }
    const baselineEm = estado.data?.ultima_abertura_em ?? null;
    let contagem = supabase
      .from("notificacoes")
      .select("*", { count: "exact", head: true });
    contagem = baselineEm
      ? contagem.gt("created_at", baselineEm)
      : contagem.is("lida_em", null);
    const me = await getMe();
    const [{ count, error: e2 }, itensRe] = await Promise.all([
      contagem,
      me
        ? relerPlanoPropostoDeMembro(
            supabase,
            me,
            (data ?? []) as Notificacao[]
          )
        : Promise.resolve((data ?? []) as Notificacao[]),
    ]);
    if (e2) {
      console.error("getNotificacoes count:", e2);
      return { itens: [], novas: 0, baselineEm };
    }
    return {
      itens: relerTitulosNotificacao(itensRe),
      novas: count ?? 0,
      baselineEm,
    };
  }
);

/** Comunicados visíveis pro usuário — a RLS já filtra por audiência. */
export const getComunicados = cache(async (): Promise<Comunicado[]> => {
  const demo = await demoRole();
  if (demo) return demoComunicados(demo);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("comunicados")
    .select("id, titulo, corpo, audiencia, prioridade, created_by, created_at, autor:profiles!created_by(nome, nome_social)")
    // prioridade antes de recência: um urgente antigo ainda ganha o top-5
    // de um informativo novo. prioridade_ord é coluna gerada (0055) — o
    // PostgREST ordena por ela mesmo fora do select
    .order("prioridade_ord")
    .order("created_at", { ascending: false })
    .limit(5);
  // idem: avisos somem em vez de quebrar a home — com log
  if (error) {
    console.error("getComunicados:", error);
    return [];
  }
  return (data ?? []).map((c) => ({
    ...c,
    // supabase-js tipa join 1:1 como array — normaliza pra objeto
    autor: Array.isArray(c.autor) ? (c.autor[0] ?? null) : c.autor,
  })) as Comunicado[];
});

// ---------- /registros — leitura de conteúdo do form semanal (coord/sup) ----------

export type RegistroResumo = Registro & {
  encontro: {
    id: string;
    numero: number;
    data_hora: string | null;
    realizado_em: string | null;
    status: EncontroStatus;
    avaliacao_jovem?: AvaliacaoEncontro | null;
    dupla: {
      id: string;
      status: DuplaStatus;
      trilha: Trilha;
      cronograma_id: string | null;
      mentor: { id: string; nome: string; nome_social?: string | null; email: string | null; avatar_path: string | null; gravatar_url?: string | null } | null;
      mentorado: { id: string; nome: string; nome_social?: string | null; avatar_path: string | null } | null;
    } | null;
  } | null;
  encaminhamentos: { id: string }[];
  anexos: { id: string }[];
};

export type FiltrosRegistro = {
  encontro?: number;
  avaliacao?: AvaliacaoJovem;
  apoio?: boolean;
  /** enum de dificuldade ou "com" = qualquer uma ≠ nenhuma. */
  dificuldade?: string;
  dupla?: string;
  /** recorte de turma do panorama (0061) — cronograma_id, não o label: a
   *  pill da T1 filtra lista E gráficos pelo mesmo calendário. */
  turma?: string;
  /** janela do panorama ("4s"/"8s") — na lista, corta por QUANDO o encontro
   *  aconteceu (realizado_em ?? data_hora), a mesma régua da timeline. */
  periodo?: PeriodoRegistros;
  /** busca em tema/reflexões/observações — já sanitizada. */
  q?: string;
  /** created_at > realizado_em ?? data_hora + 3d — PostgREST não compara
   *  colunas, então esse filtro é aplicado em JS sobre o resultado completo. */
  tardio?: boolean;
  /** cumulativa: página 2 devolve as 2 primeiras páginas (grupos não quebram). */
  pagina: number;
};

export const REGISTROS_PAGINA = 100;

const REGISTRO_RESUMO_SELECT = `
  id, tema, ferramenta, reflexoes, observacoes, precisa_apoio,
  atividades, avaliacao, dificuldade, dificuldade_detalhe,
  proximo_passo, proximo_passo_detalhe, created_at, encontro_id,
  autor:profiles!registros_created_by_fkey(nome, nome_social),
  encaminhamentos(id),
  anexos:registro_anexos(id),
  encontro:encontros!registros_encontro_id_fkey!inner(
    id, numero, data_hora, realizado_em, status,
    dupla:duplas!encontros_dupla_id_fkey(
      id, status, trilha, cronograma_id,
      mentor:profiles!duplas_mentor_id_fkey(id, nome, nome_social, avatar_path),
      mentorado:mentorados!duplas_mentorado_id_fkey(id, nome, nome_social, avatar_path)
    )
  )`;

/** Registros visíveis pelo papel (RLS: coord = todos, supervisor = suas duplas). */
export const getRegistros = cache(
  async (
    f: FiltrosRegistro
  ): Promise<{ itens: RegistroResumo[]; total: number }> => {
    const demo = await demoRole();
  if (demo) return demoRegistros(demo, f);
  const supabase = await createClient();
  // recorte de turma = "registros de encontros das duplas daquele
  // cronograma" — resolve os ids num select mínimo (RLS já escopa) e filtra
  // por encontro.dupla_id: PostgREST não filtra neto-de-neto no !inner
  let turmaIds: string[] | undefined;
  if (f.turma) {
    const { data: ds } = await supabase
      .from("duplas")
      .select("id")
      .eq("cronograma_id", f.turma);
    if ((ds ?? []).length === 0) return { itens: [], total: 0 };
    turmaIds = (ds ?? []).map((d) => d.id);
  }
  let q = supabase
    .from("registros")
    .select(REGISTRO_RESUMO_SELECT, { count: "exact" })
    // o !inner no encontro é o que permite filtrar/ordenar por coluna do
    // embed — to-one ordena com `encontro(col)` (referencedTable seria
    // ignorado: ordena dentro de embed to-many, não o top-level). A timeline
    // de /registros conta a história por data do encontro, não por número.
    .order("encontro(realizado_em)", { ascending: false, nullsFirst: false })
    .order("encontro(data_hora)", { ascending: false })
    .order("created_at", { ascending: false });
  // com f.tardio/f.periodo o corte é em JS (comparação entre colunas não
  // existe em PostgREST) — pedir range aqui paginaria o conjunto errado
  if (!f.tardio && !f.periodo) q = q.range(0, f.pagina * REGISTROS_PAGINA - 1);
  if (f.encontro) q = q.eq("encontro.numero", f.encontro);
  if (f.dupla) q = q.eq("encontro.dupla_id", f.dupla);
  if (turmaIds) q = q.in("encontro.dupla_id", turmaIds);
  if (f.avaliacao) q = q.eq("avaliacao", f.avaliacao);
  if (f.apoio) q = q.eq("precisa_apoio", true);
  if (f.dificuldade === "com") q = q.neq("dificuldade", "nenhuma");
  else if (f.dificuldade) q = q.eq("dificuldade", f.dificuldade);
  if (f.q)
    q = q.or(
      `tema.ilike.%${f.q}%,reflexoes.ilike.%${f.q}%,observacoes.ilike.%${f.q}%`
    );
  const [{ data, error, count }, contatos] = await Promise.all([
    q,
    getContatos(),
  ]);
  if (error) throw error;
  const norm = (v: unknown) => (Array.isArray(v) ? (v[0] ?? null) : v);
  let itens = ((data ?? []) as unknown as RegistroResumo[]).map((r) => {
    const dupla = norm(r.encontro?.dupla) ?? null;
    return {
      ...r,
      autor: norm(r.autor),
      encontro: r.encontro
        ? {
            ...r.encontro,
            // email do mentor vem da view (grant de coluna, 0026) — coord vê
            // todos; supervisor só perde o email quando a dupla já encerrou
            dupla: dupla && {
              ...dupla,
              mentor: dupla.mentor
                ? {
                    ...dupla.mentor,
                    email: contatos.get(dupla.mentor.id)?.email ?? null,
                  }
                : null,
            },
          }
        : null,
    };
  });
  if (f.tardio || f.periodo) {
    if (f.tardio) itens = itens.filter((r) => registroTardio(r, r.encontro));
    if (f.periodo) {
      // "últimas N semanas" pela data em que o encontro ACONTECEU —
      // realizado_em ?? data_hora, a mesma régua da timeline
      const lim = periodoLimite(f.periodo);
      itens = itens.filter(
        (r) =>
          (r.encontro?.realizado_em ?? r.encontro?.data_hora ?? r.created_at) >=
          lim
      );
    }
    // o count do PostgREST ignorou o filtro JS — o total real é o que sobrou
    return { itens: await comGravatarRegistros(itens), total: itens.length };
  }
  return { itens: await comGravatarRegistros(itens), total: count ?? 0 };
  }
);

/** Gravatar do mentor nos resumos de registro — o detalhe do registro
 *  selecionado é o único consumidor do avatar; lote cacheado igual ao das
 *  duplas (e-mails distintos se repetem muito entre registros da mesma
 *  dupla, então o custo real é baixo). */
async function comGravatarRegistros(
  itens: RegistroResumo[]
): Promise<RegistroResumo[]> {
  const mapa = await gravatarMapa(
    itens.map((r) => r.encontro?.dupla?.mentor?.email)
  );
  if (mapa.size === 0) return itens;
  return itens.map((r) => {
    const dupla = r.encontro?.dupla;
    const mentor = dupla?.mentor;
    if (!r.encontro || !dupla || !mentor?.email) return r;
    return {
      ...r,
      encontro: {
        ...r.encontro,
        dupla: {
          ...dupla,
          mentor: {
            ...mentor,
            gravatar_url: gravatarUrlDo(mapa, mentor.email),
          },
        },
      },
    };
  });
}

/** Limite do recorte "últimas N semanas" em ISO — corta por quando o
 *  encontro aconteceu (mesma régua da timeline e das colunas do painel). */
function periodoLimite(p: PeriodoRegistros): string {
  const dias = p === "8s" ? 56 : 28;
  return new Date(Date.now() - dias * 86400000).toISOString();
}

/** Painel "Panorama do ciclo" (REALIZA-198): agregação SERVER-SIDE sobre o
 *  escopo inteiro do papel — nunca sobre a fatia paginada de 100 da lista.
 *  A conta mora em `panoramaRegistros` (lib/registros.ts): as três fontes
 *  já são as leituras cacheadas da ficha (duplas completas com encontros +
 *  registro + avaliação do jovem; calendário oficial; cronogramas). */
export const getRegistrosPanorama = cache(
  async (f: FiltrosRegistro): Promise<RegistrosPanorama> => {
    const [duplas, eventos, cronogramas] = await Promise.all([
      getDuplas(), // RLS aplica o escopo do papel; demo devolve demoDuplas
      getCicloEventos(),
      getCronogramas(),
    ]);
    return panoramaRegistros({
      duplas,
      eventos,
      cronogramas,
      recorte: {
        turma: f.turma,
        periodo: f.periodo,
        dupla: f.dupla,
        encontro: f.encontro,
      },
    });
  }
);

/** Contadores de triagem do topo — globais ao papel, não seguem os filtros. */
export const getAlertasRegistros = cache(
  async (): Promise<{
    apoio: number;
    baixa: number;
    comDificuldade: number;
    tardios: number;
  }> => {
    const demo = await demoRole();
  if (demo) return demoAlertasRegistros(demo);
  const supabase = await createClient();
  const head = { count: "exact" as const, head: true };
  const [apoio, baixa, dif, tData] = await Promise.all([
    supabase.from("registros").select("*", head).eq("precisa_apoio", true),
    supabase.from("registros").select("*", head).eq("avaliacao", "baixa"),
    supabase.from("registros").select("*", head).neq("dificuldade", "nenhuma"),
    // tardio compara created_at com a data do encontro — head:true não
    // comporta isso, então esse é um select real de colunas mínimas (RLS
    // já limita ao escopo; volume ≈ 16 × nº de duplas por ciclo)
    supabase
      .from("registros")
      .select("created_at, encontro:encontros!inner(realizado_em, data_hora)"),
  ]);
  const err = apoio.error ?? baixa.error ?? dif.error ?? tData.error;
  if (err) console.error("getAlertasRegistros:", err);
  const tardios = (tData.data ?? []).filter((r) => {
    const enc = Array.isArray(r.encontro) ? r.encontro[0] : r.encontro;
    return registroTardio(r, enc);
  }).length;
  return {
    apoio: apoio.count ?? 0,
    baixa: baixa.count ?? 0,
    comDificuldade: dif.count ?? 0,
    tardios,
  };
  }
);

/** Telemetria de preenchimento do form de registro (REALIZA-217, fase 1):
 *  agrega as tentativas dos últimos 30 dias — total, % concluídas,
 *  mediana de duração, split de dispositivo. Coord-only (o relatório é
 *  dela): mentor e auxiliar recebem null sem disparar query; demo não
 *  telemetra (dataset não tem a tabela). Falha → null com log: o card
 *  simplesmente não renderiza. */
export const getMetricasRegistro = cache(
  async (): Promise<MetricasRegistro | null> => {
    const demo = await demoRole();
    if (demo) return null;
    const me = await getMe();
    if (me?.role !== "coordenacao") return null;
    const supabase = await createClient();
    const desde = new Date(Date.now() - 30 * 86400e3).toISOString();
    const { data, error } = await supabase
      .from("registro_tentativas")
      .select(
        "origem, dispositivo, duracao_ms, concluido, profile_id, dupla_id, encontro_id, etapas, inicio, ultima_atividade, encontro:encontros!registro_tentativas_encontro_id_fkey(registro:registros!registros_encontro_id_fkey(id))"
      )
      .gte("inicio", desde);
    if (error) {
      console.error("getMetricasRegistro:", error);
      return null;
    }
    return agregarTentativas(data ?? []);
  }
);

/** Opções do filtro de dupla — RLS devolve só o escopo do papel.
 *  `cronograma_id` precisa vir junto: o filtro "encontro nº N" de /registros
 *  resolve o máximo no cronograma da dupla escolhida (0061). */
export type DuplaOpcao = {
  id: string;
  cronograma_id: string | null;
  mentor: { nome: string; nome_social?: string | null } | null;
  mentorado: { nome: string; nome_social?: string | null } | null;
};

export const getDuplasOpcoes = cache(async (): Promise<DuplaOpcao[]> => {
  const demo = await demoRole();
  if (demo) return demoDuplasOpcoes(demo);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("duplas")
    .select(
      "id, cronograma_id, mentor:profiles!duplas_mentor_id_fkey(nome, nome_social), mentorado:mentorados!duplas_mentorado_id_fkey(nome, nome_social)"
    )
    .order("created_at", { ascending: true });
  if (error) throw error;
  const norm = (v: unknown) => (Array.isArray(v) ? (v[0] ?? null) : v);
  return ((data ?? []) as unknown as DuplaOpcao[])
    .map((d) => ({ ...d, mentor: norm(d.mentor), mentorado: norm(d.mentorado) }))
    .sort((a, b) =>
      (a.mentor?.nome ?? "").localeCompare(b.mentor?.nome ?? "", "pt-BR")
    );
});

/** Recorte enxuto da dupla pra painéis — vínculo + nome do jovem + os
 *  contatos que o Lembrar e a prévia de e-mail usam. O contato do mentor
 *  sai da view profiles_contato (mesma régua do DUPLA_SELECT); o do jovem
 *  é grant de coluna público (MENTORADO_COLS_PAR). Sem a árvore de
 *  encontros — quem precisa dela chama getDuplas. */
export type DuplaInfo = {
  id: string;
  status: DuplaStatus;
  trilha: Trilha;
  cronograma_id: string | null;
  turma: string;
  mentor: { id: string; email: string; whatsapp: string | null };
  mentorado: {
    id: string;
    nome: string;
    nome_social: string | null;
    email: string | null;
    whatsapp: string | null;
  };
};

const DUPLA_INFO_SELECT = `
  id, status, trilha, cronograma_id, turma,
  mentor:profiles!duplas_mentor_id_fkey(id),
  mentorado:mentorados(id, nome, nome_social, whatsapp, email)
`;

export const getDuplasInfo = cache(async (): Promise<DuplaInfo[]> => {
  const demo = await demoRole();
  if (demo) {
    return demoDuplas(demo).map((d) => ({
      id: d.id,
      status: d.status,
      trilha: d.trilha,
      cronograma_id: d.cronograma_id,
      turma: d.turma,
      mentor: {
        id: d.mentor.id,
        email: d.mentor.email ?? "",
        whatsapp: d.mentor.whatsapp ?? null,
      },
      mentorado: {
        id: d.mentorado.id,
        nome: d.mentorado.nome,
        nome_social: d.mentorado.nome_social ?? null,
        email: d.mentorado.email ?? null,
        whatsapp: d.mentorado.whatsapp ?? null,
      },
    }));
  }
  const supabase = await createClient();
  const [{ data, error }, contatos] = await Promise.all([
    supabase
      .from("duplas")
      .select(DUPLA_INFO_SELECT)
      .order("created_at", { ascending: true }),
    getContatos(),
  ]);
  if (error) throw error;
  const norm = <T,>(v: T | T[] | null): T | null =>
    Array.isArray(v) ? (v[0] ?? null) : v;
  type Row = Omit<DuplaInfo, "mentor" | "mentorado"> & {
    mentor: { id: string } | { id: string }[] | null;
    mentorado: DuplaInfo["mentorado"] | DuplaInfo["mentorado"][] | null;
  };
  return ((data ?? []) as unknown as Row[]).map((d) => {
    const mentor = norm(d.mentor);
    const contato = mentor ? contatos.get(mentor.id) : undefined;
    return {
      id: d.id,
      status: d.status,
      trilha: d.trilha,
      cronograma_id: d.cronograma_id,
      turma: d.turma,
      mentor: {
        id: mentor?.id ?? "",
        email: contato?.email ?? "",
        whatsapp: contato?.whatsapp ?? null,
      },
      mentorado: norm(d.mentorado) ?? {
        id: "",
        nome: "",
        nome_social: null,
        email: null,
        whatsapp: null,
      },
    };
  });
});

// ---------- trilha de especialista (0027) ----------

/** Os 5 encontros do guia do especialista — título + foco, na ordem. */
// especialista_eventos é catálogo de programa (0065:37, 4 papéis adultos)
// — mesmo cache compartilhado das outras referências. Não tem escrita no
// app hoje; quem criar um writer precisa chamar updateTag da tag abaixo.
async function buscaEspecialistaEventos(db: SupabaseClient) {
  const { data, error } = await db
    .from("especialista_eventos")
    .select("numero, titulo, foco")
    .order("numero");
  if (error) throw error;
  return (data ?? []) as EspecialistaEvento[];
}

const especialistaEventosDb = unstable_cache(
  () => buscaEspecialistaEventos(createServiceClient()),
  ["especialista-eventos"],
  { tags: ["especialista-eventos"], revalidate: 3600 }
);

export const getEspecialistaEventos = cache(
  async (cliente?: SupabaseClient): Promise<EspecialistaEvento[]> => {
    if (!cliente) {
      const demo = await demoRole();
      if (demo) return demoEspecialistaEventos();
    }
    if (process.env.SUPABASE_SERVICE_ROLE_KEY) return especialistaEventosDb();
    return buscaEspecialistaEventos(cliente ?? (await createClient()));
  }
);

// ---------- jornada do jovem (WP7, 0096) ----------

/** Painel agregado de instrumentos da jornada (RPC
 *  `painel_instrumentos_jornada`, 0096 — definer coord/supervisor): por
 *  dupla DPP viva do escopo, as entregas por sistema SEM respostas nem
 *  tokens + a contagem de avaliações de encontro. A resolução por estação
 *  (roda inicial × formal, janelas da turma) é da lib de jornada no
 *  cliente. Erro → [] com log: o painel omite a seção em vez de derrubar
 *  a página. */
export const getPainelInstrumentosJornada = cache(
  async (): Promise<PainelJornadaLinha[]> => {
    const demo = await demoRole();
    if (demo) return demoPainelInstrumentosJornada(demo);
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("painel_instrumentos_jornada");
    if (error) {
      console.error("getPainelInstrumentosJornada:", error);
      return [];
    }
    return (data ?? []) as PainelJornadaLinha[];
  }
);

// ---------- parametrização de turma (REALIZA-167, migration 0111) ----------

/** Fila de espera por turma (turma_inscricoes): inscritos `aguardando` — a
 *  linha "Sem dupla" do relatório deriva daqui pra qualquer turma (antes a
 *  fila da T2 era um array de ids hardcoded no código). `turma` null devolve
 *  todas as filas — o builder de /relatorios agrupa no cliente pra troca de
 *  turma sem round-trip. RLS + gate por papel: pra não-coord devolve [] sem
 *  disparar query. Falha de leitura → [] com log: a grade segue sem a seção
 *  "Sem dupla" em vez de derrubar a página. */
export const getTurmaInscricoesAguardando = cache(
  async (turma: string | null = null): Promise<InscricaoFilaTurma[]> => {
    // modo demo: replica a policy coord-only sobre o dataset fixo
    const demo = await demoRole();
    if (demo) return demoTurmaInscricoesAguardando(demo, turma);
    const me = await getMe();
    if (me?.role !== "coordenacao") return [];
    const supabase = await createClient();
    let q = supabase
      .from("turma_inscricoes")
      .select("turma, profile_id, mentorado_id, papel_esperado")
      .eq("status", "aguardando");
    if (turma) q = q.eq("turma", turma);
    const { data, error } = await q;
    if (error) {
      console.error("getTurmaInscricoesAguardando:", error);
      return [];
    }
    // normaliza pro shape discriminado do montarLinhas — o XOR +
    // coerência papel×coluna são CHECK no banco; linha incoerente (só se o
    // CHECK for removido) é descartada em vez de renderizar quebrada
    return (data ?? []).flatMap((r): InscricaoFilaTurma[] => {
      if (r.papel_esperado === "mentor" && r.profile_id)
        return [
          {
            turma: r.turma,
            papel_esperado: "mentor",
            profile_id: r.profile_id,
          },
        ];
      if (r.papel_esperado === "mentorado" && r.mentorado_id)
        return [
          {
            turma: r.turma,
            papel_esperado: "mentorado",
            mentorado_id: r.mentorado_id,
          },
        ];
      return [];
    });
  }
);

// ---------- /pessoas por turma (REALIZA-39) ----------
// Os três mapas que alimentam turmasDePessoa/statusDePessoa — a filiação
// deriva de duplas.turma + turma_inscricoes + profile_papeis escopado; o
// último acesso vem da view profiles_acesso (0192). Todos coord-only:
// fora da coordenação a página é diretório e nem dispara.

/** Todas as inscrições de turma (qualquer status — 'aguardando' marca o
 *  papel "Aguardando par"; formada/desistiu seguem valendo como filiação).
 *  Falha de leitura → [] com log, idem a vizinha de fila. */
export const getTurmaInscricoesPessoas = cache(
  async (): Promise<InscricaoTurma[]> => {
    const demo = await demoRole();
    if (demo) return demoTurmaInscricoesPessoas(demo);
    const me = await getMe();
    if (me?.role !== "coordenacao") return [];
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("turma_inscricoes")
      .select("turma, profile_id, mentorado_id, papel_esperado, status");
    if (error) {
      console.error("getTurmaInscricoesPessoas:", error);
      return [];
    }
    // status/papel_esperado são CHECK no banco — o tipo gerado é string
    return (data ?? []) as InscricaoTurma[];
  }
);

/** Grants escopados de profile_papeis (escopo_turma não-null) — staff que
 *  pertence a uma turma sem passar por dupla (auxiliar/coord de turma). */
export const getPapeisEscopo = cache(async (): Promise<PapelEscopo[]> => {
  const demo = await demoRole();
  if (demo) return demoPapeisEscopo(demo);
  const me = await getMe();
  if (me?.role !== "coordenacao") return [];
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profile_papeis")
    .select("profile_id, papel, escopo_turma")
    .not("escopo_turma", "is", null);
  if (error) {
    console.error("getPapeisEscopo:", error);
    return [];
  }
  return (data ?? []).flatMap((r) =>
    r.escopo_turma
      ? [
          {
            profile_id: r.profile_id,
            papel: r.papel,
            escopo_turma: r.escopo_turma,
          },
        ]
      : []
  );
});

/** Último acesso por profile (view profiles_acesso, 0192) — insumo do
 *  status "não acessou". Sem a view a lista cai no vocabulário sem esse
 *  badge — o erro fica no log em vez de fabricar sinal. */
export const getMapaAcesso = cache(
  async (): Promise<Record<string, string | null>> => {
    const demo = await demoRole();
    if (demo) return demoMapaAcesso(demo);
    const me = await getMe();
    if (me?.role !== "coordenacao") return {};
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("profiles_acesso")
      .select("id, ultimo_acesso_em");
    if (error) {
      console.error("getMapaAcesso:", error);
      return {};
    }
    return Object.fromEntries(
      (data ?? [])
        .filter((r): r is typeof r & { id: string } => r.id != null)
        .map((r) => [r.id, r.ultimo_acesso_em])
    );
  }
);

/** Painel de links públicos (relatorio_links, REALIZA-170) — metadados +
 *  contadores de acesso via RPC relatorio_links_stats: senha_hash nunca sai
 *  do banco (nem pra coordenação — `protegido` booleano resolve a UI). */
export const getRelatorioLinks = cache(
  async (): Promise<RelatorioLinkItem[]> => {
    if (await demoRole()) return demoRelatorioLinks();
    const me = await getMe();
    if (me?.role !== "coordenacao") return [];
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("relatorio_links_stats");
    if (error) {
      console.error("getRelatorioLinks:", error);
      return [];
    }
    return (data ?? []) as RelatorioLinkItem[];
  }
);

/** Templates de documento ativos — alimenta o seletor do recorte
 *  'assinaturas' do NovoLinkDialog. Leitura authenticated (0033); quem não
 *  é coordenador nem chama (a página já barra). */
// documento_templates é a única tabela de get* com using(true) real
// (0033:68) — global até pra anon. Sem escrita no app; writer futuro
// precisa chamar updateTag("documento-templates").
async function buscaDocumentoTemplates(db: SupabaseClient) {
  const { data, error } = await db
    .from("documento_templates")
    .select("slug, titulo")
    .eq("ativo", true)
    .order("titulo");
  if (error) {
    console.error("getDocumentoTemplates:", error);
    return [];
  }
  return (data ?? []) as Pick<DocumentoTemplate, "slug" | "titulo">[];
}

const documentoTemplatesDb = unstable_cache(
  () => buscaDocumentoTemplates(createServiceClient()),
  ["documento-templates"],
  { tags: ["documento-templates"], revalidate: 3600 }
);

export const getDocumentoTemplates = cache(
  async (): Promise<Pick<DocumentoTemplate, "slug" | "titulo">[]> => {
    if (await demoRole()) {
      return getDemoData().documentoTemplates
        .filter((t) => t.ativo)
        .map((t) => ({ slug: t.slug, titulo: t.titulo }));
    }
    if (process.env.SUPABASE_SERVICE_ROLE_KEY) return documentoTemplatesDb();
    return buscaDocumentoTemplates(await createClient());
  }
);


