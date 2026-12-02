import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Contrato estático da migration 0262 enquanto o banco local não está
// disponível neste worktree: as invariantes de segurança ficam presas no
// texto verbatim que o lead vai revisar/aplicar.
const sql = readFileSync(
  "supabase/migrations/0262_notificacao_painel_estado.sql",
  "utf8"
);

describe("0262_notificacao_painel_estado", () => {
  it("cria estado por conta com leitura self-only e sem escrita direta", () => {
    expect(sql).toContain("create table if not exists public.notificacao_painel_estado");
    expect(sql).toContain("enable row level security");
    expect(sql).toContain("grant select on public.notificacao_painel_estado to authenticated");
    expect(sql).toContain("using (profile_id = public.my_profile_id())");
    expect(sql).not.toMatch(/create policy\s+\w*insert\w*\s+on public\.notificacao_painel_estado/i);
    expect(sql).not.toMatch(/grant (insert|update|delete) on public\.notificacao_painel_estado/i);
  });

  it("registrar abertura é self-scoped, monotônico e clampado em now", () => {
    expect(sql).toContain("public.registrar_abertura_notificacoes");
    expect(sql).toContain("set search_path = ''");
    expect(sql).toContain("v_eu uuid := public.my_profile_id()");
    expect(sql).toContain("least(p_visto_ate_em, now())");
    expect(sql).toContain("greatest(");
    expect(sql).toContain("grant execute on function public.registrar_abertura_notificacoes(timestamptz)");
  });

  it("marcar todas e baseline acontecem na mesma função transacional", () => {
    const inicio = sql.indexOf("create or replace function public.marcar_todas_notificacoes_lidas");
    const fim = sql.indexOf("end $$;", inicio);
    const corpo = sql.slice(inicio, fim);
    expect(corpo).toContain("update public.notificacoes");
    expect(corpo).toContain("set lida_em = now()");
    expect(corpo).toContain("public.registrar_abertura_notificacoes(p_visto_ate_em)");
  });
});
