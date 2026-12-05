-- Spec 035: endereço civil self-service (BR + sem_cep_br) + confirmação de cadastro
-- Base verificada no schema real: 0054 (guard_profiles_self_columns), 0031/0034,
-- 0046 (dados_civis), 0053 (dados_civis_ok), 0059 (civis_btrim, assinar_termo),
-- 0070 (assinar_com_token), 0076 (jovem_perfil).

begin;

-- 1) Carimbo de conferência/confirmação de dados pré-preenchidos (adulto e jovem).
alter table public.profiles
  add column if not exists cadastro_confirmado_em timestamptz;

grant select (cadastro_confirmado_em) on public.profiles to authenticated;

-- 2) Fechar UPDATE direto via PostgREST em profiles.dados_civis e
--    profiles.cadastro_confirmado_em, preservando integralmente 0054
--    (form_bruto, latch consent_lgpd_em e trava de role).
--    SECURITY INVOKER para distinguir chamada direta (authenticated/anon)
--    de RPCs SECURITY DEFINER (postgres).
create or replace function public.guard_profiles_self_columns()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if public.my_profile_id() = old.id and (
    new.email is distinct from old.email
    or new.role is distinct from old.role
    or new.ativo is distinct from old.ativo
    or new.user_id is distinct from old.user_id
    or new.documento_path is distinct from old.documento_path
    or new.form_bruto is distinct from old.form_bruto
    or new.created_at is distinct from old.created_at
  ) then
    raise exception 'campo protegido do perfil';
  end if;

  if auth.uid() is not null
     and public.my_role() is distinct from 'coordenacao'
     and new.consent_lgpd_em is distinct from old.consent_lgpd_em
     and (old.consent_lgpd_em is not null
          or new.consent_lgpd_em is null
          or new.consent_lgpd_em < now() - interval '1 hour'
          or new.consent_lgpd_em > now() + interval '5 minutes') then
    raise exception 'o carimbo de consentimento não pode ser alterado';
  end if;

  -- 035: dados_civis e cadastro_confirmado_em só via RPC definer ou coordenação
  if current_user in ('authenticated', 'anon')
     and public.my_role() is distinct from 'coordenacao'
     and (
       new.dados_civis is distinct from old.dados_civis
       or new.cadastro_confirmado_em is distinct from old.cadastro_confirmado_em
     ) then
    raise exception 'campo protegido do perfil';
  end if;

  return new;
end;
$$;

