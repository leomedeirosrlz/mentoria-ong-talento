-- ============================================================================
-- 0252 — LEITURA OPERACIONAL DAS COBERTURAS DE REMATCH
-- ============================================================================
-- Recorte de coordenação para a campanha 031. A tabela-base continua sem
-- leitura autenticada: a revogação operacional precisa enxergar os ids já
-- aprovados sem digitação manual de UUID, então esta view expõe somente o
-- contrato necessário do lote, derivando campanha e dupla de origem da
-- regularização referenciada. O filtro de papel fica no corpo da view,
-- seguindo as demais views security_barrier da 0250.

begin;

create or replace view public.campanha_rematch_coberturas_coordenacao
  with (security_barrier=true) as
select c.id,
       a.campanha_id,
       c.origem_anistia_id,
       a.dupla_id as dupla_origem_id,
       c.dupla_id,
       c.numero,
       c.motivo,
       c.aprovado_por,
       c.aprovado_em,
       c.revogado_em,
       c.revogado_por,
       c.revogado_motivo
  from public.campanha_rematch_coberturas c
  join public.campanha_anistias a
    on a.id = c.origem_anistia_id
 where public.my_role() = 'coordenacao';

revoke all on public.campanha_rematch_coberturas_coordenacao
  from public, anon, authenticated;
grant select on public.campanha_rematch_coberturas_coordenacao
  to authenticated;

commit;

-- rollback de emergência: drop view public.campanha_rematch_coberturas_coordenacao;
