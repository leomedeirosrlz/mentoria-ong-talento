// 0263 — invariantes estáticos da migration do push (a prova de runtime é a
// aplicação no Supabase efêmero local; aqui ficam as regras que a revisão
// precisa ver de relance: RLS por dono, grants, gatilho central e o
// desligamento sem Vault).

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const sql = readFileSync(
  join(process.cwd(), "supabase/migrations/0263_push_subscriptions.sql"),
  "utf8"
);
// sem comentários, pra regra não passar por causa do texto explicativo
const codigo = sql.replace(/--[^\n]*/g, "");

describe("0263_push_subscriptions", () => {
  it("roda numa transação", () => {
    expect(codigo.trim().startsWith("begin;")).toBe(true);
    expect(codigo.trim().endsWith("commit;")).toBe(true);
  });

  it("liga RLS com policy única por dono via my_profile_id()", () => {
    expect(codigo).toMatch(/alter table public\.push_subscriptions enable row level security/);
    expect(codigo).toMatch(
      /for all to authenticated\s+using \(user_id = public\.my_profile_id\(\)\)\s+with check \(user_id = public\.my_profile_id\(\)\)/
    );
    expect(codigo.match(/create policy/g)).toHaveLength(1);
  });

  it("anon não tem acesso; authenticated só CRUD", () => {
    expect(codigo).toMatch(/revoke all on public\.push_subscriptions from public, anon, authenticated;/);
    expect(codigo).toMatch(
      /grant select, insert, update, delete on public\.push_subscriptions to authenticated/
    );
    expect(codigo).not.toMatch(/grant [^;]* to anon/);
  });

  it("endpoint único e só https", () => {
    expect(codigo).toMatch(/endpoint text not null unique/);
    expect(codigo).toMatch(/endpoint like 'https:\/\/%'/);
  });

  it("gatilho central por statement em todo INSERT de notificacoes", () => {
    expect(codigo).toMatch(
      /create trigger notificacoes_push_disparo\s+after insert on public\.notificacoes\s+referencing new table as novas\s+for each statement/
    );
  });

  it("função do gatilho é definer com search_path vazio e sem EXECUTE pela API", () => {
    expect(codigo).toMatch(/security definer\s+set search_path = ''/);
    expect(codigo).toMatch(
      /revoke all on function public\.push_disparar_notificacoes\(\) from public, anon, authenticated/
    );
  });

  it("sem segredos no Vault o gatilho não faz nada; erro nunca derruba o insert", () => {
    expect(codigo).toMatch(/vault\.decrypted_secrets/);
    expect(codigo).toMatch(
      /if coalesce\(v_url, ''\) = '' or coalesce\(v_segredo, ''\) = '' then\s+return null;/
    );
    expect(codigo).toMatch(/exception when others then\s+raise warning/);
  });

  it("não traz segredo nem URL fixos no arquivo", () => {
    expect(codigo).not.toMatch(/https:\/\/[a-z0-9.-]+\.(vc|app|com)/i);
    expect(codigo).not.toMatch(/Bearer [A-Za-z0-9]/);
  });
});
