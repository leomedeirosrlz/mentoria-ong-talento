-- ============================================================================
-- 0250 — CAMPANHA "DEIXA EM DIA" (spec 031)
-- ============================================================================
-- Migration oficial derivada do rascunho independentemente revisado em
-- /home/thiago/OpenBot/Shared/campanha-031-sql/0250-draft.sql
-- (sha256 228d949afce5eb793bec3bd09b14ec1d8cd4e2ed01b8eb209c7cada3bf35dd20).
-- A validação em rollback no Postgres efêmero encontrou e este arquivo corrige
-- um parêntese excedente em campanha_entrega_liberar. A checagem plpgsql no
-- mesmo efêmero também corrigiu a composição de coberturas na trava padrão,
-- trocando ANY sobre subconsulta escalar por NOT EXISTS equivalente.
-- Escopo: tabelas/checks/índices/RLS/grants/views (D01–D10), bootstrap/
-- kill switch auditado (D02, D11–D15), helpers de cobertura (D16–D18),
-- aprovação/revogação de cobertura pós-D0 (D19/D20), consolidação com cutoff
-- e liberação provada de entregas (D21–D24), ordem de locks D25/D26,
-- guards append-only/anti-escrita (D31/D32), matriz EXECUTE (D36) e
-- enforcement SQL da C05 (D28/D29). Overlay T061/rematch_dupla fica na 0251.
-- Convenções: comentários e erros em pt-BR; security definer com
-- set search_path fixo; revoke all imediato + grants finos; ator nunca vem
-- de parâmetro de cliente.

begin;

-- ============================================================================
-- 1) TABELAS, CHECKS E ÍNDICES (D01–D07)
-- ============================================================================

-- D01 — configuração da campanha e kill switch. ativa=false por padrão e só
-- vale true depois de d0_em carimbado; liberação pressupõe D0.
create table public.campanhas (
  id text primary key,
  inicio date not null,
  fim date not null check (fim >= inicio),
  d0_em timestamptz,
  ultima_consolidacao_em timestamptz,
  entrega_liberada_em timestamptz,
  ativa boolean not null default false,
  superficies jsonb not null
    default '{"equipe":true,"jovem":true,"estudio3d":true}'::jsonb,
  regra_versao text not null check (btrim(regra_versao) <> ''),
  check (jsonb_typeof(superficies) = 'object'),
  check (ativa = false or d0_em is not null),
  check (entrega_liberada_em is null or d0_em is not null)
);

-- no máximo uma campanha ativa por vez
create unique index campanhas_uma_ativa_uk
  on public.campanhas ((true))
  where ativa;

-- D02 — ledger append-only de configuração operacional: bootstrap, ativação,
-- kill switch, superfícies e estoque. Nenhum INSERT/UPDATE direto em
-- campanhas fora das RPCs definer.
create table public.campanha_config_eventos (
  id bigint generated always as identity primary key,
  campanha_id text not null references public.campanhas(id),
  tipo text not null check (tipo in (
    'configuracao','ativacao','desativacao','superficies','estoque_definido')),
  motivo text check (motivo is null or char_length(motivo) <= 200),
  payload jsonb not null default '{}'::jsonb,
  criado_por uuid references public.profiles(id),
  ator_canal text not null
    check (ator_canal in ('authenticated','service_role','sql_sem_jwt')),
  criado_em timestamptz not null default now()
);
create index campanha_config_eventos_campanha_idx
  on public.campanha_config_eventos(campanha_id, criado_em);

-- D04 — uma linha por campanha × pessoa; sem caminho de inclusão pós-D0
-- (reforçado pelo guard de insert da seção 5). trilha fecha o enum do
-- data-model; s0 é congelado no D0.
create table public.campanha_participantes (
  campanha_id text not null references public.campanhas(id),
  profile_id uuid not null references public.profiles(id),
  trilha text not null check (trilha in (
    'mentor_com_dupla','mentor_sem_dupla','especialista',
    'hibrido_com_dupla','jovem')),
  s0 integer not null default 0 check (s0 >= 0),
  kit_padrao_em timestamptz,
  kit_completo_em timestamptz,
  kit_completo_via text check (kit_completo_via in ('regra','excecao')),
  kit_completo_pendente_desde timestamptz,
  kit_completo_contestado_em timestamptz,
  kit_completo_contestado_por uuid references public.profiles(id),
  kit_completo_contestado_motivo text,
  kit_completo_contestacao_desfecho text
    check (kit_completo_contestacao_desfecho in ('rejeitada','procedente')),
  kit_completo_contestacao_desfecho_em timestamptz,
  kit_completo_contestacao_desfecho_por uuid references public.profiles(id),
  kit_completo_contestacao_desfecho_motivo text,
  excecao_motivo text,
  excecao_por uuid references public.profiles(id),
  primary key (campanha_id, profile_id),
  check (kit_completo_em is null or kit_padrao_em is not null),
  check (num_nulls(kit_completo_contestado_em,
                  kit_completo_contestado_por,
                  kit_completo_contestado_motivo) in (0,3)),
  check (num_nulls(kit_completo_contestacao_desfecho,
                  kit_completo_contestacao_desfecho_em,
                  kit_completo_contestacao_desfecho_por,
                  kit_completo_contestacao_desfecho_motivo) in (0,4)),
  check (kit_completo_contestacao_desfecho is null
         or kit_completo_contestado_em is not null),
  check ((kit_completo_em is null) = (kit_completo_via is null)),
  check (
    (kit_completo_via is distinct from 'excecao'
     and excecao_motivo is null and excecao_por is null)
    or (kit_completo_via = 'excecao'
        and excecao_motivo is not null and excecao_por is not null)
  ),
  check (num_nulls(excecao_motivo, excecao_por) in (0,2))
);

-- snapshot S0 congelado no D0: passos/números devidos por dupla/participante.
create table public.campanha_estoque (
  campanha_id text not null,
  profile_id uuid not null,
  dupla_id uuid not null references public.duplas(id),
  numero smallint not null check (numero between 1 and 24),
  criado_em timestamptz not null default now(),
  primary key (campanha_id, profile_id, dupla_id, numero),
  foreign key (campanha_id, profile_id)
    references public.campanha_participantes(campanha_id, profile_id)
);
create index campanha_estoque_dupla_idx
  on public.campanha_estoque(campanha_id, dupla_id, numero);

-- ledger append-only/monotônico de pontos; origem fechada derivado|excecao.
create table public.campanha_pontos (
  id bigint generated always as identity primary key,
  campanha_id text not null,
  profile_id uuid not null,
  chave text not null,
  pontos smallint not null check (pontos > 0),
  origem text not null check (origem in ('derivado','excecao')),
  criado_em timestamptz not null default now(),
  unique(campanha_id, profile_id, chave),
  foreign key (campanha_id, profile_id)
    references public.campanha_participantes(campanha_id, profile_id)
);

-- regularização de período ("anistia" é termo interno; C20 = 300 caracteres).
create table public.campanha_anistias (
  id uuid primary key default gen_random_uuid(),
  campanha_id text not null references public.campanhas(id),
  dupla_id uuid not null references public.duplas(id),
  participante_id uuid not null references public.profiles(id),
  numeros smallint[] not null,
  encontros_declarados integer not null check (encontros_declarados >= 0),
  declarados_estimativa boolean not null,
  resumo text check (resumo is null or char_length(resumo) <= 300),
  combinado text check (combinado is null or char_length(combinado) <= 300),
  texto_purgado_em timestamptz,
  criado_por uuid not null references public.profiles(id),
  criado_em timestamptz not null default now(),
  anulada_em timestamptz,
  anulada_por uuid references public.profiles(id),
  anulada_motivo text,
  foreign key (campanha_id, participante_id)
    references public.campanha_participantes(campanha_id, profile_id),
  check (array_length(numeros, 1) is not null
         and array_position(numeros, null) is null
         and numeros <@ array[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24]::smallint[]),
  check (texto_purgado_em is null or (resumo is null and combinado is null)),
  check (
    texto_purgado_em is not null
    or (resumo is not null and combinado is not null
        and char_length(resumo) between 20 and 300
        and char_length(combinado) between 10 and 300)
  ),
  check (num_nulls(anulada_em, anulada_por, anulada_motivo) in (0,3))
);
create unique index campanha_anistias_viva_uk
  on public.campanha_anistias(campanha_id, dupla_id)
  where anulada_em is null;
create index campanha_anistias_revisao_idx
  on public.campanha_anistias(campanha_id, criado_em)
  where anulada_em is null;
create index campanha_anistias_participante_idx
  on public.campanha_anistias(campanha_id, participante_id);

-- entrega física única por pessoa/campanha, no maior nível elegível (D1).
create table public.campanha_entregas (
  campanha_id text not null,
  profile_id uuid not null,
  status text not null default 'pendente' check (status in (
    'pendente','entregue','bloqueada','ajuste_operacional')),
  kit_entregue text check (kit_entregue in ('padrao','completo')),
  entregue_em timestamptz,
  entregue_por uuid references public.profiles(id),
  obs text check (obs is null or char_length(obs) <= 200),
  kit_consumido_em timestamptz,
  rebaixado_para_padrao_em timestamptz,
  rebaixado_motivo text
    check (rebaixado_motivo is null or char_length(rebaixado_motivo) <= 200),
  atualizado_em timestamptz not null default now(),
  primary key (campanha_id, profile_id),
  foreign key (campanha_id, profile_id)
    references public.campanha_participantes(campanha_id, profile_id),
  check ((entregue_em is null) = (kit_entregue is null)),
  check ((kit_consumido_em is null) = (entregue_em is null)),
  check (num_nulls(entregue_em, entregue_por) in (0,2)),
  check (num_nulls(rebaixado_para_padrao_em, rebaixado_motivo) in (0,2))
);

-- D03 — eventos de entrega append-only. criado_por obrigatório para evento
-- humano; nulo só nos eventos automáticos do job (trava_padrao/trava_completo).
create table public.campanha_entrega_eventos (
  id bigint generated always as identity primary key,
  campanha_id text not null,
  profile_id uuid not null,
  tipo text not null check (tipo in (
    'trava_padrao','trava_completo','entrega','bloqueio','desbloqueio',
    'ajuste_operacional','rebaixamento','reversao_rebaixamento')),
  kit text check (kit in ('padrao','completo')),
  status text check (status in (
    'pendente','entregue','bloqueada','ajuste_operacional')),
  obs text check (obs is null or char_length(obs) <= 200),
  criado_por uuid references public.profiles(id),
  criado_em timestamptz not null default now(),
  foreign key (campanha_id, profile_id)
    references public.campanha_entregas(campanha_id, profile_id),
  check (criado_por is not null or tipo in ('trava_padrao','trava_completo'))
);
create index campanha_entrega_eventos_participante_idx
  on public.campanha_entrega_eventos(campanha_id, profile_id, criado_em);

-- D05 — pool físico único por campanha (40 kits). Auditoria da definição vai
-- em campanha_config_eventos; consumo = count(kit_consumido_em) nas entregas.
create table public.campanha_kits_estoque (
  campanha_id text primary key references public.campanhas(id),
  quantidade_inicial integer not null check (quantidade_inicial >= 0)
);

-- D06 — cobertura explícita de números regularizados para dupla sucessora.
-- Sem campanha_id: a campanha vem de origem_anistia_id -> campanha_anistias.
create table public.campanha_rematch_coberturas (
  id uuid primary key default gen_random_uuid(),
  origem_anistia_id uuid not null references public.campanha_anistias(id),
  dupla_id uuid not null references public.duplas(id),
  numero smallint not null check (numero between 1 and 24),
  motivo text not null check (char_length(motivo) between 3 and 200),
  aprovado_por uuid not null references public.profiles(id),
  aprovado_em timestamptz not null default now(),
  revogado_em timestamptz,
  revogado_por uuid references public.profiles(id),
  revogado_motivo text,
  check (num_nulls(revogado_em, revogado_por, revogado_motivo) in (0,3))
);
create unique index campanha_rematch_coberturas_viva_uk
  on public.campanha_rematch_coberturas(dupla_id, numero)
  where revogado_em is null;
create index campanha_rematch_coberturas_origem_idx
  on public.campanha_rematch_coberturas(origem_anistia_id);

-- ============================================================================
-- 2) RLS, REVOKES E GRANTS DE TABELAS (D08/D09/D10)
-- ============================================================================

alter table public.campanhas enable row level security;
alter table public.campanha_config_eventos enable row level security;
alter table public.campanha_participantes enable row level security;
alter table public.campanha_estoque enable row level security;
alter table public.campanha_pontos enable row level security;
alter table public.campanha_anistias enable row level security;
alter table public.campanha_entregas enable row level security;
alter table public.campanha_entrega_eventos enable row level security;
alter table public.campanha_kits_estoque enable row level security;
alter table public.campanha_rematch_coberturas enable row level security;

-- tabelas-base: nenhum acesso direto de cliente; sem policy de escrita.
revoke all on public.campanhas, public.campanha_config_eventos,
  public.campanha_participantes, public.campanha_estoque, public.campanha_pontos,
  public.campanha_anistias, public.campanha_entregas, public.campanha_entrega_eventos,
  public.campanha_kits_estoque, public.campanha_rematch_coberturas
  from public, anon, authenticated, service_role;

-- leitura direta mínima de authenticated: config da campanha e o próprio
-- ledger. O restante sai por view/RPC de recorte.
grant select on public.campanhas, public.campanha_pontos to authenticated;

-- leitura explícita do service_role em todas as tabelas, inclusive
-- campanha_config_eventos (D09). Escrita continua só por RPC definer.
grant select on public.campanhas, public.campanha_config_eventos,
  public.campanha_participantes, public.campanha_estoque, public.campanha_pontos,
  public.campanha_anistias, public.campanha_entregas, public.campanha_entrega_eventos,
  public.campanha_kits_estoque, public.campanha_rematch_coberturas
  to service_role;

create policy campanhas_select on public.campanhas
  for select to authenticated using (true);
create policy campanha_pontos_select on public.campanha_pontos
  for select to authenticated
  using (profile_id = public.my_profile_id() or public.my_role() = 'coordenacao');

-- ============================================================================
-- 3) VIEWS SECURITY BARRIER (D08/D10 — C11: sem view de supervisão)
-- ============================================================================
-- Cada view tem revoke all antes de grant select; o filtro de papel fica no
-- corpo (o owner da view enxerga a base, quem chama é filtrado por my_*).

create or replace view public.campanha_participante_proprio
  with (security_barrier=true) as
select p.campanha_id, p.profile_id, p.trilha, p.s0,
       p.kit_padrao_em, p.kit_completo_em, p.kit_completo_via,
       p.kit_completo_pendente_desde,
       (p.kit_completo_contestado_em is not null
        and p.kit_completo_contestacao_desfecho is null) as em_revisao,
       e.status as entrega_status,
       e.kit_entregue as entrega_kit,
       e.entregue_em
  from public.campanha_participantes p
  left join public.campanha_entregas e
    on e.campanha_id = p.campanha_id and e.profile_id = p.profile_id
 where p.profile_id = public.my_profile_id();

create or replace view public.campanha_painel_coordenacao
  with (security_barrier=true) as
select * from public.campanha_participantes
 where public.my_role() = 'coordenacao';

create or replace view public.campanha_anistias_coordenacao
  with (security_barrier=true) as
select * from public.campanha_anistias
 where public.my_role() = 'coordenacao';

create or replace view public.campanha_entregas_coordenacao
  with (security_barrier=true) as
select * from public.campanha_entregas
 where public.my_role() = 'coordenacao';

create or replace view public.campanha_entrega_eventos_coordenacao
  with (security_barrier=true) as
select * from public.campanha_entrega_eventos
 where public.my_role() = 'coordenacao';

-- recorte do participante: sem motivo/autor de anulação ou contestação.
create or replace view public.campanha_anistias_participante
  with (security_barrier=true) as
select id, campanha_id, dupla_id, participante_id, numeros,
       encontros_declarados, declarados_estimativa, resumo, combinado,
       texto_purgado_em, criado_em,
       (anulada_em is not null) as anulada
  from public.campanha_anistias
 where participante_id = public.my_profile_id();

create or replace view public.campanha_config_eventos_coordenacao
  with (security_barrier=true) as
select * from public.campanha_config_eventos
 where public.my_role() = 'coordenacao';

