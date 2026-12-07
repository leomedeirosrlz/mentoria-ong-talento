-- ============================================================================
-- 0253 — PROVA ESTRUTURADA DE REGULARIZAÇÃO JÁ ENVIADA (campanha + dupla)
-- ============================================================================
-- A Liza (card "Regularizar pendências", Wave B) só pode prometer o wizard
-- quando campanha_anistia_registrar aceitaria o envio. O registrar recusa
-- QUALQUER linha da dupla na campanha de envio: viva devolve a mesma sem
-- efeito novo; anulada lança "não pode ser reenviada". A prévia e o overlay
-- ignoram anuladas, e a view campanha_anistias_participante filtra por
-- participante_id = my_profile_id(): depois de uma troca de mentor, o mentor
-- atual não enxerga a linha gravada com o mentor anterior.
--
-- Esta RPC responde só "existe linha (viva ou anulada) desta dupla na
-- campanha de envio?", com:
--   · campanha resolvida no servidor pelo mesmo campanha_resolver_envio do
--     registrar (ativa + janela, dia civil BRT) — fora da janela, erro;
--   · a mesma autorização da campanha_anistia_previa: coordenação ou o
--     mentor ATUAL da dupla DPP (duplas.mentor_id), independente de quem foi
--     o participante do envio — outra dupla, outro papel: erro;
--   · retorno booleano: nunca expõe resumo, combinado, autor, motivo nem se
--     a linha foi anulada.
-- Erro sempre falha fechado no chamador (sem card).

begin;

create or replace function public.campanha_anistia_existe(p_dupla uuid)
returns boolean
language plpgsql stable security definer set search_path = '' as $body$
declare
  v_me uuid := public.my_profile_id();
  v_camp text;
  v_mentor uuid;
  v_trilha text;
begin
  if v_me is null then
    raise exception 'Sessão inválida.';
  end if;

  v_camp := public.campanha_resolver_envio();

  select d.mentor_id, d.trilha into v_mentor, v_trilha
    from public.duplas d
   where d.id = p_dupla;
  if not found then
    raise exception 'Dupla não encontrada.';
  end if;
  if not (public.my_role() = 'coordenacao'
          or (v_trilha = 'dpp' and v_me = v_mentor)) then
    raise exception 'Somente o mentor da dupla DPP ou a coordenação pode consultar a regularização.';
  end if;

  return exists (
    select 1
      from public.campanha_anistias a
     where a.campanha_id = v_camp
       and a.dupla_id = p_dupla
  );
end;
$body$;

-- Estado mínimo para o wizard: distingue ausência, regularização viva e
-- regularização anulada sem expor resumo, combinado, autor ou motivo. A data
-- de anulação é operacional e pode ser exibida na tela de bloqueio.
create or replace function public.campanha_anistia_status(p_dupla uuid)
returns jsonb
language plpgsql stable security definer set search_path = '' as $body$
declare
  v_me uuid := public.my_profile_id();
  v_camp text;
  v_mentor uuid;
  v_trilha text;
  v_status text := 'nenhuma';
  v_anulada_em timestamptz;
begin
  if v_me is null then
    raise exception 'Sessão inválida.';
  end if;

  v_camp := public.campanha_resolver_envio();

  select d.mentor_id, d.trilha into v_mentor, v_trilha
    from public.duplas d
   where d.id = p_dupla;
  if not found then
    raise exception 'Dupla não encontrada.';
  end if;
  if not (public.my_role() = 'coordenacao'
          or (v_trilha = 'dpp' and v_me = v_mentor)) then
    raise exception 'Somente o mentor da dupla DPP ou a coordenação pode consultar a regularização.';
  end if;

  select case when a.anulada_em is null then 'viva' else 'anulada' end,
         a.anulada_em
    into v_status, v_anulada_em
    from public.campanha_anistias a
   where a.campanha_id = v_camp
     and a.dupla_id = p_dupla
   order by (a.anulada_em is null) desc,
            greatest(a.criado_em, coalesce(a.anulada_em, a.criado_em)) desc
   limit 1;
  if not found then
    v_status := 'nenhuma';
    v_anulada_em := null;
  end if;

  return jsonb_build_object(
    'status', v_status,
    'anulada_em', case when v_status = 'anulada' then v_anulada_em else null end
  );
end;
$body$;

revoke all on function public.campanha_anistia_existe(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.campanha_anistia_existe(uuid)
  to authenticated, service_role;
revoke all on function public.campanha_anistia_status(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.campanha_anistia_status(uuid)
  to authenticated, service_role;

commit;

-- rollback de emergência: drop function public.campanha_anistia_status(uuid);
-- rollback de emergência: drop function public.campanha_anistia_existe(uuid);
