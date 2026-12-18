-- 0260 — "Sua retrospectiva está pronta" entra no log de emails_enviados.
--
-- O aviso sai depois da publicação individual (retrospectiva-aviso-email.ts)
-- e grava uma row tipo='retrospectiva' com ref_id = id da geração publicada.
-- O índice único por (tipo, ref_id) é a trava contra duas rows para a mesma
-- geração; a regra de um aviso por edição (leitor + papel + edicao_key)
-- continua no código, porque edicao_key é texto (hash de 24 hex), não uuid,
-- e não cabe em ref_id sem inventar coluna. Conjunto vivo do check conferido
-- no e2e em 17/dez (superset da 0188); conferir pg_get_constraintdef no alvo
-- antes de aplicar em staging/produção.

begin;

alter table public.emails_enviados drop constraint if exists
  emails_enviados_tipo_check;
alter table public.emails_enviados add constraint emails_enviados_tipo_check
  check (tipo = any (array['comunicado','material','assinatura',
                           'apoio_jovem','chamado','instrumento','convite',
                           'digest','retrospectiva']));

create unique index if not exists emails_enviados_retrospectiva_ref_uniq
  on public.emails_enviados (tipo, ref_id)
  where tipo = 'retrospectiva';

commit;