revoke all on public.campanha_participante_proprio,
  public.campanha_painel_coordenacao, public.campanha_anistias_coordenacao,
  public.campanha_entregas_coordenacao, public.campanha_entrega_eventos_coordenacao,
  public.campanha_anistias_participante, public.campanha_config_eventos_coordenacao
  from public, anon, authenticated;
grant select on public.campanha_participante_proprio,
  public.campanha_painel_coordenacao, public.campanha_anistias_coordenacao,
  public.campanha_entregas_coordenacao, public.campanha_entrega_eventos_coordenacao,
  public.campanha_anistias_participante, public.campanha_config_eventos_coordenacao
  to authenticated;

-- ============================================================================
-- 4) HELPERS INTERNOS DE AUTORIZAÇÃO E COBERTURA (D14/D16/D17/D18/D20/D24)
-- ============================================================================

-- D14 — canal do chamador das RPCs operacionais. Retorna ator_canal para o
-- evento de configuração. Regras: JWT authenticated exige coordenação;
-- JWT service_role libera caminho de job/operação; sem JWT só passa SQL
-- administrativo (session_user postgres/supabase_admin — session_user, não
-- current_user, que dentro de definer vira o owner da função); demais negado.
create or replace function public.campanha_assert_operacional()
returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  v_jwt_role text := coalesce(
    (nullif(current_setting('request.jwt.claims', true), '')::json) ->> 'role', '');
begin
  if v_jwt_role = 'authenticated' then
    if public.my_role() is distinct from 'coordenacao' then
      raise exception 'Operação exclusiva da coordenação.';
    end if;
    return 'authenticated';
  elsif v_jwt_role = 'service_role' then
    return 'service_role';
  elsif v_jwt_role = '' then
    if session_user in ('postgres', 'supabase_admin') then
      return 'sql_sem_jwt';
    end if;
    raise exception 'Sem permissão: canal administrativo não reconhecido.';
  end if;
  raise exception 'Sem permissão para operação da campanha.';
end;
$$;

-- Coordenação com ator identificado: usada nas RPCs que carimbam campos
-- *_por NOT NULL (anular, contestar, rejeitar, exceção, entregas, rematch).
-- Canais sem profile real não podem assinar ator e caem no erro.
create or replace function public.campanha_assert_coordenacao()
returns void
language plpgsql stable security definer set search_path = '' as $$
declare
  v_jwt_role text := coalesce(
    (nullif(current_setting('request.jwt.claims', true), '')::json) ->> 'role', '');
begin
  if v_jwt_role = 'authenticated'
     and public.my_role() = 'coordenacao'
     and public.my_profile_id() is not null then
    return;
  end if;
  raise exception 'Operação exclusiva da coordenação.';
end;
$$;

-- Canal do job/service: service_role por JWT ou SQL administrativo sem JWT.
-- Usada nas funções internas do tick (D0, travas, crédito, consolidação,
-- telemetria server-side).
create or replace function public.campanha_assert_service()
returns void
language plpgsql stable security definer set search_path = '' as $$
declare
  v_jwt_role text := coalesce(
    (nullif(current_setting('request.jwt.claims', true), '')::json) ->> 'role', '');
begin
  if v_jwt_role = 'service_role'
     or (v_jwt_role = '' and session_user in ('postgres', 'supabase_admin')) then
    return;
  end if;
  raise exception 'Função interna restrita ao job da campanha.';
end;
$$;

-- resolvedor de envio: a única campanha ativa dentro da janela (dia civil BRT).
create or replace function public.campanha_resolver_envio()
returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  v_id text;
begin
  select c.id into v_id
    from public.campanhas c
   where c.ativa
     and (now() at time zone 'America/Sao_Paulo')::date between c.inicio and c.fim
   limit 1;
  if v_id is null then
    raise exception 'Nenhuma campanha ativa dentro da janela de envio.';
  end if;
  return v_id;
end;
$$;

-- resolvedor operacional: valida existência; nunca depende de `ativa`.
create or replace function public.campanha_resolver_operacional(p_campanha text)
returns text
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_campanha is null or btrim(p_campanha) = '' then
    raise exception 'Campanha não informada.';
  end if;
  if not exists (select 1 from public.campanhas c where c.id = p_campanha) then
    raise exception 'Campanha não encontrada.';
  end if;
  return p_campanha;
end;
$$;

-- D16 — overlay operacional agnóstico de campanha: anistias vivas da própria
-- dupla (qualquer campanha) + coberturas de rematch vivas da dupla cuja
-- anistia de origem está viva. Pré ou pós-D0 tanto faz: quem decide o efeito
-- no kit é campanha_rematch_numeros_kit, não esta função. Nunca lança erro.
create or replace function public.anistia_numeros_cobertos(p_dupla uuid)
returns smallint[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(distinct n order by n), '{}'::smallint[])
    from (
      select unnest(a.numeros) as n
        from public.campanha_anistias a
       where a.dupla_id = p_dupla
         and a.anulada_em is null
      union
      select c.numero as n
        from public.campanha_rematch_coberturas c
        join public.campanha_anistias o on o.id = c.origem_anistia_id
       where c.dupla_id = p_dupla
         and c.revogado_em is null
         and o.anulada_em is null
    ) t;
$$;

-- duplas do participante + cadeia de sucessoras por remanejada_de, com
-- proteção contra ciclo. Usada no token N1 e na regra 16/12 do jovem.
create or replace function public.campanha_duplas_afetadas(p_profile uuid)
returns setof uuid
language sql stable security definer set search_path = '' as $$
  with recursive linha as (
    select d.id, array[d.id] as caminho
      from public.duplas d
     where d.mentor_id = p_profile
        or d.mentorado_id in (
             select m.id from public.mentorados m
              where m.profile_id = p_profile)
    union
    select d.id, array[d.id] as caminho
      from public.duplas d
     where d.id in (select e.dupla_id from public.campanha_estoque e
                     where e.profile_id = p_profile)
    union
    select s.id, l.caminho || s.id
      from public.duplas s
      join linha l on s.remanejada_de = l.id
     where not s.id = any(l.caminho)
  )
  select id from linha;
$$;

-- números com fato real na dupla: encontro realizado + números cobertos por
-- registros.cobertura de encontro realizado (sessão combinada da 0226).
create or replace function public.campanha_numeros_realizados(p_dupla uuid)
returns smallint[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(distinct n order by n), '{}'::smallint[])
    from (
      select e.numero as n
        from public.encontros e
       where e.dupla_id = p_dupla
         and e.status = 'realizado'
      union
      select unnest(r.cobertura) as n
        from public.registros r
        join public.encontros e2 on e2.id = r.encontro_id
       where e2.dupla_id = p_dupla
         and e2.status = 'realizado'
      union
      select unnest(av.cobertura) as n
        from public.avaliacoes_encontro av
        join public.encontros e3 on e3.id = av.encontro_id
       where e3.dupla_id = p_dupla
         and e3.status = 'realizado'
    ) t;
$$;

-- fonte única prévia/envio (N3/N12): estoque congelado menos fatos reais e
-- menos números já cobertos por anistia viva ou cobertura de rematch viva.
create or replace function public.campanha_anistia_calcular_numeros(
  p_campanha text, p_dupla uuid)
returns smallint[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(distinct e.numero order by e.numero), '{}'::smallint[])
    from public.campanha_estoque e
   where e.campanha_id = p_campanha
     and e.dupla_id = p_dupla
     and not e.numero = any(public.campanha_numeros_realizados(p_dupla))
     and not e.numero = any(public.anistia_numeros_cobertos(p_dupla));
$$;

-- D17 — efeito de kit: {} fora de jovem participante; para jovem, números de
-- coberturas vivas da dupla com origem viva, inclusive de campanha anterior. Mentor/adulto
-- nunca recebe efeito de cobertura pós-D0 em kit.
create or replace function public.campanha_rematch_numeros_kit(
  p_campanha text, p_profile uuid, p_dupla uuid)
returns smallint[]
language sql stable security definer set search_path = '' as $$
  select case
    when exists (
      select 1 from public.campanha_participantes p
       where p.campanha_id = p_campanha
         and p.profile_id = p_profile
         and p.trilha = 'jovem'
    ) then coalesce((
      select array_agg(distinct c.numero order by c.numero)
        from public.campanha_rematch_coberturas c
        join public.campanha_anistias o on o.id = c.origem_anistia_id
       where c.dupla_id = p_dupla
         and c.revogado_em is null
         and o.anulada_em is null
    ), '{}'::smallint[])
    else '{}'::smallint[]
  end;
$$;

-- D18 — vínculo para contestação/liberação: anistia viva da campanha em dupla
-- do participante (mentor ou jovem da dupla), ou participante jovem de dupla
-- sucessora com cobertura viva cuja origem está viva. Sem mentor da sucessora.
create or replace function public.campanha_participante_tem_regularizacao_viva(
  p_campanha text, p_profile uuid)
returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
      from public.campanha_anistias a
      join public.duplas d on d.id = a.dupla_id
      left join public.mentorados m on m.id = d.mentorado_id
     where a.campanha_id = p_campanha
       and a.anulada_em is null
       and (d.mentor_id = p_profile or m.profile_id = p_profile)
  ) or exists (
    select 1
      from public.campanha_participantes jp
      join public.mentorados m on m.profile_id = jp.profile_id
      join public.duplas d on d.mentorado_id = m.id
      join public.campanha_rematch_coberturas c on c.dupla_id = d.id
      join public.campanha_anistias o on o.id = c.origem_anistia_id
     where jp.campanha_id = p_campanha
       and jp.profile_id = p_profile
       and jp.trilha = 'jovem'
       and c.revogado_em is null
       and o.anulada_em is null
  );
$$;


-- campanha onde a cobertura de rematch produz efeito de kit: a participação
-- mais recente do jovem da sucessora ainda não liberada. Não é a campanha da
-- anistia de origem, que pode ser anterior (decisão cross-campaign).
create or replace function public.campanha_rematch_campanha_efeito(p_dupla uuid)
returns text
language sql stable security definer set search_path = '' as $$
  select p.campanha_id
    from public.duplas d
    join public.mentorados m on m.id = d.mentorado_id
    join public.campanha_participantes p on p.profile_id = m.profile_id
    join public.campanhas c on c.id = p.campanha_id
   where d.id = p_dupla
     and p.trilha = 'jovem'
     and c.entrega_liberada_em is null
   order by c.inicio desc, c.id desc
   limit 1;
$$;

-- D24 — fail-fast do token N1: falha se houve mutação de anistia/cobertura
-- que afete o participante (suas duplas e sucessoras) depois do cutoff do job.
create or replace function public.campanha_assert_token_n1(
  p_campanha text, p_profile uuid, p_avaliado_em timestamptz)
returns void
language plpgsql stable security definer set search_path = '' as $$
declare
  v_duplas uuid[] := array(select public.campanha_duplas_afetadas(p_profile));
begin
  if p_avaliado_em is null then
    raise exception 'Cutoff da avaliação não informado.';
  end if;
  if exists (
    select 1 from public.campanha_anistias a
     where a.dupla_id = any(v_duplas)
       and greatest(a.criado_em, coalesce(a.anulada_em, '-infinity'::timestamptz))
             > p_avaliado_em
  ) or exists (
    select 1
      from public.campanha_rematch_coberturas c
      join public.campanha_anistias o on o.id = c.origem_anistia_id
     where (c.dupla_id = any(v_duplas) or o.dupla_id = any(v_duplas))
       and greatest(c.aprovado_em, coalesce(c.revogado_em, '-infinity'::timestamptz))
             > p_avaliado_em
  ) then
    raise exception 'Avaliação desatualizada: houve mutação de regularização ou cobertura depois do cutoff da rodada. O job precisa reavaliar.';
  end if;
end;
$$;

-- D20 — helper único de revogação (manual ou automática por anulação). FOR
-- UPDATE na cobertura; idempotente; para jovem participante da sucessora faz
-- touch N1 e, se houver conquista por regra com entrega pendente, bloqueia a
-- entrega com evento 'bloqueio' na mesma transação.
create or replace function public.campanha_rematch_cobertura_revogar_interno(
  p_id uuid, p_motivo text, p_actor uuid)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_cob public.campanha_rematch_coberturas%rowtype;
  v_camp text;
  v_p public.campanha_participantes%rowtype;
  v_e public.campanha_entregas%rowtype;
begin
  select * into v_cob
    from public.campanha_rematch_coberturas c
   where c.id = p_id
   for update;
  if not found then
    raise exception 'Cobertura não encontrada.';
  end if;
  if v_cob.revogado_em is not null then
    return; -- já revogada: repetição não sobrescreve autor/motivo
  end if;

  v_camp := public.campanha_rematch_campanha_efeito(v_cob.dupla_id);

  update public.campanha_rematch_coberturas c
     set revogado_em = now(),
         revogado_por = p_actor,
         revogado_motivo = p_motivo
   where c.id = p_id;

  -- jovem participante da dupla sucessora desta campanha, se existir
  select p.* into v_p
    from public.campanha_participantes p
   where p.campanha_id = v_camp
     and p.trilha = 'jovem'
     and p.profile_id = (
           select m.profile_id
             from public.duplas d
             join public.mentorados m on m.id = d.mentorado_id
            where d.id = v_cob.dupla_id)
   for update;
  if not found then
    return;
  end if;

  -- touch N1: update de serialização ordena a corrida com a trava do job
  update public.campanha_participantes p
     set kit_completo_pendente_desde = p.kit_completo_pendente_desde
   where p.campanha_id = v_p.campanha_id
     and p.profile_id = v_p.profile_id;

  if v_p.kit_completo_em is not null and v_p.kit_completo_via = 'regra' then
    select e.* into v_e
      from public.campanha_entregas e
     where e.campanha_id = v_p.campanha_id
       and e.profile_id = v_p.profile_id
     for update;
    if found and v_e.status = 'pendente' then
      update public.campanha_entregas e
         set status = 'bloqueada'
       where e.campanha_id = v_p.campanha_id
         and e.profile_id = v_p.profile_id;
      insert into public.campanha_entrega_eventos
        (campanha_id, profile_id, tipo, status, obs, criado_por)
      values
        (v_p.campanha_id, v_p.profile_id, 'bloqueio', 'bloqueada',
         left(p_motivo, 200), p_actor);
    end if;
  end if;
end;
$$;

-- grants/revokes dos helpers (D36): internos ficam sem EXECUTE direto para
-- os três papéis; resolvedores/cálculo/cobertura usados pelo job recebem só
-- service_role.
revoke all on function public.campanha_assert_operacional(),
  public.campanha_assert_coordenacao(), public.campanha_assert_service(),
  public.campanha_resolver_envio(), public.campanha_resolver_operacional(text),
  public.anistia_numeros_cobertos(uuid), public.campanha_duplas_afetadas(uuid),
  public.campanha_numeros_realizados(uuid),
  public.campanha_anistia_calcular_numeros(text,uuid),
  public.campanha_rematch_numeros_kit(text,uuid,uuid),
  public.campanha_participante_tem_regularizacao_viva(text,uuid),
  public.campanha_rematch_campanha_efeito(uuid),
  public.campanha_assert_token_n1(text,uuid,timestamptz),
  public.campanha_rematch_cobertura_revogar_interno(uuid,text,uuid)
  from public, anon, authenticated, service_role;

grant execute on function public.campanha_resolver_envio(),
  public.campanha_resolver_operacional(text),
  public.anistia_numeros_cobertos(uuid),
  public.campanha_anistia_calcular_numeros(text,uuid)
  to service_role;

-- ============================================================================
-- 5) GUARDS/TRIGGERS ANTI-ESCRITA DIRETA E APPEND-ONLY (D31/D32)
-- ============================================================================
-- Padrão: triggers security invoker + search_path vazio. O guard compara
-- current_user com o DONO da tabela (pg_get_userbyid(relowner) via TG_RELID):
-- dentro de função security definer current_user é o owner da função — o
-- mesmo owner das tabelas — então a escrita via RPC definer passa, e a
-- escrita direta de authenticated/service_role/anon falha. DELETE em fatos
-- falha sempre (D31); expurgo futuro usa UPDATE-purge, nunca delete físico.

-- guard genérico: delete sempre falha; insert/update só pelo owner da tabela.
create or replace function public.campanha_guard_owner()
returns trigger
language plpgsql security invoker set search_path = '' as $guard$
declare
  v_owner text;
