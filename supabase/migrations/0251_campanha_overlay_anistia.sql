-- ============================================================================
-- 0251 — OVERLAY OPERACIONAL DA REGULARIZAÇÃO E CORREÇÃO DE rematch_dupla
-- ============================================================================
-- Migration oficial derivada do rascunho revisado em
-- /home/thiago/OpenBot/Shared/campanha-031-sql/0251-draft.sql. O rascunho foi
-- construído sobre pg_get_functiondef real extraído do efêmero com 0001–0250
-- aplicadas e passou por prova rollback no Postgres efêmero. A revisão
-- independente encontrou um bloqueador no mapa de sessões (DISTINCT com uuid
-- volátil); a forma final deduplica sessao_id antes de mintar o uuid novo.
-- Escopo: overlay operacional de anistia em lembretes/planos/ciclo (T061,
-- D33–D35) e correção transacional de sessões/coberturas no rematch (T073,
-- D34). Não cria objetos campanha_* nem altera grants para anon/public.
-- Convenções: comentários e erros em pt-BR; security definer/search_path e
-- assinaturas preservados da linhagem; grants finais reafirmados.

begin;

-- ----------------------------------------------------------------------------
-- 1) processar_lembretes_registro (linhagem 0122) — T061
-- O tick cobra registro pendente de encontro agendado ou realizado. Com a
-- regularização, um encontro agendado cuja data já era passada quando a
-- regularização cobriu o número é fantasma da dívida anistiada e para de
-- cobrar. Encontro realizado sem registro segue cobrado — regularização
-- não substitui o registro — e encontro agendado depois da cobertura é
-- compromisso novo do número, também segue cobrado.
-- anistia_numeros_cobertos não carrega timestamp: a comparação usa
-- criado_em da anistia viva que cobre o número e, na cobertura de rematch,
-- criado_em da anistia de origem viva (desenho D34/D35).
CREATE OR REPLACE FUNCTION public.processar_lembretes_registro(p_agora timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_agora timestamptz := coalesce(p_agora, now());
  v_e record;
  v_marco text;
  v_devido boolean;
  v_ledger uuid;
  v_notif uuid;
  v_avaliados int := 0;
  v_enviados int := 0;
  v_por_marco jsonb := '{}'::jsonb;
  v_lembretes jsonb;
begin
  for v_e in
    select e.id, e.dupla_id, e.numero, e.data_hora, d.mentor_id,
           to_char(e.data_hora at time zone 'America/Sao_Paulo', 'DD/MM') as data_br,
           split_part(coalesce(nullif(m.nome_social, ''), m.nome), ' ', 1) as nome_jovem
      from public.encontros e
      join public.duplas d on d.id = e.dupla_id
      join public.mentorados m on m.id = d.mentorado_id
     where d.status = 'ativa'
       and e.status in ('agendado', 'realizado')
       and e.data_hora between v_agora - interval '14 days'
                           and v_agora - interval '24 hours'
       and not exists (
         select 1 from public.registros r where r.encontro_id = e.id
       )
       -- T061: fantasma de dívida regularizada para de cobrar. A janela
       -- usa o criado_em da regularização que cobre e.numero na dupla:
       -- anistia viva própria ou cobertura de rematch viva com origem viva.
       and not (
         e.status = 'agendado'
         and exists (
           select 1
             from public.campanha_anistias a
            where a.dupla_id = e.dupla_id
              and a.anulada_em is null
              and e.numero = any (a.numeros)
              and e.data_hora < a.criado_em
           union
           select 1
             from public.campanha_rematch_coberturas c
             join public.campanha_anistias o on o.id = c.origem_anistia_id
            where c.dupla_id = e.dupla_id
              and c.numero = e.numero
              and c.revogado_em is null
              and o.anulada_em is null
              and e.data_hora < o.criado_em
         )
       )
     order by e.data_hora, e.id
  loop
    v_avaliados := v_avaliados + 1;
    -- serializa a varredura do encontro: dois ticks paralelos não se
    -- chocam na janela check→insert (o on conflict já bastaria; o lock
    -- evita a espera em row lock — mesmo desenho da 0108, sal = issue)
    perform pg_advisory_xact_lock(hashtextextended(v_e.id::text, 214));

    -- cap de 48h da coordenação: nudge manual recente cobre a pendência —
    -- o automático não empilha em cima do humano. O marco NÃO vai pro
    -- ledger (o próximo tick reavalia). O teto `<= v_agora` mantém o
    -- backfill honesto: um nudge que "ainda não existia" no dia simulado
    -- não suprime marco retroativo.
    if exists (
      select 1 from public.interacoes i
       where i.dupla_id = v_e.dupla_id
         and i.tipo = 'nudge'
         and i.created_at between v_agora - interval '48 hours' and v_agora
    ) then
      continue;
    end if;

    foreach v_marco in array array['24h','72h'] loop
      -- if aninhado, sem `case ... end` dentro de `if` (o splitter do
      -- supabase CLI quebra). Marcos devidos acumulam: encontro com 80h
      -- sem registro dispara 24h e 72h na mesma run.
      v_devido := false;
      if v_marco = '72h' then
        v_devido := v_e.data_hora <= v_agora - interval '72 hours';
      else
        v_devido := v_e.data_hora <= v_agora - interval '24 hours';
      end if;
      if not v_devido then continue; end if;

      v_ledger := null;
      insert into public.registro_lembretes (encontro_id, marco)
      values (v_e.id, v_marco)
      on conflict (encontro_id, marco) do nothing
      returning id into v_ledger;
      if v_ledger is not null and v_e.mentor_id is not null then
        insert into public.notificacoes
          (profile_id, tipo, titulo, corpo, href, created_by)
        values (
          v_e.mentor_id,
          'lembrete',
          format('Registro do %sº encontro', v_e.numero),
          format(
            'O encontro de %s com %s ainda está sem registro. Conte como foi.',
            v_e.data_br, v_e.nome_jovem
          ),
          format('/duplas/%s#registrar-%s', v_e.dupla_id, v_e.id),
          -- sem autor humano: automação, o tipo já diz a origem
          null
        )
        returning id into v_notif;
        update public.registro_lembretes
           set notificacao_id = v_notif
         where id = v_ledger;
        v_enviados := v_enviados + 1;
        v_por_marco := jsonb_set(
          v_por_marco,
          array[v_marco],
          to_jsonb(coalesce((v_por_marco ->> v_marco)::int, 0) + 1),
          true
        );
      end if;
    end loop;
  end loop;

  -- {lembretes:[{marco,n}]} agregado — o log do tick guarda o que saiu
  -- sem precisar consultar o ledger
  select coalesce(jsonb_agg(jsonb_build_object(
           'marco', e.key,
           'n', e.value)),
         '[]'::jsonb)
    into v_lembretes
    from jsonb_each(v_por_marco) e;

  return jsonb_build_object(
    'ok', true,
    'agora', v_agora,
    'avaliados', v_avaliados,
    'enviados', v_enviados,
    'lembretes', v_lembretes
  );
end $function$;

-- ----------------------------------------------------------------------------
-- 2) plano_propor (linhagem 0247) — T061
-- Mesma régua do guard "encontro já realizado não entra no plano": número
-- coberto pelo overlay operacional (anistia viva própria ou cobertura de
-- rematch viva com origem viva) é recusado no novo escopo. plano_responder
-- continua sem overlay — a contestação automática por realizado posterior
-- segue correta.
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
  -- T061: número regularizado é neutro — não é falta nem realizado e não
  -- entra no escopo de plano novo; cobre anistia viva da dupla e cobertura
  -- de rematch viva com origem viva (overlay da 0250).
  if exists (
    select 1 from jsonb_array_elements_text(p_escopo->'numeros') n
     where n::int = any (public.anistia_numeros_cobertos(p_dupla))
  ) then
    return jsonb_build_object('error', 'encontro regularizado não entra no plano');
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

