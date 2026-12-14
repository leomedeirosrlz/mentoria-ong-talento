-- 0256 — o jovem troca SÓ o link da chamada, nas duas trilhas.
--
-- salvarLinkEncontro delegava o ramo mentorado pra agendar_encontro_mentorado
-- (0244), que trava trilha 'dpp' + cronograma: sessão com especialista
-- ficava sem caminho de editar o link. A RPC de agendar faz muito mais do
-- que o gesto pede (número, data, motivo, colisão de dia) — o link é um
-- campo orthogonal, então o contrato certo é uma RPC própria, pequena e
-- uniforme: mesma regra pra DPP e especialista.
--
-- Régua copiada da leitura que a action já fazia: dupla ativa do próprio
-- jovem (jovem_duplas é a view escopada por my_mentorado_id), encontro
-- agendado/remarcado no futuro, link http(s) ou remoção explícita.

begin;

create or replace function public.salvar_link_encontro_mentorado(
  p_encontro uuid, p_link text default null
) returns jsonb language plpgsql security definer set search_path = public
as $$
declare
  v_e encontros%rowtype;
  v_link text;
begin
  if my_role() <> 'mentorado' then
    return jsonb_build_object('error', 'Só o mentorado altera o link por aqui.');
  end if;

  select e.* into v_e
    from encontros e
    join duplas d on d.id = e.dupla_id
   where e.id = p_encontro
     and d.status = 'ativa'
     and d.trilha in ('dpp', 'especialista')
     and exists (select 1 from jovem_duplas jd where jd.id = d.id);
  if not found then
    return jsonb_build_object('error', 'Encontro não encontrado ou a dupla não está ativa.');
  end if;

  if v_e.status not in ('agendado', 'remarcado') then
    return jsonb_build_object('error', 'Só dá pra mexer no link de um encontro agendado.');
  end if;
  if v_e.data_hora is null or v_e.data_hora <= now() then
    return jsonb_build_object('error', 'Esse encontro já passou. Pra trocar o link, remarque a data junto.');
  end if;

  v_link := nullif(trim(p_link), '');
  if v_link is not null and v_link !~ '^https?://' then
    return jsonb_build_object('error', 'Confira o link: precisa ser um endereço completo (https://…).');
  end if;

  -- mesma trava de concorrência do ramo mentor da action: se o status
  -- mudou entre leitura e escrita, o update não pega a row e o erro é
  -- honesto em vez de sucesso mudo
  update encontros set link = v_link
   where id = p_encontro and status in ('agendado', 'remarcado');
  if not found then
    return jsonb_build_object('error', 'Esse encontro não está mais agendado.');
  end if;
  return jsonb_build_object('ok', true);
end $$;

revoke all on function public.salvar_link_encontro_mentorado(uuid, text) from public, anon;
grant execute on function public.salvar_link_encontro_mentorado(uuid, text) to authenticated;

commit;