begin
  if tg_op = 'DELETE' then
    raise exception 'Exclusão não é permitida nas tabelas da campanha.';
  end if;
  select pg_catalog.pg_get_userbyid(c.relowner) into v_owner
    from pg_catalog.pg_class c
   where c.oid = TG_RELID;
  if current_user is distinct from v_owner then
    raise exception 'Escrita direta não permitida: os fatos da campanha só mudam por RPC autorizada.';
  end if;
  return new;
end;
$guard$;

-- guard append-only: update/delete falham sempre; insert só pelo owner.
create or replace function public.campanha_guard_append_only()
returns trigger
language plpgsql security invoker set search_path = '' as $guard$
declare
  v_owner text;
begin
  if tg_op in ('UPDATE', 'DELETE') then
    raise exception 'Evento de campanha é append-only: correção acontece por evento novo, nunca por reescrita.';
  end if;
  select pg_catalog.pg_get_userbyid(c.relowner) into v_owner
    from pg_catalog.pg_class c
   where c.oid = TG_RELID;
  if current_user is distinct from v_owner then
    raise exception 'Escrita direta não permitida: eventos da campanha só nascem por RPC autorizada.';
  end if;
  return new;
end;
$guard$;

-- campanhas: carimbos únicos e consolidação monotônica.
create or replace function public.campanha_guard_campanhas()
returns trigger
language plpgsql security invoker set search_path = '' as $guard$
begin
  if old.d0_em is not null and new.d0_em is distinct from old.d0_em then
    raise exception 'd0_em é imutável depois de carimbado.';
  end if;
  if old.entrega_liberada_em is not null
     and new.entrega_liberada_em is distinct from old.entrega_liberada_em then
    raise exception 'entrega_liberada_em é imutável depois de carimbado.';
  end if;
  if old.ultima_consolidacao_em is not null
     and new.ultima_consolidacao_em is not null
     and new.ultima_consolidacao_em < old.ultima_consolidacao_em then
    raise exception 'ultima_consolidacao_em não pode retroceder.';
  end if;
  return new;
end;
$guard$;

-- participantes: insert só antes do D0; trilha/s0 congelados no D0; marcos
-- de kit, contestação, desfecho e exceção gravados uma única vez.
create or replace function public.campanha_guard_participantes()
returns trigger
language plpgsql security invoker set search_path = '' as $guard$
declare
  v_d0 timestamptz;
begin
  select c.d0_em into v_d0
    from public.campanhas c where c.id = new.campanha_id;
  if tg_op = 'INSERT' then
    if v_d0 is not null then
      raise exception 'Snapshot congelado: não existe inclusão de participante depois do D0.';
    end if;
    return new;
  end if;
  if v_d0 is not null
     and (new.trilha is distinct from old.trilha
          or new.s0 is distinct from old.s0) then
    raise exception 'trilha e s0 são congelados no D0.';
  end if;
  if (old.kit_padrao_em is not null
        and new.kit_padrao_em is distinct from old.kit_padrao_em)
     or (old.kit_completo_em is not null
        and new.kit_completo_em is distinct from old.kit_completo_em)
     or (old.kit_completo_via is not null
        and new.kit_completo_via is distinct from old.kit_completo_via)
     or (old.kit_completo_contestado_em is not null
        and (new.kit_completo_contestado_em is distinct from old.kit_completo_contestado_em
             or new.kit_completo_contestado_por is distinct from old.kit_completo_contestado_por
             or new.kit_completo_contestado_motivo is distinct from old.kit_completo_contestado_motivo))
     or (old.kit_completo_contestacao_desfecho_em is not null
        and (new.kit_completo_contestacao_desfecho is distinct from old.kit_completo_contestacao_desfecho
             or new.kit_completo_contestacao_desfecho_em is distinct from old.kit_completo_contestacao_desfecho_em
             or new.kit_completo_contestacao_desfecho_por is distinct from old.kit_completo_contestacao_desfecho_por
             or new.kit_completo_contestacao_desfecho_motivo is distinct from old.kit_completo_contestacao_desfecho_motivo))
     or (old.excecao_por is not null
        and (new.excecao_por is distinct from old.excecao_por
             or new.excecao_motivo is distinct from old.excecao_motivo)) then
    raise exception 'Marcos de kit, contestação e exceção são gravados uma única vez.';
  end if;
  return new;
end;
$guard$;

-- estoque do snapshot: insert só antes do D0; linha nunca editada.
create or replace function public.campanha_guard_estoque()
returns trigger
language plpgsql security invoker set search_path = '' as $guard$
declare
  v_d0 timestamptz;
begin
  if tg_op = 'INSERT' then
    select c.d0_em into v_d0
      from public.campanhas c where c.id = new.campanha_id;
    if v_d0 is not null then
      raise exception 'O estoque do snapshot é congelado no D0.';
    end if;
    return new;
  end if;
  raise exception 'Linhas do snapshot de estoque são imutáveis.';
end;
$guard$;

-- anistias: identidade e números imutáveis; anulação única; texto só sai
-- para NULL junto com texto_purgado_em (expurgo de retenção).
create or replace function public.campanha_guard_anistias()
returns trigger
language plpgsql security invoker set search_path = '' as $guard$
begin
  if tg_op = 'INSERT' then
    return new;
  end if;
  if new.campanha_id is distinct from old.campanha_id
     or new.dupla_id is distinct from old.dupla_id
     or new.participante_id is distinct from old.participante_id
     or new.numeros is distinct from old.numeros
     or new.encontros_declarados is distinct from old.encontros_declarados
     or new.declarados_estimativa is distinct from old.declarados_estimativa
     or new.criado_por is distinct from old.criado_por
     or new.criado_em is distinct from old.criado_em then
    raise exception 'Campos identitários da regularização são imutáveis.';
  end if;
  if old.anulada_em is not null
     and (new.anulada_em is distinct from old.anulada_em
          or new.anulada_por is distinct from old.anulada_por
          or new.anulada_motivo is distinct from old.anulada_motivo) then
    raise exception 'A anulação é gravada uma única vez.';
  end if;
  if (new.resumo is distinct from old.resumo
      or new.combinado is distinct from old.combinado)
     and not (new.resumo is null and new.combinado is null
              and new.texto_purgado_em is not null) then
    raise exception 'O texto da regularização só pode ser purgado, nunca reescrito.';
  end if;
  return new;
end;
$guard$;

-- entregas: consumo físico e nível imutáveis; máquina de transições.
create or replace function public.campanha_guard_entregas()
returns trigger
language plpgsql security invoker set search_path = '' as $guard$
begin
  if tg_op = 'INSERT' then
    return new;
  end if;
  if (old.kit_consumido_em is not null
        and new.kit_consumido_em is distinct from old.kit_consumido_em)
     or (old.entregue_em is not null
        and new.entregue_em is distinct from old.entregue_em)
     or (old.kit_entregue is not null
        and new.kit_entregue is distinct from old.kit_entregue) then
    raise exception 'Consumo e nível da entrega são imutáveis depois de gravados.';
  end if;
  if new.status is distinct from old.status
     and not (
       (old.status = 'pendente' and new.status in ('entregue', 'bloqueada'))
       or (old.status = 'bloqueada' and new.status = 'pendente')
       or (old.status = 'entregue' and new.status = 'ajuste_operacional')
       or (old.status = 'ajuste_operacional' and new.status = 'entregue')
     ) then
    raise exception 'Transição de entrega inválida: % -> %.', old.status, new.status;
  end if;
  new.atualizado_em := now();
  return new;
end;
$guard$;

-- coberturas: aprovação imutável; só a revogação evolui, uma única vez.
create or replace function public.campanha_guard_coberturas()
returns trigger
language plpgsql security invoker set search_path = '' as $guard$
begin
  if tg_op = 'INSERT' then
    return new;
  end if;
  if new.origem_anistia_id is distinct from old.origem_anistia_id
     or new.dupla_id is distinct from old.dupla_id
     or new.numero is distinct from old.numero
     or new.motivo is distinct from old.motivo
     or new.aprovado_por is distinct from old.aprovado_por
     or new.aprovado_em is distinct from old.aprovado_em then
    raise exception 'A cobertura aprovada é imutável; apenas a revogação evolui.';
  end if;
  if old.revogado_em is not null
     and (new.revogado_em is distinct from old.revogado_em
          or new.revogado_por is distinct from old.revogado_por
          or new.revogado_motivo is distinct from old.revogado_motivo) then
    raise exception 'A revogação é gravada uma única vez.';
  end if;
  return new;
end;
$guard$;

-- vínculo dos triggers. O guard de owner cobre insert/update/delete
-- (delete falha sempre); os guards de campo cobrem update (e insert onde
-- exigem D0 nulo). Em anistias/entregas/coberturas o mesmo par vale.
create trigger campanhas_guard_owner
  before insert or update or delete on public.campanhas
  for each row execute function public.campanha_guard_owner();
create trigger campanhas_guard_campos
  before update on public.campanhas
  for each row execute function public.campanha_guard_campanhas();

create trigger campanha_config_eventos_append_only
  before insert or update or delete on public.campanha_config_eventos
  for each row execute function public.campanha_guard_append_only();

create trigger campanha_participantes_guard_owner
  before insert or update or delete on public.campanha_participantes
  for each row execute function public.campanha_guard_owner();
create trigger campanha_participantes_guard_campos
  before insert or update on public.campanha_participantes
  for each row execute function public.campanha_guard_participantes();

create trigger campanha_estoque_guard_owner
  before insert or update or delete on public.campanha_estoque
  for each row execute function public.campanha_guard_owner();
create trigger campanha_estoque_guard_campos
  before insert or update on public.campanha_estoque
  for each row execute function public.campanha_guard_estoque();

create trigger campanha_pontos_append_only
  before insert or update or delete on public.campanha_pontos
  for each row execute function public.campanha_guard_append_only();

create trigger campanha_anistias_guard_owner
  before insert or update or delete on public.campanha_anistias
  for each row execute function public.campanha_guard_owner();
create trigger campanha_anistias_guard_campos
  before update on public.campanha_anistias
  for each row execute function public.campanha_guard_anistias();

create trigger campanha_entregas_guard_owner
  before insert or update or delete on public.campanha_entregas
  for each row execute function public.campanha_guard_owner();
create trigger campanha_entregas_guard_campos
  before update on public.campanha_entregas
  for each row execute function public.campanha_guard_entregas();

create trigger campanha_entrega_eventos_append_only
  before insert or update or delete on public.campanha_entrega_eventos
  for each row execute function public.campanha_guard_append_only();

create trigger campanha_kits_estoque_guard_owner
  before insert or update or delete on public.campanha_kits_estoque
  for each row execute function public.campanha_guard_owner();

create trigger campanha_rematch_coberturas_guard_owner
  before insert or update or delete on public.campanha_rematch_coberturas
  for each row execute function public.campanha_guard_owner();
create trigger campanha_rematch_coberturas_guard_campos
  before update on public.campanha_rematch_coberturas
  for each row execute function public.campanha_guard_coberturas();

revoke all on function public.campanha_guard_owner(),
  public.campanha_guard_append_only(), public.campanha_guard_campanhas(),
  public.campanha_guard_participantes(), public.campanha_guard_estoque(),
  public.campanha_guard_anistias(), public.campanha_guard_entregas(),
  public.campanha_guard_coberturas()
  from public, anon, authenticated, service_role;

-- ============================================================================
-- 6) RPCs OPERACIONAIS DE CONFIGURAÇÃO/BOOTSTRAP/ESTOQUE/D0 (D05/D11–D15)
-- ============================================================================

-- validação compartilhada: exatamente as 3 chaves booleanas de superfície.
create or replace function public.campanha_assert_superficies(p_superficies jsonb)
returns void
language plpgsql immutable security definer set search_path = '' as $body$
begin
  if p_superficies is null
     or jsonb_typeof(p_superficies) <> 'object'
     or (select array_agg(k order by k) from jsonb_object_keys(p_superficies) k)
          is distinct from '{equipe,estudio3d,jovem}'::text[] then
    raise exception 'superficies precisa ter exatamente as chaves equipe, jovem e estudio3d.';
  end if;
  if jsonb_typeof(p_superficies -> 'equipe') <> 'boolean'
     or jsonb_typeof(p_superficies -> 'jovem') <> 'boolean'
     or jsonb_typeof(p_superficies -> 'estudio3d') <> 'boolean' then
    raise exception 'As três flags de superfície precisam ser booleanas.';
  end if;
end;
$body$;

-- D11 — cria a campanha com ativa=false ou atualiza configuração antes do D0.
create or replace function public.campanha_configurar(
  p_id text,
  p_inicio date,
  p_fim date,
  p_regra_versao text,
  p_superficies jsonb default '{"equipe":true,"jovem":true,"estudio3d":true}'::jsonb,
  p_motivo text default null
) returns void
language plpgsql security definer set search_path = '' as $body$
declare
  v_canal text := public.campanha_assert_operacional();
  v_camp public.campanhas%rowtype;
begin
  if p_id is null or btrim(p_id) = '' then
    raise exception 'O identificador da campanha é obrigatório.';
  end if;
  if p_inicio is null or p_fim is null or p_fim < p_inicio then
    raise exception 'Janela da campanha inválida: fim precisa ser maior ou igual ao início.';
  end if;
  if p_regra_versao is null or btrim(p_regra_versao) = '' then
    raise exception 'A versão da regra é obrigatória.';
  end if;
  perform public.campanha_assert_superficies(p_superficies);

  select * into v_camp
    from public.campanhas c where c.id = btrim(p_id)
   for update;
  if found then
    if v_camp.d0_em is not null then
      raise exception 'Configuração congelada: o D0 desta campanha já foi carimbado.';
    end if;
    update public.campanhas c
       set inicio = p_inicio,
           fim = p_fim,
           regra_versao = btrim(p_regra_versao),
           superficies = p_superficies
     where c.id = v_camp.id;
  else
    insert into public.campanhas (id, inicio, fim, regra_versao, superficies, ativa)
    values (btrim(p_id), p_inicio, p_fim, btrim(p_regra_versao), p_superficies, false);
  end if;

  insert into public.campanha_config_eventos
    (campanha_id, tipo, motivo, payload, criado_por, ator_canal)
  values
    (btrim(p_id), 'configuracao', left(p_motivo, 200),
     jsonb_build_object(
       'inicio', p_inicio, 'fim', p_fim,
       'regra_versao', btrim(p_regra_versao),
       'superficies', p_superficies),
     public.my_profile_id(), v_canal);
end;
$body$;

-- D12 — ativação: exige D0 carimbado, estoque definido e motivo 3–200.
create or replace function public.campanha_ativar(
  p_campanha text, p_motivo text
) returns void
language plpgsql security definer set search_path = '' as $body$
declare
  v_canal text := public.campanha_assert_operacional();
  v_camp public.campanhas%rowtype;
begin
  if p_motivo is null or char_length(btrim(p_motivo)) not between 3 and 200 then
    raise exception 'Motivo obrigatório, entre 3 e 200 caracteres.';
  end if;
  select * into v_camp
    from public.campanhas c where c.id = p_campanha
   for update;
  if not found then
    raise exception 'Campanha não encontrada.';
  end if;
  if v_camp.ativa then
    return; -- repetição exata é idempotente
  end if;
  if v_camp.d0_em is null then
    raise exception 'A campanha só pode ser ativada depois do D0 conferido.';
  end if;
  if not exists (
    select 1 from public.campanha_kits_estoque k
     where k.campanha_id = p_campanha
  ) then
    raise exception 'Defina o estoque de kits antes de ativar a campanha.';
  end if;
  update public.campanhas c set ativa = true where c.id = p_campanha;
  insert into public.campanha_config_eventos
    (campanha_id, tipo, motivo, payload, criado_por, ator_canal)
  values
    (p_campanha, 'ativacao', btrim(p_motivo),
     jsonb_build_object('ativa', true),
     public.my_profile_id(), v_canal);
end;
$body$;

-- D12 — kill switch operacional: pode ocorrer a qualquer momento e nunca
-- apaga conquistas, pontos, regularizações ou entregas.
create or replace function public.campanha_desativar(
  p_campanha text, p_motivo text
) returns void
language plpgsql security definer set search_path = '' as $body$
declare
  v_canal text := public.campanha_assert_operacional();
  v_camp public.campanhas%rowtype;