-- ----------------------------------------------------------------------------
-- 3) plano_substituir (linhagem 0247) — T061
-- Corpo reassert verbatim, sem diff semântico: a substituição contesta o
-- plano aberto e delega a validação do novo escopo para
-- public.plano_propor, que passou a recusar número regularizado — a regra
-- chega aqui por delegação, sem guard próprio.
CREATE OR REPLACE FUNCTION public.plano_substituir(p_plano uuid, p_dupla uuid, p_escopo jsonb, p_motivo text DEFAULT NULL::text, p_via text DEFAULT 'app'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
end $function$;

-- ----------------------------------------------------------------------------
-- 4) plano_aplicar_passo (linhagem 0219) — T061
-- Recusa número coberto pelo overlay: o passo não reagenda número
-- regularizado nem reintroduz a dívida. O guard fica depois do retorno
-- idempotente — retry de passo já aplicado não escreve nada e continua
-- devolvendo o mesmo registro — e antes de qualquer escrita.
CREATE OR REPLACE FUNCTION public.plano_aplicar_passo(p_plano uuid, p_numero integer, p_data_hora timestamp with time zone, p_link text DEFAULT NULL::text, p_motivo text DEFAULT NULL::text, p_via text DEFAULT 'app'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_p public.dupla_planos%rowtype;
  v_d record;
  v_e record;
  v_passo record;
  v_enc uuid;
  v_ini date;
  v_fim date;
begin
  if p_via not in ('app','liza') then
    return jsonb_build_object('error', 'origem inválida');
  end if;

  select * into v_p from public.dupla_planos p where p.id = p_plano for update;
  if not found then
    return jsonb_build_object('error', 'plano não encontrado');
  end if;
  select d.mentor_id, d.mentorado_id, d.status, d.cronograma_id
    into v_d from public.duplas d where d.id = v_p.dupla_id;

  -- membro da dupla — mesma fronteira de quem agenda hoje
  if not (v_d.mentor_id = public.my_profile_id()
          or v_d.mentorado_id = public.my_mentorado_id()) then
    return jsonb_build_object('error', 'só a dupla aplica os passos do plano');
  end if;
  if v_p.status not in ('aceito','ativo') then
    return jsonb_build_object('error', 'o plano precisa estar aceito pra aplicar passos');
  end if;
  if v_d.status <> 'ativa' then
    return jsonb_build_object('error', 'a dupla não está mais ativa');
  end if;
  if p_numero is null
     or not exists (
       select 1 from jsonb_array_elements_text(v_p.escopo->'numeros') n
        where n::int = p_numero) then
    return jsonb_build_object('error', 'esse encontro não faz parte do plano');
  end if;

  -- idempotente: passo já aplicado devolve o mesmo registro
  select * into v_passo from public.dupla_plano_passos s
   where s.plano_id = p_plano and s.numero = p_numero;
  if found then
    return jsonb_build_object('ok', true, 'idempotente', true,
                              'encontro_id', v_passo.encontro_id);
  end if;

  -- T061: número coberto por regularização viva (anistia da dupla ou
  -- cobertura de rematch com origem viva) não ganha novo agendamento por
  -- este fluxo — recusa antes de qualquer escrita.
  if p_numero = any (public.anistia_numeros_cobertos(v_p.dupla_id)) then
    return jsonb_build_object('error', 'esse encontro já está regularizado');
  end if;

  if p_data_hora is null or p_data_hora <= now() then
    return jsonb_build_object('error', 'reagendamento é sempre pra frente — escolha uma data futura');
  end if;
  v_ini := (v_p.escopo->'janela'->>'inicio')::date;
  v_fim := (v_p.escopo->'janela'->>'fim')::date;
  if p_data_hora::date < v_ini or p_data_hora::date > v_fim then
    return jsonb_build_object('error', 'a data precisa ficar dentro da janela do plano');
  end if;
  if p_link is not null and p_link !~ '^https?://' then
    return jsonb_build_object('error', 'confira o link: precisa ser um endereço completo (https://…)');
  end if;

  select * into v_e from public.encontros e
   where e.dupla_id = v_p.dupla_id and e.numero = p_numero;
  if v_e.status = 'realizado' then
    return jsonb_build_object('error', 'esse encontro já foi realizado');
  end if;
  if v_e.id is not null
     and v_e.data_hora is distinct from p_data_hora
     and (p_motivo is null or char_length(btrim(p_motivo)) < 2) then
    return jsonb_build_object('error', 'conte o motivo do reagendamento');
  end if;

  if v_e.id is not null then
    update public.encontros
       set data_hora = p_data_hora,
           link = p_link,
           status = 'agendado',
           motivo_reagendamento = coalesce(nullif(btrim(p_motivo), ''), motivo_reagendamento)
     where id = v_e.id and status in ('agendado','nao_aconteceu','remarcado','cancelado');
    if not found then
      return jsonb_build_object('error', 'esse encontro não está mais agendável');
    end if;
    v_enc := v_e.id;
  else
    insert into public.encontros
      (dupla_id, numero, data_hora, link, status, origem,
       motivo_reagendamento, created_by)
    values (v_p.dupla_id, p_numero, p_data_hora, p_link, 'agendado',
            'plataforma', nullif(btrim(p_motivo), ''), public.my_profile_id())
    returning id into v_enc;
  end if;

  insert into public.dupla_plano_passos
    (plano_id, dupla_id, numero, encontro_id, data_anterior, data_nova,
     motivo, aplicado_por, aplicado_via)
  values (p_plano, v_p.dupla_id, p_numero, v_enc, v_e.data_hora, p_data_hora,
          nullif(btrim(p_motivo), ''), public.my_profile_id(), p_via);

  if v_p.status = 'aceito' then
    update public.dupla_planos set status = 'ativo', updated_at = now()
     where id = p_plano;
  end if;
  insert into public.dupla_plano_eventos
    (plano_id, dupla_id, tipo, de, para, motivo, por, meta)
  values (p_plano, v_p.dupla_id, 'passo_aplicado', null, 'ativo',
          nullif(btrim(p_motivo), ''), public.my_profile_id(),
          jsonb_build_object('numero', p_numero, 'data_anterior', v_e.data_hora,
                             'data_nova', p_data_hora, 'via', p_via));

  return jsonb_build_object('ok', true, 'encontro_id', v_enc);
end $function$;

-- ----------------------------------------------------------------------------
-- 5) plano_aplicar_sessao (linhagem 0238) — T061
-- A checagem de número coberto entra no loop de validação, antes de
-- qualquer escrita: um número regularizado recusa a sessão inteira — sem
-- aplicação parcial.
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
  if p_duracao_min not in (30,45,60,90,120) then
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

