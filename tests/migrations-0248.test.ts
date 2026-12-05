import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const sql = readFileSync(
  join(process.cwd(), "supabase/migrations/0248_retroativo_sem_motivo.sql"),
  "utf8"
);

describe("0248 — retroativo atrasado sem motivo", () => {
  it("reemite a RPC sem o gate de motivo e preserva o flag/assinatura", () => {
    expect(sql).toContain(
      "create or replace function public.registrar_retroativo_mentorado("
    );
    expect(sql).toContain("p_motivo_tardio text default null");
    expect(sql).not.toContain("Já passaram mais de 7 dias");
    expect(sql).toContain("retroativo_tardio = v_tardio");
    expect(sql).toContain("grant execute on function public.registrar_retroativo_mentorado");
  });
});