begin
  if p_motivo is null or char_length(btrim(p_motivo)) not between 3 and 200 then
    raise exception 'Motivo obrigatório, entre 3 e 200 caracteres.';
  end if;
  select * into v_camp
    from public.campanhas c where c.id = p_campanha
   for update;
  if not found then
    raise exception 'Campanha não encontrada.';
  end if;
  if not v_camp.ativa then
    return; -- repetição exata é idempotente
  end if;
  update public.campanhas c set ativa = false where c.id = p_campanha;
  insert into public.campanha_config_eventos
    (campanha_id, tipo, motivo, payload, criado_por, ator_canal)
  values
    (p_campanha, 'desativacao', btrim(p_motivo),
     jsonb_build_object('ativa', false),
     public.my_profile_id(), v_canal);
end;
$body$;

-- D13 — kill switch por superfície: liga/desliga jovem/estudio3d depois do
-- D0 sem deploy e sem UPDATE direto. Payload do evento só com as flags.
create or replace function public.campanha_superficies_definir(
  p_campanha text, p_superficies jsonb, p_motivo text
) returns void
language plpgsql security definer set search_path = '' as $body$
declare
  v_canal text := public.campanha_assert_operacional();
  v_camp public.campanhas%rowtype;
begin
  if p_motivo is null or char_length(btrim(p_motivo)) not between 3 and 200 then
    raise exception 'Motivo obrigatório, entre 3 e 200 caracteres.';
  end if;
  perform public.campanha_assert_superficies(p_superficies);
  select * into v_camp
    from public.campanhas c where c.id = p_campanha
   for update;
  if not found then
    raise exception 'Campanha não encontrada.';
  end if;
  update public.campanhas c
     set superficies = p_superficies
   where c.id = p_campanha;
  insert into public.campanha_config_eventos
    (campanha_id, tipo, motivo, payload, criado_por, ator_canal)
  values
    (p_campanha, 'superficies', btrim(p_motivo), p_superficies,
     public.my_profile_id(), v_canal);
end;
$body$;

-- D05 — definição do pool físico de kits: campanhas FOR SHARE -> estoque FOR
-- UPDATE; nunca abaixo do consumo já gravado; proibida após a liberação.
create or replace function public.campanha_kits_estoque_definir(
  p_campanha text, p_quantidade integer, p_motivo text default null
) returns void
language plpgsql security definer set search_path = '' as $body$
declare
  v_canal text := public.campanha_assert_operacional();
  v_camp public.campanhas%rowtype;
  v_k public.campanha_kits_estoque%rowtype;
  v_anterior integer;
  v_consumo integer;
  v_tem_estoque boolean;
begin
  if p_quantidade is null or p_quantidade < 0 then
    raise exception 'Quantidade inicial inválida.';
  end if;
  select * into v_camp
    from public.campanhas c where c.id = p_campanha
   for share;
  if not found then
    raise exception 'Campanha não encontrada.';
  end if;
  if v_camp.entrega_liberada_em is not null then
    raise exception 'O estoque não pode ser alterado depois da liberação das entregas.';
  end if;

  select * into v_k
    from public.campanha_kits_estoque k
   where k.campanha_id = p_campanha
   for update;
  v_tem_estoque := found;
  v_anterior := v_k.quantidade_inicial;

  select count(*) into v_consumo
    from public.campanha_entregas e
   where e.campanha_id = p_campanha
     and e.kit_consumido_em is not null;
  if p_quantidade < v_consumo then
    raise exception 'Quantidade inicial não pode ficar abaixo do consumo já registrado (%).', v_consumo;
  end if;

  if v_tem_estoque then
    update public.campanha_kits_estoque k
       set quantidade_inicial = p_quantidade
     where k.campanha_id = p_campanha;
  else
    insert into public.campanha_kits_estoque (campanha_id, quantidade_inicial)
    values (p_campanha, p_quantidade);
  end if;

  insert into public.campanha_config_eventos
    (campanha_id, tipo, motivo, payload, criado_por, ator_canal)
  values
    (p_campanha, 'estoque_definido', left(p_motivo, 200),
     jsonb_build_object('quantidade_inicial', p_quantidade,
                        'anterior', v_anterior),
     public.my_profile_id(), v_canal);
end;
$body$;

-- D05/D26 — congelamento atômico do D0. O TypeScript calcula o snapshot; o
-- SQL valida shape, vínculo e cobertura vigente, grava participantes +
-- estoque + entregas e só então carimba d0_em. Idempotente por repetição
-- exata de conjuntos normalizados (ordem do JSON não importa).
create or replace function public.campanha_d0_congelar(
  p_campanha text, p_snapshot jsonb
) returns void
language plpgsql security definer set search_path = '' as $body$
declare
  v_camp public.campanhas%rowtype;
  v_k public.campanha_kits_estoque%rowtype;
  v_part record;
  v_est record;
  v_num record;
  v_profile uuid;
  v_trilha text;
  v_dupla uuid;
  v_numeros smallint[];
  v_numero smallint;
  v_persist_part jsonb;
  v_persist_est jsonb;
  v_payload_part jsonb;
  v_payload_est jsonb;
begin
  perform public.campanha_assert_service();

  select * into v_camp
    from public.campanhas c where c.id = p_campanha
   for update;
  if not found then
    raise exception 'Campanha não encontrada.';
  end if;

  -- repetição: compara o persistido com o payload como conjuntos normalizados
  if v_camp.d0_em is not null then
    select jsonb_agg(
             jsonb_build_object('profile_id', p.profile_id, 'trilha', p.trilha)
             order by p.profile_id)
      into v_persist_part
      from public.campanha_participantes p
     where p.campanha_id = p_campanha;
    select jsonb_agg(
             jsonb_build_object('profile_id', e.profile_id, 'dupla_id', e.dupla_id,
                                'numero', e.numero)
             order by e.profile_id, e.dupla_id, e.numero)
      into v_persist_est
      from public.campanha_estoque e
     where e.campanha_id = p_campanha;
    select jsonb_agg(
             jsonb_build_object('profile_id', (x.value ->> 'profile_id')::uuid,
                                'trilha', x.value ->> 'trilha')
             order by (x.value ->> 'profile_id')::uuid)
      into v_payload_part
      from jsonb_array_elements(
             coalesce(p_snapshot -> 'participantes', '[]'::jsonb)) x;
    select jsonb_agg(
             jsonb_build_object('profile_id', (y.value ->> 'profile_id')::uuid,
                                'dupla_id', (z.value ->> 'dupla_id')::uuid,
                                'numero', (n.value)::smallint)
             order by (y.value ->> 'profile_id')::uuid,
                      (z.value ->> 'dupla_id')::uuid,
                      (n.value)::smallint)
      into v_payload_est
      from jsonb_array_elements(
             coalesce(p_snapshot -> 'participantes', '[]'::jsonb)) y
      cross join lateral jsonb_array_elements(
             coalesce(y.value -> 'estoque', '[]'::jsonb)) z
      cross join lateral jsonb_array_elements_text(
             coalesce(z.value -> 'numeros', '[]'::jsonb)) n;
    if v_persist_part is not distinct from v_payload_part
       and v_persist_est is not distinct from v_payload_est then
      return;
    end if;
    raise exception 'O D0 já foi carimbado com snapshot diferente do informado.';
  end if;

  -- D05: sem linha de estoque de kits o D0 falha
  select * into v_k
    from public.campanha_kits_estoque k
   where k.campanha_id = p_campanha
   for share;
  if not found then
    raise exception 'Defina o estoque de kits (campanha_kits_estoque_definir) antes do D0.';
  end if;

  if p_snapshot is null
     or jsonb_typeof(p_snapshot -> 'participantes') <> 'array' then
    raise exception 'Snapshot inválido: esperado {"participantes":[...]}.';
  end if;

  for v_part in
    select value
      from jsonb_array_elements(p_snapshot -> 'participantes')
     order by (value ->> 'profile_id')
  loop
    v_profile := nullif(v_part.value ->> 'profile_id', '')::uuid;
    v_trilha := v_part.value ->> 'trilha';
    if v_profile is null
       or v_trilha not in ('mentor_com_dupla', 'mentor_sem_dupla',
                           'especialista', 'hibrido_com_dupla', 'jovem') then
      raise exception 'Participante inválido no snapshot: %', v_part.value;
    end if;
    if not exists (select 1 from public.profiles pr where pr.id = v_profile) then
      raise exception 'Participante sem profile correspondente: %', v_profile;
    end if;

    insert into public.campanha_participantes (campanha_id, profile_id, trilha)
    values (p_campanha, v_profile, v_trilha);
    insert into public.campanha_entregas (campanha_id, profile_id)
    values (p_campanha, v_profile);

    for v_est in
      select value
        from jsonb_array_elements(coalesce(v_part.value -> 'estoque', '[]'::jsonb))
    loop
      v_dupla := nullif(v_est.value ->> 'dupla_id', '')::uuid;
      if v_dupla is null
         or not exists (select 1 from public.duplas d where d.id = v_dupla) then
        raise exception 'Dupla inválida no estoque do participante %.', v_profile;
      end if;
      -- vínculo no instante do D0: participante é mentor ou jovem da dupla
      if not exists (
        select 1
          from public.duplas d
          left join public.mentorados m on m.id = d.mentorado_id
         where d.id = v_dupla
           and (d.mentor_id = v_profile or m.profile_id = v_profile)
      ) then
        raise exception 'Participante % não é mentor nem jovem da dupla %.', v_profile, v_dupla;
      end if;

      v_numeros := '{}'::smallint[];
      for v_num in
        select value
          from jsonb_array_elements_text(
                 coalesce(v_est.value -> 'numeros', '[]'::jsonb))
      loop
        v_numero := nullif(v_num.value, '')::smallint;
        if v_numero is null or v_numero not between 1 and 24 then
          raise exception 'Número de encontro inválido no snapshot: %', v_num.value;
        end if;
        if v_numero = any(v_numeros) then
          raise exception 'Número duplicado no snapshot da dupla %.', v_dupla;
        end if;
        v_numeros := v_numeros || v_numero;
      end loop;

      foreach v_numero in array v_numeros loop
        -- recusa número já coberto (anistia viva de campanha anterior ou
        -- cobertura de rematch viva com origem viva)
        if v_numero = any(public.anistia_numeros_cobertos(v_dupla)) then
          raise exception 'Número % da dupla % já está coberto por regularização ou cobertura viva.', v_numero, v_dupla;
        end if;
        insert into public.campanha_estoque (campanha_id, profile_id, dupla_id, numero)
        values (p_campanha, v_profile, v_dupla, v_numero);
      end loop;
    end loop;

    -- s0 é sempre a contagem real das linhas gravadas, nunca o payload
    update public.campanha_participantes p
       set s0 = (select count(*)
                   from public.campanha_estoque e
                  where e.campanha_id = p_campanha
                    and e.profile_id = v_profile)
     where p.campanha_id = p_campanha
       and p.profile_id = v_profile;
  end loop;

  update public.campanhas c set d0_em = now() where c.id = p_campanha;
end;
$body$;

-- grants/revokes das funções desta seção (D15/D36): RPCs operacionais ficam
-- com authenticated+service_role e autorização fina no corpo; o helper de
-- validação e a congelação do D0 não têm EXECUTE de cliente.
revoke all on function public.campanha_assert_superficies(jsonb),
  public.campanha_configurar(text,date,date,text,jsonb,text),
  public.campanha_ativar(text,text), public.campanha_desativar(text,text),
  public.campanha_superficies_definir(text,jsonb,text),
  public.campanha_kits_estoque_definir(text,integer,text),
  public.campanha_d0_congelar(text,jsonb)
  from public, anon, authenticated, service_role;

grant execute on function
  public.campanha_configurar(text,date,date,text,jsonb,text),
  public.campanha_ativar(text,text), public.campanha_desativar(text,text),
  public.campanha_superficies_definir(text,jsonb,text),
  public.campanha_kits_estoque_definir(text,integer,text)
  to authenticated, service_role;

grant execute on function public.campanha_d0_congelar(text,jsonb)
  to service_role;

-- ============================================================================
-- 7) RPCs DE REGULARIZAÇÃO, CONTESTAÇÃO, REMATCH E EXCEÇÃO (revisado)
-- ============================================================================

-- C11 — visão neutra da cobertura da dupla: números cobertos + d0_em da
-- campanha que congelou a dupla. Sem texto, autor ou participante_id.
create or replace function public.anistia_cobertura(p_dupla uuid)
returns table(numeros smallint[], d0_em timestamptz)
language plpgsql stable security definer set search_path = '' as $body$
declare
  v_me uuid := public.my_profile_id();
  v_d0 timestamptz;
begin
  if not (
    public.my_role() = 'coordenacao'
    or public.supervisiona_dupla(p_dupla)
    or exists (
      select 1
        from public.duplas d
        left join public.mentorados m on m.id = d.mentorado_id
       where d.id = p_dupla
         and (d.mentor_id = v_me or m.profile_id = v_me))
  ) then
    raise exception 'Sem permissão para consultar a cobertura desta dupla.';
  end if;

  select c.d0_em into v_d0
    from public.campanhas c
    join public.campanha_estoque e on e.campanha_id = c.id
   where e.dupla_id = p_dupla
   order by c.d0_em desc nulls last
   limit 1;

  numeros := public.anistia_numeros_cobertos(p_dupla);
  d0_em := v_d0;
  return next;
end;
$body$;

-- versão em lote para o painel: ignora silenciosamente duplas sem permissão.
create or replace function public.anistia_cobertura(p_duplas uuid[])
returns table(dupla_id uuid, numeros smallint[], d0_em timestamptz)
language plpgsql stable security definer set search_path = '' as $body$
declare
  v_me uuid := public.my_profile_id();
  v_coord boolean := public.my_role() = 'coordenacao';
begin
  return query
    select d.id,
           public.anistia_numeros_cobertos(d.id),
           (select c.d0_em
              from public.campanhas c
              join public.campanha_estoque e on e.campanha_id = c.id
             where e.dupla_id = d.id
             order by c.d0_em desc nulls last
             limit 1)
      from unnest(p_duplas) as d(id)
     where v_coord
        or public.supervisiona_dupla(d.id)
        or exists (
             select 1
               from public.duplas dd
               left join public.mentorados m on m.id = dd.mentorado_id
              where dd.id = d.id
                and (dd.mentor_id = v_me or m.profile_id = v_me));
end;
$body$;

-- prévia de envio: só o mentor DPP da própria dupla ou a coordenação.
-- Campanha resolvida no servidor por ativa+janela (dia civil BRT); números
-- pelo cálculo único do snapshot.
create or replace function public.campanha_anistia_previa(p_dupla uuid)
returns table(numeros smallint[], quantidade integer, s0 integer)
language plpgsql stable security definer set search_path = '' as $body$
declare
  v_me uuid := public.my_profile_id();
  v_camp text;
  v_mentor uuid;
  v_trilha text;
  v_numeros smallint[];
  v_s0 integer;
begin
  v_camp := public.campanha_resolver_envio();

  select d.mentor_id, d.trilha into v_mentor, v_trilha
    from public.duplas d
   where d.id = p_dupla;
  if not found then
    raise exception 'Dupla não encontrada.';
  end if;
  if not (public.my_role() = 'coordenacao'
          or (v_trilha = 'dpp' and v_me = v_mentor)) then
    raise exception 'Somente o mentor da dupla DPP ou a coordenação pode pré-visualizar a regularização.';
  end if;

  v_numeros := public.campanha_anistia_calcular_numeros(v_camp, p_dupla);
  select count(distinct e.numero) into v_s0
    from public.campanha_estoque e
   where e.campanha_id = v_camp and e.dupla_id = p_dupla;

  numeros := v_numeros;
  quantidade := coalesce(array_length(v_numeros, 1), 0);
  s0 := v_s0;
  return next;
end;
$body$;

-- envio da regularização. Campanha resolvida no servidor (ativa+janela);
-- só mentor DPP da dupla ou coordenação (o jovem não envia); participante_id
-- é sempre o mentor. Idempotente: retorna a viva existente sem mudar texto,
-- números ou âncora; regularização anulada não pode ser reenviada.
create or replace function public.campanha_anistia_registrar(
  p_dupla uuid,
  p_declarados integer,
  p_declarados_estimativa boolean,
  p_resumo text,
  p_combinado text
) returns uuid
language plpgsql security definer set search_path = '' as $body$
declare
  v_me uuid := public.my_profile_id();
  v_camp text;
  v_mentor uuid;
  v_jovem uuid;
  v_trilha text;
  v_s0 integer;
  v_numeros smallint[];
  v_viva uuid;
  v_id uuid;
  v_agora timestamptz := now();
