import { randomUUID } from "node:crypto";
import type { Locator } from "@playwright/test";
import {
  appEnvOk,
  atualizarViaServiceRole,
  buscarViaServiceRole,
  expect,
  inserirViaServiceRole,
  limparViaServiceRole,
  loginComSenha,
  test,
} from "../helpers";

// Spec 035 contra backend real descartável. O padrão é convergir a fixture
// no beforeEach (nunca PATCH-only de estado que outro spec pode ter apagado)
// e provar no banco o que a UI acabou de escrever. Timeout de 15s nos asserts
// pós-write cobre action + router.refresh em preview frio.
const MENTOR_EMAIL = process.env.E2E_MENTOR_EMAIL ?? "e2e-mentor@realiza.test";
const JOVEM_EMAIL = process.env.E2E_JOVEM_EMAIL ?? "jovem-e2e@realiza.test";
const SENHA = process.env.E2E_MENTOR_PASSWORD ?? "";

const IDS = {
  mentorProfile: "e2e00000-0000-4000-8000-000000000010",
  mentorado: "e2e00000-0000-4000-8000-000000000020",
  jovemProfile: "e2e00000-0000-4000-8000-0000000000b0",
  mentoradoLivre: "e2e00000-0000-4000-8000-000000000080",
  coordProfile: "e2e00000-0000-4000-8000-000000000040",
} as const;

const GRADE = { dias: ["ter", "qui", "sab"], periodos: ["noite"] };
const CIVIS_BASE = {
  nome_civil: "Mentor E2E Civil",
  rg: "12.345.678-9",
  cpf: "52998224725",
  data_nascimento: "1990-01-01",
};
const END_BR = {
  logradouro: "Praça da Sé",
  numero: "100",
  complemento: null,
  bairro: "Sé",
  cidade: "São Paulo",
  uf: "SP",
  cep: "01001000",
};
const END_EXTERIOR = {
  logradouro: "250 Bloor St W",
  numero: null,
  complemento: "Apt 402, M8X 0B2",
  bairro: null,
  cidade: "Toronto, Canadá",
  uf: null,
  cep: null,
  sem_cep_br: true,
};
const END_JOVEM = {
  logradouro: "Rua do Jovem Teste",
  numero: "77",
  complemento: null,
  bairro: "Vila Teste",
  cidade: "São Paulo",
  uf: "SP",
  cep: "08410250",
};
const RESPONSAVEL_SENTINELA = {
  nome_civil: "Responsável Sentinela E2E",
  rg: "22.334.556-7",
  cpf: "32165498791",
  data_nascimento: "1979-06-30",
  parentesco: "Mãe",
  endereco: END_JOVEM,
};

function civisAdulto(endereco: Record<string, unknown> | null) {
  return { ...CIVIS_BASE, endereco };
}

async function convergirAdulto(endereco: Record<string, unknown> | null, confirmado = false) {
  await atualizarViaServiceRole("profiles", `id=eq.${IDS.mentorProfile}`, {
    dados_civis: civisAdulto(endereco),
    cadastro_confirmado_em: confirmado ? new Date().toISOString() : null,
    whatsapp: "5511999000010",
    bio: "Mentor E2E com cadastro estável.",
    data_nascimento: "1990-01-01",
    genero: "masculino",
    origem: "Fixture E2E",
    motivacao: "Cobrir cadastro dinâmico.",
    pref_genero_par: "indiferente",
    consent_lgpd_em: new Date().toISOString(),
    cidade: "São Paulo",
    uf: "SP",
    avatar_path: "e2e/avatar-mentor.png",
  });
  await atualizarViaServiceRole("mentor_profiles", `profile_id=eq.${IDS.mentorProfile}`, {
    disponibilidade: GRADE,
  });
}

