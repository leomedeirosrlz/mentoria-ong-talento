import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const RAIZ = process.cwd();
const sql = readFileSync(
  join(RAIZ, "supabase/migrations/0253_duracao_encontros_longas.sql"),
  "utf8"
);
const actions = readFileSync(join(RAIZ, "src/lib/actions.ts"), "utf8");
const form = readFileSync(join(RAIZ, "src/components/registro-form.tsx"), "utf8");
const importador = readFileSync(join(RAIZ, "src/lib/importar-registros.ts"), "utf8");

const CATALOGO = [30, 45, 60, 90, 120, 150, 180, 240];
const CATALOGO_SQL = CATALOGO.join(",");

function trecho(fonte: string, re: RegExp, nome: string): string {
  const m = re.exec(fonte);
  expect(m, `trecho não encontrado: ${nome}`).toBeTruthy();
  return m?.[1]?.replace(/\s+/g, "") ?? "";
}

describe("0253 — catálogo de durações longas alinhado", () => {
  it("CHECK e RPCs da migration aceitam exatamente o catálogo da app", () => {
    expect(
      trecho(
        sql,
        /encontros_duracao_faixa check \(\s*duracao_min is null or duracao_min in \(([^)]+)\)/i,
        "CHECK encontros_duracao_faixa"
      )
    ).toBe(CATALOGO_SQL);
    expect(
      trecho(
        sql,
        /v_duracao is not null and v_duracao not in \(([^)]+)\)/i,
        "validação de importar_registros"
      )
    ).toBe(CATALOGO_SQL);
    expect(
      trecho(
        sql,
        /p_duracao_min not in \(([^)]+)\)/i,
        "validação de plano_aplicar_sessao"
      )
    ).toBe(CATALOGO_SQL);
  });

  it("action, form e importador TS usam o mesmo catálogo", () => {
    expect(
      trecho(actions, /const DURACOES_MIN = \[([^\]]+)\]/, "DURACOES_MIN")
    ).toBe(CATALOGO_SQL);

    const blocoForm = trecho(
      form,
      /REGISTRO_DURACAO_OPCOES: Record<string, string> = \{([\s\S]*?)\};/,
      "REGISTRO_DURACAO_OPCOES"
    );
    const minutosForm = [...blocoForm.matchAll(/(\d+)(?="?\s*:)/g)]
      .map((m) => Number(m[1]))
      .filter((n) => CATALOGO.includes(n) || n < 300);
    expect(minutosForm).toEqual(CATALOGO);

    expect(
      trecho(
        importador,
        /return min != null && \[([^\]]+)\]\.includes\(min\)/,
        "whitelist do importador"
      )
    ).toBe(CATALOGO_SQL);
  });
});