begin
  if v_me is null then
    raise exception 'Sessão inválida.';
  end if;
  if p_resumo is null or char_length(btrim(p_resumo)) not between 20 and 300 then
    raise exception 'O resumo precisa ter entre 20 e 300 caracteres.';
  end if;
  if p_combinado is null or char_length(btrim(p_combinado)) not between 10 and 300 then
    raise exception 'O combinado precisa ter entre 10 e 300 caracteres.';
  end if;
  if p_declarados is null or p_declarados < 0 then
    raise exception 'Quantidade de encontros declarados inválida.';
  end if;
  if p_declarados_estimativa is null then
    raise exception 'Informe se a quantidade declarada é uma estimativa.';
  end if;

  v_camp := public.campanha_resolver_envio();

  -- ordem D25: campanhas FOR SHARE primeiro. O overlay da regularização é
  -- agnóstico de campanha; toda campanha com estoque nesta dupla precisa
  -- serializar contra entrega_liberar, não apenas a campanha de envio.
  perform 1
    from public.campanhas c
   where c.id = v_camp
      or exists (
        select 1 from public.campanha_estoque e
         where e.campanha_id = c.id
           and e.dupla_id = p_dupla)
   order by c.id
   for share;

  select d.mentor_id, m.profile_id, d.trilha into v_mentor, v_jovem, v_trilha
    from public.duplas d
    left join public.mentorados m on m.id = d.mentorado_id
   where d.id = p_dupla;
  if not found then
    raise exception 'Dupla não encontrada.';
  end if;
  if not (public.my_role() = 'coordenacao'
          or (v_trilha = 'dpp' and v_me = v_mentor)) then
    raise exception 'Somente o mentor da dupla DPP ou a coordenação pode enviar a regularização.';
  end if;
  if not exists (
    select 1 from public.campanha_participantes p
     where p.campanha_id = v_camp and p.profile_id = v_mentor
  ) then
    raise exception 'O mentor da dupla não é participante desta campanha.';
  end if;

  select count(distinct e.numero) into v_s0
    from public.campanha_estoque e
   where e.campanha_id = v_camp and e.dupla_id = p_dupla;
  if v_s0 = 0 then
    raise exception 'A dupla não tem passivo no snapshot desta campanha.';
  end if;
  if p_declarados > v_s0 then
    raise exception 'A quantidade declarada não pode superar o passivo do snapshot (%).', v_s0;
  end if;

  -- viva existente: retorno idempotente sem tocar texto, números ou âncora
  select a.id into v_viva
    from public.campanha_anistias a
   where a.campanha_id = v_camp
     and a.dupla_id = p_dupla
     and a.anulada_em is null;
  if v_viva is not null then
    return v_viva;
  end if;
  if exists (
    select 1 from public.campanha_anistias a
     where a.campanha_id = v_camp and a.dupla_id = p_dupla
  ) then
    raise exception 'A regularização desta dupla foi anulada e não pode ser reenviada nesta campanha.';
  end if;

  v_numeros := public.campanha_anistia_calcular_numeros(v_camp, p_dupla);
  if coalesce(array_length(v_numeros, 1), 0) = 0 then
    raise exception 'Não há números pendentes elegíveis para regularização nesta dupla.';
  end if;

  begin
    insert into public.campanha_anistias
      (campanha_id, dupla_id, participante_id, numeros, encontros_declarados,
       declarados_estimativa, resumo, combinado, criado_por)
    values
      (v_camp, p_dupla, v_mentor, v_numeros, p_declarados,
       p_declarados_estimativa, btrim(p_resumo), btrim(p_combinado), v_me)
    returning id into v_id;
  exception
    when unique_violation then
      select a.id into v_id
        from public.campanha_anistias a
       where a.campanha_id = v_camp
         and a.dupla_id = p_dupla
         and a.anulada_em is null;
      return v_id;
  end;

  -- âncora da janela de contestação avança monotonicamente para mentor e
  -- jovem participante da dupla, em locks ordenados por profile_id
  perform 1
    from public.campanha_participantes p
   where p.campanha_id = v_camp
     and p.profile_id in (v_mentor, v_jovem)
   order by p.profile_id
   for update of p;
  update public.campanha_participantes p
     set kit_completo_pendente_desde = greatest(
           coalesce(p.kit_completo_pendente_desde, '-infinity'::timestamptz),
           v_agora)
   where p.campanha_id = v_camp
     and p.profile_id in (v_mentor, v_jovem);

  return v_id;
end;
$body$;

-- contestação da conquista de kit completo pela coordenação: exige
-- regularização viva do participante, kit_completo não concedido, nenhuma
-- contestação anterior e janela aberta (pendente_desde + 72h).
create or replace function public.campanha_kit_contestar(
  p_campanha text, p_profile uuid, p_motivo text
) returns void
language plpgsql security definer set search_path = '' as $body$
declare
  v_actor uuid;
  v_camp public.campanhas%rowtype;
  v_p public.campanha_participantes%rowtype;
begin
  perform public.campanha_assert_coordenacao();
  v_actor := public.my_profile_id();
  if p_motivo is null or char_length(btrim(p_motivo)) not between 3 and 200 then
    raise exception 'Motivo obrigatório, entre 3 e 200 caracteres.';
  end if;
  select * into v_camp
    from public.campanhas c where c.id = p_campanha
   for share;
  if not found then
    raise exception 'Campanha não encontrada.';
  end if;

  select * into v_p
    from public.campanha_participantes p
   where p.campanha_id = p_campanha
     and p.profile_id = p_profile
   for update;
  if not found then
    raise exception 'Participante não encontrado nesta campanha.';
  end if;
  if not public.campanha_participante_tem_regularizacao_viva(p_campanha, p_profile) then
    raise exception 'O participante não possui regularização viva que sustente a contestação.';
  end if;
  if v_p.kit_completo_em is not null then
    raise exception 'O kit completo já foi concedido a este participante.';
  end if;
  if v_p.kit_completo_contestado_em is not null then
    return; -- contestação já registrada
  end if;
  if v_p.kit_completo_pendente_desde is null
     or now() >= v_p.kit_completo_pendente_desde + interval '72 hours' then
    raise exception 'A janela de contestação de 72h já venceu ou nunca foi aberta.';
  end if;

  update public.campanha_participantes p
     set kit_completo_contestado_em = now(),
         kit_completo_contestado_por = v_actor,
         kit_completo_contestado_motivo = btrim(p_motivo)
   where p.campanha_id = p_campanha
     and p.profile_id = p_profile;
end;
$body$;

-- desfecho da contestação que NEGA a disputa (conquista mantida): grava
-- 'rejeitada' uma única vez e não zera nem altera a âncora.
create or replace function public.campanha_kit_contestacao_rejeitar(
  p_campanha text, p_profile uuid, p_motivo text
) returns void
language plpgsql security definer set search_path = '' as $body$
declare
  v_actor uuid;
  v_camp public.campanhas%rowtype;
  v_p public.campanha_participantes%rowtype;
begin
  perform public.campanha_assert_coordenacao();
  v_actor := public.my_profile_id();
  if p_motivo is null or char_length(btrim(p_motivo)) not between 3 and 200 then
    raise exception 'Motivo obrigatório, entre 3 e 200 caracteres.';
  end if;
  select * into v_camp
    from public.campanhas c where c.id = p_campanha
   for share;
  if not found then
    raise exception 'Campanha não encontrada.';
  end if;

  select * into v_p
    from public.campanha_participantes p
   where p.campanha_id = p_campanha
     and p.profile_id = p_profile
   for update;
  if not found then
    raise exception 'Participante não encontrado nesta campanha.';
  end if;
  if v_p.kit_completo_contestado_em is null then
    raise exception 'Não há contestação pendente para este participante.';
  end if;
  if v_p.kit_completo_contestacao_desfecho is not null then
    return; -- contestação já decidida
  end if;

  update public.campanha_participantes p
     set kit_completo_contestacao_desfecho = 'rejeitada',
         kit_completo_contestacao_desfecho_em = now(),
         kit_completo_contestacao_desfecho_por = v_actor,
         kit_completo_contestacao_desfecho_motivo = btrim(p_motivo)
   where p.campanha_id = p_campanha
     and p.profile_id = p_profile;
end;
$body$;

-- anulação pela coordenação: revoga coberturas vivas pelo helper comum,
-- fecha contestação pendente como 'procedente' na mesma transação e bloqueia
-- entrega pendente de quem tinha completo por regra. Não reescreve kit/pontos.
create or replace function public.campanha_anistia_anular(
  p_campanha text, p_id uuid, p_motivo text
) returns void
language plpgsql security definer set search_path = '' as $body$
declare
  v_actor uuid;
  v_camp public.campanhas%rowtype;
  v_an public.campanha_anistias%rowtype;
  v_cob record;
  v_dupla_an uuid;
  v_camps_ef text[];
  v_p public.campanha_participantes%rowtype;
  v_e public.campanha_entregas%rowtype;
begin
  perform public.campanha_assert_coordenacao();
  v_actor := public.my_profile_id();
  if p_motivo is null or char_length(btrim(p_motivo)) not between 3 and 200 then
    raise exception 'Motivo obrigatório, entre 3 e 200 caracteres.';
  end if;

  select a.dupla_id into v_dupla_an
    from public.campanha_anistias a
   where a.id = p_id;

  select coalesce(array_agg(distinct x.efeito), '{}'::text[]) into v_camps_ef
    from (
      select p_campanha as efeito
      union
      select e.campanha_id
        from public.campanha_estoque e
       where e.dupla_id = v_dupla_an
      union
      select e.campanha_id
        from public.campanha_rematch_coberturas c
        join public.campanha_anistias o on o.id = c.origem_anistia_id
        join public.campanha_estoque e
          on e.dupla_id in (c.dupla_id, o.dupla_id)
       where c.origem_anistia_id = p_id
         and c.revogado_em is null
      union
      select jp.campanha_id
        from public.campanha_rematch_coberturas c
        join public.duplas d on d.id = c.dupla_id
        join public.mentorados m on m.id = d.mentorado_id
        join public.campanha_participantes jp
          on jp.profile_id = m.profile_id
         and jp.trilha = 'jovem'
       where c.origem_anistia_id = p_id
         and c.revogado_em is null
    ) x;

  -- serializa contra liberação em todas as campanhas que observam a mutação:
  -- estoque compartilhado da origem/coberturas e todas as possíveis campanhas
  -- de efeito do jovem. Mesma tabela, mesma ordem por id, antes de anistias.
  perform 1
    from public.campanhas c
   where c.id = any(v_camps_ef)
   order by c.id
   for share;

  select * into v_camp
    from public.campanhas c where c.id = p_campanha;
  if not found then
    raise exception 'Campanha não encontrada.';
  end if;

  select * into v_an
    from public.campanha_anistias a where a.id = p_id
   for update;
  if not found or v_an.campanha_id <> p_campanha then
    raise exception 'Regularização não encontrada nesta campanha.';
  end if;
  if v_an.anulada_em is not null then
    return; -- anulação já registrada: não sobrescreve autor/motivo
  end if;

  update public.campanha_anistias a
     set anulada_em = now(),
         anulada_por = v_actor,
         anulada_motivo = btrim(p_motivo)
   where a.id = p_id;

  -- coberturas vivas da origem: locks ordenados e revogação pelo helper comum
  for v_cob in
    select c.id
      from public.campanha_rematch_coberturas c
     where c.origem_anistia_id = p_id
       and c.revogado_em is null
     order by c.id
     for update of c
  loop
    perform public.campanha_rematch_cobertura_revogar_interno(
      v_cob.id, btrim(p_motivo), v_actor);
  end loop;

  -- participantes afetados: quem tem estoque na dupla ou é o participante
  -- vinculado; locks FOR UPDATE ordenados por profile_id
  for v_p in
    select p.*
      from public.campanha_participantes p
     where p.campanha_id = p_campanha
       and (p.profile_id = v_an.participante_id
            or exists (
              select 1 from public.campanha_estoque e
               where e.campanha_id = p.campanha_id
                 and e.profile_id = p.profile_id
                 and e.dupla_id = v_an.dupla_id))
     order by p.profile_id
     for update of p
  loop
    -- contestação em aberto é fechada atomicamente como procedente
    if v_p.kit_completo_contestado_em is not null
       and v_p.kit_completo_contestacao_desfecho is null then
      update public.campanha_participantes x
         set kit_completo_contestacao_desfecho = 'procedente',
             kit_completo_contestacao_desfecho_em = now(),
             kit_completo_contestacao_desfecho_por = v_actor,
             kit_completo_contestacao_desfecho_motivo = btrim(p_motivo)
       where x.campanha_id = v_p.campanha_id
         and x.profile_id = v_p.profile_id;
    end if;

    -- entrega pendente de conquista por regra é bloqueada na mesma transação
    if v_p.kit_completo_em is not null and v_p.kit_completo_via = 'regra' then
      select e.* into v_e
        from public.campanha_entregas e
       where e.campanha_id = v_p.campanha_id
         and e.profile_id = v_p.profile_id
       for update;
      if found and v_e.status = 'pendente' then
        update public.campanha_entregas e
           set status = 'bloqueada'
         where e.campanha_id = v_p.campanha_id
           and e.profile_id = v_p.profile_id;
        insert into public.campanha_entrega_eventos
          (campanha_id, profile_id, tipo, status, obs, criado_por)
        values
          (v_p.campanha_id, v_p.profile_id, 'bloqueio', 'bloqueada',
           left('Regularização anulada: ' || btrim(p_motivo), 200), v_actor);
      end if;
    end if;
  end loop;
end;
$body$;

-- aprovação explícita por número para dupla sucessora: valida linhagem
-- remanejada_de com proteção de ciclo, subconjunto da origem viva e ausência
-- de fato real na sucessora. Não escreve estoque/entregas/pontos; avança a
-- âncora do jovem participante da sucessora para greatest(âncora, aprovado_em).
create or replace function public.campanha_rematch_cobertura_aprovar(
  p_origem_anistia uuid, p_dupla uuid, p_numeros smallint[], p_motivo text
) returns void
language plpgsql security definer set search_path = '' as $body$
declare
  v_actor uuid;
  v_an public.campanha_anistias%rowtype;
  v_camp public.campanhas%rowtype;
  v_numero smallint;
  v_jovem uuid;
  v_camp_efeito text;
  v_camps_lock text[];
  v_agora timestamptz := now();
