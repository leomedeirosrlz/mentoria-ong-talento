-- 0247 — serializa decisões de recesso e fecha autoria do mentorado
--
-- Correções da 2ª revisão de DB sobre a 0246:
--   · declarar_recesso, plano_propor e plano_responder usam a mesma chave
--     advisory por dupla antes de ler/gravar dupla_recessos. Como o lock é
--     xact, o caminho auto-aceito de membro da dupla também fica serializado
--     até o commit da proposta.
--   · a prova do lado mentorado exige my_role()='mentorado' além do vínculo
--     my_mentorado_id() em declarar_recesso e plano_substituir.
--   · o aceite grava pendências com upsert autoral e isola writes + a
--     revalidação pós-write numa subtransação: falha ali desfaz só essas
--     decisões e devolve {error}, sem decisão parcial.
--   · suposições mistas na proposta avisam "uma escolha para cada recesso"
--     em vez de resumir tudo como pausa.
begin;

-- ============ declarar_recesso — mesma chave advisory do aceite ============
create or replace function public.declarar_recesso(
  p_dupla uuid,
  p_evento uuid,
  p_usa boolean
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_dupla record;
  v_evento record;
begin
  -- serializa com plano_propor/plano_responder antes de qualquer leitura ou
  -- escrita: a pendência pode não ter row ainda, então select for update não
  -- cobriria a corrida; a chave é a mesma por dupla nas três RPCs
  perform pg_advisory_xact_lock(hashtext('dupla_recessos'), hashtext(p_dupla::text));

  select d.id, d.cronograma_id, d.status, d.trilha, d.mentor_id, d.mentorado_id
    into v_dupla
    from public.duplas d
   where d.id = p_dupla;
  if not found then
    return jsonb_build_object('error', 'dupla não encontrada');
  end if;

  if not (
    v_dupla.mentor_id = public.my_profile_id()
    or ((public.my_role() = 'mentorado') is true
        and public.my_mentorado_id() is not null
        and v_dupla.mentorado_id = public.my_mentorado_id())
  ) then
    return jsonb_build_object(
      'error', 'só a dupla pode declarar o recesso');
  end if;

  if v_dupla.status <> 'ativa' then
    return jsonb_build_object(
      'error', 'só dá pra declarar recesso de dupla ativa');
  end if;

  if v_dupla.trilha is distinct from 'dpp' then
    return jsonb_build_object(
      'error', 'recesso do cronograma só vale pra trilha DPP');
  end if;

  select e.id, e.tipo, e.cronograma_id, e.data
    into v_evento
    from public.ciclo_eventos e
   where e.id = p_evento;
  if not found or v_evento.tipo <> 'recesso' or v_evento.data is null then
    return jsonb_build_object(
      'error', 'esse evento não é um recesso do calendário');
  end if;
  if v_evento.cronograma_id is distinct from v_dupla.cronograma_id then
    return jsonb_build_object(
      'error', 'esse recesso não é do cronograma desta dupla');
  end if;

  insert into public.dupla_recessos
         (dupla_id, ciclo_evento_id, usa, declarado_por, declarado_em)
  values (p_dupla, p_evento, p_usa, public.my_profile_id(), now())
  on conflict (dupla_id, ciclo_evento_id)
  do update set usa = excluded.usa,
                declarado_por = excluded.declarado_por,
                declarado_em = excluded.declarado_em;

  return jsonb_build_object('ok', true);
end $$;

revoke all on function public.declarar_recesso(uuid, uuid, boolean) from public, anon;
grant execute on function public.declarar_recesso(uuid, uuid, boolean) to authenticated;

-- ============ plano_propor — lock cobre canonicalização e auto-aceite ============
CREATE OR REPLACE FUNCTION public.plano_propor(p_dupla uuid, p_escopo jsonb, p_via text DEFAULT 'app'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_d record;
  v_vers int;
  v_id uuid;
  v_max int;
  v_ritmo int;
  v_ini date;
  v_fim date;
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  v_eu uuid := public.my_profile_id();
  v_mentor_propoe boolean;
  v_mentorado_propoe boolean;
  v_propoe_parceiro boolean;
  v_jovem uuid;
  v_quem text;
  v_titulo text;
  v_corpo text;
  v_passo record;
  v_s record;
  v_ev_id uuid;
  v_sup jsonb := '{}'::jsonb;
  v_assumiu boolean := false;
  v_sup_pausa boolean := true;
  v_sup_mista boolean := false;
  v_row_usa boolean;
  v_usa boolean;
  v_recessos_canon jsonb := '[]'::jsonb;
  v_canon_ids uuid[] := '{}'::uuid[];
begin
  if p_via not in ('app','liza') then
    return jsonb_build_object('error', 'origem inválida');
  end if;

  select d.id, d.status, d.trilha, d.cronograma_id, d.mentor_id, d.mentorado_id
    into v_d
    from public.duplas d
   where d.id = p_dupla;
  if not found then
    return jsonb_build_object('error', 'dupla não encontrada');
  end if;
  v_mentor_propoe := v_d.mentor_id is not distinct from v_eu;
  v_mentorado_propoe := (public.my_role() = 'mentorado') is true
                    and v_d.mentorado_id is not distinct from public.my_mentorado_id();
  v_propoe_parceiro := v_mentor_propoe or v_mentorado_propoe;
  if not (
    public.has_papel('coordenacao'::public.app_role)
    or v_mentor_propoe
    or v_mentorado_propoe
    or public.supervisiona_dupla(p_dupla)
  ) then
    return jsonb_build_object('error', 'sem permissão pra propor plano desta dupla');
  end if;
  if v_d.trilha is distinct from 'dpp' then
    return jsonb_build_object('error', 'plano em dia é da trilha DPP');
  end if;
  if v_d.status <> 'ativa' then
    return jsonb_build_object('error', 'só dá pra propor plano de dupla ativa');
  end if;
  if v_d.cronograma_id is null then
    return jsonb_build_object('error', 'essa dupla está sem cronograma');
  end if;
  if exists (select 1 from public.dupla_planos p
      where p.dupla_id = p_dupla and p.status in ('proposto','aceito','ativo')) then
    return jsonb_build_object('error', 'já existe um plano aberto. Conteste ou conclua antes de propor outro');
  end if;

  if p_escopo is null
     or jsonb_typeof(p_escopo->'numeros') is distinct from 'array'
     or jsonb_array_length(p_escopo->'numeros') = 0 then
    return jsonb_build_object('error', 'escolha ao menos um encontro pro plano');
  end if;
  select max(ev.numero) into v_max
    from public.ciclo_eventos ev
   where ev.tipo = 'encontro' and ev.cronograma_id = v_d.cronograma_id;
  if exists (
    select 1 from jsonb_array_elements_text(p_escopo->'numeros') n
     where n::int < 1 or n::int > coalesce(v_max, 16)
  ) then
    return jsonb_build_object('error', 'encontro fora da trilha desta dupla');
  end if;
  if exists (
    select 1 from public.encontros e
     where e.dupla_id = p_dupla and e.status = 'realizado'
       and e.numero in (select n::int from jsonb_array_elements_text(p_escopo->'numeros') n)
  ) then
    return jsonb_build_object('error', 'encontro já realizado não entra no plano');
  end if;

  v_ritmo := coalesce((p_escopo->>'ritmo')::int, 2);
  if v_ritmo < 1 then
    return jsonb_build_object('error', 'o ritmo precisa ser de pelo menos 1 encontro por semana');
  end if;
  begin
    v_ini := (p_escopo->'janela'->>'inicio')::date;
    v_fim := (p_escopo->'janela'->>'fim')::date;
  exception when others then
    return jsonb_build_object('error', 'janela do plano inválida');
  end;
  if v_ini is null or v_fim is null or v_ini > v_fim then
    return jsonb_build_object('error', 'janela do plano inválida');
  end if;
  if v_ini < v_hoje then
    return jsonb_build_object('error', 'a janela do plano não pode começar no passado');
  end if;

  -- a leitura das decisões precisa da mesma serialização do aceite e da
  -- declaração avulsa. O lock fica antes da canonicalização e, por ser xact,
  -- também cobre o caminho em que membro da dupla propõe e o plano já nasce
  -- auto-aceito: ninguém grava dupla_recessos no meio dessa proposta.
  perform pg_advisory_xact_lock(hashtext('dupla_recessos'), hashtext(p_dupla::text));

  -- suposições da proposta: a equipe "assume" o recesso pra destravar a
  -- proposta SEM gravar decisão — quem decide é a dupla, no aceite (a
  -- plano_responder persiste). A 0246 canonicaliza o array que vai pro
  -- escopo: só recesso válido do cronograma dela e que CRUZA a janela.
  -- Entrada inválida, duplicada ou fora da janela é descartada aqui; se a
  -- row já existe, o snapshot grava o estado real dela (origem 'dupla'),
  -- nunca o valor que o cliente inventou. Assim suposição fora da janela
  -- não fica latente no jsonb pra virar decisão no aceite.
  if jsonb_typeof(p_escopo->'decisoes'->'recessos') = 'array' then
    for v_s in
      select x from jsonb_array_elements(p_escopo->'decisoes'->'recessos') x
    loop
      begin
        v_ev_id := (v_s.x->>'cicloEventoId')::uuid;
      exception when others then
        continue;
      end;
      if v_ev_id is null or v_ev_id = any(v_canon_ids) then
        continue;
      end if;
      perform 1
        from public.ciclo_eventos ev
       where ev.id = v_ev_id
         and ev.cronograma_id = v_d.cronograma_id
         and ev.tipo = 'recesso'
         and ev.data is not null
         and ev.data <= v_fim
         and coalesce(ev.data_fim, ev.data) >= v_ini;
      if not found then
        continue;
      end if;
      v_row_usa := null;
      select r.usa into v_row_usa
        from public.dupla_recessos r
       where r.dupla_id = p_dupla
         and r.ciclo_evento_id = v_ev_id;
      if v_row_usa is not null then
        v_recessos_canon := v_recessos_canon || jsonb_build_object(
          'cicloEventoId', v_ev_id,
          'usa', v_row_usa,
          'origem', 'dupla');
        v_canon_ids := array_append(v_canon_ids, v_ev_id);
        continue;
      end if;
      if coalesce(v_s.x->>'origem', '') <> 'proposta' then
        continue;
      end if;
      if v_propoe_parceiro then
        return jsonb_build_object('error',
          'a decisão do recesso é da dupla. Declare o recesso em vez de assumir na proposta');
      end if;
      v_usa := case when jsonb_typeof(v_s.x->'usa') = 'boolean'
                    then (v_s.x->>'usa')::boolean
                    else true end;
      v_sup := jsonb_set(v_sup, array[v_ev_id::text], to_jsonb(v_usa));
      v_recessos_canon := v_recessos_canon || jsonb_build_object(
        'cicloEventoId', v_ev_id,
        'usa', v_usa,
        'origem', 'proposta');
      v_canon_ids := array_append(v_canon_ids, v_ev_id);
    end loop;
    p_escopo := jsonb_set(p_escopo, '{decisoes,recessos}', v_recessos_canon, true);
  end if;

  -- a dupla precisa ter decidido cada recesso que cruza a janela — ou a
  -- proposta cobre a pendência com suposição válida da equipe
  if exists (
    select 1 from public.ciclo_eventos ev
     where ev.cronograma_id = v_d.cronograma_id
       and ev.tipo = 'recesso'
       and ev.data is not null
       and ev.data <= v_fim
       and coalesce(ev.data_fim, ev.data) >= v_ini
       and not exists (
         select 1 from public.dupla_recessos r
          where r.dupla_id = p_dupla
            and r.ciclo_evento_id = ev.id)
       and not (v_sup ? ev.id::text)
  ) then
    return jsonb_build_object('error', 'falta a dupla confirmar o recesso');
  end if;

  -- a proposta nasce "assumida" quando ao menos uma suposição válida cobre
  -- recesso pendente que cruza a janela; v_sup_pausa diz se ela considera
  -- pausa (algum usa=true) ou seguir no recesso. v_sup_mista distingue o
  -- caso com pausa num recesso e seguir em outro — a copy não pode chamar
  -- esse recorte de "pausa" simples.
  select bool_or(true),
         coalesce(bool_or((v_sup->>ev.id::text)::boolean), true),
         coalesce(
           bool_or((v_sup->>ev.id::text)::boolean)
           and bool_or(not (v_sup->>ev.id::text)::boolean),
           false)
    into v_assumiu, v_sup_pausa, v_sup_mista
    from public.ciclo_eventos ev
   where ev.cronograma_id = v_d.cronograma_id
     and ev.tipo = 'recesso'
     and ev.data is not null
     and ev.data <= v_fim
     and coalesce(ev.data_fim, ev.data) >= v_ini
     and not exists (
       select 1 from public.dupla_recessos r
        where r.dupla_id = p_dupla and r.ciclo_evento_id = ev.id)
     and v_sup ? ev.id::text;
  v_assumiu := coalesce(v_assumiu, false);
  v_sup_pausa := coalesce(v_sup_pausa, true);
  v_sup_mista := coalesce(v_sup_mista, false);

  -- cada data sugerida: do escopo, dentro da janela, nunca no passado e
  -- fora de recesso em pausa — a decisão efetiva é a row da dupla quando
  -- existe, senão a suposição válida (usa=false libera a data no recesso)
  if jsonb_typeof(p_escopo->'passos') is distinct from 'array'
     or jsonb_array_length(p_escopo->'passos') = 0 then
    return jsonb_build_object('error', 'o plano precisa das datas sugeridas de cada encontro');
  end if;
  begin
    for v_passo in
      select (x->>'numero')::int as numero, (x->>'data')::date as data
        from jsonb_array_elements(p_escopo->'passos') x
    loop
      if v_passo.numero is null or not exists (
        select 1 from jsonb_array_elements_text(p_escopo->'numeros') n
         where n::int = v_passo.numero) then
        return jsonb_build_object('error', 'cada data do plano precisa ser de um encontro do plano');
      end if;
      if v_passo.data is null or v_passo.data < v_hoje then
        return jsonb_build_object('error', 'nenhuma data do plano pode ficar no passado');
      end if;
      if v_passo.data < v_ini or v_passo.data > v_fim then
        return jsonb_build_object('error', 'as datas do plano precisam ficar dentro da janela');
      end if;
      if exists (
        select 1 from public.ciclo_eventos ev
         where ev.cronograma_id = v_d.cronograma_id
           and ev.tipo = 'recesso'
           and ev.data is not null
           and v_passo.data between ev.data and coalesce(ev.data_fim, ev.data)
           and coalesce(
                 (select r.usa
                    from public.dupla_recessos r
                   where r.dupla_id = p_dupla
                     and r.ciclo_evento_id = ev.id),
                 (v_sup->>ev.id::text)::boolean,
                 true)
      ) then
        return jsonb_build_object('error', 'uma das datas cai no recesso que a dupla vai usar');
      end if;
    end loop;
  exception when invalid_text_representation or datetime_field_overflow
                 or invalid_datetime_format then
    return jsonb_build_object('error', 'datas do plano inválidas');
  end;

  v_vers := 1 + coalesce((
    select max(p.versao) from public.dupla_planos p where p.dupla_id = p_dupla), 0);

  -- quem propõe não decide pela dupla: assumido marca na raiz do escopo
  -- que a proposta nasceu coberta por suposição (o aceite grava a decisão
  -- real em dupla_recessos com autoria de quem respondeu)
  if v_assumiu then
    p_escopo := jsonb_set(p_escopo, '{assumido}', 'true'::jsonb, true);
  else
    -- escopo montado fora da RPC não pode forjar o carimbo: só a validação
    -- acima decide se a proposta realmente assumiu recesso pendente
    p_escopo := p_escopo - 'assumido';
  end if;

  insert into public.dupla_planos
    (dupla_id, escopo, versao, proposto_por, proposto_via, expira_em,
     status, aceito_mentor_em, aceito_mentorado_em,
     aprovado_por, aprovado_lado, aprovado_em)
  values (p_dupla, p_escopo, v_vers, v_eu, p_via, now() + interval '14 days',
          case when v_propoe_parceiro then 'aceito' else 'proposto' end,
          case when v_mentor_propoe then now() end,
          case when v_mentorado_propoe then now() end,
          case when v_propoe_parceiro then v_eu end,
          case when v_mentor_propoe then 'mentor'
               when v_mentorado_propoe then 'mentorado' end,
          case when v_propoe_parceiro then now() end)
  returning id into v_id;

  insert into public.dupla_plano_eventos
    (plano_id, dupla_id, tipo, para, por, meta)
  values (v_id, p_dupla, 'proposto', 'proposto', v_eu,
          jsonb_build_object('versao', v_vers, 'via', p_via));
  if v_propoe_parceiro then
    insert into public.dupla_plano_eventos
      (plano_id, dupla_id, tipo, de, para, por, meta)
    values (v_id, p_dupla, 'aceito', 'proposto',
            case when v_propoe_parceiro then 'aceito' else 'proposto' end, v_eu,
            jsonb_build_object('lado', case when v_mentor_propoe then 'mentor'
                                             when v_mentorado_propoe then 'mentorado' end,
                               'na_proposta', true));
  end if;

  select m.profile_id into v_jovem from public.mentorados m where m.id = v_d.mentorado_id;

  -- A copy nasce com autoria no banco (não só na leitura da UI): o outro
  -- lado vê "{Fulano} combinou" quando a proposta de membro já nasce em
  -- vigor, ou "{Fulano} propôs" quando é a equipe que propõe. A Liza fala
  -- por si quando a via é ela; staff sem nome resolvido cai em "A equipe".
  if p_via = 'liza' then
    v_quem := 'A Liza';
  else
    if v_mentorado_propoe then
      select coalesce(m.nome_social, m.nome) into v_quem
        from public.mentorados m where m.id = v_d.mentorado_id;
    else
      select coalesce(pr.nome_social, pr.nome) into v_quem
        from public.profiles pr where pr.id = v_eu;
    end if;
    v_quem := coalesce(
      nullif(split_part(coalesce(v_quem, ''), ' ', 1), ''),
      'A equipe');
  end if;

  if v_propoe_parceiro then
    v_titulo := 'Plano "ficar em dia" em vigor';
    v_corpo := v_quem || ' combinou o plano. Ele já está em vigor; veja as datas do plano.';
  else
    v_titulo := 'Plano "ficar em dia" proposto';
    v_corpo := v_quem || ' propôs um plano pra vocês. Veja as datas e responda: quando uma pessoa da dupla aceitar, o plano entra em vigor.';
  end if;

  -- proposta que assumiu recesso pendente avisa a suposição no sino: a
  -- dupla confirma ou troca a decisão no aceite
  if v_assumiu then
    v_corpo := v_corpo || ' '
      || case
           when v_sup_mista
             then 'A proposta considera uma escolha para cada recesso; confirme ou troque antes de aceitar.'
           when v_sup_pausa
             then 'A proposta considera pausa no recesso; confirme ou troque antes de aceitar.'
           else 'A proposta considera seguir no recesso; confirme ou troque antes de aceitar.'
         end;
  end if;

  insert into public.notificacoes (profile_id, tipo, titulo, corpo, href, created_by)
    select dest.id, 'plano_proposto', v_titulo, v_corpo,
           case when dest.role = 'mentorado' then '/jovem/agenda#plano'
                else '/duplas/' || p_dupla || '#plano-em-dia' end,
           v_eu
      from public.profiles dest
     where dest.id = any (array[v_d.mentor_id, v_jovem])
       and dest.id is distinct from v_eu;

  return jsonb_build_object('ok', true, 'id', v_id, 'versao', v_vers,
                            'status', case when v_propoe_parceiro then 'aceito' else 'proposto' end);
end $function$;

revoke all on function public.plano_propor(uuid, jsonb, text) from public, anon;
grant execute on function public.plano_propor(uuid, jsonb, text) to authenticated;

-- plano_responder: o aceite é a escrita sensível. Além de resolver as
-- suposições da proposta, a 0246 deixa a dupla trocar uma decisão já
-- declarada quando as datas seguem válidas — e só dentro da janela do
-- plano. Recesso fora da janela não é resolvido nem atualizado aqui.
create or replace function public.plano_responder(
  p_plano uuid,
  p_acao text,
  p_motivo text default null,
  p_decisoes jsonb default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_p public.dupla_planos%rowtype;
  v_d record;
  v_lado text;
  v_jovem uuid;
  v_mentor_em timestamptz;
  v_mentorado_em timestamptz;
  v_final boolean;
  v_ativou boolean;
  v_status text;
  v_nome text;
  v_s record;
  v_troca record;
  v_passo record;
  v_ev_id uuid;
  v_ev_ini date;
  v_ev_fim date;
  v_usa boolean;
  v_dec jsonb := '{}'::jsonb;
  v_pends jsonb := '[]'::jsonb;
  v_upds jsonb := '[]'::jsonb;
  v_ini date;
  v_fim date;
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if p_acao not in ('aceitar','contestar') then
    return jsonb_build_object('error', 'ação inválida');
  end if;

  select * into v_p from public.dupla_planos p where p.id = p_plano for update;
  if not found then
    return jsonb_build_object('error', 'plano não encontrado');
  end if;
  select d.mentor_id, d.mentorado_id, d.cronograma_id into v_d
    from public.duplas d where d.id = v_p.dupla_id;

  v_lado := case
    when v_d.mentor_id = public.my_profile_id() then 'mentor'
    when (public.my_role() = 'mentorado') is true
         and v_d.mentorado_id = public.my_mentorado_id() then 'mentorado'
  end;
  if v_lado is null then
    return jsonb_build_object('error', 'só a dupla responde o plano');
  end if;
  if v_p.status not in ('proposto','aceito','ativo') then
    return jsonb_build_object('error', 'esse plano não está mais aberto');
  end if;

  select m.profile_id into v_jovem from public.mentorados m where m.id = v_d.mentorado_id;

  if p_acao = 'aceitar' then
    -- o ciclo diário marca expirado lazy; sem essa guarda um aceite depois
    -- do prazo ressuscitaria a row ainda aberta
    if v_p.expira_em <= now() then
      return jsonb_build_object('error', 'esse plano expirou. Proponha uma nova versão');
    end if;

    -- retry do mesmo lado é idempotente depois da guarda de expiração:
    -- quem já carimbou não troca a resposta repetindo o gesto
    if (v_lado = 'mentor' and v_p.aceito_mentor_em is not null)
       or (v_lado = 'mentorado' and v_p.aceito_mentorado_em is not null) then
      return jsonb_build_object('ok', true, 'idempotente', true, 'status', v_p.status);
    end if;

    begin
      v_ini := (v_p.escopo->'janela'->>'inicio')::date;
      v_fim := (v_p.escopo->'janela'->>'fim')::date;
    exception when others then
      return jsonb_build_object('error', 'datas do plano inválidas');
    end;
    if v_ini is null or v_fim is null or v_ini > v_fim then
      return jsonb_build_object('error', 'datas do plano inválidas');
    end if;

    -- a proposta pode ficar dias esperando resposta: aceitar um passo que
    -- já passou congelaria o plano numa data impossível. A saída é a mesma
    -- do ajuste de recesso — contestar e recalcular.
    if jsonb_typeof(v_p.escopo->'passos') is distinct from 'array'
       or jsonb_array_length(v_p.escopo->'passos') = 0 then
      return jsonb_build_object('error', 'datas do plano inválidas');
    end if;
    begin
      if exists (
        select 1
          from (select (sp->>'data')::date as data
                  from jsonb_array_elements(v_p.escopo->'passos') sp) s
         where s.data is null or s.data < v_hoje
      ) then
        return jsonb_build_object('error',
          'o plano tem data no passado. Conteste e proponha a versão recalculada');
      end if;
    exception when invalid_text_representation or datetime_field_overflow
                   or invalid_datetime_format then
      return jsonb_build_object('error', 'datas do plano inválidas');
    end;

    -- serializa a leitura/escrita das decisões da dupla neste aceite. O
    -- lock é advisory porque a pendência pode não ter row ainda — select
    -- for update em dupla_recessos não cobriria o insert concorrente.
    perform pg_advisory_xact_lock(hashtext('dupla_recessos'), hashtext(v_p.dupla_id::text));

    -- decisões explícitas do aceite ({cicloEventoId, usa}): entrada sem
    -- uuid ou sem usa booleano não conta e a suposição decide
    if jsonb_typeof(p_decisoes) = 'array' then
      for v_s in
        select x from jsonb_array_elements(p_decisoes) x
      loop
        begin
          v_ev_id := (v_s.x->>'cicloEventoId')::uuid;
        exception when others then
          continue;
        end;
        if v_ev_id is not null
           and jsonb_typeof(v_s.x->'usa') = 'boolean' then
          v_dec := jsonb_set(v_dec, array[v_ev_id::text], v_s.x->'usa');
        end if;
      end loop;
    end if;

    -- suposições da proposta ainda pendentes: a decisão final é a do
    -- aceite quando veio, senão a própria suposição (usa default true).
    -- A 0246 limita à janela do plano: suposição fora dela é ruído de
    -- escopo e nunca vira row em dupla_recessos. A revalidação roda ANTES
    -- de qualquer escrita: usa=true final com passo dentro do recesso
    -- muda as datas — aí a saída é contestar e recalcular.
    if jsonb_typeof(v_p.escopo->'decisoes'->'recessos') = 'array' then
      for v_s in
        select x from jsonb_array_elements(v_p.escopo->'decisoes'->'recessos') x
      loop
        if coalesce(v_s.x->>'origem', '') <> 'proposta' then
          continue;
        end if;
        begin
          v_ev_id := (v_s.x->>'cicloEventoId')::uuid;
        exception when others then
          continue;
        end;
        if v_ev_id is null then
          continue;
        end if;
        if exists (
          select 1 from public.dupla_recessos r
           where r.dupla_id = v_p.dupla_id
             and r.ciclo_evento_id = v_ev_id
        ) then
          continue;
        end if;
        select ev.data, coalesce(ev.data_fim, ev.data)
          into v_ev_ini, v_ev_fim
          from public.ciclo_eventos ev
         where ev.id = v_ev_id
           and ev.cronograma_id = v_d.cronograma_id
           and ev.tipo = 'recesso'
           and ev.data is not null
           and ev.data <= v_fim
           and coalesce(ev.data_fim, ev.data) >= v_ini;
        if not found then
          continue;
        end if;
        v_usa := coalesce(
          (v_dec->>v_ev_id::text)::boolean,
          case when jsonb_typeof(v_s.x->'usa') = 'boolean'
               then (v_s.x->>'usa')::boolean end,
          true);
        if v_usa then
          if exists (
            select 1
              from jsonb_array_elements(v_p.escopo->'passos') sp
             where (sp->>'data')::date between v_ev_ini and v_ev_fim
          ) then
            return jsonb_build_object('error',
              'essa decisão muda as datas do plano. Conteste e proponha a versão recalculada');
          end if;
        end if;
        v_pends := v_pends || jsonb_build_object(
          'evento', v_ev_id, 'usa', v_usa);
      end loop;
    end if;

    -- resposta explícita pra pendência da janela que não estava no
    -- snapshot da proposta (escopo antigo/incompleto): também é decisão
    -- deste aceite. A suposição continua sendo só fallback; aqui só entra
    -- o que veio em p_decisoes, nunca default novo.
    for v_s in
      select ev.id as ev_id,
             ev.data as ev_ini,
             coalesce(ev.data_fim, ev.data) as ev_fim,
             (v_dec->>ev.id::text)::boolean as usa_novo
        from public.ciclo_eventos ev
       where ev.cronograma_id = v_d.cronograma_id
         and ev.tipo = 'recesso'
         and ev.data is not null
         and ev.data <= v_fim
         and coalesce(ev.data_fim, ev.data) >= v_ini
         and v_dec ? ev.id::text
         and not exists (
           select 1 from public.dupla_recessos r
            where r.dupla_id = v_p.dupla_id
              and r.ciclo_evento_id = ev.id)
         and not exists (
           select 1
             from jsonb_array_elements(v_pends) x
            where (x->>'evento')::uuid = ev.id)
    loop
      if v_s.usa_novo and exists (
        select 1
          from jsonb_array_elements(v_p.escopo->'passos') sp
         where (sp->>'data')::date between v_s.ev_ini and v_s.ev_fim
      ) then
        return jsonb_build_object('error',
          'essa decisão muda as datas do plano. Conteste e proponha a versão recalculada');
      end if;
      v_pends := v_pends || jsonb_build_object(
        'evento', v_s.ev_id, 'usa', v_s.usa_novo);
    end loop;

    -- resposta DIFERENTE pra recesso já decidido, dentro da janela: se as
    -- datas seguem válidas, o aceite atualiza a row com autoria de quem
    -- respondeu (em vez de ignorar a troca); se pausar um recesso com
    -- passo dentro, as datas mudam e a proposta precisa ser contestada.
    for v_troca in
      select ev.id as ev_id,
             ev.data as ev_ini,
             coalesce(ev.data_fim, ev.data) as ev_fim,
             (v_dec->>ev.id::text)::boolean as usa_novo
        from public.ciclo_eventos ev
        join public.dupla_recessos r
          on r.dupla_id = v_p.dupla_id
         and r.ciclo_evento_id = ev.id
       where ev.cronograma_id = v_d.cronograma_id
         and ev.tipo = 'recesso'
         and ev.data is not null
         and ev.data <= v_fim
         and coalesce(ev.data_fim, ev.data) >= v_ini
         and v_dec ? ev.id::text
         and (v_dec->>ev.id::text)::boolean is distinct from r.usa
    loop
      if v_troca.usa_novo and exists (
        select 1
          from jsonb_array_elements(v_p.escopo->'passos') sp
         where (sp->>'data')::date between v_troca.ev_ini and v_troca.ev_fim
      ) then
        return jsonb_build_object('error',
          'essa decisão muda as datas do plano. Conteste e proponha a versão recalculada');
      end if;
      v_upds := v_upds || jsonb_build_object(
        'evento', v_troca.ev_id, 'usa', v_troca.usa_novo);
    end loop;

    -- revalidação final de TODA data persistida sob a decisão efetiva de
    -- cada recesso da janela ANTES do primeiro write: troca explícita de
    -- row + rows vigentes + pendências que este aceite resolve. Sem isso,
    -- virar usa=true depois de uma proposta que assumiu seguir aceitaria
    -- datas combinadas dentro do recesso pausado.
    if exists (
      select 1
        from public.ciclo_eventos ev
        join jsonb_array_elements(v_p.escopo->'passos') sp on true
       where ev.cronograma_id = v_d.cronograma_id
         and ev.tipo = 'recesso'
         and ev.data is not null
         and ev.data <= v_fim
         and coalesce(ev.data_fim, ev.data) >= v_ini
         and (sp->>'data')::date between ev.data and coalesce(ev.data_fim, ev.data)
         and coalesce(
               (select (x->>'usa')::boolean
                  from jsonb_array_elements(v_upds) x
                 where (x->>'evento')::uuid = ev.id
                 limit 1),
               (select r.usa
                  from public.dupla_recessos r
                 where r.dupla_id = v_p.dupla_id
                   and r.ciclo_evento_id = ev.id),
               (select (x->>'usa')::boolean
                  from jsonb_array_elements(v_pends) x
                 where (x->>'evento')::uuid = ev.id
                 limit 1),
               true)
    ) then
      return jsonb_build_object('error',
        'essa decisão muda as datas do plano. Conteste e proponha a versão recalculada');
    end if;

    -- validação completa: grava as trocas de rows já decididas e as
    -- pendências resolvidas, sempre com a autoria de quem aceitou. Os writes
    -- e o pós-check ficam na MESMA subtransação: se a releitura falhar, o
    -- exception desfaz só este bloco e a função devolve {error}, sem comitar
    -- uma decisão de recesso parcial junto com a recusa do aceite.
    begin
      if jsonb_array_length(v_upds) > 0 then
        update public.dupla_recessos r
           set usa = (x->>'usa')::boolean,
               declarado_por = public.my_profile_id(),
               declarado_em = now()
          from jsonb_array_elements(v_upds) x
         where r.dupla_id = v_p.dupla_id
           and r.ciclo_evento_id = (x->>'evento')::uuid;
      end if;

      if jsonb_array_length(v_pends) > 0 then
        insert into public.dupla_recessos
          (dupla_id, ciclo_evento_id, usa, declarado_por, declarado_em)
        select v_p.dupla_id, (x->>'evento')::uuid, (x->>'usa')::boolean,
               public.my_profile_id(), now()
          from jsonb_array_elements(v_pends) x
        on conflict (dupla_id, ciclo_evento_id)
        do update set usa = excluded.usa,
                      declarado_por = excluded.declarado_por,
                      declarado_em = excluded.declarado_em;
      end if;

      -- corrida com declarar_recesso/outro aceite: depois dos writes e dos
      -- conflitos do upsert, relê o estado efetivo e revalida. Se a row que
      -- apareceu pausa um recesso com passo dentro, o plano não pode ser
      -- aceito — contestar/recalcular é a única saída coerente.
      if exists (
        select 1
          from public.ciclo_eventos ev
          join jsonb_array_elements(v_p.escopo->'passos') sp on true
         where ev.cronograma_id = v_d.cronograma_id
           and ev.tipo = 'recesso'
           and ev.data is not null
           and ev.data <= v_fim
           and coalesce(ev.data_fim, ev.data) >= v_ini
           and (sp->>'data')::date between ev.data and coalesce(ev.data_fim, ev.data)
           and coalesce(
                 (select r.usa
                    from public.dupla_recessos r
                   where r.dupla_id = v_p.dupla_id
                     and r.ciclo_evento_id = ev.id),
                 true)
      ) then
        raise exception using errcode = 'P0001',
          message = 'essa decisão muda as datas do plano. Conteste e proponha a versão recalculada';
      end if;
    exception
      when sqlstate 'P0001' then
        return jsonb_build_object('error', SQLERRM);
      when others then
        return jsonb_build_object(
          'error', 'não consegui registrar a decisão do recesso agora');
    end;

    v_mentor_em := coalesce(v_p.aceito_mentor_em,
                            case when v_lado = 'mentor' then now() end);
    v_mentorado_em := coalesce(v_p.aceito_mentorado_em,
                               case when v_lado = 'mentorado' then now() end);
    v_final := v_mentor_em is not null or v_mentorado_em is not null;
    v_ativou := v_p.status = 'proposto' and v_final;
    v_status := case when v_ativou then 'aceito' else v_p.status end;

    update public.dupla_planos
       set status = v_status,
           aceito_mentor_em = v_mentor_em,
           aceito_mentorado_em = v_mentorado_em,
           aprovado_por = coalesce(aprovado_por, public.my_profile_id()),
           aprovado_lado = coalesce(aprovado_lado, v_lado),
           aprovado_em = coalesce(aprovado_em, now()),
           -- combinado fechado vale a janela inteira e mais uma semana de
           -- folga pro último registro, contada no fuso do programa
           expira_em = case when v_final then greatest(
                         expira_em,
                         ((escopo->'janela'->>'fim')::date + 8)::timestamp
                           at time zone 'America/Sao_Paulo')
                       else expira_em end,
           updated_at = now()
     where id = p_plano;
    insert into public.dupla_plano_eventos
      (plano_id, dupla_id, tipo, de, para, por, meta)
    values (p_plano, v_p.dupla_id, 'aceito', v_p.status, v_status,
            public.my_profile_id(),
            jsonb_build_object('lado', v_lado, 'final', v_final));

    if v_lado = 'mentor' then
      select coalesce(pr.nome_social, pr.nome) into v_nome
        from public.profiles pr where pr.id = v_d.mentor_id;
    else
      select coalesce(m.nome_social, m.nome) into v_nome
        from public.mentorados m where m.id = v_d.mentorado_id;
    end if;
    if v_ativou then
      insert into public.notificacoes (profile_id, tipo, titulo, corpo, href, created_by)
        select dest.id, 'plano_aceito',
               'Plano "ficar em dia" em vigor',
               coalesce(split_part(v_nome, ' ', 1), 'A outra parte da dupla')
                 || ' aceitou o plano. Ele já está em vigor; veja as datas do plano.',
               case when dest.role = 'mentorado' then '/jovem/agenda#plano'
                    else '/duplas/' || v_p.dupla_id || '#plano-em-dia' end,
               public.my_profile_id()
          from public.profiles dest
         where dest.id = case when v_lado = 'mentor' then v_jovem
                              else v_d.mentor_id end;
    end if;
    return jsonb_build_object('ok', true, 'status', v_status, 'final', v_final);
  end if;

  -- contestar: só até um encontro do escopo acontecer de fato
  if exists (
    select 1 from public.encontros e
     where e.dupla_id = v_p.dupla_id and e.status = 'realizado'
       and e.numero in (select n::int from jsonb_array_elements_text(v_p.escopo->'numeros') n)
       and e.realizado_em >= coalesce(v_p.aprovado_em, v_p.created_at)
  ) then
    return jsonb_build_object('error', 'o plano já teve encontro acontecendo. Fale com a coordenação');
  end if;

  update public.dupla_planos
     set status = 'contestado',
         contestado_por = public.my_profile_id(),
         contestado_motivo = nullif(btrim(p_motivo), ''),
         contestado_em = now(),
         updated_at = now()
   where id = p_plano;
  insert into public.dupla_plano_eventos
    (plano_id, dupla_id, tipo, de, para, motivo, por, meta)
  values (p_plano, v_p.dupla_id, 'contestado', v_p.status, 'contestado',
          nullif(btrim(p_motivo), ''), public.my_profile_id(),
          jsonb_build_object('lado', v_lado));
  insert into public.notificacoes (profile_id, tipo, titulo, corpo, href, created_by)
    select dest.id, 'plano_contestado',
           'Plano "ficar em dia" contestado',
           'O plano não combinou com um dos lados. Conversem e, se fizer sentido, uma nova versão pode ser proposta.',
           case when dest.role = 'mentorado' then '/jovem/agenda#plano'
                else '/duplas/' || v_p.dupla_id || '#plano-em-dia' end,
           public.my_profile_id()
      from public.profiles dest
     where dest.id = any (array[v_d.mentor_id, v_jovem])
       and dest.id is distinct from public.my_profile_id();
  return jsonb_build_object('ok', true, 'status', 'contestado');
end $$;

revoke all on function public.plano_responder(uuid, text, text, jsonb) from public, anon;
grant execute on function public.plano_responder(uuid, text, text, jsonb) to authenticated;

-- ============ plano_substituir — lado mentorado prova papel + vínculo ============
create or replace function public.plano_substituir(
  p_plano uuid,
  p_dupla uuid,
  p_escopo jsonb,
  p_motivo text default null,
  p_via text default 'app'
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_p public.dupla_planos%rowtype;
  v_d record;
  v_lado text;
  v_res jsonb;
begin
  if p_via not in ('app','liza') then
    return jsonb_build_object('error', 'origem inválida');
  end if;

  select * into v_p
    from public.dupla_planos p
   where p.id = p_plano
   for update;
  if not found or v_p.dupla_id is distinct from p_dupla then
    return jsonb_build_object('error', 'plano não encontrado');
  end if;

  select d.mentor_id, d.mentorado_id into v_d
    from public.duplas d
   where d.id = p_dupla;
  if not found then
    return jsonb_build_object('error', 'dupla não encontrada');
  end if;

  v_lado := case
    when v_d.mentor_id = public.my_profile_id() then 'mentor'
    when (public.my_role() = 'mentorado') is true
         and public.my_mentorado_id() is not null
         and v_d.mentorado_id = public.my_mentorado_id() then 'mentorado'
  end;
  if v_lado is null then
    return jsonb_build_object('error', 'só a dupla pode substituir o plano');
  end if;
  if v_p.status not in ('proposto','aceito','ativo') then
    return jsonb_build_object('error', 'esse plano não está mais aberto');
  end if;

  -- mesma guarda da contestação: o combinado não é trocado depois de um
  -- encontro do escopo acontecer de fato
  if exists (
    select 1 from public.encontros e
     where e.dupla_id = p_dupla
       and e.status = 'realizado'
       and e.numero in (
         select n::int from jsonb_array_elements_text(v_p.escopo->'numeros') n)
       and e.realizado_em >= coalesce(v_p.aprovado_em, v_p.created_at)
  ) then
    return jsonb_build_object(
      'error', 'o plano já teve encontro acontecendo. Fale com a coordenação');
  end if;

  begin
    update public.dupla_planos
       set status = 'contestado',
           contestado_por = public.my_profile_id(),
           contestado_motivo = coalesce(
             nullif(btrim(p_motivo), ''),
             'O combinado foi ajustado no aceite — versão recalculada.'),
           contestado_em = now(),
           updated_at = now()
     where id = p_plano;

    insert into public.dupla_plano_eventos
      (plano_id, dupla_id, tipo, de, para, motivo, por, meta)
    values (p_plano, p_dupla, 'contestado', v_p.status, 'contestado',
            coalesce(nullif(btrim(p_motivo), ''),
                     'O combinado foi ajustado no aceite — versão recalculada.'),
            public.my_profile_id(),
            jsonb_build_object('lado', v_lado, 'substituicao', true));

    -- plano_propor valida a versão nova e minta a notificação de autoria.
    -- Se devolver erro (ou estourar), a exceção desfaz o fechamento acima.
    v_res := public.plano_propor(p_dupla, p_escopo, p_via);
    if v_res ? 'error' then
      raise exception using errcode = 'P0001', message = v_res->>'error';
    end if;

    return v_res || jsonb_build_object(
      'substituido', true,
      'plano_anterior', p_plano);
  exception
    when sqlstate 'P0001' then
      return jsonb_build_object('error', SQLERRM);
    when others then
      return jsonb_build_object(
        'error', 'não consegui substituir o plano agora');
  end;
end $$;

revoke all on function public.plano_substituir(uuid, uuid, jsonb, text, text)
  from public, anon;
grant execute on function public.plano_substituir(uuid, uuid, jsonb, text, text)
  to authenticated;

commit;