async function convergirJovem(endereco: Record<string, unknown> | null, confirmado = false) {
  await atualizarViaServiceRole("profiles", `id=eq.${IDS.jovemProfile}`, {
    cadastro_confirmado_em: confirmado ? new Date().toISOString() : null,
    whatsapp: "5511999000020",
    bio: "Jovem E2E com cadastro estável.",
  });
  await atualizarViaServiceRole("mentorados", `id=eq.${IDS.mentorado}`, {
    dados_civis: {
      nome_civil: "Mentorada E2E Civil",
      rg: "34.567.890-1",
      cpf: null,
      data_nascimento: "2008-05-10",
      endereco,
    },
    responsavel: RESPONSAVEL_SENTINELA,
    cidade: "São Paulo",
    uf: "SP",
    whatsapp: "5511999000020",
    avatar_path: "e2e/avatar-jovem.png",
    disponibilidade: { dias: ["ter", "qui"], periodos: ["noite"] },
    objetivos: "Passar no ENEM.",
    motivacao: "Quero ser a primeira da família na faculdade.",
    escolaridade: "medio",
  });
}

async function adultoRow() {
  const [row] = await buscarViaServiceRole<Record<string, unknown>[]>(
    "profiles",
    `select=id,dados_civis,cidade,uf,cadastro_confirmado_em&id=eq.${IDS.mentorProfile}&limit=1`
  );
  return row;
}

async function jovemRow() {
  const [row] = await buscarViaServiceRole<Record<string, unknown>[]>(
    "mentorados",
    `select=id,dados_civis,responsavel,cidade,uf&id=eq.${IDS.mentorado}&limit=1`
  );
  return row;
}

async function preencherEnderecoBr(dialog: Locator) {
  await dialog.locator("#cep").fill("01001-000");
  await dialog.locator("#logradouro").fill("Praça da Sé");
  await dialog.locator("#numero").fill("100");
  await dialog.locator("#bairro").fill("Sé");
  await dialog.locator("#cidade").fill("São Paulo");
  await dialog.locator("#uf").fill("SP");
}

test.skip(!appEnvOk(), "sem credenciais de teste (E2E_*) — pula specs de app");
test.describe.configure({ mode: "serial" });

