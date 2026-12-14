-- ============================================================================
-- 0255 — RETROSPECTIVA AGREGADA: GERAÇÕES VERSIONADAS + FILA DE REVISÃO
-- ============================================================================
-- Persistência das edições agregadas (plano retrospectiva-agregada F14/F15,
-- modelo de versões de avaliacao-llm-conectores.md C2/C3): toda edição é um
-- retrato do momento da montagem e passa por revisão humana antes de chegar
-- ao leitor.
--
-- Ciclo de vida (C2):
--   rascunho  — montado com o snapshot dos fatos daquele momento
--   revisada  — aprovada na fila rápida, aguardando publicação
--   publicada — congelada, imutável (trigger), é o que o leitor vê
--   rejeitada — descartada com motivo; a próxima montagem vira versão n+1
-- Fato novo relevante (fontes_hash diferente) → NOVO rascunho versão n+1
-- ligado por versao_anterior_id; publicada NUNCA muda em silêncio — nem na
-- substituição: a versão nova é publicada ao lado da anterior e o leitor
-- lê sempre a versão publicada mais alta da sua edição.
--
-- Privacidade por construção:
--   · escrita só via RPCs security definer — nenhum grant direto de
--     insert/update/delete para ninguém (nem service_role por grant: o
--     papel service_role ignora RLS mas EXECUTE é revogado por padrão e
--     concedido só onde cabe);
--   · leitor (jovem/mentor) lê SOMENTE estado 'publicada' de si mesmo,
--     pela view retrospectiva_publicada_leitor — rascunho/revisada/
--     rejeitada nunca saem do recorte da coordenação;
--   · coordenação lê tudo pelas views security_barrier com my_role();
--   · rejeição exige motivo (auditoria da fila, C3 item 5);
--   · ledger append-only de transições: revisor + data/hora em cada
--     transição de cada versão (C3 item 7), sem update nem delete.
--
-- O snapshot (fatos_snapshot) e a montagem (montagem_cenas) carregam o
-- conteúdo editorial da edição — que no recorte mentor nunca contém nome
-- de jovem (a poda acontece antes da montagem, e o checklist do dry-run
-- reprova vazamento). Mesmo assim a tabela é tratada como potencial no
-- inventário LGPD: o jsonb é opaco para o banco.

begin;

-- ============================================================================
-- 1) TABELA DE VERSÕES
-- ============================================================================

create table public.retrospectiva_geracoes (
  id uuid primary key default gen_random_uuid(),
  leitor_profile_id uuid not null references public.profiles(id),
  papel_leitura text not null check (papel_leitura in ('jovem', 'mentor')),
  -- edicao_key identifica a edição (leitor+papel+duplas+janela), versao a
  -- montagem específica dentro dela — o detector de mudança é fontes_hash.
  edicao_key text not null check (btrim(edicao_key) <> ''),
  versao integer not null check (versao >= 1),
  fontes_hash text not null check (btrim(fontes_hash) <> ''),
  -- entrada factual congelada da montagem (engine montarEntradaEdicao):
  -- fatos por ref, elegibilidade, janela. É o que a inspeção da fila usa
  -- para rastrear cada número à variável de origem.
  fatos_snapshot jsonb not null,
  -- sequência montada: cenas na ordem final com origem por cena/junção
  -- (biblioteca:id-variante | llm | neutro | deterministico), omissões,
  -- supressões e o checklist auditável do dry-run.
  montagem_cenas jsonb not null,
  estado text not null default 'rascunho'
    check (estado in ('rascunho', 'revisada', 'publicada', 'rejeitada')),
  motivo_rejeicao text
    check (motivo_rejeicao is null or char_length(motivo_rejeicao) <= 500),
  -- carimbo da montagem (o "agora" dos fatos), não da gravação da linha.
  gerado_em timestamptz not null,
  revisor_profile_id uuid references public.profiles(id),
  revisada_em timestamptz,
  publicada_em timestamptz,
  rejeitada_em timestamptz,
  versao_anterior_id uuid references public.retrospectiva_geracoes(id),
  criado_em timestamptz not null default now(),
  unique (leitor_profile_id, papel_leitura, edicao_key, versao),
  check (jsonb_typeof(fatos_snapshot) = 'object'),
  check (jsonb_typeof(montagem_cenas) = 'object'),
  -- carimbos são histórico das transições, não espelho do estado: a
  -- exigência é direcional (estado ⇒ carimbo), nunca ao contrário — uma
  -- publicada conserva o revisada_em de quando foi aprovada, e isso é
  -- parte da trilha, não inconsistência
  check (estado <> 'rascunho' or (revisada_em is null and publicada_em is null
         and rejeitada_em is null)),
  check (estado <> 'revisada' or (revisada_em is not null
         and revisor_profile_id is not null)),
  check (estado <> 'publicada' or (publicada_em is not null
         and revisor_profile_id is not null)),
  check (estado <> 'rejeitada' or (motivo_rejeicao is not null
         and rejeitada_em is not null))
);

