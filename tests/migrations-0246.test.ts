import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const sql = readFileSync(
  "supabase/migrations/0246_plano_recesso_janela.sql",
  "utf8"
);

describe("migration 0246 — recorte da janela e aceite transacional", () => {
  it("canonicaliza decisoes.recessos no escopo gravado pelo plano_propor", () => {
    expect(sql).toContain(
      "jsonb_set(p_escopo, '{decisoes,recessos}', v_recessos_canon, true)"
    );
    expect(sql).toContain("ev.data <= v_fim");
    expect(sql).toContain("coalesce(ev.data_fim, ev.data) >= v_ini");
    expect(sql).toContain("'origem', 'proposta'");
  });

  it("prova o lado mentorado por my_role() + my_mentorado_id() nas duas RPCs", () => {
    expect(sql.match(/public\.my_role\(\)\s*=\s*'mentorado'/g)).toHaveLength(2);
  });

  it("tranca a dupla no aceite e revalida prazo/data antes de gravar", () => {
    expect(sql).toContain("pg_advisory_xact_lock(hashtext('dupla_recessos')");
    expect(sql).toContain("v_p.expira_em <= now()");
    expect(sql).toContain(
      "o plano tem data no passado. Conteste e proponha a versão recalculada"
    );
  });

  it("resolve pendência explícita da janela e atualiza decisão já declarada", () => {
    expect(sql).toContain(
      "resposta explícita pra pendência da janela que não estava no"
    );
    expect(sql).toContain("update public.dupla_recessos r");
    expect(sql).toContain("declarado_por = public.my_profile_id()");
    expect(sql).toContain("declarado_em = now()");
    expect(sql).toContain(
      "essa decisão muda as datas do plano. Conteste e proponha a versão recalculada"
    );
  });

  it("usa copy de plano e aceite direto nas notificações", () => {
    expect(sql).toContain(
      "quando uma pessoa da dupla aceitar, o plano entra em vigor"
    );
    expect(sql).toContain("veja as datas do plano");
    expect(sql).not.toContain("coloca o combinado em vigor");
  });

  it("não reemite jovem_plano — a 0246 é só das RPCs da revisão", () => {
    expect(sql).not.toMatch(/create\s+or\s+replace\s+function\s+public\.jovem_plano/i);
  });
});
