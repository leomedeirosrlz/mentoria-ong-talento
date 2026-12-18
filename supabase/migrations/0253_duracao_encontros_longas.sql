-- 0253 — durações longas de encontro/sessão (036)
--
-- O registro passa a aceitar sessões reais de 2h30, 3h e 4h. O CHECK e as
-- RPCs que validam duração precisam acompanhar o mesmo catálogo; sem isso a
-- app aceitaria um valor que o banco recusaria na gravação.

begin;

alter table public.encontros
  drop constraint if exists encontros_duracao_faixa,
  add constraint encontros_duracao_faixa check (
    duracao_min is null or duracao_min in (30, 45, 60, 90, 120, 150, 180, 240));

create or replace function public.importar_registros(itens jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_jwt_role text := coalesce(
    (nullif(current_setting('request.jwt.claims', true), '')::json) ->> 'role',
    ''
  );
  v_item jsonb;
  v_reg  jsonb;
  v_i int := -1;
  v_resultado jsonb := '[]'::jsonb;
  v_dupla_id uuid;
  v_mentor_id uuid;
  v_numero int;
  v_data timestamptz;
  v_duracao smallint;
  v_enc record;
  v_enc_id uuid;
  v_enc_criado boolean;
  v_reg_criado boolean;
  v_atividades text[];
begin
  -- coord (app) ou caminho de operação: service_role (script CLI) e
  -- postgres/supabase_admin (SQL direto — mesmo escopo do backfill, sem JWT)
  if public.my_role() is distinct from 'coordenacao'
     and v_jwt_role not in ('service_role')
     and current_user not in ('postgres', 'supabase_admin') then
    raise exception 'Só a coordenação importa registros';
  end if;
  if itens is null or jsonb_typeof(itens) <> 'array' then
    raise exception 'itens precisa ser um array jsonb';
  end if;

  -- flags transaction-local (padrão realiza.*): sem sino de "encontro
  -- marcado"/prompt de avaliação pro lote inteiro (os triggers de agenda
  -- consultam realiza.no_notify — 0071/0072) e autoria = mentor da dupla.
  perform set_config('realiza.no_notify', 'on', true);
  perform set_config('realiza.import_registros', 'on', true);

  for v_item in select value from pg_catalog.jsonb_array_elements(itens)
  loop
    v_i := v_i + 1;
    begin
      -- estado por item: variáveis plpgsql persistem entre iterações — sem
      -- o reset um erro cedo no bloco vazaria valores da linha anterior
      -- pro relatório (dupla_id errado no {i, erro})
      v_dupla_id := null;
      v_mentor_id := null;
      v_numero := null;
      v_data := null;
      v_duracao := null;
      v_enc := null;
      v_enc_id := null;
      v_enc_criado := null;
      v_reg_criado := null;
      v_atividades := null;

      -- entrada mínima: dupla + número do encontro
      if jsonb_typeof(v_item) <> 'object' then
        raise exception 'item precisa ser um objeto';
      end if;
      v_dupla_id := nullif(v_item ->> 'dupla_id', '')::uuid;
      v_numero := nullif(v_item ->> 'numero', '')::int;
      if v_dupla_id is null then
        raise exception 'sem dupla_id';
      end if;
      if v_numero is null or v_numero < 1 or v_numero > 24 then
        raise exception 'número de encontro inválido: %', v_item ->> 'numero';
      end if;
      select d.mentor_id into v_mentor_id
        from public.duplas d where d.id = v_dupla_id;
      if not found then
        raise exception 'dupla não encontrada';
      end if;

      -- data_hora: texto ISO ou null (encontro sem data entra só com numero)
      begin
        v_data := nullif(v_item ->> 'data_hora', '')::timestamptz;
      exception when others then
        raise exception 'data_hora inválida: %', v_item ->> 'data_hora';
      end;

      -- duração opcional — mesma faixa do CHECK encontros_duracao_faixa
      v_duracao := nullif(v_item ->> 'duracao_min', '')::smallint;
      if v_duracao is not null and v_duracao not in (30, 45, 60, 90, 120, 150, 180, 240) then
        v_duracao := null;
      end if;

      -- ----- encontro -----
      select * into v_enc
        from public.encontros e
        where e.dupla_id = v_dupla_id and e.numero = v_numero;
      if not found then
        insert into public.encontros
          (dupla_id, numero, data_hora, duracao_min, status, origem,
           realizado_em, created_by)
        values
          (v_dupla_id, v_numero, v_data, coalesce(v_duracao, 60), 'realizado',
           'externo', v_data, v_mentor_id)
        returning id into v_enc_id;
        v_enc_criado := true;
      else
        v_enc_id := v_enc.id;
        v_enc_criado := false;
        if v_enc.status <> 'realizado' then
          update public.encontros e set
            status = 'realizado',
            realizado_em = coalesce(e.realizado_em, v_data, e.data_hora),
            data_hora = coalesce(e.data_hora, v_data),
            duracao_min = coalesce(v_duracao, e.duracao_min)
          where e.id = v_enc.id;
        end if;
      end if;

      -- ----- registro (upsert por encontro_id) -----
      v_reg := coalesce(v_item -> 'registro', '{}'::jsonb);
      if jsonb_typeof(v_reg) <> 'object' then
        raise exception 'registro precisa ser um objeto';
      end if;
      if v_reg ? 'atividades' then
        if jsonb_typeof(v_reg -> 'atividades') = 'array' then
          select coalesce(pg_catalog.array_agg(x), '{}') into v_atividades
            from pg_catalog.jsonb_array_elements_text(v_reg -> 'atividades') x;
        else
          raise exception 'atividades precisa ser array';
        end if;
      else
        v_atividades := null; -- update preserva; insert cai no default '{}'
      end if;

      -- enums: o CHECK existe, mas validar aqui devolve erro legível por item
      if v_reg ->> 'avaliacao' is not null
         and v_reg ->> 'avaliacao' not in ('excelente', 'boa', 'regular', 'baixa') then
        raise exception 'avaliacao inválida: %', v_reg ->> 'avaliacao';
      end if;
      if v_reg ->> 'dificuldade' is not null
         and v_reg ->> 'dificuldade' not in
             ('nenhuma', 'aprendizagem', 'participacao', 'comportamental',
              'organizacao', 'outro') then
        raise exception 'dificuldade inválida: %', v_reg ->> 'dificuldade';
      end if;
      if v_reg ->> 'proximo_passo' is not null
         and v_reg ->> 'proximo_passo' not in
             ('continuar', 'reforcar', 'novo_feedback', 'acompanhar_de_perto',
              'conversa_individual', 'outro') then
        raise exception 'proximo_passo inválido: %', v_reg ->> 'proximo_passo';
      end if;

      if exists (select 1 from public.registros r where r.encontro_id = v_enc_id) then
        -- idempotente: mesmos campos do form, precisa_apoio e created_by fora
        update public.registros r set
          tema = nullif(v_reg ->> 'tema', ''),
          ferramenta = nullif(v_reg ->> 'ferramenta', ''),
          reflexoes = nullif(v_reg ->> 'reflexoes', ''),
          observacoes = nullif(v_reg ->> 'observacoes', ''),
          atividades = coalesce(v_atividades, r.atividades),
          avaliacao = v_reg ->> 'avaliacao',
          dificuldade = v_reg ->> 'dificuldade',
          dificuldade_detalhe = nullif(v_reg ->> 'dificuldade_detalhe', ''),
          proximo_passo = v_reg ->> 'proximo_passo',
          proximo_passo_detalhe = nullif(v_reg ->> 'proximo_passo_detalhe', '')
        where r.encontro_id = v_enc_id;
        v_reg_criado := false;
      else
        insert into public.registros
          (encontro_id, tema, ferramenta, reflexoes, observacoes, atividades,
           avaliacao, dificuldade, dificuldade_detalhe, proximo_passo,
           proximo_passo_detalhe, created_by)
        values
          (v_enc_id,
           nullif(v_reg ->> 'tema', ''),
           nullif(v_reg ->> 'ferramenta', ''),
           nullif(v_reg ->> 'reflexoes', ''),
           nullif(v_reg ->> 'observacoes', ''),
           coalesce(v_atividades, '{}'),
           v_reg ->> 'avaliacao',
           v_reg ->> 'dificuldade',
           nullif(v_reg ->> 'dificuldade_detalhe', ''),
           v_reg ->> 'proximo_passo',
           nullif(v_reg ->> 'proximo_passo_detalhe', ''),
           v_mentor_id);
        v_reg_criado := true;
      end if;

      v_resultado := v_resultado || pg_catalog.jsonb_build_object(
        'i', v_i,
        'dupla_id', v_dupla_id,
        'encontro_id', v_enc_id,
        'encontro_criado', v_enc_criado,
        'registro_criado', v_reg_criado
      );
    exception when others then
      v_resultado := v_resultado || pg_catalog.jsonb_build_object(
        'i', v_i,
        'dupla_id', v_dupla_id,
        'erro', sqlerrm
      );
    end;
  end loop;

  return v_resultado;
