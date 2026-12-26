import { entrarNaDemo, expect, test } from "../helpers";

// O dia tocado mostra só o que é daquele dia: o resto está na grade, e o
// próximo encontro fica a um toque. O Ricardo da demo tem duas duplas.

test("demo — dia sem encontro diz o próximo e leva até ele", async ({ page }) => {
  await entrarNaDemo(page, "mentor_dpp");
  // quarta da semana corrente: nenhuma das duas duplas marca nesse dia
  const hoje = new Date();
  const qua = new Date(
    hoje.getFullYear(),
    hoje.getMonth(),
    hoje.getDate() - ((hoje.getDay() + 6) % 7) + 2
  );
  const p = (n: number) => String(n).padStart(2, "0");
  await page.goto(
    `/agenda?aba=calendario&dia=${qua.getFullYear()}-${p(qua.getMonth() + 1)}-${p(qua.getDate())}`
  );

  const painel = page.locator('section[aria-label="Detalhe do dia selecionado"]');
  await expect(painel.getByRole("heading", { name: /^Quarta, / })).toBeVisible({
    timeout: 15_000,
  });
  await expect(painel.getByRole("listitem").filter({ hasText: "Agendado" })).toHaveCount(0);
  await painel.getByRole("button", { name: /^Próximo: / }).click();
  await expect(painel.getByRole("listitem").filter({ hasText: "Agendado" }).first()).toBeVisible();
});