-- ----------------------------------------------------------------------------
-- 6) plano_ciclo (linhagem 0219) — T061
-- Número regularizado é neutro: não vira realizado, não conta como falta
-- e não segura a conclusão. O plano aberto conclui quando cada número do
-- escopo está realizado OU coberto pelo overlay (realizado ∪ cobertos);
-- plano cujo escopo inteiro foi regularizado conclui no próximo tick.
CREATE OR REPLACE FUNCTION public.plano_ciclo()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_p record;
  v_n int := 0;
begin
  for v_p in
    select * from public.dupla_planos
     where status in ('proposto','aceito','ativo') and expira_em < now()
  loop
    update public.dupla_planos set status = 'expirado', updated_at = now()
     where id = v_p.id;
    insert into public.dupla_plano_eventos (plano_id, dupla_id, tipo, de, para)
    values (v_p.id, v_p.dupla_id, 'expirado', v_p.status, 'expirado');
    v_n := v_n + 1;
  end loop;

  for v_p in
    select * from public.dupla_planos where status in ('aceito','ativo')
  loop
    if not exists (
      select 1
        from jsonb_array_elements_text(v_p.escopo->'numeros') n
       where not exists (
         select 1 from public.encontros e
          where e.dupla_id = v_p.dupla_id
            and e.numero = n::int and e.status = 'realizado')
         -- T061: coberto por anistia viva ou cobertura de rematch viva com
         -- origem viva também resolve o número, sem virar realizado
         and not n::int = any (public.anistia_numeros_cobertos(v_p.dupla_id))
    ) then
      update public.dupla_planos
         set status = 'concluido', concluido_em = now(), updated_at = now()
       where id = v_p.id;
      insert into public.dupla_plano_eventos (plano_id, dupla_id, tipo, de, para)
      values (v_p.id, v_p.dupla_id, 'concluido', v_p.status, 'concluido');
      v_n := v_n + 1;
    end if;
  end loop;

  return v_n;