-- 3) Validador isolado de endereço civil (BR completo OU sem_cep_br válido).
create or replace function public.endereco_civil_ok(e jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_sem_cep boolean := false;
begin
  if e is null or jsonb_typeof(e) is distinct from 'object' then
    return false;
  end if;

  if exists (
    select 1
      from jsonb_object_keys(e) as k(key)
     where k.key <> all (
       array['logradouro','numero','complemento','bairro','cidade','uf','cep','sem_cep_br']
     )
  ) then
    return false;
  end if;

  if e ? 'sem_cep_br' then
    if jsonb_typeof(e -> 'sem_cep_br') is distinct from 'boolean' then
      return false;
    end if;
    v_sem_cep := (e ->> 'sem_cep_br')::boolean;
  end if;

  if jsonb_typeof(e -> 'cidade') is distinct from 'string'
     or char_length(e ->> 'cidade') > 120
     or char_length(btrim(e ->> 'cidade')) < 1 then
    return false;
  end if;

  if e ? 'complemento'
     and jsonb_typeof(e -> 'complemento') is distinct from 'null'
     and (jsonb_typeof(e -> 'complemento') is distinct from 'string'
          or char_length(e ->> 'complemento') > 100) then
    return false;
  end if;

  if v_sem_cep then
    if e ? 'logradouro'
       and jsonb_typeof(e -> 'logradouro') is distinct from 'null'
       and (jsonb_typeof(e -> 'logradouro') is distinct from 'string'
            or char_length(e ->> 'logradouro') > 200) then
      return false;
    end if;
    if e ? 'numero'
       and jsonb_typeof(e -> 'numero') is distinct from 'null'
       and (jsonb_typeof(e -> 'numero') is distinct from 'string'
            or char_length(e ->> 'numero') > 20) then
      return false;
    end if;
    if e ? 'bairro'
       and jsonb_typeof(e -> 'bairro') is distinct from 'null'
       and (jsonb_typeof(e -> 'bairro') is distinct from 'string'
            or char_length(e ->> 'bairro') > 120) then
      return false;
    end if;
    if e ? 'uf' and jsonb_typeof(e -> 'uf') is distinct from 'null' then
      return false;
    end if;
    if e ? 'cep' and jsonb_typeof(e -> 'cep') is distinct from 'null' then
      return false;
    end if;
    return true;
  end if;

  if jsonb_typeof(e -> 'logradouro') is distinct from 'string'
     or char_length(e ->> 'logradouro') > 200
     or char_length(btrim(e ->> 'logradouro')) < 1 then
    return false;
  end if;
  if jsonb_typeof(e -> 'numero') is distinct from 'string'
     or char_length(e ->> 'numero') > 20
     or char_length(btrim(e ->> 'numero')) < 1 then
    return false;
  end if;
  if jsonb_typeof(e -> 'bairro') is distinct from 'string'
     or char_length(e ->> 'bairro') > 120
     or char_length(btrim(e ->> 'bairro')) < 1 then
    return false;
  end if;
  if jsonb_typeof(e -> 'uf') is distinct from 'string'
     or (e ->> 'uf') !~ '^[A-Z]{2}$' then
    return false;
  end if;
  if jsonb_typeof(e -> 'cep') is distinct from 'string'
     or (e ->> 'cep') !~ '^\d{8}$' then
    return false;
  end if;

  return true;
end;
$$;

revoke all on function public.endereco_civil_ok(jsonb)
  from public, anon, authenticated;

-- 4) dados_civis_ok (0053): preserva assinatura/compatibilidade BR e delega
--    endereco para endereco_civil_ok.
create or replace function public.dados_civis_ok(
  d jsonb,
  com_parentesco boolean default false
)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  chaves text[] := array['nome_civil', 'rg', 'cpf', 'data_nascimento', 'endereco'];
begin
  if d is null or jsonb_typeof(d) is distinct from 'object' then
    return false;
  end if;
  if com_parentesco then
    chaves := array_append(chaves, 'parentesco');
  end if;
  if exists (
    select 1 from jsonb_object_keys(d) as k(key)
     where k.key <> all (chaves)
  ) then
    return false;
  end if;
  if jsonb_typeof(d -> 'nome_civil') is distinct from 'string'
     or char_length(d ->> 'nome_civil') > 200
     or char_length(btrim(d ->> 'nome_civil')) < 1 then
    return false;
  end if;
  if jsonb_typeof(d -> 'rg') is distinct from 'string'
     or char_length(d ->> 'rg') > 40
     or char_length(btrim(d ->> 'rg')) < 1 then
    return false;
  end if;
  if jsonb_typeof(d -> 'cpf') is distinct from 'string'
     or (d ->> 'cpf') !~ '^\d{11}$' then
    return false;
  end if;
  if d ? 'data_nascimento'
     and jsonb_typeof(d -> 'data_nascimento') is distinct from 'null' then
    if jsonb_typeof(d -> 'data_nascimento') is distinct from 'string' then
      return false;
    end if;
    begin
      perform (d ->> 'data_nascimento')::date;
    exception when others then
      return false;
    end;
  end if;
  if com_parentesco
     and (jsonb_typeof(d -> 'parentesco') is distinct from 'string'
          or char_length(d ->> 'parentesco') > 60
          or char_length(btrim(d ->> 'parentesco')) < 1) then
    return false;
  end if;

  return public.endereco_civil_ok(d -> 'endereco');
end;
$$;

revoke all on function public.dados_civis_ok(jsonb, boolean)
  from public, anon, authenticated;

