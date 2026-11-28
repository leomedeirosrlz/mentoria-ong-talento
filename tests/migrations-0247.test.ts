import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const sql = readFileSync(
  "supabase/migrations/0247_recesso_lock_autoria.sql",
  "utf8"
);

function blocoFuncao(nome: string): string {
  const inicio = sql.search(
    new RegExp(`create\\s+or\\s+replace\\s+function\\s+public\\.${nome}\\s*\\(`, "i")
  );
  if (inicio < 0) throw new Error(`função ${nome} não encontrada`);
  const fim = sql.indexOf(`revoke all on function public.${nome}`, inicio);
  if (fim < 0) throw new Error(`revoke da função ${nome} não encontrado`);
  return sql.slice(inicio, fim);
}

const declarar = blocoFuncao("declarar_recesso");
const propor = blocoFuncao("plano_propor");
const responder = blocoFuncao("plano_responder");
const substituir = blocoFuncao("plano_substituir");

describe("migration 0247 — lock compartilhado das decisões de recesso", () => {
  it("adquire a mesma chave advisory antes de ler/gravar dupla_recessos nas três RPCs", () => {
    const blocos = [declarar, propor, responder];
    for (const bloco of blocos) {
      const lock = bloco.indexOf("pg_advisory_xact_lock(hashtext('dupla_recessos')");
      const primeiroRecesso = bloco.indexOf("public.dupla_recessos");
      expect(lock).toBeGreaterThanOrEqual(0);
      expect(primeiroRecesso).toBeGreaterThan(lock);
    }
    expect(declarar).toContain(
      "pg_advisory_xact_lock(hashtext('dupla_recessos'), hashtext(p_dupla::text))"
    );
    expect(propor).toContain(
      "pg_advisory_xact_lock(hashtext('dupla_recessos'), hashtext(p_dupla::text))"
    );
    expect(responder).toContain(
      "pg_advisory_xact_lock(hashtext('dupla_recessos'), hashtext(v_p.dupla_id::text))"
    );
  });

  it("coloca o lock do plano_propor antes da canonicalização e mantém o auto-aceite sob ele", () => {
    const lock = propor.indexOf("pg_advisory_xact_lock");
    const canon = propor.indexOf("jsonb_set(p_escopo, '{decisoes,recessos}', v_recessos_canon, true)");
    const insertPlano = propor.indexOf("insert into public.dupla_planos");
    expect(lock).toBeGreaterThanOrEqual(0);
    expect(canon).toBeGreaterThan(lock);
    expect(insertPlano).toBeGreaterThan(lock);
    expect(propor).toContain("auto-aceito");
  });

  it("preserva assinaturas, security definer, search_path e grants", () => {
    expect(sql).toContain(
      "create or replace function public.declarar_recesso(\n  p_dupla uuid,\n  p_evento uuid,\n  p_usa boolean\n) returns jsonb"
    );
    expect(sql).toContain(
      "CREATE OR REPLACE FUNCTION public.plano_propor(p_dupla uuid, p_escopo jsonb, p_via text DEFAULT 'app'::text)"
    );
    expect(sql).toContain(
      "create or replace function public.plano_responder(\n  p_plano uuid,\n  p_acao text,\n  p_motivo text default null,\n  p_decisoes jsonb default null\n) returns jsonb"
    );
    expect(sql).toContain(
      "create or replace function public.plano_substituir(\n  p_plano uuid,\n  p_dupla uuid,\n  p_escopo jsonb,\n  p_motivo text default null,\n  p_via text default 'app'\n) returns jsonb"
    );
    for (const bloco of [declarar, propor, responder, substituir]) {
      expect(bloco).toMatch(/security\s+definer/i);
      expect(bloco).toMatch(/search_path/i);
    }
    expect(sql).toContain(
      "grant execute on function public.declarar_recesso(uuid, uuid, boolean) to authenticated;"
    );
    expect(sql).toContain(
      "grant execute on function public.plano_propor(uuid, jsonb, text) to authenticated;"
    );
    expect(sql).toContain(
      "grant execute on function public.plano_responder(uuid, text, text, jsonb) to authenticated;"
    );
    expect(sql).toContain(
      "grant execute on function public.plano_substituir(uuid, uuid, jsonb, text, text)\n  to authenticated;"
    );
  });
});

describe("migration 0247 — autoria e decisão sem perda silenciosa", () => {
  it("exige papel mentorado além do vínculo em declarar_recesso e plano_substituir", () => {
    for (const bloco of [declarar, substituir]) {
      expect(bloco).toContain("(public.my_role() = 'mentorado') is true");
      expect(bloco).toContain("public.my_mentorado_id() is not null");
    }
  });

  it("troca ON CONFLICT DO NOTHING por update autoral da decisão explícita", () => {
    expect(responder).not.toContain(
      "on conflict (dupla_id, ciclo_evento_id) do nothing"
    );
    expect(responder).toContain(
      "on conflict (dupla_id, ciclo_evento_id)\n        do update set usa = excluded.usa"
    );
    expect(responder).toContain("declarado_por = excluded.declarado_por");
    expect(responder).toContain("declarado_em = excluded.declarado_em");
  });

  it("isola writes e revalidação pós-write numa subtransação que devolve erro", () => {
    const inicio = responder.indexOf("validação completa: grava as trocas");
    const fim = responder.indexOf("v_mentor_em :=", inicio);
    const trecho = responder.slice(inicio, fim);
    const begin = trecho.indexOf("\n    begin\n");
    const write = trecho.indexOf("insert into public.dupla_recessos");
    const raise = trecho.indexOf("raise exception using errcode = 'P0001'");
    const exception = trecho.indexOf("\n    exception\n");
    const others = trecho.indexOf("when others");

    expect(begin).toBeGreaterThanOrEqual(0);
    expect(write).toBeGreaterThan(begin);
    expect(raise).toBeGreaterThan(write);
    expect(exception).toBeGreaterThan(raise);
    expect(others).toBeGreaterThan(exception);
    expect(trecho).toContain("return jsonb_build_object('error', SQLERRM)");
    expect(trecho).toContain("não consegui registrar a decisão do recesso agora");
  });

  it("distingue suposições mistas com bool_or(usa) e bool_or(not usa) na copy", () => {
    expect(propor).toContain("bool_or((v_sup->>ev.id::text)::boolean)");
    expect(propor).toContain("bool_or(not (v_sup->>ev.id::text)::boolean)");
    expect(propor).toContain("when v_sup_mista");
    expect(propor).toContain("uma escolha para cada recesso");
  });
});