create index retrospectiva_geracoes_fila_idx
  on public.retrospectiva_geracoes (estado, criado_em)
  where estado in ('rascunho', 'revisada');

create index retrospectiva_geracoes_leitor_idx
  on public.retrospectiva_geracoes (leitor_profile_id, papel_leitura, edicao_key, versao desc);

-- ============================================================================
-- 2) LEDGER APPEND-ONLY DE TRANSIÇÕES (auditoria C3 item 7)
-- ============================================================================

create table public.retrospectiva_geracao_eventos (
  id bigint generated always as identity primary key,
  geracao_id uuid not null references public.retrospectiva_geracoes(id),
  tipo text not null check (tipo in (
    'criacao', 'aprovacao', 'publicacao', 'rejeicao',
    'omissao_conector', 'substituicao_publicada')),
  motivo text check (motivo is null or char_length(motivo) <= 500),
  payload jsonb not null default '{}'::jsonb,
  ator_profile_id uuid references public.profiles(id),
  ator_canal text not null
    check (ator_canal in ('authenticated', 'service_role', 'sql_sem_jwt')),
  criado_em timestamptz not null default now()
);

create index retrospectiva_geracao_eventos_geracao_idx
  on public.retrospectiva_geracao_eventos (geracao_id, criado_em);

-- ledger é append-only de verdade: ninguém edita nem apaga histórico
create or replace function public.retrospectiva_geracao_eventos_guard()
returns trigger language plpgsql set search_path = '' as $body$
begin
  raise exception 'O histórico de revisão da retrospectiva não pode ser alterado nem apagado.';
end;
$body$;

create trigger retrospectiva_geracao_eventos_guard_trg
  before update or delete on public.retrospectiva_geracao_eventos
  for each row execute function public.retrospectiva_geracao_eventos_guard();

-- publicada é imutável de verdade (C2: nunca muda em silêncio) — nem a
-- própria RPC a edita depois do carimbo; mudança relevante é versão nova.
create or replace function public.retrospectiva_geracoes_publicada_guard()
returns trigger language plpgsql set search_path = '' as $body$
begin
  if old.estado = 'publicada' then
    raise exception 'Edição publicada é imutável: monte uma nova versão.';
  end if;
  -- NEW é null em DELETE: devolver NEW cancelaria silenciosamente a
  -- remoção de rascunhos/rejeitadas — a trava protege só a publicada
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$body$;

create trigger retrospectiva_geracoes_publicada_guard_trg
  before update or delete on public.retrospectiva_geracoes
  for each row execute function public.retrospectiva_geracoes_publicada_guard();

-- ============================================================================
-- 3) RLS + GRANTS FAIL-CLOSED
-- ============================================================================

alter table public.retrospectiva_geracoes enable row level security;
alter table public.retrospectiva_geracao_eventos enable row level security;

revoke all on public.retrospectiva_geracoes, public.retrospectiva_geracao_eventos
  from public, anon, authenticated, service_role;

-- nenhuma policy nas tabelas-base: a leitura acontece só pelas views
-- security_barrier abaixo e a escrita só pelas RPCs definer.

-- ============================================================================
-- 4) VIEWS SECURITY_BARRIER (filtro de papel no corpo)
-- ============================================================================

