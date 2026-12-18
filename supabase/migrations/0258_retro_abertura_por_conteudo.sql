-- 0258 — A retrospectiva da jovem abre por conteúdo, não pelo 16º encontro.
--
-- A 0254 (corpo da 0190) destravava retrospectiva.desbloqueada só com o
-- encontro 16 realizado ou dupla fechada. Regra nova: qualquer jornada com
-- ao menos um encontro realizado está disponível para leitura/geração; 0
-- realizados continua fora (não há conteúdo). A fase "completa" segue sendo
-- rótulo separado (16º/fechada/3 meses da especialista), decidida na engine.
--
-- CREATE OR REPLACE mantém assinatura, security definer e grants já
-- concedidos na 0190; o restante do corpo (inicio_turma, instrumentos,
-- avaliação 360 e a linha do tempo) é o da 0254 sem mudança.

begin;

create or replace function public.jovem_jornada()
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_ment uuid;
  v_dupla record;
  v_desbloqueada boolean;
begin
  v_ment := public.my_mentorado_id();
  if (public.my_role() = 'mentorado' and v_ment is not null) is not true then
    raise exception 'sem permissão';
  end if;

  select d.id, d.mentor_id, d.mentorado_id, d.cronograma_id, d.status
    into v_dupla
    from duplas d
   where d.mentorado_id = v_ment
     and d.trilha is distinct from 'especialista'
   order by (d.status in ('ativa','pausada')) desc,
            d.iniciada_em desc nulls last,
            d.created_at desc
   limit 1;
  if not found then
    return null;
  end if;

  perform public.jornada_autoemit(v_dupla.id);

  -- 0258: a retro acompanha o conteúdo — qualquer encontro realizado abre
  -- a leitura/geração (sem exigir 16º nem dupla fechada). A fase "completa"
  -- segue marcada só no 16º/fechamento/prazo especialista, na engine.
  select exists (
           select 1 from encontros e
            where e.dupla_id = v_dupla.id
              and e.status = 'realizado'
         )
    into v_desbloqueada;

  return jsonb_build_object(
    'dupla_id', v_dupla.id,
    'cronograma', coalesce((
      select jsonb_agg(jsonb_build_object(
               'numero', e.numero,
               'data', e.data,
               'tipo', e.tipo,
               'fase', e.fase,
               'instrumentos', e.instrumentos
             ) order by e.data)
        from ciclo_eventos e
       where e.cronograma_id = v_dupla.cronograma_id
    ), '[]'::jsonb),
    -- a árvore da ficha MENOS o checklist do mentor: a autoavaliação dele
    -- é recorte de staff — a jovem não vê link, token nem resposta (a
    -- regra 0096 dentro da RPC já zera token/respostas de entregas
    -- endereçadas a outra pessoa; aqui o item inteiro sai do payload)
    'instrumentos', coalesce((
      select jsonb_agg(i)
        from jsonb_array_elements(public.instrumentos_da_dupla(v_dupla.id)) i
       where i ->> 'sistema' <> 'competencias_mentor'
    ), '[]'::jsonb),
    'avaliacao_360', coalesce((
      select jsonb_agg(jsonb_build_object(
               'link_id', l.id,
               'token', l.token,
               'status', case
                 when l.usado_em is not null then 'respondido'
                 when l.expira_em is not null and l.expira_em < now()
                   then 'expirado'
                 else 'pendente' end,
               'respondido_em', r.respondido_em,
               'respostas', r.respostas,
               'contexto', coalesce((
                 select jsonb_object_agg(cx.key, cx.value)
                   from jsonb_each(l.contexto) as cx(key, value)
                  where cx.key in ('origem','momento','encontro','dupla_id')
               ), '{}'::jsonb),
               'created_at', l.created_at,
               'expira_em', l.expira_em
             ) order by l.created_at)
        from formulario_links l
        join formularios f on f.id = l.formulario_id
        left join formulario_respostas r on r.link_id = l.id
       -- 0130: a CHAVE segue 'avaliacao_360' mas lê o instrumento novo do
       -- mentorado — o 360 antigo está arquivado (ativo=false)
       where f.sistema = 'avaliacao_final_mentorado'
         and l.dest_mentorado_id = v_ment
         and (l.dupla_id = v_dupla.id or l.dupla_id is null)
    ), '[]'::jsonb),
    -- retrospectiva da jovem (0190): a linha do tempo que ela pode ver —
    -- encontros realizados com tema do registro. Nada de observações,
    -- pedido de apoio ou avaliação interna do mentor (recorte de staff).
    'retrospectiva', jsonb_build_object(
      'desbloqueada', v_desbloqueada,
      'inicio_turma', case when v_desbloqueada then (
        select e.data
          from ciclo_eventos e
         where e.cronograma_id = v_dupla.cronograma_id
           and e.tipo = 'etapa_preparacao' and e.data is not null
           and lower(btrim(e.titulo)) in ('início', 'inicio')
         order by e.ordem, e.id
         limit 1
      ) end,
      'encontros', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'numero', e.numero,
                 'data', coalesce(e.realizado_em, e.data_hora),
                 'tema', r.tema
               ) order by e.numero)
          from encontros e
          left join registros r on r.encontro_id = e.id
         where e.dupla_id = v_dupla.id
           and e.status = 'realizado'
      ), '[]'::jsonb)
    )
  );
end $$;

commit;