begin
  perform public.campanha_assert_coordenacao();
  v_actor := public.my_profile_id();
  if p_motivo is null or char_length(btrim(p_motivo)) not between 3 and 200 then
    raise exception 'Motivo obrigatório, entre 3 e 200 caracteres.';
  end if;
  if p_numeros is null or array_length(p_numeros, 1) is null
     or array_position(p_numeros, null) is not null then
    raise exception 'Informe ao menos um número válido para a cobertura.';
  end if;

  select a.campanha_id, a.dupla_id into v_an.campanha_id, v_an.dupla_id
    from public.campanha_anistias a where a.id = p_origem_anistia;
  if not found then
    raise exception 'Regularização não encontrada.';
  end if;

  -- campanhas potencialmente afetadas antes de inserir: origem, qualquer
  -- campanha com estoque na origem/sucessora e todas as participações do
  -- jovem da sucessora. Como campanha_rematch_campanha_efeito escolhe apenas
  -- dentro desse conjunto de participações, sua recomputação não pode escapar
  -- do conjunto locado; o caso de 2+ participações fica coberto por construção.
  select coalesce(array_agg(distinct x.id), '{}'::text[]) into v_camps_lock
    from (
      select v_an.campanha_id as id
      union
      select e.campanha_id
        from public.campanha_estoque e
       where e.dupla_id in (v_an.dupla_id, p_dupla)
      union
      select p.campanha_id
        from public.duplas d
        join public.mentorados m on m.id = d.mentorado_id
        join public.campanha_participantes p on p.profile_id = m.profile_id
       where d.id = p_dupla
         and p.trilha = 'jovem'
    ) x;

  -- FOR SHARE nas campanhas afetadas em ordem canônica por id, antes da anistia.
  perform 1
    from public.campanhas c
   where c.id = any(v_camps_lock)
   order by c.id
   for share;
  select * into v_camp
    from public.campanhas c where c.id = v_an.campanha_id;
  select * into v_an
    from public.campanha_anistias a where a.id = p_origem_anistia
   for share;
  if v_an.anulada_em is not null then
    raise exception 'Não é possível aprovar cobertura de regularização anulada.';
  end if;

  -- linhagem: a dupla alvo precisa ser descendente por remanejada_de
  if not exists (
    with recursive linha as (
      select d.id, array[d.id] as caminho
        from public.duplas d
       where d.remanejada_de = v_an.dupla_id
      union
      select s.id, l.caminho || s.id
        from public.duplas s
        join linha l on s.remanejada_de = l.id
       where not s.id = any(l.caminho)
    )
    select 1 from linha where linha.id = p_dupla
  ) then
    raise exception 'A dupla informada não é sucessora da dupla da regularização.';
  end if;

  foreach v_numero in array p_numeros loop
    if not (v_numero = any(v_an.numeros)) then
      raise exception 'O número % não está entre os cobertos pela regularização de origem.', v_numero;
    end if;
    -- sem fato real posterior na sucessora para o mesmo número
    if v_numero = any(public.campanha_numeros_realizados(p_dupla)) then
      raise exception 'O número % já possui fato real registrado na dupla sucessora.', v_numero;
    end if;
    begin
      insert into public.campanha_rematch_coberturas
        (origem_anistia_id, dupla_id, numero, motivo, aprovado_por, aprovado_em)
      values
        (p_origem_anistia, p_dupla, v_numero, btrim(p_motivo), v_actor, v_agora);
    exception
      when unique_violation then
        raise exception 'O número % já possui cobertura viva nesta dupla.', v_numero;
    end;
  end loop;

  -- efeito de kit é exclusivo do jovem participante da sucessora na
  -- campanha de efeito, mesmo quando a regularização nasceu em campanha anterior
  v_camp_efeito := public.campanha_rematch_campanha_efeito(p_dupla);
  if v_camp_efeito is not null then
    select p.profile_id into v_jovem
      from public.campanha_participantes p
     where p.campanha_id = v_camp_efeito
       and p.trilha = 'jovem'
       and p.profile_id = (
         select m.profile_id
           from public.duplas d
           join public.mentorados m on m.id = d.mentorado_id
          where d.id = p_dupla)
     for update;
    if v_jovem is not null then
      update public.campanha_participantes p
         set kit_completo_pendente_desde = greatest(
               coalesce(p.kit_completo_pendente_desde, '-infinity'::timestamptz),
               v_agora)
       where p.campanha_id = v_camp_efeito
         and p.profile_id = v_jovem;
    end if;
  end if;
end;
$body$;

-- revogação manual pela coordenação: mesmo helper interno da anulação
-- (revogação + touch N1 + bloqueio de entrega pendente da sucessora).
create or replace function public.campanha_rematch_cobertura_revogar(
  p_cobertura uuid, p_motivo text
) returns void
language plpgsql security definer set search_path = '' as $body$
declare
  v_actor uuid;
  v_dupla uuid;
  v_origem uuid;
  v_origem_dupla uuid;
  v_camp_id text;
  v_camps_lock text[];
begin
  perform public.campanha_assert_coordenacao();
  v_actor := public.my_profile_id();
  if p_motivo is null or char_length(btrim(p_motivo)) not between 3 and 200 then
    raise exception 'Motivo obrigatório, entre 3 e 200 caracteres.';
  end if;

  select c.dupla_id, c.origem_anistia_id into v_dupla, v_origem
    from public.campanha_rematch_coberturas c
   where c.id = p_cobertura;
  if not found then
    raise exception 'Cobertura não encontrada.';
  end if;
  if exists (
    select 1 from public.campanha_rematch_coberturas c
     where c.id = p_cobertura and c.revogado_em is not null
  ) then
    return; -- revogação idempotente: não exige campanha de efeito viva
  end if;
  select a.dupla_id into v_origem_dupla
    from public.campanha_anistias a
   where a.id = v_origem;

  select coalesce(array_agg(distinct x.id), '{}'::text[]) into v_camps_lock
    from (
      select e.campanha_id as id
        from public.campanha_estoque e
       where e.dupla_id in (v_dupla, v_origem_dupla)
      union
      select p.campanha_id
        from public.duplas d
        join public.mentorados m on m.id = d.mentorado_id
        join public.campanha_participantes p on p.profile_id = m.profile_id
       where d.id = v_dupla
         and p.trilha = 'jovem'
    ) x;

  -- campanhas primeiro, em ordem única por id; a recomputação interna do
  -- helper fica confinada ao conjunto já serializado.
  perform 1
    from public.campanhas c
   where c.id = any(v_camps_lock)
   order by c.id
   for share;

  v_camp_id := public.campanha_rematch_campanha_efeito(v_dupla);
  if v_camp_id is null then
    raise exception 'Não há campanha de efeito aberta para a dupla sucessora.';
  end if;

  perform public.campanha_rematch_cobertura_revogar_interno(
    p_cobertura, btrim(p_motivo), v_actor);
end;
$body$;

-- exceção: concessão manual do kit completo pela coordenação; contestação em
-- aberto é fechada como 'procedente' na mesma gravação.
create or replace function public.campanha_excecao_conceder(
  p_campanha text, p_profile uuid, p_motivo text
) returns void
language plpgsql security definer set search_path = '' as $body$
declare
  v_actor uuid;
  v_camp public.campanhas%rowtype;
  v_p public.campanha_participantes%rowtype;
  v_e public.campanha_entregas%rowtype;
begin
  perform public.campanha_assert_coordenacao();
  v_actor := public.my_profile_id();
  if p_motivo is null or char_length(btrim(p_motivo)) not between 3 and 200 then
    raise exception 'Motivo obrigatório, entre 3 e 200 caracteres.';
  end if;
  select * into v_camp
    from public.campanhas c where c.id = p_campanha
   for share;
  if not found then
    raise exception 'Campanha não encontrada.';
  end if;

  select * into v_p
    from public.campanha_participantes p
   where p.campanha_id = p_campanha
     and p.profile_id = p_profile
   for update;
  if not found then
    raise exception 'Participante não encontrado nesta campanha.';
  end if;
  if v_p.kit_completo_em is not null then
    return;
  end if;
  if v_p.kit_padrao_em is null then
    raise exception 'A exceção pressupõe que o kit padrão já foi conquistado.';
  end if;

  update public.campanha_participantes p
     set kit_completo_em = now(),
         kit_completo_via = 'excecao',
         excecao_motivo = btrim(p_motivo),
         excecao_por = v_actor,
         kit_completo_contestacao_desfecho = case
           when p.kit_completo_contestado_em is not null
                and p.kit_completo_contestacao_desfecho is null
           then 'procedente'
           else p.kit_completo_contestacao_desfecho end,
         kit_completo_contestacao_desfecho_em = case
           when p.kit_completo_contestado_em is not null
                and p.kit_completo_contestacao_desfecho is null
           then now()
           else p.kit_completo_contestacao_desfecho_em end,
         kit_completo_contestacao_desfecho_por = case
           when p.kit_completo_contestado_em is not null
                and p.kit_completo_contestacao_desfecho is null
           then v_actor
           else p.kit_completo_contestacao_desfecho_por end,
         kit_completo_contestacao_desfecho_motivo = case
           when p.kit_completo_contestado_em is not null
                and p.kit_completo_contestacao_desfecho is null
           then btrim(p_motivo)
           else p.kit_completo_contestacao_desfecho_motivo end
   where p.campanha_id = p_campanha
     and p.profile_id = p_profile;

  select e.* into v_e
    from public.campanha_entregas e
   where e.campanha_id = p_campanha
     and e.profile_id = p_profile
   for update;
  if found then
    insert into public.campanha_entrega_eventos
      (campanha_id, profile_id, tipo, kit, status, obs, criado_por)
    values
      (p_campanha, p_profile, 'trava_completo', 'completo',
       v_e.status, btrim(p_motivo), v_actor);
  end if;
end;
$body$;

-- ============================================================================
-- 8) JOB: TRAVAS DE KIT, CRÉDITO DE PONTOS E CONSOLIDAÇÃO COM CUTOFF
--    (retornam boolean; sem exigir campanha ativa — consolidação segue pós-fim)
-- ============================================================================

create or replace function public.campanha_kit_padrao_travar(
  p_campanha text, p_profile uuid, p_avaliado_em timestamptz
) returns boolean
language plpgsql security definer set search_path = '' as $body$
declare
  v_camp public.campanhas%rowtype;
  v_p public.campanha_participantes%rowtype;
  v_e public.campanha_entregas%rowtype;
  v_rematch smallint[];
begin
  perform public.campanha_assert_service();
  select * into v_camp
    from public.campanhas c where c.id = p_campanha
   for share;
  if not found then
    raise exception 'Campanha não encontrada.';
  end if;
  if v_camp.entrega_liberada_em is not null then
    raise exception 'A liberação das entregas já ocorreu: travas automáticas não podem mais ser gravadas.';
  end if;

  select * into v_p
    from public.campanha_participantes p
   where p.campanha_id = p_campanha and p.profile_id = p_profile
   for update;
  if not found then
    raise exception 'Participante não encontrado nesta campanha.';
  end if;
  if v_p.kit_padrao_em is not null then
    return true; -- já travada
  end if;

  perform public.campanha_assert_token_n1(p_campanha, p_profile, p_avaliado_em);

  if v_p.s0 = 0 then
    return false; -- sem passivo não há kit padrão a travar
  end if;

  -- coberturas de rematch só contam para o jovem participante (R7): união
  -- sobre as duplas atuais onde ele é mentorado
  select coalesce(array_agg(distinct n), '{}'::smallint[]) into v_rematch
    from (
      select unnest(
               public.campanha_rematch_numeros_kit(p_campanha, p_profile, x.id)) as n
        from (
          select distinct e.dupla_id as id
            from public.campanha_estoque e
           where e.campanha_id = p_campanha and e.profile_id = p_profile
          union
          select d.id
            from public.duplas d
            join public.mentorados m on m.id = d.mentorado_id
           where m.profile_id = p_profile
        ) x
    ) t;

  if exists (
    select 1
      from public.campanha_estoque e
     where e.campanha_id = p_campanha
       and e.profile_id = p_profile
       and not e.numero = any(public.campanha_numeros_realizados(e.dupla_id))
       and not exists (
             select 1
               from (
                 select unnest(a.numeros) as n
                   from public.campanha_anistias a
                  where a.dupla_id = e.dupla_id
                    and a.anulada_em is null
                 union
                 select unnest(v_rematch) as n
               ) q
              where q.n = e.numero)
  ) then
    return false; -- ainda há números pendentes no snapshot
  end if;

  update public.campanha_participantes p
     set kit_padrao_em = now()
   where p.campanha_id = p_campanha
     and p.profile_id = p_profile;

  select e.* into v_e
    from public.campanha_entregas e
   where e.campanha_id = p_campanha and e.profile_id = p_profile
   for update;
  insert into public.campanha_entrega_eventos
    (campanha_id, profile_id, tipo, kit, status, criado_por)
  values
    (p_campanha, p_profile, 'trava_padrao', 'padrao', v_e.status, null);
  perform public.campanha_produto_evento_server(
    p_profile, 'job', 'campanha_conquista_travada',
    jsonb_build_object('kit', 'padrao'), now());
  return true;
end;
$body$;

-- trava de kit completo por regra: |R| + min(|A\R|, 12) >= 16. R são
-- fatos reais e A são números regularizados/coberturas válidas; o 12 é teto
-- de regularizados, nunca a meta final. Sem regularização viva não há espera; com regularização viva
-- exige pendente_desde + 72h; janela não vencida retorna false sem erro.
-- A trava completa garante o padrão no mesmo commit.
create or replace function public.campanha_kit_travar_regra(
  p_campanha text, p_profile uuid, p_avaliado_em timestamptz
) returns boolean
language plpgsql security definer set search_path = '' as $body$
declare
  v_camp public.campanhas%rowtype;
  v_p public.campanha_participantes%rowtype;
  v_e public.campanha_entregas%rowtype;
  v_duplas uuid[];
  v_limite integer;
  v_r integer;
  v_a integer;
  v_total integer;
  v_carimbou_padrao boolean := false;
begin
  perform public.campanha_assert_service();
  select * into v_camp
    from public.campanhas c where c.id = p_campanha
   for share;
  if not found then
    raise exception 'Campanha não encontrada.';
  end if;
  if v_camp.entrega_liberada_em is not null then
    raise exception 'A liberação das entregas já ocorreu: travas automáticas não podem mais ser gravadas.';
  end if;

  select * into v_p
    from public.campanha_participantes p
   where p.campanha_id = p_campanha and p.profile_id = p_profile
   for update;
  if not found then
    raise exception 'Participante não encontrado nesta campanha.';
  end if;
  if v_p.kit_completo_em is not null then
    return true;
  end if;

  perform public.campanha_assert_token_n1(p_campanha, p_profile, p_avaliado_em);

  -- contestação decidida contra a conquista bloqueia a trava por regra;
  -- pendente de desfecho suspende até a coordenação decidir
  if v_p.kit_completo_contestacao_desfecho = 'procedente' then
    return false;
  end if;
  if v_p.kit_completo_contestado_em is not null
     and v_p.kit_completo_contestacao_desfecho is null then
    raise exception 'Há contestação pendente para este participante: a rodada precisa falhar até decisão da coordenação.';
  end if;

  -- janela de 72h só existe quando há regularização viva do participante
  if public.campanha_participante_tem_regularizacao_viva(p_campanha, p_profile) then
    if v_p.kit_completo_pendente_desde is null then
      return false; -- regularização ainda não carimbou a âncora no servidor
    end if;
    if now() < v_p.kit_completo_pendente_desde + interval '72 hours' then
      return false; -- rejeição não antecipa a janela original
    end if;
  end if;

  -- duplas da régua: as do estoque e, para o jovem, a dupla atual via
  -- mentorados (única que recebe efeito de cobertura de rematch)
  v_duplas := array(
    select distinct e.dupla_id
      from public.campanha_estoque e
     where e.campanha_id = p_campanha and e.profile_id = p_profile
    union
    select d.id
      from public.duplas d
      join public.mentorados m on m.id = d.mentorado_id
     where m.profile_id = p_profile
       and v_p.trilha = 'jovem'
  );
  v_limite := 16;

  with r as (
    select distinct unnest(public.campanha_numeros_realizados(d)) as n
      from unnest(v_duplas) d
  ), a as (
    select distinct q.n
      from (
        select unnest(a2.numeros) as n
          from public.campanha_anistias a2
         where a2.anulada_em is null
           and a2.dupla_id = any(v_duplas)
        union
        select unnest(
                 public.campanha_rematch_numeros_kit(p_campanha, p_profile, d)) as n
          from unnest(v_duplas) d
      ) q
     where not q.n = any(array(select n from r))
  )
  select (select count(*) from r), (select count(*) from a)
    into v_r, v_a;
  v_total := v_r + least(v_a, 12);

  if v_total < v_limite then
    return false;
  end if;

  -- trava completa garante o padrão no mesmo commit
  if v_p.kit_padrao_em is null then
    v_carimbou_padrao := true;
  end if;
  update public.campanha_participantes p
     set kit_padrao_em = coalesce(p.kit_padrao_em, now()),
         kit_completo_em = now(),
         kit_completo_via = 'regra'
   where p.campanha_id = p_campanha
     and p.profile_id = p_profile;

  select e.* into v_e
    from public.campanha_entregas e
   where e.campanha_id = p_campanha and e.profile_id = p_profile
   for update;
  if v_carimbou_padrao then
    insert into public.campanha_entrega_eventos
      (campanha_id, profile_id, tipo, kit, status, criado_por)
    values
      (p_campanha, p_profile, 'trava_padrao', 'padrao', v_e.status, null);
  end if;
  insert into public.campanha_entrega_eventos
    (campanha_id, profile_id, tipo, kit, status, criado_por)
  values
    (p_campanha, p_profile, 'trava_completo', 'completo', v_e.status, null);
  perform public.campanha_produto_evento_server(
    p_profile, 'job', 'campanha_conquista_travada',
    jsonb_build_object('kit', 'completo'), now());
  return true;
end;
$body$;

-- crédito unitário idempotente; janela avaliada pela DATA DO FATO em BRT,
-- não pelo flag ativa. Retorna true quando a chave foi inserida agora.
create or replace function public.campanha_ponto_creditar(
  p_campanha text, p_profile uuid, p_chave text,
  p_pontos smallint, p_origem text, p_fato_em timestamptz
) returns boolean
language plpgsql security definer set search_path = '' as $body$
declare
  v_camp public.campanhas%rowtype;
  v_n integer;
