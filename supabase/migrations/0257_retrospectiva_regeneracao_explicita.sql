-- 0257 — Regenerar explícito (tecla G da fila) força versão nova na RPC.
--
-- A 0255 revogou todo privilégio da tabela base retrospectiva_geracoes de
-- service_role (leitura só via views/RPCs security definer). O batch não
-- pode consultar motivo_rejeicao via SELECT direto: a regra mora aqui,
-- dentro do próprio registrar. Mesma assinatura e grants (CREATE OR REPLACE
-- preserva executor e privilégios já concedidos na 0255).
--
-- A rejeição manual continua vencendo o lote (no-op de mesma fontes_hash).
-- Só quando a última versão está 'rejeitada' pelo motivo padronizado de
-- "Regeneração solicitada na revisão — a próxima montagem refaz esta
-- edição." é que o no-op abre exceção e nasce a versão n+1, mesmo com
-- p_forcar false. A RPC continua aceitando p_forcar=true como antes.

begin;

create or replace function public.retrospectiva_geracao_registrar(
  p_leitor uuid,
  p_papel text,
  p_edicao_key text,
  p_versao integer,
  p_fontes_hash text,
  p_fatos jsonb,
  p_montagem jsonb,
  p_gerado_em timestamptz,
  p_forcar boolean default false
) returns uuid
language plpgsql security definer set search_path = '' as $body$
declare
  v_recente record;
  v_id uuid;
  v_canal text;
begin
  if p_papel not in ('jovem', 'mentor') then
    raise exception 'Papel de leitura inválido.';
  end if;
  if p_leitor is null then
    raise exception 'Leitor inválido.';
  end if;
  -- batch roda como service_role; coordenação pode montar manualmente.
  v_canal := case when public.my_profile_id() is not null then 'authenticated' else 'service_role' end;
  if v_canal = 'authenticated' and public.my_role() <> 'coordenacao' then
    raise exception 'Somente a coordenação pode registrar edições manualmente.';
  end if;

  select id, versao, fontes_hash, estado, motivo_rejeicao into v_recente
    from public.retrospectiva_geracoes
   where leitor_profile_id = p_leitor
     and papel_leitura = p_papel
     and edicao_key = p_edicao_key
   order by versao desc
   limit 1;

  -- no-op exato: mesma hash na versão mais recente e sem força — a edição
  -- não mudou, não há o que revisar de novo. 'rejeitada' entra na lista
  -- porque a engine é determinística: rejeitar um rascunho e deixar a
  -- mesma hash regenerar faria o batch recriar uma versão bit-idêntica a
  -- cada rodada — a rejeição precisa vencer até os fatos mudarem de verdade.
  -- Exceção única: "Regenerar" explícito da fila grava o motivo padronizado
  -- e aqui abre passagem para a versão n+1 (sem tocar em p_forcar nem na
  -- rejeição manual, que segue no-op).
  if not p_forcar and v_recente.id is not null
     and v_recente.fontes_hash = p_fontes_hash
     and v_recente.estado in ('rascunho', 'revisada', 'publicada', 'rejeitada')
     and not (
       v_recente.estado = 'rejeitada'
       and v_recente.motivo_rejeicao = 'Regeneração solicitada na revisão — a próxima montagem refaz esta edição.'
     ) then
    return null;
  end if;

  insert into public.retrospectiva_geracoes (
    leitor_profile_id, papel_leitura, edicao_key, versao, fontes_hash,
    fatos_snapshot, montagem_cenas, gerado_em, versao_anterior_id
  ) values (
    p_leitor, p_papel, p_edicao_key,
    coalesce(v_recente.versao, 0) + 1, p_fontes_hash,
    p_fatos, p_montagem, p_gerado_em,
    v_recente.id
  ) returning id into v_id;

  perform public.retrospectiva_geracao_evento(v_id, 'criacao', null, jsonb_build_object(
    'fontes_hash', p_fontes_hash, 'versao', coalesce(v_recente.versao, 0) + 1));
  return v_id;
end;
$body$;

commit;