-- 5) civis_btrim (0059): preserva boolean sem_cep_br e tipos não-string.
create or replace function public.civis_btrim(d jsonb)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select coalesce(d, '{}'::jsonb)
    || coalesce(
         (select jsonb_object_agg(
            k,
            case
              when jsonb_typeof(v) = 'string' then to_jsonb(btrim(v #>> '{}'))
              else v
            end
          )
            from jsonb_each(d) as e(k, v)
           where k in ('nome_civil', 'rg', 'cpf', 'parentesco',
                       'data_nascimento', 'numero', 'complemento')),
         '{}'::jsonb)
    || case
         when jsonb_typeof(d -> 'endereco') = 'object' then
           jsonb_build_object(
             'endereco',
             coalesce(
               (select jsonb_object_agg(
                  k2,
                  case
                    when jsonb_typeof(v2) = 'string' then to_jsonb(btrim(v2 #>> '{}'))
                    else v2
                  end
                )
                  from jsonb_each(d -> 'endereco') as e2(k2, v2)),
               '{}'::jsonb
             )
           )
         else '{}'::jsonb
       end
$$;

revoke all on function public.civis_btrim(jsonb)
  from public, anon, authenticated;

-- 6) Normalizador interno de endereço civil para as RPCs self-service.
create or replace function public.normalizar_endereco_civil(p_endereco jsonb)
returns jsonb
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_sem_cep boolean := false;
  v_logradouro text;
  v_numero text;
  v_complemento text;
  v_bairro text;
  v_cidade text;
  v_uf text;
  v_cep text;
  v_out jsonb;
begin
  if p_endereco is null or jsonb_typeof(p_endereco) is distinct from 'object' then
    raise exception 'Informe um endereço válido';
  end if;

  if exists (
    select 1
      from jsonb_object_keys(p_endereco) as k(key)
     where k.key <> all (
       array['logradouro','numero','complemento','bairro','cidade','uf','cep','sem_cep_br']
     )
  ) then
    raise exception 'Endereço contém campos não permitidos';
  end if;

  if p_endereco ? 'sem_cep_br' then
    if jsonb_typeof(p_endereco -> 'sem_cep_br') is distinct from 'boolean' then
      raise exception 'Indicador de endereço no exterior inválido';
    end if;
    v_sem_cep := (p_endereco ->> 'sem_cep_br')::boolean;
  end if;

  if (p_endereco ? 'logradouro'  and jsonb_typeof(p_endereco -> 'logradouro')  not in ('string','null'))
  or (p_endereco ? 'numero'      and jsonb_typeof(p_endereco -> 'numero')      not in ('string','null'))
  or (p_endereco ? 'complemento' and jsonb_typeof(p_endereco -> 'complemento') not in ('string','null'))
  or (p_endereco ? 'bairro'      and jsonb_typeof(p_endereco -> 'bairro')      not in ('string','null'))
  or (p_endereco ? 'cidade'      and jsonb_typeof(p_endereco -> 'cidade')      not in ('string','null'))
  or (p_endereco ? 'uf'          and jsonb_typeof(p_endereco -> 'uf')          not in ('string','null'))
  or (p_endereco ? 'cep'         and jsonb_typeof(p_endereco -> 'cep')         not in ('string','null')) then
    raise exception 'Formato de campo de endereço inválido';
  end if;

  v_logradouro  := nullif(regexp_replace(btrim(coalesce(p_endereco ->> 'logradouro', '')), '\s+', ' ', 'g'), '');
  v_numero      := nullif(regexp_replace(btrim(coalesce(p_endereco ->> 'numero', '')), '\s+', ' ', 'g'), '');
  v_complemento := nullif(regexp_replace(btrim(coalesce(p_endereco ->> 'complemento', '')), '\s+', ' ', 'g'), '');
  v_bairro      := nullif(regexp_replace(btrim(coalesce(p_endereco ->> 'bairro', '')), '\s+', ' ', 'g'), '');
  v_cidade      := nullif(regexp_replace(btrim(coalesce(p_endereco ->> 'cidade', '')), '\s+', ' ', 'g'), '');

  if v_sem_cep then
    v_out := jsonb_build_object(
      'sem_cep_br', true,
      'logradouro', null,
      'numero', null,
      'complemento', null,
      'bairro', null,
      'cidade', v_cidade,
      'uf', null,
      'cep', null
    );
  else
    v_uf  := nullif(upper(btrim(coalesce(p_endereco ->> 'uf', ''))), '');
    v_cep := nullif(regexp_replace(coalesce(p_endereco ->> 'cep', ''), '\D', '', 'g'), '');
    if v_uf is null or v_uf <> all (array[
      'AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG',
      'PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO'
    ]) then
      raise exception 'Informe uma UF brasileira válida (2 letras)';
    end if;
    -- Omite sem_cep_br quando false para compatibilidade com snapshots BR legados
    v_out := jsonb_build_object(
      'logradouro', v_logradouro,
      'numero', v_numero,
      'complemento', v_complemento,
      'bairro', v_bairro,
      'cidade', v_cidade,
      'uf', v_uf,
      'cep', v_cep
    );
  end if;

  if not public.endereco_civil_ok(v_out) then
    if v_sem_cep then
      raise exception 'Endereço no exterior incompleto: informe cidade e país';
    else
      raise exception 'Endereço incompleto ou inválido: revise CEP, logradouro, número, bairro, cidade e UF';
    end if;
  end if;

  return v_out;
end;
$$;

revoke all on function public.normalizar_endereco_civil(jsonb)
  from public, anon, authenticated;

-- 7) RPC self-service de escrita de endereço civil — ADULTO (profiles)
create or replace function public.profile_set_endereco_civil(p_endereco jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_eu uuid := public.my_profile_id();
  v_role public.app_role := public.my_role();
  v_end jsonb;
begin
  if v_eu is null or v_role is null then
    raise exception 'Sessão inválida';
  end if;
  if v_role = 'mentorado' then
    raise exception 'Use o fluxo do jovem para atualizar o endereço';
  end if;
  if v_role not in ('coordenacao', 'supervisor', 'mentor_dpp', 'mentor_especialista') then
    raise exception 'Papel sem permissão para atualizar este endereço';
  end if;

  v_end := public.normalizar_endereco_civil(p_endereco);

  update public.profiles
     set dados_civis = jsonb_set(
           coalesce(dados_civis, '{}'::jsonb),
           '{endereco}',
           v_end,
           true
         )
   where id = v_eu;

  if not found then
    raise exception 'Perfil não encontrado';
  end if;

  return v_end;
end;
$$;

revoke all on function public.profile_set_endereco_civil(jsonb) from public, anon;
grant execute on function public.profile_set_endereco_civil(jsonb) to authenticated;

-- 8) RPC self-service de escrita de endereço civil — JOVEM (mentorados)
create or replace function public.jovem_set_endereco_civil(p_endereco jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ment uuid := public.my_mentorado_id();
  v_end jsonb;
begin
  if public.my_role() is distinct from 'mentorado' then
    raise exception 'Só o próprio jovem edita o próprio endereço';
  end if;
  if v_ment is null then
    raise exception 'Ficha de mentorado não encontrada';
  end if;

  v_end := public.normalizar_endereco_civil(p_endereco);

  update public.mentorados
     set dados_civis = jsonb_set(
           coalesce(dados_civis, '{}'::jsonb),
           '{endereco}',
           v_end,
           true
         )
   where id = v_ment;

  if not found then
    raise exception 'Ficha de mentorado não encontrada';
  end if;

  return v_end;
end;
$$;

revoke all on function public.jovem_set_endereco_civil(jsonb) from public, anon;
grant execute on function public.jovem_set_endereco_civil(jsonb) to authenticated;

-- 9) Leituras mínimas self-scoped (somente endereco — sem RG, CPF ou responsavel)
create or replace function public.meu_endereco_civil()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_eu uuid := public.my_profile_id();
  v_role public.app_role := public.my_role();
  v_end jsonb;
begin
  if v_eu is null
     or v_role is null
     or v_role not in ('coordenacao', 'supervisor', 'mentor_dpp', 'mentor_especialista') then
    return null;
  end if;
  select p.dados_civis -> 'endereco' into v_end
    from public.profiles p
   where p.id = v_eu;
  return v_end;
end;
$$;

revoke all on function public.meu_endereco_civil() from public, anon;
grant execute on function public.meu_endereco_civil() to authenticated;

create or replace function public.jovem_meu_endereco_civil()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_ment uuid := public.my_mentorado_id();
  v_end jsonb;
begin
  if public.my_role() is distinct from 'mentorado' or v_ment is null then
    return null;
  end if;
  select m.dados_civis -> 'endereco' into v_end
    from public.mentorados m
   where m.id = v_ment;
  return v_end;
end;
$$;

revoke all on function public.jovem_meu_endereco_civil() from public, anon;
grant execute on function public.jovem_meu_endereco_civil() to authenticated;

-- 10) Confirmação self-service de dados pré-preenchidos (adulto ou jovem)
create or replace function public.confirmar_meu_cadastro()
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_eu uuid := public.my_profile_id();
  v_agora timestamptz := now();
begin
  if v_eu is null or public.my_role() is null then
    raise exception 'Sessão inválida';
  end if;
  update public.profiles
     set cadastro_confirmado_em = v_agora
   where id = v_eu;
  if not found then
    raise exception 'Perfil não encontrado';
  end if;
  return v_agora;
end;
$$;

revoke all on function public.confirmar_meu_cadastro() from public, anon;
grant execute on function public.confirmar_meu_cadastro() to authenticated;

-- 11) Self-tests de contrato na própria migration
do $$
declare
  v_br jsonb := jsonb_build_object(
    'nome_civil', 'Maria Silva', 'rg', '1234567', 'cpf', '12345678901',
    'data_nascimento', '1990-05-10',
    'endereco', jsonb_build_object(
      'logradouro', 'Rua A', 'numero', '10', 'complemento', null,
      'bairro', 'Centro', 'cidade', 'São Paulo', 'uf', 'SP', 'cep', '01310100'
    )
  );
  v_ext jsonb := jsonb_build_object(
    'nome_civil', 'João Fora', 'rg', '9876543', 'cpf', '12345678901',
    'data_nascimento', '1988-02-20',
    'endereco', jsonb_build_object(
      'sem_cep_br', true,
      'logradouro', null, 'numero', null, 'complemento', null,
      'bairro', null, 'cidade', 'Toronto, Canadá', 'uf', null, 'cep', null
    )
  );
  v_trimmed jsonb;