end;
$$;

revoke all on function public.importar_registros(jsonb) from public, anon;
grant execute on function public.importar_registros(jsonb) to authenticated, service_role;

comment on function public.importar_registros(jsonb) is
  'Importa respostas do form semanal externo: encontro born-realizado (origem externo) + upsert do registro do mentor. Coord-only via app; service_role/postgres pro script CLI. Retorna relatório jsonb por item.';

CREATE OR REPLACE FUNCTION public.plano_aplicar_sessao(p_plano uuid, p_numeros smallint[], p_data_hora timestamp with time zone, p_duracao_min smallint DEFAULT 120, p_link text DEFAULT NULL::text, p_motivo text DEFAULT NULL::text, p_via text DEFAULT 'app'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_p public.dupla_planos%rowtype;
  v_d record;
  v_e record;
  v_num smallint;
  v_sessao uuid := gen_random_uuid();
  v_ini date;
  v_fim date;
  v_ids jsonb := '[]'::jsonb;
  v_count int;
  v_sessoes int;
  v_sess uuid;
  v_mesma_data boolean;
  v_todos_sessao boolean;
  v_ids_existentes jsonb;
begin
  if p_via not in ('app','liza') then
    return jsonb_build_object('error', 'origem inválida');
  end if;
  if p_numeros is null or cardinality(p_numeros) = 0 then
    return jsonb_build_object('error', 'escolha ao menos um encontro da sessão');
  end if;
  if cardinality(p_numeros) <> (select count(distinct n) from unnest(p_numeros) n) then
    return jsonb_build_object('error', 'a sessão tem encontros repetidos');
  end if;
  if p_duracao_min not in (30,45,60,90,120,150,180,240) then
    return jsonb_build_object('error', 'duração fora do catálogo da agenda');
  end if;

  select * into v_p from public.dupla_planos p where p.id = p_plano for update;
  if not found then
    return jsonb_build_object('error', 'plano não encontrado');
  end if;
  select d.mentor_id, d.mentorado_id, d.status
    into v_d from public.duplas d where d.id = v_p.dupla_id;
  if not (v_d.mentor_id = public.my_profile_id()
          or v_d.mentorado_id = public.my_mentorado_id()) then
    return jsonb_build_object('error', 'só a dupla aplica os passos do plano');
  end if;
  if v_p.status not in ('aceito','ativo') then
    return jsonb_build_object('error', 'o plano precisa estar aceito pra aplicar a sessão');
  end if;
  if v_d.status <> 'ativa' then
    return jsonb_build_object('error', 'a dupla não está mais ativa');
  end if;
  if p_data_hora is null or p_data_hora <= now() then
    return jsonb_build_object('error', 'a sessão precisa ser marcada no futuro');
  end if;
  v_ini := (v_p.escopo->'janela'->>'inicio')::date;
  v_fim := (v_p.escopo->'janela'->>'fim')::date;
  if p_data_hora::date < v_ini or p_data_hora::date > v_fim then
    return jsonb_build_object('error', 'a data precisa ficar dentro da janela do plano');
  end if;
  if p_link is not null and p_link !~ '^https?://' then
    return jsonb_build_object('error', 'confira o link: precisa ser um endereço completo (https://…)');
  end if;

  -- Idempotência forte no banco (0238): o select ... for update acima já
  -- serializa chamadas do mesmo plano. Se todos os números já estão na
  -- MESMA sessão e na MESMA data, é retry/duplo clique: devolve a sessão
  -- existente em vez de mintar outro sessao_id e deixar a anterior órfã.
  -- Sessão parcial (um número já em outra sessão, outro solto) é recusada:
  -- juntar agora quebraria a âncora/cobertura da sessão antiga.
  select count(*),
         count(distinct e.sessao_id),
         min(e.sessao_id::text)::uuid,
         bool_and(e.data_hora = p_data_hora),
         bool_and(e.sessao_id is not null),
         jsonb_agg(e.id order by e.numero)
    into v_count, v_sessoes, v_sess, v_mesma_data, v_todos_sessao,
         v_ids_existentes
    from public.encontros e
   where e.dupla_id = v_p.dupla_id
     and e.numero = any (p_numeros);

  if v_count = cardinality(p_numeros) and v_sessoes = 1 and v_todos_sessao then
    if v_mesma_data then
      return jsonb_build_object('ok', true, 'sessao_id', v_sess,
                                'encontros', v_ids_existentes,
                                'idempotente', true);
    end if;
    return jsonb_build_object(
      'error', 'essa sessão já está marcada. Pra mudar a data, remarque pelo encontro.');
  end if;
  if v_sessoes > 0 then
    return jsonb_build_object(
      'error', 'um dos encontros já está em outra sessão. Remarque pelo encontro.');
  end if;

  -- todos os números precisam estar no escopo, não regularizados e ainda
  -- não realizados — o loop inteiro antecede qualquer escrita, então um
  -- número coberto pelo overlay recusa a sessão toda (sem aplicação
  -- parcial)
  foreach v_num in array p_numeros loop
    if not exists (
      select 1 from jsonb_array_elements_text(v_p.escopo->'numeros') n
       where n::int = v_num) then
      return jsonb_build_object('error', 'esse encontro não faz parte do plano');
    end if;
    -- T061: número coberto por anistia viva da dupla ou cobertura de
    -- rematch viva com origem viva não entra em sessão nova do plano
    if v_num = any (public.anistia_numeros_cobertos(v_p.dupla_id)) then
      return jsonb_build_object('error', 'um dos encontros da sessão já está regularizado');
    end if;
    select * into v_e from public.encontros e
     where e.dupla_id = v_p.dupla_id and e.numero = v_num;
    if v_e.status = 'realizado' then
      return jsonb_build_object('error', 'um dos encontros da sessão já foi realizado');
    end if;
  end loop;

  -- ids antigos para o ledger e para o motivo de reagendamento
  foreach v_num in array p_numeros loop
    select * into v_e from public.encontros e
     where e.dupla_id = v_p.dupla_id and e.numero = v_num;
    if v_e.id is not null then
      if v_e.data_hora is distinct from p_data_hora
         and (p_motivo is null or char_length(btrim(p_motivo)) < 2) then
        return jsonb_build_object('error', 'conte o motivo do reagendamento da sessão');
      end if;
      update public.encontros
         set data_hora = p_data_hora,
             duracao_min = p_duracao_min,
             sessao_id = v_sessao,
             link = p_link,
             status = 'agendado',
             motivo_reagendamento = coalesce(nullif(btrim(p_motivo), ''), motivo_reagendamento)
       where id = v_e.id and status in ('agendado','nao_aconteceu','remarcado','cancelado');
      if not found then
        return jsonb_build_object('error', 'um dos encontros não está mais agendável');
      end if;
    else
      insert into public.encontros
        (dupla_id, numero, data_hora, duracao_min, sessao_id, link, status,
         origem, motivo_reagendamento, created_by)
      values (v_p.dupla_id, v_num, p_data_hora, p_duracao_min, v_sessao,
              p_link, 'agendado', 'plataforma', nullif(btrim(p_motivo), ''),
              public.my_profile_id())
      returning id into v_e.id;
    end if;

    insert into public.dupla_plano_passos
      (plano_id, dupla_id, numero, encontro_id, data_anterior, data_nova,
       motivo, aplicado_por, aplicado_via)
    values (p_plano, v_p.dupla_id, v_num, v_e.id, v_e.data_hora, p_data_hora,
            nullif(btrim(p_motivo), ''), public.my_profile_id(), p_via)
    on conflict (plano_id, numero) do nothing;

    v_ids := v_ids || jsonb_build_array(v_e.id);
  end loop;

  if v_p.status = 'aceito' then
    update public.dupla_planos set status = 'ativo', updated_at = now()
     where id = p_plano;
  end if;
  insert into public.dupla_plano_eventos
    (plano_id, dupla_id, tipo, de, para, motivo, por, meta)
  values (p_plano, v_p.dupla_id, 'sessao_aplicada', null, 'ativo',
          nullif(btrim(p_motivo), ''), public.my_profile_id(),
          jsonb_build_object('numeros', p_numeros, 'data', p_data_hora,
                             'duracao_min', p_duracao_min, 'sessao_id', v_sessao,
                             'via', p_via));

  return jsonb_build_object('ok', true, 'sessao_id', v_sessao, 'encontros', v_ids);
end $function$;

comment on constraint encontros_duracao_faixa on public.encontros is
  'Catálogo de durações em minutos permitidas para encontros/sessões (036 amplia para 150/180/240).';

commit;