begin
  perform public.campanha_assert_service();
  if p_chave is null or btrim(p_chave) = '' then
    raise exception 'Chave de ponto inválida.';
  end if;
  if p_pontos is null or p_pontos <= 0 then
    raise exception 'Pontos precisam ser positivos.';
  end if;
  if p_origem not in ('derivado', 'excecao') then
    raise exception 'Origem de ponto inválida.';
  end if;
  if p_fato_em is null then
    raise exception 'Data do fato obrigatória.';
  end if;
  select * into v_camp
    from public.campanhas c where c.id = p_campanha
   for share;
  if not found then
    raise exception 'Campanha não encontrada.';
  end if;
  if not ((p_fato_em at time zone 'America/Sao_Paulo')::date
          between v_camp.inicio and v_camp.fim) then
    raise exception 'O fato está fora da janela da campanha.';
  end if;

  insert into public.campanha_pontos
    (campanha_id, profile_id, chave, pontos, origem)
  values
    (p_campanha, p_profile, btrim(p_chave), p_pontos, p_origem)
  on conflict (campanha_id, profile_id, chave) do nothing;
  get diagnostics v_n = row_count;
  return v_n > 0;
end;
$body$;

-- lote: [{"profile_id","chave","pontos","origem","fato_em"}]; cada item
-- precisa cair na janela pela sua própria data do fato.
create or replace function public.campanha_pontos_creditar_lote(
  p_campanha text, p_itens jsonb
) returns integer
language plpgsql security definer set search_path = '' as $body$
declare
  v_camp public.campanhas%rowtype;
  v_item record;
  v_pid uuid;
  v_pts smallint;
  v_fato timestamptz;
  v_n integer;
begin
  perform public.campanha_assert_service();
  select * into v_camp
    from public.campanhas c where c.id = p_campanha
   for share;
  if not found then
    raise exception 'Campanha não encontrada.';
  end if;
  if p_itens is null or jsonb_typeof(p_itens) <> 'array' then
    raise exception 'Lote inválido: esperado array de itens.';
  end if;
  for v_item in select value from jsonb_array_elements(p_itens)
  loop
    begin
      v_pid := nullif(v_item.value ->> 'profile_id', '')::uuid;
      v_pts := nullif(v_item.value ->> 'pontos', '')::smallint;
      v_fato := nullif(v_item.value ->> 'fato_em', '')::timestamptz;
    exception when others then
      raise exception 'Item inválido no lote de pontos: %', v_item.value;
    end;
    if v_pid is null
       or v_item.value ->> 'chave' is null
       or btrim(v_item.value ->> 'chave') = ''
       or v_pts is null or v_pts <= 0
       or (v_item.value ->> 'origem') not in ('derivado', 'excecao')
       or v_fato is null then
      raise exception 'Item inválido no lote de pontos: %', v_item.value;
    end if;
    if not ((v_fato at time zone 'America/Sao_Paulo')::date
            between v_camp.inicio and v_camp.fim) then
      raise exception 'Fato fora da janela da campanha no item: %', v_item.value;
    end if;
  end loop;

  insert into public.campanha_pontos
    (campanha_id, profile_id, chave, pontos, origem)
  select p_campanha,
         (x.value ->> 'profile_id')::uuid,
         btrim(x.value ->> 'chave'),
         (x.value ->> 'pontos')::smallint,
         x.value ->> 'origem'
    from jsonb_array_elements(p_itens) x
   order by (x.value ->> 'profile_id'), (x.value ->> 'chave')
  on conflict (campanha_id, profile_id, chave) do nothing;
  get diagnostics v_n = row_count;
  return v_n;
end;
$body$;

-- D21 — cutoff monotônico da rodada: o job carimba até quando avaliou.
create or replace function public.campanha_consolidacao_registrar(
  p_campanha text, p_avaliado_em timestamptz
) returns void
language plpgsql security definer set search_path = '' as $body$
declare
  v_camp public.campanhas%rowtype;
begin
  perform public.campanha_assert_service();
  if p_avaliado_em is null then
    raise exception 'Cutoff da rodada não informado.';
  end if;
  if p_avaliado_em > now() then
    raise exception 'Cutoff de consolidação não pode estar no futuro.';
  end if;
  select * into v_camp
    from public.campanhas c where c.id = p_campanha
   for update;
  if not found then
    raise exception 'Campanha não encontrada.';
  end if;
  update public.campanhas c
     set ultima_consolidacao_em = greatest(
           coalesce(v_camp.ultima_consolidacao_em, p_avaliado_em),
           p_avaliado_em)
   where c.id = p_campanha;
end;
$body$;

-- ============================================================================
-- 9) ENTREGA: LIBERAÇÃO PROVADA, REGISTRO, REBAIXAMENTO/REVERSÃO, AJUSTES
-- ============================================================================

-- D22 — prova computada no SQL: a última consolidação precisa cobrir o fim
-- de janela + 72h de espera e a última mutação do overlay; zero contestação
-- pendente e zero entrega bloqueada; FOR UPDATE e idempotente.
create or replace function public.campanha_entrega_liberar(
  p_campanha text
) returns void
language plpgsql security definer set search_path = '' as $body$
declare
  v_canal text := public.campanha_assert_operacional();
  v_camp public.campanhas%rowtype;
  v_lim_fim timestamptz;
  v_ultima_mutacao timestamptz;
  v_limite timestamptz;
begin
  select * into v_camp
    from public.campanhas c where c.id = p_campanha
   for update;
  if not found then
    raise exception 'Campanha não encontrada.';
  end if;
  if v_camp.d0_em is null then
    raise exception 'A campanha ainda não passou pelo D0.';
  end if;
  if v_camp.entrega_liberada_em is not null then
    return; -- liberação já carimbada: idempotente
  end if;

  if exists (
    select 1 from public.campanha_participantes p
     where p.campanha_id = p_campanha
       and p.kit_completo_contestado_em is not null
       and p.kit_completo_contestacao_desfecho is null
  ) then
    raise exception 'Há contestações de kit completo aguardando decisão da coordenação.';
  end if;
  if exists (
    select 1 from public.campanha_entregas e
     where e.campanha_id = p_campanha and e.status = 'bloqueada'
  ) then
    raise exception 'Há entregas bloqueadas aguardando resolução.';
  end if;

  -- fim de janela + 72h de espera (dia civil BRT)
  v_lim_fim := (v_camp.fim::timestamp + interval '4 days')
               at time zone 'America/Sao_Paulo';
  select greatest(
           (select max(greatest(a.criado_em,
                       coalesce(a.anulada_em, '-infinity'::timestamptz)))
              from public.campanha_anistias a
             where a.campanha_id = p_campanha
                or exists (
                  select 1 from public.campanha_estoque e
                   where e.campanha_id = p_campanha
                     and e.dupla_id = a.dupla_id)),
           (select max(greatest(
                       coalesce(p.kit_completo_contestado_em, '-infinity'::timestamptz),
                       coalesce(p.kit_completo_contestacao_desfecho_em, '-infinity'::timestamptz)))
              from public.campanha_participantes p
             where p.campanha_id = p_campanha),
           (select max(greatest(c.aprovado_em,
                       coalesce(c.revogado_em, '-infinity'::timestamptz)))
              from public.campanha_rematch_coberturas c
              join public.campanha_anistias o on o.id = c.origem_anistia_id
             where exists (
               select 1 from public.campanha_estoque e
                where e.campanha_id = p_campanha
                  and (e.dupla_id = c.dupla_id or e.dupla_id = o.dupla_id))
                or exists (
               select 1
                 from public.campanha_participantes jp
                 join public.mentorados jm on jm.profile_id = jp.profile_id
                 join public.duplas jd on jd.mentorado_id = jm.id
                where jp.campanha_id = p_campanha
                  and jp.trilha = 'jovem'
                  and jd.id = c.dupla_id)),
           (select max(p.kit_completo_pendente_desde + interval '72 hours')
              from public.campanha_participantes p
             where p.campanha_id = p_campanha
               and p.kit_completo_pendente_desde is not null
               and public.campanha_participante_tem_regularizacao_viva(
                     p_campanha, p.profile_id))
         ) into v_ultima_mutacao;
  v_limite := greatest(v_lim_fim,
                       coalesce(v_ultima_mutacao, '-infinity'::timestamptz));

  if v_camp.ultima_consolidacao_em is null
     or v_camp.ultima_consolidacao_em < v_limite then
    raise exception
      'Ainda há pendências pós-campanha: a última consolidação (%) precisa cobrir % (fim de janela, vencimento das esperas de 72h e última mutação do overlay).',
      coalesce(v_camp.ultima_consolidacao_em::text, 'nunca executada'), v_limite;
  end if;

  update public.campanhas c
     set entrega_liberada_em = now()
   where c.id = p_campanha;
end;
$body$;


-- prévia operacional de separação física: somente leitura, mesmo cálculo de
-- nível efetivo da entrega (incluindo rebaixamento vivo e contestação pendente).
create or replace function public.campanha_entrega_previa_separacao(
  p_campanha text
) returns table(profile_id uuid, kit_previsto text)
language plpgsql security definer set search_path = '' as $body$
begin
  perform public.campanha_assert_coordenacao();
  if not exists (select 1 from public.campanhas c where c.id = p_campanha) then
    raise exception 'Campanha não encontrada.';
  end if;

  return query
    with calculo as (
      select p.profile_id as pf,
             case
               when p.kit_completo_em is not null
                    and e.rebaixado_para_padrao_em is null
                    and not (p.kit_completo_contestado_em is not null
                             and p.kit_completo_contestacao_desfecho is null)
                 then 'completo'
               when p.kit_padrao_em is not null then 'padrao'
               else null
             end as kit_calc
        from public.campanha_participantes p
        join public.campanha_entregas e
          on e.campanha_id = p.campanha_id
         and e.profile_id = p.profile_id
       where p.campanha_id = p_campanha
         and e.status = 'pendente'
    )
    select c.pf, c.kit_calc
      from calculo c
     where c.kit_calc is not null
     order by c.pf;
end;
$body$;

-- entrega única física: o servidor escolhe o nível (completo se conquistado
-- e sem contestação pendente, senão padrão se conquistado); já consumida é
-- idempotente sem novo consumo do pool.
create or replace function public.campanha_entrega_registrar(
  p_campanha text, p_profile uuid, p_obs text default null
) returns void
language plpgsql security definer set search_path = '' as $body$
declare
  v_actor uuid;
  v_camp public.campanhas%rowtype;
  v_k public.campanha_kits_estoque%rowtype;
  v_p public.campanha_participantes%rowtype;
  v_e public.campanha_entregas%rowtype;
  v_kit text;
  v_consumo integer;
begin
  perform public.campanha_assert_coordenacao();
  v_actor := public.my_profile_id();
  if p_obs is not null and char_length(p_obs) > 200 then
    raise exception 'Observação excede 200 caracteres.';
  end if;

  select * into v_camp
    from public.campanhas c where c.id = p_campanha
   for share;
  if not found then
    raise exception 'Campanha não encontrada.';
  end if;
  if v_camp.entrega_liberada_em is null then
    raise exception 'As entregas ainda não foram liberadas para esta campanha.';
  end if;

  select * into v_k
    from public.campanha_kits_estoque k
   where k.campanha_id = p_campanha
   for update;
  if not found then
    raise exception 'Estoque de kits não definido.';
  end if;

  select * into v_p
    from public.campanha_participantes p
   where p.campanha_id = p_campanha and p.profile_id = p_profile
   for update;
  if not found then
    raise exception 'Participante não encontrado nesta campanha.';
  end if;

  select e.* into v_e
    from public.campanha_entregas e
   where e.campanha_id = p_campanha and e.profile_id = p_profile
   for update;
  if not found then
    raise exception 'Entrega não encontrada para este participante.';
  end if;
  if v_e.kit_consumido_em is not null then
    return; -- já consumiu do pool: repetição não gera novo consumo
  end if;
  if v_e.status <> 'pendente' then
    raise exception 'A entrega não está pendente (status atual: %).', v_e.status;
  end if;

  -- maior nível elegível: completo válido e sem contestação pendente vence
  v_kit := case
    when v_p.kit_completo_em is not null
         and v_e.rebaixado_para_padrao_em is null
         and not (v_p.kit_completo_contestado_em is not null
                  and v_p.kit_completo_contestacao_desfecho is null)
    then 'completo'
    when v_p.kit_padrao_em is not null then 'padrao'
    else null end;
  if v_kit is null then
    raise exception 'O participante não tem kit elegível para entrega.';
  end if;

  select count(*) into v_consumo
    from public.campanha_entregas e
   where e.campanha_id = p_campanha
     and e.kit_consumido_em is not null;
  if v_consumo >= v_k.quantidade_inicial then
    raise exception 'Estoque de kits esgotado (% de %).',
      v_consumo, v_k.quantidade_inicial;
  end if;

  update public.campanha_entregas e
     set status = 'entregue',
         kit_entregue = v_kit,
         entregue_em = now(),
         entregue_por = v_actor,
         obs = left(p_obs, 200),
         kit_consumido_em = now()
   where e.campanha_id = p_campanha
     and e.profile_id = p_profile;

  insert into public.campanha_entrega_eventos
    (campanha_id, profile_id, tipo, kit, status, obs, criado_por)
  values
    (p_campanha, p_profile, 'entrega', v_kit, 'entregue',
     left(p_obs, 200), v_actor);
  perform public.campanha_produto_evento_server(
    p_profile, 'operacao', 'campanha_entrega_registrada',
    jsonb_build_object('kit', v_kit), now());
end;
$body$;

-- rebaixamento: o completo entregue passa a valer como padrão (marcação;
-- kit_entregue e kit_consumido_em não retrocedem).
create or replace function public.campanha_entrega_rebaixar(
  p_campanha text, p_profile uuid, p_motivo text
) returns void
language plpgsql security definer set search_path = '' as $body$
declare
  v_actor uuid;
  v_camp public.campanhas%rowtype;
  v_p public.campanha_participantes%rowtype;
  v_e public.campanha_entregas%rowtype;
begin
  perform public.campanha_assert_coordenacao();
  v_actor := public.my_profile_id();
  if p_motivo is null or char_length(btrim(p_motivo)) not between 3 and 200 then
    raise exception 'Motivo obrigatório, entre 3 e 200 caracteres.';
  end if;
  select * into v_camp
    from public.campanhas c where c.id = p_campanha
   for share;
  if not found then
    raise exception 'Campanha não encontrada.';
  end if;
  select * into v_p
    from public.campanha_participantes p
   where p.campanha_id = p_campanha and p.profile_id = p_profile
   for update;
  if not found then
    raise exception 'Participante não encontrado nesta campanha.';
  end if;
  select e.* into v_e
    from public.campanha_entregas e
   where e.campanha_id = p_campanha and e.profile_id = p_profile
   for update;
  if not found then
    raise exception 'Entrega não encontrada.';
  end if;
  if v_p.kit_completo_em is null then
    raise exception 'O participante não possui kit completo a rebaixar.';
  end if;
  if v_e.kit_consumido_em is not null and v_e.kit_entregue <> 'completo' then
    raise exception 'Só é possível rebaixar uma entrega de kit completo já registrada.';
  end if;
  if v_e.rebaixado_para_padrao_em is not null then
    return;
  end if;

  update public.campanha_entregas e
     set rebaixado_para_padrao_em = now(),
         rebaixado_motivo = btrim(p_motivo)
   where e.campanha_id = p_campanha
     and e.profile_id = p_profile;
  insert into public.campanha_entrega_eventos
    (campanha_id, profile_id, tipo, kit, status, obs, criado_por)
  values
    (p_campanha, p_profile, 'rebaixamento', 'padrao', v_e.status,
     btrim(p_motivo), v_actor);
end;
$body$;

create or replace function public.campanha_entrega_rebaixamento_reverter(
  p_campanha text, p_profile uuid, p_motivo text
) returns void
language plpgsql security definer set search_path = '' as $body$
declare
  v_actor uuid;
  v_camp public.campanhas%rowtype;
  v_p public.campanha_participantes%rowtype;
  v_e public.campanha_entregas%rowtype;
