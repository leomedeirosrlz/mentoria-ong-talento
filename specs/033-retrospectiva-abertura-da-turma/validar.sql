-- Prova no Postgres efêmero com a migration 0253.
begin;
do $prova$
declare
  jovem uuid := gen_random_uuid();
  mentor uuid := gen_random_uuid();
  usuario uuid := gen_random_uuid();
  mentorado uuid := gen_random_uuid();
  dupla uuid := gen_random_uuid();
  propria uuid := gen_random_uuid();
  outra uuid := gen_random_uuid();
  email_qa text := jovem::text || '@example.test';
begin
  insert into public.profiles (id, nome, email, role, ativo) values
    (jovem, 'Jovem de teste', email_qa, 'mentorado', true),
    (mentor, 'Mentor de teste', mentor::text || '@example.test', 'mentor_dpp', true);
  insert into auth.users (id, email, is_sso_user, is_anonymous)
    values (usuario, email_qa, false, false);
  insert into public.mentorados (id, nome, profile_id)
    values (mentorado, 'Jovem de teste', jovem);
  insert into public.cronogramas (id, nome, turma) values
    (propria, 'Teste da abertura', propria::text),
    (outra, 'Outra turma sintética', outra::text);
  insert into public.ciclo_eventos (cronograma_id, ordem, tipo, titulo, data) values
    (propria, 1, 'etapa_preparacao', 'Inscrições', '2026-01-05'),
    (propria, 2, 'etapa_preparacao', 'Início', '2026-02-02'),
    (outra, 1, 'etapa_preparacao', 'Início', '2026-01-02');
  insert into public.duplas (id, turma, trilha, cronograma_id, mentor_id, mentorado_id, status)
    values (dupla, propria::text, 'dpp', propria, mentor, mentorado, 'concluida');
  perform set_config('request.jwt.claims', jsonb_build_object('sub', usuario, 'role', 'authenticated')::text, true);
  perform set_config('qa.dupla', dupla::text, true);
  perform set_config('qa.cronograma', propria::text, true);
end $prova$;

set local role authenticated;
do $prova$
begin
  if public.jovem_jornada() #>> '{retrospectiva,inicio_turma}' is distinct from '2026-02-02' then
    raise exception 'Abertura oficial da turma incorreta';
  end if;
end $prova$;
reset role;
update public.ciclo_eventos set titulo = 'Orientação'
  where cronograma_id = current_setting('qa.cronograma')::uuid and ordem = 2;
set local role authenticated;
do $prova$
begin
  if public.jovem_jornada() #>> '{retrospectiva,inicio_turma}' is not null then
    raise exception 'Usou a inscrição ou o marco de outra turma';
  end if;
end $prova$;
reset role;
update public.ciclo_eventos set titulo = 'Início'
  where cronograma_id = current_setting('qa.cronograma')::uuid and ordem = 2;
update public.duplas set status = 'ativa' where id = current_setting('qa.dupla')::uuid;
set local role authenticated;
do $prova$
declare
  retro jsonb := public.jovem_jornada()->'retrospectiva';
begin
  if (retro->'desbloqueada') is distinct from 'false'::jsonb or (retro->>'inicio_turma') is not null then
    raise exception 'Retrospectiva fechada revelou uma data';
  end if;
  if has_function_privilege('anon', 'public.jovem_jornada()', 'execute') then
    raise exception 'A jornada ficou acessível sem sessão';
  end if;
end $prova$;
reset role;
rollback;
