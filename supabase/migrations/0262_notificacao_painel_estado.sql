-- 0262 — baseline por conta do painel de avisos.
--
-- O badge deixa de ser "não lidas" e passa a ser "chegou depois da última
-- abertura do painel". Esse estado não pode morar em notificacoes: a guarda
-- da 0019 propositalmente permite ao destinatário alterar só lida_em, e
-- abrir o painel não pode marcar item como lido. A escrita direta da tabela
-- fica negada ao authenticated; as duas RPCs abaixo são o único caminho,
-- self-scoped, monotônico e transacional.

begin;

create table if not exists public.notificacao_painel_estado (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  ultima_abertura_em timestamptz
);

comment on table public.notificacao_painel_estado is
  'Baseline por conta da última abertura do painel de avisos (0262). Badge conta created_at posterior a ultima_abertura_em; sem row vale o fallback legado de não lidas.';
comment on column public.notificacao_painel_estado.ultima_abertura_em is
  'Maior created_at de aviso efetivamente carregado na última abertura, clampado em now(). Não é leitura por item.';

alter table public.notificacao_painel_estado enable row level security;

revoke all on public.notificacao_painel_estado from public, anon, authenticated;
grant select on public.notificacao_painel_estado to authenticated;

drop policy if exists notificacao_painel_estado_select
  on public.notificacao_painel_estado;
create policy notificacao_painel_estado_select
  on public.notificacao_painel_estado
  for select to authenticated
  using (profile_id = public.my_profile_id());

-- Abertura do painel: o client envia o created_at do item mais novo que foi
-- efetivamente carregado. Assim uma notificação criada depois da listagem,
-- mas antes do gesto chegar ao servidor, continua contando. Null = painel
-- vazio/no-op. Em conflito vale a baseline mais avançada, nunca regressão.
create or replace function public.registrar_abertura_notificacoes(
  p_visto_ate_em timestamptz
) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare
  v_eu uuid := public.my_profile_id();
  v_nova timestamptz;
  v_base timestamptz;
begin
  if v_eu is null then
    raise exception 'sessao invalida' using errcode = '42501';
  end if;

  if p_visto_ate_em is null then
    select e.ultima_abertura_em into v_base
      from public.notificacao_painel_estado e
     where e.profile_id = v_eu;
    return v_base;
  end if;

  v_nova := least(p_visto_ate_em, now());

  insert into public.notificacao_painel_estado as e
    (profile_id, ultima_abertura_em)
  values (v_eu, v_nova)
  on conflict (profile_id) do update
     set ultima_abertura_em = greatest(
       coalesce(e.ultima_abertura_em, '-infinity'::timestamptz),
       excluded.ultima_abertura_em
     )
  returning ultima_abertura_em into v_base;

  return v_base;
end $$;

-- Ação em massa: marca as rows como lidas e reconhece a mesma leva na
-- baseline dentro da mesma função. Ou tudo confirma, ou a transação falha —
-- nada de metade dos itens lidos com badge ainda aceso (nem vice-versa).
create or replace function public.marcar_todas_notificacoes_lidas(
  p_visto_ate_em timestamptz
) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare
  v_eu uuid := public.my_profile_id();
  v_base timestamptz;
begin
  if v_eu is null then
    raise exception 'sessao invalida' using errcode = '42501';
  end if;

  update public.notificacoes
     set lida_em = now()
   where profile_id = v_eu
     and lida_em is null;

  v_base := public.registrar_abertura_notificacoes(p_visto_ate_em);
  return v_base;
end $$;

revoke all on function public.registrar_abertura_notificacoes(timestamptz)
  from public, anon, authenticated;
grant execute on function public.registrar_abertura_notificacoes(timestamptz)
  to authenticated;

revoke all on function public.marcar_todas_notificacoes_lidas(timestamptz)
  from public, anon, authenticated;
grant execute on function public.marcar_todas_notificacoes_lidas(timestamptz)
  to authenticated;

commit;