test.describe("cadastro dinâmico — app real (Spec 035)", () => {
  type LinhaFixture = Record<string, unknown>;
  let snapshot: {
    mentorProfile: LinhaFixture;
    mentorMentorProfile: LinhaFixture;
    jovemProfile: LinhaFixture;
    mentorado: LinhaFixture;
  } | null = null;

  test.beforeAll(async () => {
    const [mentorProfile] = await buscarViaServiceRole<LinhaFixture[]>(
      "profiles",
      `select=dados_civis,cadastro_confirmado_em,whatsapp,bio,data_nascimento,genero,origem,motivacao,pref_genero_par,consent_lgpd_em,cidade,uf,avatar_path&id=eq.${IDS.mentorProfile}&limit=1`
    );
    const [mentorMentorProfile] = await buscarViaServiceRole<LinhaFixture[]>(
      "mentor_profiles",
      `select=disponibilidade&profile_id=eq.${IDS.mentorProfile}&limit=1`
    );
    const [jovemProfile] = await buscarViaServiceRole<LinhaFixture[]>(
      "profiles",
      `select=cadastro_confirmado_em,whatsapp,bio&id=eq.${IDS.jovemProfile}&limit=1`
    );
    const [mentorado] = await buscarViaServiceRole<LinhaFixture[]>(
      "mentorados",
      `select=dados_civis,responsavel,cidade,uf,whatsapp,avatar_path,disponibilidade,objetivos,motivacao,escolaridade&id=eq.${IDS.mentorado}&limit=1`
    );
    if (!mentorProfile || !mentorMentorProfile || !jovemProfile || !mentorado) {
      throw new Error("fixture compartilhada de cadastro-dinamico ausente no backend de teste");
    }
    snapshot = { mentorProfile, mentorMentorProfile, jovemProfile, mentorado };
  });

  test.afterAll(async () => {
    const snap = snapshot;
    if (!snap) return;
    // O snapshot preserva o restante da fixture, mas whatsapp é sempre
    // limpo: outros specs usam essas mesmas linhas para provar estados sem
    // contato e um abort anterior não pode vazar o telefone para o snapshot.
    await atualizarViaServiceRole("profiles", `id=eq.${IDS.mentorProfile}`, {
      ...snap.mentorProfile,
      whatsapp: null,
    });
    await atualizarViaServiceRole("mentor_profiles", `profile_id=eq.${IDS.mentorProfile}`, snap.mentorMentorProfile);
    await atualizarViaServiceRole("profiles", `id=eq.${IDS.jovemProfile}`, {
      ...snap.jovemProfile,
      whatsapp: null,
    });
    await atualizarViaServiceRole("mentorados", `id=eq.${IDS.mentorado}`, {
      ...snap.mentorado,
      whatsapp: null,
    });
  });

  test("adulto edita endereço BR em /perfil preservando civis e cidade/UF planas", async ({
    page,
  }) => {
    await convergirAdulto(null, true);
    await loginComSenha(page, MENTOR_EMAIL, SENHA);
    await page.goto("/perfil#endereco");

    await page.getByRole("button", { name: "Editar endereço" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    // ViaCEP é server-side e depende de rede externa: o teste usa um CEP
    // realmente existente e, em seguida, sobrescreve manualmente todos os
    // campos — vale tanto para autofill quanto para falha/fallback manual.
    await preencherEnderecoBr(dialog);
    await dialog.getByRole("button", { name: "Salvar endereço" }).click();
    await expect(dialog).toBeHidden({ timeout: 15_000 });
    await expect(page.locator("#endereco")).toContainText("Praça da Sé 100", { timeout: 15_000 });

    const row = await adultoRow();
    const civis = row.dados_civis as Record<string, unknown>;
    expect(civis).toMatchObject(CIVIS_BASE);
    expect(civis.endereco).toMatchObject(END_BR);
    expect(row.cidade).toBe("São Paulo");
    expect(row.uf).toBe("SP");
  });

  test("adulto salva endereço exterior sem CEP/UF e sem apagar civis", async ({
    page,
  }) => {
    await convergirAdulto(END_BR, true);
    await loginComSenha(page, MENTOR_EMAIL, SENHA);
    await page.goto("/perfil#endereco");

    await page.getByRole("button", { name: "Editar endereço" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByText("Moro fora do Brasil (sem CEP brasileiro)").click();
    await expect(dialog.locator("#cep")).toHaveCount(0);
    await expect(dialog.locator("#uf")).toHaveCount(0);
    await dialog.locator("#logradouro").fill(END_EXTERIOR.logradouro);
    await dialog.locator("#complemento").fill(String(END_EXTERIOR.complemento));
    await dialog.locator("#cidade").fill(END_EXTERIOR.cidade);
    await dialog.getByRole("button", { name: "Salvar endereço" }).click();
    await expect(dialog).toBeHidden({ timeout: 15_000 });
    await expect(page.locator("#endereco")).toContainText("Exterior (sem CEP BR)", { timeout: 15_000 });

    const row = await adultoRow();
    const civis = row.dados_civis as Record<string, unknown>;
    expect(civis).toMatchObject(CIVIS_BASE);
    expect(civis.endereco).toMatchObject(END_EXTERIOR);
    expect(row.cidade).toBe("São Paulo");
    expect(row.uf).toBe("SP");
  });

  test("jovem edita endereço sem alterar responsável nem cidade/UF planas", async ({
    page,
  }) => {
    await convergirJovem(null, true);
    await loginComSenha(page, JOVEM_EMAIL, SENHA);
    await page.goto("/jovem/perfil#endereco");

    await page.getByRole("button", { name: "Editar seu endereço" }).click();
    const dialog = page.getByRole("dialog");
    await preencherEnderecoBr(dialog);
    await dialog.locator("#logradouro").fill(END_JOVEM.logradouro);
    await dialog.locator("#numero").fill(String(END_JOVEM.numero));
    await dialog.locator("#bairro").fill(END_JOVEM.bairro);
    await dialog.getByRole("button", { name: "Salvar endereço" }).click();
    await expect(dialog).toBeHidden({ timeout: 15_000 });
    await expect(page.locator("#endereco")).toContainText("Rua do Jovem Teste 77", { timeout: 15_000 });

    const row = await jovemRow();
    expect((row.dados_civis as Record<string, unknown>).endereco).toMatchObject({
      logradouro: END_JOVEM.logradouro,
      numero: END_JOVEM.numero,
      bairro: END_JOVEM.bairro,
      cidade: END_JOVEM.cidade,
      uf: END_JOVEM.uf,
    });
    expect(row.responsavel).toEqual(RESPONSAVEL_SENTINELA);
    expect(row.cidade).toBe("São Paulo");
    expect(row.uf).toBe("SP");
  });

  test("card dinâmico da Home abre modal, salva endereço, confirma e some após refresh", async ({
    page,
  }) => {
    await convergirAdulto(null, false);
    await loginComSenha(page, MENTOR_EMAIL, SENHA);
    await page.goto("/");

    const card = page.locator('[data-destaque-card="cadastro-dinamico"]');
    await expect(card).toBeVisible();
    await expect(card).not.toContainText(/52998224725|12\.345\.678|Mentor E2E Civil/);
    await card.locator("button").first().click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await dialog.locator("#end_cep").fill("01001-000");
    await dialog.locator("#end_logradouro").fill("Praça da Sé");
    await dialog.locator("#end_numero").fill("100");
    await dialog.locator("#end_bairro").fill("Sé");
    await dialog.locator("#end_cidade").fill("São Paulo");
    await dialog.locator("#end_uf").fill("SP");
    await dialog.getByRole("button", { name: /Salvar endereço|Salvar alterações/ }).click();
    await expect(dialog).toBeHidden({ timeout: 15_000 });
    await expect(card).toHaveCount(0, { timeout: 15_000 });
    await page.reload();
    await expect(page.locator('[data-destaque-card="cadastro-dinamico"]')).toHaveCount(0, { timeout: 15_000 });
    expect((await adultoRow()).cadastro_confirmado_em).toBeTruthy();
  });

  test("regressão /assinar: token BR e exterior gravam snapshots válidos", async ({
    page,
  }) => {
    const [tpl] = await buscarViaServiceRole<{ id: string }[]>(
      "documento_templates",
      "select=id&slug=eq.termo-mentorando&ativo=eq.true&limit=1"
    );
    const tokens: string[] = [];
    try {
      for (const exterior of [false, true]) {
        await atualizarViaServiceRole("mentorados", `id=eq.${IDS.mentoradoLivre}`, { dados_civis: null });
        const row = await inserirViaServiceRole("assinaturas", {
          template_id: tpl.id,
          mentorado_id: IDS.mentoradoLivre,
          token: randomUUID(),
          created_by: IDS.coordProfile,
        });
        tokens.push(String(row.id));
        await page.goto(`/assinar/${row.token}`);
        await page.locator("#nome_civil").fill("Mentorada E2E Livre");
        await page.locator("#rg").fill("12.345.678-9");
        await page.locator("#cpf").fill("529.982.247-25");
        await page.locator("#data_nascimento").fill("2008-05-10");
        if (exterior) {
          await page.getByText("Moro fora do Brasil (sem CEP brasileiro)").click();
          await page.locator("#logradouro").fill(END_EXTERIOR.logradouro);
          await page.locator("#cidade").fill(END_EXTERIOR.cidade);
        } else {
          await page.locator("#cep").fill("01001-000");
          await page.locator("#logradouro").fill("Praça da Sé");
          await page.locator("#numero").fill("100");
          await page.locator("#bairro").fill("Sé");
          await page.locator("#cidade").fill("São Paulo");
          await page.locator("#uf").fill("SP");
        }
        const aceite = page.getByRole("checkbox", { name: /Li o documento acima/i });
        await aceite.click();
        await expect(aceite).toBeChecked();
        await page.locator("#assinatura_texto").fill("Mentorada E2E Livre");
        await page.getByRole("button", { name: "Assinar eletronicamente" }).click();
        await expect(
          page.getByRole("heading", { name: "Documento assinado" })
        ).toBeVisible({ timeout: 15_000 });
        const [salva] = await buscarViaServiceRole<Record<string, unknown>[]>(
          "assinaturas",
          `select=dados_snapshot,status&id=eq.${row.id}&limit=1`
        );
        expect(salva.status).toBe("assinado");
        const endereco = (salva.dados_snapshot as Record<string, unknown>).endereco as Record<string, unknown>;
        if (exterior) expect(endereco.sem_cep_br).toBe(true);
        else expect(endereco.cep).toBe("01001000");
        await limparViaServiceRole("assinaturas", `id=eq.${row.id}`);
        await page.context().clearCookies();
      }
    } finally {
      if (tokens.length) {
        await limparViaServiceRole("assinaturas", `id=in.(${tokens.join(",")})`);
      }
      await atualizarViaServiceRole("mentorados", `id=eq.${IDS.mentoradoLivre}`, { dados_civis: null });
    }
  });
});
