-- 0259 — liga/desliga o e-mail "Sua retrospectiva está pronta" na fila de
-- revisão. Uma row singleton (id boolean true): a ausência dela é o padrão
-- ligado, idêntico ao comportamento anterior à tabela.
--
-- Só a coordenação lê e escreve (has_papel cobre o papel secundário, mesmo
-- critério de digest_config/0210 e das actions da fila). Os grants são para
-- authenticated; a policy fecha em coordenação. O job/servidor usa service
-- role quando precisar, que bypassa RLS por contrato.
begin;

create table public.retrospectiva_email_config (
  id boolean primary key default true check (id),
  enviar_emails boolean not null default true,
  atualizado_por uuid references public.profiles (id),
  atualizado_em timestamptz not null default now()
);

alter table public.retrospectiva_email_config enable row level security;

revoke all on public.retrospectiva_email_config from public, anon;
grant select, insert, update on public.retrospectiva_email_config to authenticated;

drop policy if exists retrospectiva_email_config_coord on public.retrospectiva_email_config;
create policy retrospectiva_email_config_coord on public.retrospectiva_email_config
  for all to authenticated
  using (public.has_papel('coordenacao'))
  with check (public.has_papel('coordenacao'));

commit;
