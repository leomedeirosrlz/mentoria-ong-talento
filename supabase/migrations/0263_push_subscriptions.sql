-- 0263 — push de navegador (Web Push): inscrições + disparo central.
--
-- EXCEÇÃO à regra de docs/convencoes/agents-migrations.md (arquivo escrito
-- por agente, autorizado pelo orchestrator em 18/dez/2026): vive só na
-- branch feat/push-navegador-real e foi aplicado só no Supabase efêmero
-- local. Revisão de reviewer/gate antes de integrar; staging/produção só com
-- autorização explícita do Thiago. Ordem de consolidação: 0261 (036) →
-- 0262 (sino) → 0263 (esta).
--
-- 1) push_subscriptions — uma row por navegador inscrito. O endpoint é a
--    URL de capacidade do provedor (FCM, Mozilla, Apple) e p256dh/auth são
--    as chaves públicas que cifram o payload. Nada disso é segredo do
--    servidor; a chave privada VAPID mora só no ambiente do app.
--    Dono = profile (não auth.uid): mesmo critério de notificacoes (0018),
--    via my_profile_id(). Cada pessoa lê, cria, atualiza e apaga só as
--    próprias linhas. O envio (src/lib/push/enviar.ts) usa service role,
--    que bypassa RLS por contrato, porque quem notifica é sempre outra
--    pessoa. endpoint UNIQUE: o upsert da rota é por endpoint; endpoint de
--    outra conta não é tomado (a policy de update barra e a rota responde
--    409).
--
-- 2) Disparo central — "todas as notificações viram push" (decisão do
--    Thiago). Notificação nasce em vários lugares: notificar() do app e
--    dezenas de RPCs/triggers SQL. O único ponto comum é o INSERT em
--    public.notificacoes, então o gatilho mora aqui: trigger AFTER INSERT
--    por statement (transition table — um comunicado pra 500 pessoas vira
--    poucas chamadas, não 500) enfileira no pg_net um POST pra
--    /api/push/disparo com os ids. O pg_net só envia depois do COMMIT, então
--    insert desfeito não vira push. A rota relê as rows por id com service
--    role, então o corpo não carrega texto da notificação.
--    URL e bearer saem do Supabase Vault (push_disparo_url,
--    push_disparo_segredo). Sem os dois segredos o gatilho não faz nada:
--    é assim que o push fica desligado em staging/produção até a etapa de
--    deploy configurar o Vault e o VAPID. Qualquer erro no gatilho vira
--    WARNING: push é complemento do sininho e nunca derruba o insert.
--
-- Rollback (manual, se preciso):
--   drop trigger if exists notificacoes_push_disparo on public.notificacoes;
--   drop function if exists public.push_disparar_notificacoes();
--   drop table if exists public.push_subscriptions;
--   (pg_net pode ficar; remover só se nada mais usar: drop extension pg_net)
begin;

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  endpoint text not null unique
    check (endpoint like 'https://%' and char_length(endpoint) <= 2048),
  p256dh text not null check (char_length(p256dh) between 80 and 100),
  auth text not null check (char_length(auth) between 16 and 32),
  -- rótulo grosseiro ("Chrome · Android"), nunca o user-agent cru
  user_agent text check (user_agent is null or char_length(user_agent) <= 60),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index push_subscriptions_user_idx on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;

-- o Supabase dá ALL (inclusive TRUNCATE, que passa por cima da RLS) a
-- anon/authenticated em tabela nova do public: zera e devolve só o CRUD
revoke all on public.push_subscriptions from public, anon, authenticated;
grant select, insert, update, delete on public.push_subscriptions to authenticated;

create policy push_subscriptions_dono on public.push_subscriptions
  for all to authenticated
  using (user_id = public.my_profile_id())
  with check (user_id = public.my_profile_id());

-- pg_net cria o próprio schema `net`; é a extensão que o Supabase usa nos
-- Database Webhooks
create extension if not exists pg_net;

create or replace function public.push_disparar_notificacoes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text;
  v_segredo text;
  v_ids uuid[];
begin
  select max(s.decrypted_secret) filter (where s.name = 'push_disparo_url'),
         max(s.decrypted_secret) filter (where s.name = 'push_disparo_segredo')
    into v_url, v_segredo
    from vault.decrypted_secrets s
   where s.name in ('push_disparo_url', 'push_disparo_segredo');

  -- sem Vault configurado = push desligado neste ambiente
  if coalesce(v_url, '') = '' or coalesce(v_segredo, '') = '' then
    return null;
  end if;

  -- lotes de 200 ids: corpo pequeno e cada chamada da rota cabe no tempo
  for v_ids in
    select array_agg(n.id order by n.id)
      from (select id, (row_number() over (order by id) - 1) / 200 as lote
              from novas) n
     group by n.lote
  loop
    perform net.http_post(
      url := v_url,
      body := jsonb_build_object('ids', to_jsonb(v_ids)),
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || v_segredo
      ),
      timeout_milliseconds := 10000
    );
  end loop;

  return null;
exception when others then
  raise warning 'push_disparar_notificacoes: % (%)', sqlerrm, sqlstate;
  return null;
end;
$$;

-- só o trigger chama; ninguém executa direto pela API
revoke all on function public.push_disparar_notificacoes() from public, anon, authenticated;

create trigger notificacoes_push_disparo
  after insert on public.notificacoes
  referencing new table as novas
  for each statement
  execute function public.push_disparar_notificacoes();

commit;