begin
  if not public.dados_civis_ok(v_br) then
    raise exception '035 self-test: rejeitou BR válido';
  end if;
  if not public.dados_civis_ok(v_br || '{"parentesco":"Mãe"}'::jsonb, true) then
    raise exception '035 self-test: rejeitou BR válido com parentesco';
  end if;

  if not public.dados_civis_ok(v_ext) then
    raise exception '035 self-test: rejeitou exterior sem_cep_br válido';
  end if;

  v_trimmed := public.civis_btrim(v_ext);
  if jsonb_typeof(v_trimmed -> 'endereco' -> 'sem_cep_br') <> 'boolean'
     or not public.dados_civis_ok(v_trimmed) then
    raise exception '035 self-test: civis_btrim corrompeu sem_cep_br';
  end if;

  if public.endereco_civil_ok('{"sem_cep_br":"true","logradouro":"A","cidade":"B"}'::jsonb)
     or public.endereco_civil_ok('{"sem_cep_br":true,"logradouro":"A","cidade":"B","cep":"01310100"}'::jsonb)
     or public.endereco_civil_ok('{"sem_cep_br":true,"logradouro":"A","cidade":"B","uf":"SP"}'::jsonb)
     or public.endereco_civil_ok('{"sem_cep_br":true,"cidade":"   "}'::jsonb)
     or public.endereco_civil_ok(jsonb_build_object('sem_cep_br', true, 'logradouro', repeat('a', 201), 'cidade', 'Toronto'))
     or public.endereco_civil_ok('{"logradouro":"Rua A","numero":"10","bairro":"Centro","cidade":"SP","uf":"SP","cep":"01310100","extra":1}'::jsonb)
     or public.endereco_civil_ok('{"logradouro":"Rua A","numero":"10","bairro":"Centro","cidade":"SP","uf":"sp","cep":"01310100"}'::jsonb)
     or public.endereco_civil_ok('{"logradouro":"Rua A","numero":"10","bairro":"Centro","cidade":"SP","uf":"SP","cep":"01310-100"}'::jsonb) then
    raise exception '035 self-test: endereco_civil_ok aceitou payload inválido';
  end if;

  if public.normalizar_endereco_civil(
       '{"sem_cep_br":true,"logradouro":"250 Bloor St W","complemento":"Apt 402","cidade":"Toronto, Canadá"}'::jsonb
     ) <> '{"sem_cep_br":true,"logradouro":null,"numero":null,"complemento":null,"bairro":null,"cidade":"Toronto, Canadá","uf":null,"cep":null}'::jsonb then
    raise exception '035 self-test: normalizar_endereco_civil exterior não zerou campos descartados';
  end if;

  if (public.normalizar_endereco_civil(
       '{"logradouro":"  Rua A ","numero":"10","bairro":"Centro","cidade":"São Paulo","uf":"sp","cep":"01310-100"}'::jsonb
     ) ? 'sem_cep_br') then
    raise exception '035 self-test: normalizar_endereco_civil BR não omitiu sem_cep_br';
  end if;

  begin
    perform public.normalizar_endereco_civil(
      '{"logradouro":"Rua A","numero":"10","bairro":"Centro","cidade":"Cidade","uf":"XX","cep":"01310100"}'::jsonb
    );
    raise exception '035 self-test: normalizar_endereco_civil aceitou UF inválida';
  exception when others then
    if sqlerrm not like '%UF brasileira válida%' then
      raise;
    end if;
  end;
end $$;

commit;