-- fila única mista da coordenação (C3 item 1): rascunho e revisada de
-- jovem e mentor juntos, com o nome do leitor para a fila — a coordenação
-- já lê profiles no escopo dela.
create or replace view public.retrospectiva_fila_coordenacao
  with (security_barrier=true) as
select g.id, g.leitor_profile_id, g.papel_leitura, g.edicao_key, g.versao,
       g.fontes_hash, g.fatos_snapshot, g.montagem_cenas, g.estado,
       g.motivo_rejeicao, g.gerado_em, g.revisor_profile_id, g.revisada_em,
       g.versao_anterior_id, g.criado_em,
       coalesce(p.nome_social, p.nome) as leitor_nome
  from public.retrospectiva_geracoes g
  join public.profiles p on p.id = g.leitor_profile_id
 where public.my_role() = 'coordenacao'
   and g.estado in ('rascunho', 'revisada');

-- leitor final: SOMENTE a publicada dele, do papel dele — rascunho,
-- revisada e rejeitada não existem neste recorte, por construção.
-- a view expõe TODAS as publicadas do próprio leitor (uma por versão, e
-- publicada nunca é alterada nem removida): quem consome seleciona a de
-- maior versão — como já faz retrospectiva-geracoes.ts/lerPublicadaDoLeitor
create or replace view public.retrospectiva_publicada_leitor
  with (security_barrier=true) as
select g.id, g.leitor_profile_id, g.papel_leitura, g.edicao_key, g.versao,
       g.fontes_hash, g.montagem_cenas, g.gerado_em, g.publicada_em
  from public.retrospectiva_geracoes g
 where g.estado = 'publicada'
   and g.leitor_profile_id = public.my_profile_id();

-- histórico de versões e trilha de auditoria: coordenação.
create or replace view public.retrospectiva_versoes_coordenacao
  with (security_barrier=true) as
select g.id, g.leitor_profile_id, g.papel_leitura, g.edicao_key, g.versao,
       g.fontes_hash, g.estado, g.motivo_rejeicao, g.gerado_em,
       g.revisor_profile_id, g.revisada_em, g.publicada_em, g.rejeitada_em,
       g.versao_anterior_id, g.criado_em, g.montagem_cenas, g.fatos_snapshot
  from public.retrospectiva_geracoes g
 where public.my_role() = 'coordenacao';

create or replace view public.retrospectiva_eventos_coordenacao
  with (security_barrier=true) as
select * from public.retrospectiva_geracao_eventos
 where public.my_role() = 'coordenacao';

revoke all on public.retrospectiva_fila_coordenacao,
  public.retrospectiva_publicada_leitor, public.retrospectiva_versoes_coordenacao,
  public.retrospectiva_eventos_coordenacao
  from public, anon, authenticated;
grant select on public.retrospectiva_fila_coordenacao,
  public.retrospectiva_publicada_leitor, public.retrospectiva_versoes_coordenacao,
  public.retrospectiva_eventos_coordenacao
  to authenticated;

-- ============================================================================
-- 5) RPCs SECURITY DEFINER — a única porta de escrita
-- ============================================================================

-- helper interno: registra no ledger com o canal real do ator.
create or replace function public.retrospectiva_geracao_evento(
  p_geracao uuid, p_tipo text, p_motivo text, p_payload jsonb
) returns void
language plpgsql security definer set search_path = '' as $body$
begin
  insert into public.retrospectiva_geracao_eventos (
    geracao_id, tipo, motivo, payload, ator_profile_id, ator_canal
  ) values (
    p_geracao, p_tipo, p_motivo, coalesce(p_payload, '{}'::jsonb),
    public.my_profile_id(),
    case
      when public.my_profile_id() is not null then 'authenticated'
      when auth.jwt() is null then 'sql_sem_jwt'
      else 'service_role'
    end
  );
end;
$body$;