end $function$;

-- ----------------------------------------------------------------------------
-- 7) rematch_dupla (linhagem 0117; cópia herdada da 0217/0169) — T073/D34
-- Correções na cópia de histórico:
--   a) sessao_id não é reutilizado entre duplas — o índice da 0226 não é
--      único, então um mapa transacional sessao_id_origem -> uuid novo
--      preserva o agrupamento da sessão sem ligar rows de duplas
--      diferentes nas consultas por sessão;
--   b) registros.cobertura e avaliacoes_encontro.cobertura são copiados:
--      a sessão combinada realizada continua cobrindo os mesmos números
--      na dupla nova (fato real migra com a jornada);
--   c) o link de avaliação re-mintado segue a âncora da sessão e carrega
--      a cobertura dela — o mesmo desenho do trigger avaliacao_ao_realizar
--      (0226), que não disparou na cópia por estar desligado;
--   d) nada de campanha é copiado: anistias, coberturas de rematch,
--      estoque, pontos e texto livre ficam na dupla morta — a cobertura
--      operacional da sucessora nasce só por campanha_rematch_coberturas
--      aprovada e é lida por anistia_numeros_cobertos, sem mudar a regra
--      de cobertura explícita (R7).
CREATE OR REPLACE FUNCTION public.rematch_dupla(p_dupla_id uuid, p_lado text, p_novo_id uuid, p_motivo text DEFAULT NULL::text, p_registrar_nota boolean DEFAULT true, p_devolutiva text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  antiga public.duplas%rowtype;
  nova uuid;
  novo_mentor uuid;
  novo_mentorado uuid;
  papel_esperado text;
  nota_saida text;
  enc record;
  reg record;
  novo_enc uuid;
  novo_reg uuid;
begin
  if public.my_role() is distinct from 'coordenacao' then
    raise exception 'Só a coordenação remaneja duplas';
  end if;
  if p_lado not in ('mentor', 'mentorado') then
    raise exception 'Lado inválido — use mentor ou mentorado';
  end if;

  select * into antiga from public.duplas where id = p_dupla_id for update;
  if not found then
    raise exception 'Dupla não encontrada';
  end if;
  if antiga.status not in ('ativa', 'pausada') then
    raise exception 'Só dupla ativa ou pausada pode ser remanejada';
  end if;

  novo_mentor    := case when p_lado = 'mentor'    then p_novo_id else antiga.mentor_id end;
  novo_mentorado := case when p_lado = 'mentorado' then p_novo_id else antiga.mentorado_id end;

  if p_lado = 'mentor' then
    papel_esperado := case when antiga.trilha = 'especialista'
                           then 'mentor_especialista' else 'mentor_dpp' end;
    -- has_papel confere o papel efetivo E o ativo (join profiles) — híbrido
    -- com o papel da trilha como secundário passa a ser candidato válido.
    -- Escopo (0101): especialista é pool GLOBAL — o papel em qualquer
    -- escopo habilita; mentor_dpp segue restrito à turma da dupla.
    if not public.has_papel(
      p_novo_id, papel_esperado::public.app_role,
      case when papel_esperado = 'mentor_especialista' then null
           else antiga.turma end
    ) then
      raise exception 'A pessoa escolhida como mentor não tem papel compatível com a trilha';
    end if;
    -- 0101: mesmo guard de autoatribuição do sol_efetivar — a trilha de
    -- especialista exige um SEGUNDO adulto; quem já é mentor DPP da jovem
    -- não pode assumir a trilha de especialista dela via rematch (o caminho
    -- cross-turma facilitou chegar aqui, então o guard mora no RPC).
    if papel_esperado = 'mentor_especialista' and exists (
      select 1 from public.duplas d
       where d.mentorado_id = antiga.mentorado_id
         and d.mentor_id = p_novo_id
         and d.trilha is distinct from 'especialista'
         and d.status in ('ativa', 'pausada')
    ) then
      raise exception 'O mentor DPP da jovem não pode assumir também a trilha de especialista';
    end if;
  else
    if not exists (select 1 from public.mentorados where id = p_novo_id) then
      raise exception 'Mentorado não encontrado';
    end if;
    if exists (
      select 1 from public.duplas
      where mentorado_id = p_novo_id
        and trilha = antiga.trilha
        and status in ('ativa', 'pausada')
    ) then
      raise exception 'Esse mentorado já está em dupla nessa trilha';
    end if;
  end if;

  -- 0117: a validação fica depois dos guards de escopo (a ordem dos erros
  -- é a mesma de sempre) e antes do primeiro write — rematch esp sem a
  -- devolutiva aborta inteiro, não "fecha e avisa". Mesma faixa do rito de
  -- encerramento (duplas_devolutiva_pdm_cap é o backstop declarativo).
  if antiga.trilha = 'especialista' then
    if p_devolutiva is null
       or char_length(btrim(p_devolutiva)) not between 10 and 4000 then
      raise exception 'O rematch de uma trilha de especialista exige a devolutiva pro PDM de quem sai (10 a 4.000 caracteres)';
    end if;
  elsif nullif(btrim(p_devolutiva), '') is not null then
    -- dpp não tem o campo (duplas_encerramento_esp) — erro explícito evita
    -- "gravei e sumiu": o texto ia pro limbo e o chamador nem saberia
    raise exception 'A devolutiva pro PDM só existe na trilha de especialista';
  end if;

  -- 0105: fechamento "só de status" deixava a trilha de especialista sem
  -- encerrada_em, sem motivo e sem o link da avaliação geral — estado que
  -- nenhuma outra via produz. O check duplas_encerramento_esp (0102)
  -- proíbe esses campos em trilha DPP de propósito (o rito DPP mora em
  -- encerramentos), então o carimbo vale só pra especialista: motivo
  -- sistêmico + emissão do §13 pro especialista que sai.
  -- 0117: a devolutiva pro PDM fecha o rito na mesma transação.
  if antiga.trilha = 'especialista' then
    update public.duplas
       set status = 'encerrada',
           encerrada_em = now(),
           -- o check motivo_encerramento_cap corta em 300 e p_motivo chega a
           -- ~430 chars via motivoRemanejo — trunca em vez de estourar 23514
           motivo_encerramento = left(
             'Remanejamento — ' ||
             case p_lado when 'mentorado' then 'jovem' else 'especialista' end ||
             ' substituído(a)' ||
             coalesce(': ' || nullif(btrim(p_motivo), ''), ''),
             300),
           devolutiva_pdm = btrim(p_devolutiva)
     where id = p_dupla_id;
    perform public.emitir_avaliacao_esp(p_dupla_id, antiga.mentor_id);
  else
    -- 0217 (REALIZA-460): a dupla DPP remanejada fecha com desfecho — o
    -- ledger dupla_eventos ganha a linha 'desfecho' como nos fechamentos
    -- da 0140, e a ficha dela aprende a ler "remanejada" em vez de um
    -- encerramento sem causa.
    update public.duplas
       set status = 'encerrada',
           desfecho = 'remanejada',
           desfecho_motivo = nullif(btrim(p_motivo), ''),
           desfecho_em = now(),
           desfecho_por = public.my_profile_id()
     where id = p_dupla_id;
    insert into public.dupla_eventos
      (dupla_id, tipo, de, para, desfecho, motivo, por)
    values (p_dupla_id, 'desfecho', antiga.status, 'encerrada',
            'remanejada', nullif(btrim(p_motivo), ''),
            public.my_profile_id());
  end if;

  -- 0178: a emissão da jornada no INSERT mintaria visao/pdm/roda com
  -- encCorrente=1 e o dedup por dupla cego pras respostas da encerrada.
  -- Ela roda no fim, com o estado final — só o trigger nomeado sai:
  -- duplas_capacidade é BEFORE INSERT e segue validando a vaga de quem
  -- chega (nada de DISABLE TRIGGER USER na duplas). DDL transacional:
  -- exceção no meio faz rollback do disable junto.
  alter table public.duplas disable trigger duplas_jornada_autoemit;

  insert into public.duplas (
    mentor_id, mentorado_id, supervisor_id, trilha, turma, cronograma_id,
    demanda, iniciada_em, status, remanejada_de
  ) values (
    novo_mentor, novo_mentorado, antiga.supervisor_id, antiga.trilha,
    antiga.turma, antiga.cronograma_id, antiga.demanda, current_date, 'ativa',
    p_dupla_id
  )
  returning id into nova;

  alter table public.duplas enable trigger duplas_jornada_autoemit;

  -- 0170: a cópia é migração de dados, não atividade nova — desliga os
  -- triggers de usuário das tabelas-alvo pra nenhum efeito colateral
  -- disparar (autoria forjada, auto-encerramento, notificações de agenda/
  -- avaliação, sync de chamados, jornada_autoemit). DDL transacional:
  -- exceção no meio faz rollback do disable junto.
  alter table public.encontros disable trigger user;
  alter table public.registros disable trigger user;
  alter table public.avaliacoes_encontro disable trigger user;
  alter table public.encontro_notas disable trigger user;
  alter table public.registro_anexos disable trigger user;

  -- D34/T073: mapa transacional de sessões — um uuid novo por sessao_id
  -- não nulo da dupla antiga; encontros copiados agrupam pelo id novo e
  -- nunca reutilizam o identificador entre duplas (o índice da 0226 não é
  -- único, então só o mapa garante o frescor). on commit drop limita a
  -- vida ao rematch; o drop prévio cobre segunda chamada na mesma
  -- transação.
  drop table if exists pg_temp.rematch_sessao_map;
  create temporary table rematch_sessao_map (
    origem uuid primary key,
    novo uuid not null
  ) on commit drop;
  insert into pg_temp.rematch_sessao_map (origem, novo)
  select s.origem, gen_random_uuid()
    from (select distinct e.sessao_id as origem
            from public.encontros e
           where e.dupla_id = p_dupla_id
             and e.sessao_id is not null) s;

  -- 0169: a dupla nova continua de onde a anterior parou — copia os
  -- encontros realizados com registro e avaliação do jovem, re-apontando
  -- pras linhas novas. Sem isso a dupla nascia devendo o ciclo inteiro
  -- (catch-up via iniciada_em) e virava risco em dias por dívida alheia.
  -- D34: sessao_id passa pelo mapa; cobertura do registro e da avaliação
  -- migram junto — o fato real da sessão combinada continua valendo na
  -- dupla nova. Nada de campanha (anistia, cobertura aprovada, estoque,
  -- pontos ou texto) é copiado: overlay operacional só vem da aprovação
  -- explícita em campanha_rematch_coberturas, sem mudar a regra dela.
  for enc in
    select * from public.encontros
     where dupla_id = p_dupla_id and status = 'realizado'
     order by numero
  loop
    insert into public.encontros (
      dupla_id, numero, status, data_hora, duracao_min, sessao_id, origem,
      link, realizado_em, motivo_reagendamento, created_by
    ) values (
      nova, enc.numero, 'realizado', enc.data_hora, enc.duracao_min,
      (select sm.novo from pg_temp.rematch_sessao_map sm
        where sm.origem = enc.sessao_id),
      enc.origem, enc.link, enc.realizado_em, enc.motivo_reagendamento,
      enc.created_by
    )
    returning id into novo_enc;

    -- por linha (e não insert..select) pra capturar o id novo: os anexos
    -- do registro são MOVIDOS pra ele — path é unique global e o objeto
    -- de storage é o mesmo, então a row de metadados segue o registro em
    -- vez de duplicar (a dupla encerrada fica só com o texto do registro)
    for reg in
      select * from public.registros where encontro_id = enc.id
    loop
      insert into public.registros (
        encontro_id, tema, ferramenta, reflexoes, observacoes, atividades,
        avaliacao, dificuldade, dificuldade_detalhe, precisa_apoio,
        proximo_passo, proximo_passo_detalhe, cobertura, created_by,
        created_at, updated_at
      ) values (
        novo_enc, reg.tema, reg.ferramenta, reg.reflexoes, reg.observacoes,
        reg.atividades, reg.avaliacao, reg.dificuldade, reg.dificuldade_detalhe,
        reg.precisa_apoio, reg.proximo_passo, reg.proximo_passo_detalhe,
        reg.cobertura, reg.created_by, reg.created_at, reg.updated_at
      )
      returning id into novo_reg;

      update public.registro_anexos
         set registro_id = novo_reg
       where registro_id = reg.id;
    end loop;

    insert into public.avaliacoes_encontro (
      dupla_id, encontro_id, estrelas, sentimento, temas, comentario,
      pedir_apoio, avancei, avaliacao_visivel_mentor, cobertura,
      respondido_por_profile_id, created_at
    )
    select
      nova, novo_enc, estrelas, sentimento, temas, comentario,
      pedir_apoio, avancei, avaliacao_visivel_mentor, cobertura,
      respondido_por_profile_id, created_at
      from public.avaliacoes_encontro
     where encontro_id = enc.id;
  end loop;

  -- 0170: plano do mentor por passo (nota de aula) é continuidade de
  -- jornada — segue a dupla nova em qualquer nº, não só
  -- nos realizados (o mentor que chega precisa ver o plano inteiro)
  insert into public.encontro_notas (
    dupla_id, numero, texto, created_by, created_at, updated_at
  )
  select nova, numero, texto, created_by, created_at, updated_at
    from public.encontro_notas
   where dupla_id = p_dupla_id;

  alter table public.encontros enable trigger user;
  alter table public.registros enable trigger user;
  alter table public.avaliacoes_encontro enable trigger user;
  alter table public.encontro_notas enable trigger user;
  alter table public.registro_anexos enable trigger user;

  -- 0178: a jornada do jovem que fica atravessa — os instrumentos já
  -- respondidos migram pra dupla nova (a resposta é da pessoa, não da
  -- dupla morta) e o dedup por dupla passa a enxergá-los na re-emissão
  -- abaixo. No rematch de mentorado o filtro por destinatário vira
  -- no-op de propósito: a jovem nova nunca respondeu e recebe os
  -- instrumentos dela. Pendente não move: expirou no encerramento —
  -- a sucessora minta o seu. Âncoras intactas: dest_mentorado_id e o
  -- contexto seguem na row, só o dupla_id muda (formulario_links_tem_ancora
  -- continua satisfeita — dupla_id novo não é nulo).
  update public.formulario_links l
     set dupla_id = nova
    from public.formularios f
   where f.id = l.formulario_id
     and f.sistema in ('visao', 'roda_vida', 'pdm', 'metas')
     and l.dupla_id = p_dupla_id
     and l.usado_em is not null
     and l.dest_mentorado_id = novo_mentorado;

  -- o PDM vivo é documento da jornada, não da dupla morta — o dialog de
  -- remanejo já prometia "o link do PDM" como herança. pdm_itens segue
  -- pelo pdm_id; o pdm_touch só recarimba o updated_at, que é verdade.
  update public.pdm
     set dupla_id = nova
   where dupla_id = p_dupla_id;

  -- a cópia roda com os triggers de encontros desligados, então o
  -- realizado copiado não mintou o avaliacao_links da 0071 — sem a row
  -- o "copiar link" da ficha morre e a jovem sem login não avalia.
  -- Insert direto: link sem notificação (o prompt do encontro foi o da
  -- época, na dupla antiga). Só no rematch de mentor: os encontros são
  -- da jovem que fica — avaliar sessão de quem saiu não é dela.
  -- T073: a mint manual replica a régua da âncora do trigger
  -- avaliacao_ao_realizar (0226) — coberta não-âncora nunca minta link —
  -- e carrega a cobertura da sessão já com o sessao_id novo, pra
  -- avaliação da sucessora herdar os mesmos números (0228).
  if p_lado = 'mentor' then
    insert into public.avaliacao_links (
      token, encontro_id, dupla_id, expira_em, cobertura
    )
    select gen_random_uuid()::text, e.id, nova,
           now() + interval '60 days',
           case when e.sessao_id is null then '{}'::smallint[]
                else (select coalesce(array_agg(e2.numero order by e2.numero),
                                      '{}'::smallint[])
                        from public.encontros e2
                       where e2.dupla_id = nova
                         and e2.sessao_id = e.sessao_id) end
      from public.encontros e
     where e.dupla_id = nova
       and e.status = 'realizado'
       and not exists (
         select 1 from public.avaliacoes_encontro a
          where a.encontro_id = e.id
       )
       and not exists (
         select 1 from public.encontros ea
          where ea.dupla_id = nova
            and ea.sessao_id is not null
            and ea.sessao_id = e.sessao_id
            and ea.numero < e.numero
       )
    on conflict (encontro_id) do nothing;
  end if;

  -- re-emissão com o estado final e a régua certa: respondidos migrados
  -- deduplicam; pendentes re-mintam (metas entra se v_enc>=2; roda
  -- respondida + enc>=12 emite a 'formal' — nunca uma 2ª 'inicial').
  perform public.jornada_autoemit(nova);

  if p_registrar_nota and nullif(btrim(p_motivo), '') is not null then
    nota_saida := 'Saiu da dupla em ' || to_char(current_date, 'DD/MM/YYYY') ||
                  ' (remanejamento): ' || btrim(p_motivo);
    insert into public.pessoa_notas (profile_id, mentorado_id, texto, created_by)
    values (
      case when p_lado = 'mentor' then antiga.mentor_id else null end,
      case when p_lado = 'mentorado' then antiga.mentorado_id else null end,
      nota_saida,
      public.my_profile_id()
    );
  end if;

  return nova;
end;
$function$;

-- ----------------------------------------------------------------------------
-- Grants — mesma superfície das linhagens (0122, 0219, 0238, 0247, 0117).
-- Serviço interno (tick/ciclo) fica sem acesso de cliente; RPCs de ação
-- voltam só pro authenticated; anon/public nunca executam.

revoke all on function public.processar_lembretes_registro(timestamp with time zone) from public, anon, authenticated;
revoke all on function public.plano_ciclo() from public, anon, authenticated;

revoke all on function public.plano_propor(uuid, jsonb, text) from public, anon;
grant execute on function public.plano_propor(uuid, jsonb, text) to authenticated;
revoke all on function public.plano_substituir(uuid, uuid, jsonb, text, text) from public, anon;
grant execute on function public.plano_substituir(uuid, uuid, jsonb, text, text) to authenticated;
revoke all on function public.plano_aplicar_passo(uuid, integer, timestamp with time zone, text, text, text) from public, anon;
grant execute on function public.plano_aplicar_passo(uuid, integer, timestamp with time zone, text, text, text) to authenticated;
revoke all on function public.plano_aplicar_sessao(uuid, smallint[], timestamp with time zone, smallint, text, text, text) from public, anon;
grant execute on function public.plano_aplicar_sessao(uuid, smallint[], timestamp with time zone, smallint, text, text, text) to authenticated;
revoke all on function public.rematch_dupla(uuid, text, uuid, text, boolean, text) from public, anon;
grant execute on function public.rematch_dupla(uuid, text, uuid, text, boolean, text) to authenticated;

commit;

-- rollback de emergência: esta migration é idempotente por reexecução
-- (create or replace + revoke/grant); reverter = re-aplicar as definições
-- anteriores das 7 funções a partir das linhagens citadas no cabeçalho.