begin
  perform public.campanha_assert_coordenacao();
  v_actor := public.my_profile_id();
  if p_motivo is null or char_length(btrim(p_motivo)) not between 3 and 200 then
    raise exception 'Motivo obrigatório, entre 3 e 200 caracteres.';
  end if;
  select * into v_camp
    from public.campanhas c where c.id = p_campanha
   for share;
  if not found then
    raise exception 'Campanha não encontrada.';
  end if;
  select * into v_p
    from public.campanha_participantes p
   where p.campanha_id = p_campanha and p.profile_id = p_profile
   for update;
  if not found then
    raise exception 'Participante não encontrado nesta campanha.';
  end if;
  select e.* into v_e
    from public.campanha_entregas e
   where e.campanha_id = p_campanha and e.profile_id = p_profile
   for update;
  if not found then
    raise exception 'Entrega não encontrada.';
  end if;
  if v_e.rebaixado_para_padrao_em is null then
    return;
  end if;
  update public.campanha_entregas e
     set rebaixado_para_padrao_em = null,
         rebaixado_motivo = null
   where e.campanha_id = p_campanha
     and e.profile_id = p_profile;
  insert into public.campanha_entrega_eventos
    (campanha_id, profile_id, tipo, kit, status, obs, criado_por)
  values
    (p_campanha, p_profile, 'reversao_rebaixamento', 'completo', v_e.status,
     btrim(p_motivo), v_actor);
end;
$body$;

create or replace function public.campanha_entrega_desbloquear(
  p_campanha text, p_profile uuid, p_motivo text
) returns void
language plpgsql security definer set search_path = '' as $body$
declare
  v_actor uuid;
  v_camp public.campanhas%rowtype;
  v_p public.campanha_participantes%rowtype;
  v_e public.campanha_entregas%rowtype;
begin
  perform public.campanha_assert_coordenacao();
  v_actor := public.my_profile_id();
  if p_motivo is null or char_length(btrim(p_motivo)) not between 3 and 200 then
    raise exception 'Motivo obrigatório, entre 3 e 200 caracteres.';
  end if;
  select * into v_camp
    from public.campanhas c where c.id = p_campanha
   for share;
  if not found then
    raise exception 'Campanha não encontrada.';
  end if;
  select * into v_p
    from public.campanha_participantes p
   where p.campanha_id = p_campanha and p.profile_id = p_profile
   for update;
  if not found then
    raise exception 'Participante não encontrado nesta campanha.';
  end if;
  select e.* into v_e
    from public.campanha_entregas e
   where e.campanha_id = p_campanha and e.profile_id = p_profile
   for update;
  if not found then
    raise exception 'Entrega não encontrada.';
  end if;
  if v_e.status <> 'bloqueada' then
    return;
  end if;
  update public.campanha_entregas e
     set status = 'pendente'
   where e.campanha_id = p_campanha
     and e.profile_id = p_profile;
  insert into public.campanha_entrega_eventos
    (campanha_id, profile_id, tipo, status, obs, criado_por)
  values
    (p_campanha, p_profile, 'desbloqueio', 'pendente',
     btrim(p_motivo), v_actor);
end;
$body$;

create or replace function public.campanha_entrega_ajuste_registrar(
  p_campanha text, p_profile uuid, p_motivo text
) returns void
language plpgsql security definer set search_path = '' as $body$
declare
  v_actor uuid;
  v_camp public.campanhas%rowtype;
  v_p public.campanha_participantes%rowtype;
  v_e public.campanha_entregas%rowtype;
begin
  perform public.campanha_assert_coordenacao();
  v_actor := public.my_profile_id();
  if p_motivo is null or char_length(btrim(p_motivo)) not between 3 and 200 then
    raise exception 'Motivo obrigatório, entre 3 e 200 caracteres.';
  end if;
  select * into v_camp
    from public.campanhas c where c.id = p_campanha
   for share;
  if not found then
    raise exception 'Campanha não encontrada.';
  end if;
  select * into v_p
    from public.campanha_participantes p
   where p.campanha_id = p_campanha and p.profile_id = p_profile
   for update;
  if not found then
    raise exception 'Participante não encontrado nesta campanha.';
  end if;
  select e.* into v_e
    from public.campanha_entregas e
   where e.campanha_id = p_campanha and e.profile_id = p_profile
   for update;
  if not found then
    raise exception 'Entrega não encontrada.';
  end if;
  if v_e.status <> 'entregue' then
    raise exception 'Ajuste operacional só se aplica a entrega registrada.';
  end if;
  update public.campanha_entregas e
     set status = 'ajuste_operacional'
   where e.campanha_id = p_campanha
     and e.profile_id = p_profile;
  insert into public.campanha_entrega_eventos
    (campanha_id, profile_id, tipo, status, obs, criado_por)
  values
    (p_campanha, p_profile, 'ajuste_operacional', 'ajuste_operacional',
     btrim(p_motivo), v_actor);
end;
$body$;

create or replace function public.campanha_entrega_ajuste_encerrar(
  p_campanha text, p_profile uuid, p_motivo text
) returns void
language plpgsql security definer set search_path = '' as $body$
declare
  v_actor uuid;
  v_camp public.campanhas%rowtype;
  v_p public.campanha_participantes%rowtype;
  v_e public.campanha_entregas%rowtype;
begin
  perform public.campanha_assert_coordenacao();
  v_actor := public.my_profile_id();
  if p_motivo is null or char_length(btrim(p_motivo)) not between 3 and 200 then
    raise exception 'Motivo obrigatório, entre 3 e 200 caracteres.';
  end if;
  select * into v_camp
    from public.campanhas c where c.id = p_campanha
   for share;
  if not found then
    raise exception 'Campanha não encontrada.';
  end if;
  select * into v_p
    from public.campanha_participantes p
   where p.campanha_id = p_campanha and p.profile_id = p_profile
   for update;
  if not found then
    raise exception 'Participante não encontrado nesta campanha.';
  end if;
  select e.* into v_e
    from public.campanha_entregas e
   where e.campanha_id = p_campanha and e.profile_id = p_profile
   for update;
  if not found then
    raise exception 'Entrega não encontrada.';
  end if;
  if v_e.status <> 'ajuste_operacional' then
    return;
  end if;
  update public.campanha_entregas e
     set status = 'entregue'
   where e.campanha_id = p_campanha
     and e.profile_id = p_profile;
  insert into public.campanha_entrega_eventos
    (campanha_id, profile_id, tipo, status, obs, criado_por)
  values
    (p_campanha, p_profile, 'ajuste_operacional', 'entregue',
     btrim(p_motivo), v_actor);
end;
$body$;

-- grants/revokes das funções emitidas nesta substituição (D36):
-- fluxos de participante/coordenação com autorização fina no corpo ficam com
-- authenticated+service_role; travas de job e consolidação só service_role.
revoke all on function
  public.anistia_cobertura(uuid), public.anistia_cobertura(uuid[]),
  public.campanha_anistia_previa(uuid),
  public.campanha_anistia_registrar(uuid,integer,boolean,text,text),
  public.campanha_kit_contestar(text,uuid,text),
  public.campanha_kit_contestacao_rejeitar(text,uuid,text),
  public.campanha_anistia_anular(text,uuid,text),
  public.campanha_rematch_cobertura_aprovar(uuid,uuid,smallint[],text),
  public.campanha_rematch_cobertura_revogar(uuid,text),
  public.campanha_excecao_conceder(text,uuid,text),
  public.campanha_kit_padrao_travar(text,uuid,timestamptz),
  public.campanha_kit_travar_regra(text,uuid,timestamptz),
  public.campanha_ponto_creditar(text,uuid,text,smallint,text,timestamptz),
  public.campanha_pontos_creditar_lote(text,jsonb),
  public.campanha_consolidacao_registrar(text,timestamptz),
  public.campanha_entrega_liberar(text),
  public.campanha_entrega_previa_separacao(text),
  public.campanha_entrega_registrar(text,uuid,text),
  public.campanha_entrega_rebaixar(text,uuid,text),
  public.campanha_entrega_rebaixamento_reverter(text,uuid,text),
  public.campanha_entrega_desbloquear(text,uuid,text),
  public.campanha_entrega_ajuste_registrar(text,uuid,text),
  public.campanha_entrega_ajuste_encerrar(text,uuid,text)
  from public, anon, authenticated, service_role;

grant execute on function
  public.anistia_cobertura(uuid), public.anistia_cobertura(uuid[]),
  public.campanha_anistia_previa(uuid),
  public.campanha_anistia_registrar(uuid,integer,boolean,text,text),
  public.campanha_kit_contestar(text,uuid,text),
  public.campanha_kit_contestacao_rejeitar(text,uuid,text),
  public.campanha_anistia_anular(text,uuid,text),
  public.campanha_rematch_cobertura_aprovar(uuid,uuid,smallint[],text),
  public.campanha_rematch_cobertura_revogar(uuid,text),
  public.campanha_excecao_conceder(text,uuid,text)
  to authenticated, service_role;

grant execute on function
  public.campanha_entrega_liberar(text),
  public.campanha_entrega_previa_separacao(text),
  public.campanha_entrega_registrar(text,uuid,text),
  public.campanha_entrega_rebaixar(text,uuid,text),
  public.campanha_entrega_rebaixamento_reverter(text,uuid,text),
  public.campanha_entrega_desbloquear(text,uuid,text),
  public.campanha_entrega_ajuste_registrar(text,uuid,text),
  public.campanha_entrega_ajuste_encerrar(text,uuid,text)
  to authenticated, service_role;

grant execute on function
  public.campanha_kit_padrao_travar(text,uuid,timestamptz),
  public.campanha_kit_travar_regra(text,uuid,timestamptz),
  public.campanha_ponto_creditar(text,uuid,text,smallint,text,timestamptz),
  public.campanha_pontos_creditar_lote(text,jsonb),
  public.campanha_consolidacao_registrar(text,timestamptz)
  to service_role;

-- ============================================================================
-- 10) TELEMETRIA C05 (D28/D29) E MATRIZ FINAL DE GRANTS (D36)
-- ============================================================================

-- D28 — reescrita a partir da 0221, preservando retorno/contagem, whitelist,
-- janela de meta.ts, octet_length(meta)<=1024, limit 30 e grants; acrescenta
-- as 6 ações client-side da campanha e o descarte SQL para mentorado.
create or replace function public.registrar_produto_eventos(p_eventos jsonb)
returns integer
language plpgsql security definer set search_path = 'public' as $function$
declare
  v_profile uuid;
  v_papel text;
  v_n int := 0;
begin
  v_profile := public.my_profile_id();
  if v_profile is null then
    return 0;
  end if;
  v_papel := public.my_role();

  insert into public.produto_eventos (profile_id, papel, superficie, acao, meta, created_at)
    select
      v_profile,
      coalesce(v_papel, 'desconhecido'),
      left(e.superficie, 64),
      e.acao,
      coalesce(e.meta, '{}'::jsonb),
      case
        when (e.meta->>'ts') ~ '^\d+$'
          and to_timestamp((e.meta->>'ts')::double precision / 1000)
              between now() - interval '1 hour' and now() + interval '5 minutes'
        then to_timestamp((e.meta->>'ts')::double precision / 1000)
        else now()
      end
    from jsonb_to_recordset(
      case when jsonb_typeof(p_eventos) = 'array' then p_eventos else '[]'::jsonb end
    ) as e(superficie text, acao text, meta jsonb)
    where e.acao in (
      'pageview', 'clique', 'busca', 'sort', 'dialog',
      'nudge', 'form_emitido', 'material_aberto', 'lembrete_whatsapp',
      'permanencia', 'rolagem',
      'plano_proposto', 'plano_aceito', 'plano_contestado',
      'plano_passo', 'plano_intervencao', 'plano_guia',
      'campanha_pagina_aberta', 'campanha_carrossel_visto',
      'campanha_carrossel_trocado', 'campanha_proximo_passo_clicado',
      'campanha_3d_carregado', 'campanha_3d_fallback'
    )
      and e.acao is not null
      and e.superficie is not null and e.superficie <> ''
      and jsonb_typeof(coalesce(e.meta, '{}'::jsonb)) = 'object'
      and octet_length(coalesce(e.meta, '{}'::jsonb)::text) <= 1024
      and (
        e.acao not like 'campanha\_%' escape '\'
        or v_papel is distinct from 'mentorado'
      )
    limit 30;
  get diagnostics v_n = row_count;
  return v_n;
end $function$;

-- D29 — caminho server-side: papel real em profiles.role, retorno false sem
-- inserir para mentorado, whitelist fechada e carimbo do fato controlado.
create or replace function public.campanha_produto_evento_server(
  p_profile uuid,
  p_superficie text,
  p_acao text,
  p_meta jsonb,
  p_fato_em timestamptz
) returns boolean
language plpgsql security definer set search_path = '' as $body$
declare
  v_papel text;
begin
  -- Função executável externamente só por service_role (matriz de grants). Ela
  -- também é composta dentro de RPCs definer da coordenação, caso da entrega.
  if p_profile is null then
    raise exception 'Profile obrigatório.';
  end if;
  if p_superficie is null or btrim(p_superficie) = '' then
    raise exception 'Superfície de telemetria obrigatória.';
  end if;
  if p_acao is null or p_acao not in (
    'campanha_pagina_aberta', 'campanha_carrossel_visto',
    'campanha_carrossel_trocado', 'campanha_proximo_passo_clicado',
    'campanha_3d_carregado', 'campanha_3d_fallback',
    'campanha_conquista_travada', 'campanha_entrega_registrada'
  ) then
    raise exception 'Ação de telemetria de campanha inválida.';
  end if;
  if p_meta is not null and (
    jsonb_typeof(p_meta) <> 'object'
    or octet_length(p_meta::text) > 1024
  ) then
    raise exception 'Meta de telemetria inválida ou acima de 1024 bytes.';
  end if;
  select pr.role::text into v_papel
    from public.profiles pr
   where pr.id = p_profile;
  if not found then
    raise exception 'Profile não encontrado.';
  end if;
  if v_papel = 'mentorado' and p_acao like 'campanha\_%' escape '\' then
    return false;
  end if;
  insert into public.produto_eventos
    (profile_id, papel, superficie, acao, meta, created_at)
  values
    (p_profile, v_papel, left(btrim(p_superficie), 64), p_acao,
     coalesce(p_meta, '{}'::jsonb), coalesce(p_fato_em, now()));
  return true;
end;
$body$;

-- grants telemetria: registrar_produto_eventos mantém o grant original da
-- 0221 (authenticated; clients de produto); o caminho server-side é interno.
revoke all on function public.registrar_produto_eventos(jsonb),
  public.campanha_produto_evento_server(uuid,text,text,jsonb,timestamptz)
  from public, anon, authenticated, service_role;
grant execute on function public.registrar_produto_eventos(jsonb)
  to authenticated;
grant execute on function public.campanha_produto_evento_server(uuid,text,text,jsonb,timestamptz)
  to service_role;

-- ----------------------------------------------------------------------------
-- MATRIZ EXECUTE FINAL (D36) — resumo do que está aplicado acima:
--
--   função                                      | authenticated | service_role
--   --------------------------------------------+---------------+-------------
--   campanha_configurar / ativar / desativar    |      sim      |     sim
--   campanha_superficies_definir                |      sim      |     sim
--   campanha_kits_estoque_definir               |      sim      |     sim
--   campanha_entrega_liberar                    |      sim      |     sim
--   campanha_anistia_previa / registrar         |      sim      |     sim
--   anistia_cobertura (uuid e uuid[])           |      sim      |     sim
--   campanha_kit_contestar                      |      sim      |     sim
--   campanha_kit_contestacao_rejeitar           |      sim      |     sim
--   campanha_anistia_anular                     |      sim      |     sim
--   campanha_rematch_cobertura_aprovar/revogar  |      sim      |     sim
--   campanha_excecao_conceder                   |      sim      |     sim
--   campanha_entrega_previa_separacao         |      sim      |     sim
--   campanha_entrega_registrar/rebaixar/etc.    |      sim      |     sim
--   registrar_produto_eventos (0221 reescrita)  |      sim      |     não
--   campanha_d0_congelar                        |      não      |     sim
--   campanha_kit_padrao_travar                  |      não      |     sim
--   campanha_kit_travar_regra                   |      não      |     sim
--   campanha_ponto_creditar / creditar_lote     |      não      |     sim
--   campanha_consolidacao_registrar             |      não      |     sim
--   campanha_produto_evento_server              |      não      |     sim
--   anistia_numeros_cobertos                    |      não      |     sim
--   campanha_anistia_calcular_numeros           |      não      |     sim
--   campanha_resolver_envio / _operacional      |      não      |     sim
--   asserts, guards de trigger, demais helpers  |      não      |     não
--
-- anon nunca recebe EXECUTE; ator nunca vem de parâmetro de cliente.

commit;