-- registrar rascunho (batch): monta versão n+1 quando os fatos mudaram ou
-- não existe versão ainda; mesma hash na versão mais recente viva = no-op
-- (não enche a fila de fadiga). Nunca toca em publicada: se a mais
-- recente está publicada e a hash é igual, nada acontece; se mudou, a
-- versão nova nasce em rascunho ligada à anterior.
create or replace function public.retrospectiva_geracao_registrar(
  p_leitor uuid,
  p_papel text,
  p_edicao_key text,
  p_versao integer,
  p_fontes_hash text,
  p_fatos jsonb,
  p_montagem jsonb,
  p_gerado_em timestamptz,
  p_forcar boolean default false
) returns uuid
language plpgsql security definer set search_path = '' as $body$
declare
  v_recente record;
  v_id uuid;
  v_canal text;
begin
  if p_papel not in ('jovem', 'mentor') then
    raise exception 'Papel de leitura inválido.';
  end if;
  if p_leitor is null then
    raise exception 'Leitor inválido.';
  end if;
  -- batch roda como service_role; coordenação pode montar manualmente.
  v_canal := case when public.my_profile_id() is not null then 'authenticated' else 'service_role' end;
  if v_canal = 'authenticated' and public.my_role() <> 'coordenacao' then
    raise exception 'Somente a coordenação pode registrar edições manualmente.';
  end if;

  select id, versao, fontes_hash, estado into v_recente
    from public.retrospectiva_geracoes
   where leitor_profile_id = p_leitor
     and papel_leitura = p_papel
     and edicao_key = p_edicao_key
   order by versao desc
   limit 1;

  -- no-op exato: mesma hash na versão mais recente e sem força — a edição
  -- não mudou, não há o que revisar de novo. 'rejeitada' entra na lista
  -- porque a engine é determinística: rejeitar um rascunho e deixar a
  -- mesma hash regenerar faria o batch recriar uma versão bit-idêntica a
  -- cada rodada — a rejeição precisa vencer até os fatos mudarem de verdade
  -- (regeneração explícita continua disponível via p_forcar).
  if not p_forcar and v_recente.id is not null
     and v_recente.fontes_hash = p_fontes_hash
     and v_recente.estado in ('rascunho', 'revisada', 'publicada', 'rejeitada') then
    return null;
  end if;

  insert into public.retrospectiva_geracoes (
    leitor_profile_id, papel_leitura, edicao_key, versao, fontes_hash,
    fatos_snapshot, montagem_cenas, gerado_em, versao_anterior_id
  ) values (
    p_leitor, p_papel, p_edicao_key,
    coalesce(v_recente.versao, 0) + 1, p_fontes_hash,
    p_fatos, p_montagem, p_gerado_em,
    v_recente.id
  ) returning id into v_id;

  perform public.retrospectiva_geracao_evento(v_id, 'criacao', null, jsonb_build_object(
    'fontes_hash', p_fontes_hash, 'versao', coalesce(v_recente.versao, 0) + 1));
  return v_id;
end;
$body$;

-- transições da fila (C3 item 5): aprovar rascunho→revisada, publicar
-- revisada→publicada (derrubando a publicada anterior da mesma edição na
-- mesma transação), rejeitar com motivo. Só coordenação; ator nunca vem
-- de parâmetro.
create or replace function public.retrospectiva_geracao_transicao(
  p_id uuid,
  p_acao text,
  p_motivo text default null
) returns void
language plpgsql security definer set search_path = '' as $body$
declare
  v_me uuid := public.my_profile_id();
  v_geracao record;
  v_agora timestamptz := now();
begin
  if v_me is null then
    raise exception 'Sessão inválida.';
  end if;
  if public.my_role() <> 'coordenacao' then
    raise exception 'Somente a coordenação revisa retrospectivas.';
  end if;

  select id, estado, leitor_profile_id, papel_leitura, edicao_key into v_geracao
    from public.retrospectiva_geracoes where id = p_id
   for update;
  if not found then
    raise exception 'Edição não encontrada.';
  end if;

  if p_acao = 'aprovar' then
    if v_geracao.estado <> 'rascunho' then
      raise exception 'Só se aprova uma edição em rascunho.';
    end if;
    update public.retrospectiva_geracoes
       set estado = 'revisada', revisada_em = v_agora, revisor_profile_id = v_me
     where id = p_id;
    perform public.retrospectiva_geracao_evento(p_id, 'aprovacao', null, '{}'::jsonb);

  elsif p_acao = 'publicar' then
    if v_geracao.estado <> 'revisada' then
      raise exception 'Só se publica uma edição revisada.';
    end if;
    -- a publicada anterior NÃO é tocada: imutável vale para sempre e a
    -- leitura do leitor pega a versão publicada mais alta da edição —
    -- nenhuma janela de silêncio, nenhuma escrita em retrato congelado
    update public.retrospectiva_geracoes
       set estado = 'publicada', publicada_em = v_agora, revisor_profile_id = v_me
     where id = p_id;
    perform public.retrospectiva_geracao_evento(p_id, 'publicacao', null, '{}'::jsonb);

  elsif p_acao = 'rejeitar' then
    if v_geracao.estado not in ('rascunho', 'revisada') then
      raise exception 'Só se rejeita edição em rascunho ou revisada.';
    end if;
    if p_motivo is null or btrim(p_motivo) = '' then
      raise exception 'A rejeição precisa de um motivo.';
    end if;
    update public.retrospectiva_geracoes
       set estado = 'rejeitada', motivo_rejeicao = btrim(p_motivo),
           rejeitada_em = v_agora, revisor_profile_id = v_me
     where id = p_id;
    perform public.retrospectiva_geracao_evento(p_id, 'rejeicao', btrim(p_motivo), '{}'::jsonb);

  else
    raise exception 'Ação desconhecida.';
  end if;
end;
$body$;

-- omitir conector (C3 item 5): a montagem nova chega pronta do servidor
-- (a cirurgia de texto é código, não SQL) — a RPC trava estado/raspel e
-- audita. Só em rascunho: depois de aprovada, mexer no texto é versão
-- nova, nunca emenda silenciosa.
create or replace function public.retrospectiva_geracao_atualizar_montagem(
  p_id uuid,
  p_montagem jsonb,
  p_conector_omitido text
) returns void
language plpgsql security definer set search_path = '' as $body$
declare
  v_me uuid := public.my_profile_id();
  v_estado text;
begin
  if v_me is null then
    raise exception 'Sessão inválida.';
  end if;
  if public.my_role() <> 'coordenacao' then
    raise exception 'Somente a coordenação revisa retrospectivas.';
  end if;
  if jsonb_typeof(p_montagem) <> 'object' then
    raise exception 'Montagem inválida.';
  end if;

  select estado into v_estado
    from public.retrospectiva_geracoes where id = p_id
   for update;
  if not found then
    raise exception 'Edição não encontrada.';
  end if;
  if v_estado <> 'rascunho' then
    raise exception 'Só se omite conector de uma edição em rascunho.';
  end if;

  update public.retrospectiva_geracoes
     set montagem_cenas = p_montagem
   where id = p_id;
  perform public.retrospectiva_geracao_evento(p_id, 'omissao_conector', null,
    jsonb_build_object('conector', p_conector_omitido));
end;
$body$;

-- grants da camada de escrita: registrar é do batch (service_role) ou da
-- coordenação; as transições são da coordenação autenticada. EXECUTE fica
-- revogado para todo mundo por padrão e aberto só onde cabe.
revoke all on function public.retrospectiva_geracao_evento(uuid, text, text, jsonb)
  from public, anon, authenticated, service_role;
revoke all on function public.retrospectiva_geracao_registrar(uuid, text, text, integer, text, jsonb, jsonb, timestamptz, boolean)
  from public, anon, authenticated;
revoke all on function public.retrospectiva_geracao_transicao(uuid, text, text)
  from public, anon, authenticated;
revoke all on function public.retrospectiva_geracao_atualizar_montagem(uuid, jsonb, text)
  from public, anon, authenticated;

grant execute on function public.retrospectiva_geracao_registrar(uuid, text, text, integer, text, jsonb, jsonb, timestamptz, boolean)
  to authenticated, service_role;
grant execute on function public.retrospectiva_geracao_transicao(uuid, text, text)
  to authenticated;
grant execute on function public.retrospectiva_geracao_atualizar_montagem(uuid, jsonb, text)
  to authenticated;

commit;
