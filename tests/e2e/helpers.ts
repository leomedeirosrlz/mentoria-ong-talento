import {
  test as base,
  expect,
  type BrowserContext,
  type Locator,
  type Page,
} from "@playwright/test";

// --- test fixture: bypass do Vercel escopado à origem sob teste ---
// extraHTTPHeaders mandaria o token em TODA request — inclusive chamadas
// browser→supabase do login, vazando o bypass pra edge logs. A route só
// injeta o header quando a origem bate a do baseURL.
export const test = base.extend<{ guiaAutomatico: boolean }>({
  // `test.use({ guiaAutomatico: true })` só pro spec que testa a abertura sozinha
  guiaAutomatico: [false, { option: true }],
  // (provide = `use` do playwright renomeado — eslint lê `use(` como hook React)
  page: async ({ page, guiaAutomatico }, provide) => {
    if (!guiaAutomatico) await desligarGuiaAutomatico(page);
    const bypass = process.env.VERCEL_AUTOMATION_BYPASS;
    if (bypass) {
      const origin = new URL(process.env.E2E_BASE_URL ?? "http://localhost:3000")
        .origin;
      await page.route(`${origin}/**`, (route) =>
        route.continue({
          headers: {
            ...route.request().headers(),
            "x-vercel-protection-bypass": bypass,
          },
        })
      );
    }
    // Carga de página inteira faz streaming: o loading.tsx (que espelha a
    // anatomia — mesmo título, mesmas seções) fica no <main> e a página pronta
    // chega num <div id="S:N" hidden> no fim do body até o React trocar (~300ms
    // local, mais no CI). Nesse intervalo todo texto existe 2x no DOM e asserção
    // estrita acusa "resolved to 2 elements". Esperar o fim da troca depois de
    // goto/reload fecha a janela pra todo spec; navegação client-side (Link)
    // não gera S:N. Sem troca em 15s o teste segue e a própria asserção decide.
    const esperarStream = () =>
      page
        .waitForFunction(() => !document.querySelector('div[hidden][id^="S:"]'), null, {
          timeout: 15_000,
        })
        .catch(() => {});
    const goto = page.goto.bind(page);
    page.goto = async (...args: Parameters<Page["goto"]>) => {
      const resp = await goto(...args);
      await esperarStream();
      return resp;
    };
    const reload = page.reload.bind(page);
    page.reload = async (...args: Parameters<Page["reload"]>) => {
      const resp = await reload(...args);
      await esperarStream();
      return resp;
    };
    await provide(page);
  },
});
export { expect };

// --- helpers compartilhados ---

/** O guia da Liza (038) abre sozinho em conta sem histórico e o véu dele
 *  intercepta os toques dos specs. A fixture `page` já chama; contexto criado
 *  à mão (`browser.newContext`) precisa chamar também. `?guia=` segue valendo. */
export async function desligarGuiaAutomatico(alvo: Page | BrowserContext) {
  await alvo.addInitScript(() => {
    try {
      localStorage.setItem("guia-liza:sem-auto", "1");
    } catch {}
  });
}

/** GET na origem do app fora do browser (api/documento e afins). O bypass do
 *  Vercel entra via page.route — o APIRequestContext NÃO passa por ele e no
 *  preview recebe a página de SSO (200 text/html) em vez da rota. O header
 *  explícito cobre o gap; sem bypass (local/prod) segue limpo. */
export function apiGetApp(page: Page, url: string) {
  const bypass = process.env.VERCEL_AUTOMATION_BYPASS;
  return page.request.get(url, {
    headers: bypass ? { "x-vercel-protection-bypass": bypass } : undefined,
  });
}

/** Wizard de primeiro acesso: "Concluir agora" só renderiza em passos
 *  com formulário (step>=2) — o(s) primeiro(s) são só "Continuar".
 *  Clique pré-hidratação é no-op silencioso (RSC demora a ligar handlers em
 *  dev/preview frio), então cada clique confirma o avanço no progressbar. */
export async function pularOnboarding(page: Page) {
  const pular = page.getByRole("button", { name: /Concluir agora/ });
  const progress = page.getByRole("progressbar");
  for (let i = 0; i < 12; i++) {
    if (await pular.isVisible().catch(() => false)) break;
    if (!(await progress.isVisible().catch(() => false))) return; // wizard concluiu sozinho
    const label = await progress.getAttribute("aria-label");
    const passoAtual = Number(label?.match(/Passo (\d+)/)?.[1] ?? 0);
    const primario = page.getByRole("button", { name: /^(Continuar|Começar)$/ });
    if (!(await primario.isVisible().catch(() => false))) break;
    await primario.click();
    // se o clique caiu pré-hidratação o passo não avança — o loop clica de
    // novo; avanço real = aria-label do progressbar muda pra Passo N+1
    if (passoAtual > 0) {
      await page
        .getByRole("progressbar", {
          name: new RegExp(`Passo ${passoAtual + 1} `),
        })
        .waitFor({ state: "attached", timeout: 1500 })
        .catch(() => {});
    }
  }
  await pular.click();
}

/** Sessão demo direta por cookie — o que importa pros specs de feature é a
 *  sessão, não o clique. O fluxo de entrada pela UI é testado à parte
 *  (smoke.spec "seleção de papel → onboarding"). `context().addCookies`
 *  precisa da url base da page já carregada — goto("/") antes. */
export async function entrarNaDemo(
  page: Page,
  papel:
    | "coordenacao"
    | "supervisor"
    | "mentor_dpp"
    | "mentor_especialista"
    | "mentorado"
) {
  await page.goto("/demo"); // estabelece a origem pros cookies
  await page.context().addCookies([
    { name: "demo_role", value: papel, url: page.url() },
    {
      name: `demo_onboarded_${papel}`,
      value: "1",
      url: page.url(),
    },
  ]);
}

// --- helpers compartilhados dos specs "app" (backend real) ---

/** Login real por senha (o modo existe só pra teste — magic link não é
 *  automatizável sem ler e-mail). Depois do submit o app decide o destino:
 *  fixture vem com `senha_em` em user_metadata → cai direto no `next`. */
export async function loginComSenha(
  page: Page,
  email: string,
  senha: string
) {
  await page.goto("/login");
  // o input radio é sr-only — clicar nele falha (span do pill intercepta).
  // O label pai é clicável e ativa o input nativamente.
  await page
    .locator("label", { has: page.locator('input[name="modo-login"][value="senha"]') })
    .click();
  // #email, não getByLabel — a página tem mais de um controle com label
  // "E-mail" (strict mode violation)
  await page.locator("#email").fill(email);
  await page.locator("#senha").fill(senha);
  // exact: true — o botão "Entrar com Google" também contém "Entrar"
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"), {
    // login + redirect do middleware em preview frio passa dos 15s às vezes
    timeout: 30_000,
  });
}

/** Troca de papel dentro do mesmo teste: a sessão mora em cookie — limpa e
 *  loga de novo (sem clearCookies o /login desvia pra home da sessão viva). */
export async function relogar(page: Page, email: string, senha: string) {
  await page.context().clearCookies();
  await loginComSenha(page, email, senha);
}

/** Clique + confirmação: se o primeiro clique caiu pré-hidratação (RSC
 *  demora a ligar handlers em dev/preview frio), o laço repete o gesto até
 *  o estado confirmar — o mesmo padrão do pularOnboarding acima. `agir` é
 *  seguro de repetir (o botão desabilita enquanto a action roda e some
 *  depois do sucesso; um locator morto é engolido). */
export async function agirComConfirma(
  agir: () => Promise<void>,
  confirmou: () => Promise<boolean>,
  timeoutMs = 20_000
) {
  const t0 = Date.now();
  for (;;) {
    await agir().catch(() => {});
    for (let i = 0; i < 10; i++) {
      if (await confirmou()) return;
      if (Date.now() - t0 > timeoutMs) {
        throw new Error("ação não confirmou no tempo — estado não mudou");
      }
      await new Promise((r) => setTimeout(r, 600));
    }
  }
}

/** /jovem/agenda, "Mentoria especializada": desde a agenda enxuta (265fd567)
 *  os chips de horário de cada especialista moram num <details> fechado
 *  ("Ver horários de …"), então ficam no DOM mas invisíveis até abrir.
 *  Abre todos os da seção; o que já está aberto fica como está. */
export async function abrirHorariosEspecialista(page: Page) {
  const detalhes = page.locator(
    'section[aria-labelledby="agenda-esp"] details'
  );
  await expect(detalhes.first()).toBeVisible({ timeout: 15_000 });
  for (const d of await detalhes.all()) {
    if (await d.evaluate((el) => (el as HTMLDetailsElement).open)) continue;
    await d.locator(":scope > summary").click();
  }
}

const TZ = "America/Sao_Paulo"; // fuso do app e das RPCs de slot

/** "terça 14/10 às 19:30" (o texto do option/chip da agenda) → ISO do slot.
 *  O ano não viaja no rótulo — o slot é sempre futuro, então a data montada
 *  no ano corrente serve; se já passou (cruzar dezembro→janeiro), +1 ano. */
export function isoDoRotulo(rotulo: string): string {
  const m = rotulo.match(/(\d{2})\/(\d{2}) às (\d{2}):(\d{2})/);
  if (!m) throw new Error(`rótulo de slot inesperado: ${rotulo}`);
  const [, dd, mm, hh, mi] = m;
  const ano = Number(
    new Date().toLocaleDateString("en-CA", { timeZone: TZ, year: "numeric" })
  );
  let iso = `${ano}-${mm}-${dd}T${hh}:${mi}:00-03:00`;
  if (new Date(iso).getTime() <= Date.now()) {
    iso = `${ano + 1}-${mm}-${dd}T${hh}:${mi}:00-03:00`;
  }
  return iso;
}

// Hard-stop: specs "app" escrevem — E2E_* apontando pra prod é config
// errada, não ambiente válido. appEnvOk recusa e o spec pula; o cleanup
// confere de novo (belt & suspenders: service role nunca encosta em prod).
const PROD_REF = "yhjzmxleotahijinjepl";
const supabaseUrl = process.env.E2E_SUPABASE_URL ?? "";

/** Envs do backend real (staging ou supabase local do CI). Sem credenciais
 *  o spec inteiro pula, não falha — o CI de preview pode existir sem staging. */
export function appEnvOk() {
  return !!(
    process.env.E2E_MENTOR_EMAIL &&
    process.env.E2E_MENTOR_PASSWORD &&
    supabaseUrl &&
    !supabaseUrl.includes(PROD_REF) &&
    process.env.E2E_SUPABASE_SERVICE_ROLE_KEY
  );
}

/** Fetch com retentativa curta pra 5xx E erro de rede — o PostgREST/GoTrue
 *  do staging tem janelas de 503 e quedas do pooler (aceita a conexão e
 *  nunca responde) que derrubavam pisos e cleanups inteiros. O timeout por
 *  tentativa é o que defende: sem ele UMA chamada pendurada comia os 60s
 *  do hook. 4xx volta na hora: é erro do spec, não do backend. */
async function fetchRest(url: string, init: RequestInit): Promise<Response> {
  let res: Response | null = null;
  for (let i = 0; i < 3; i++) {
    if (i) await new Promise((r) => setTimeout(r, 500 * i));
    try {
      res = await fetch(url, {
        ...init,
        signal: AbortSignal.timeout(12_000),
      });
      if (res.status < 500) return res;
    } catch {
      // socket morto/timeout abortado — transitório como o 503, retenta
    }
  }
  if (!res) throw new Error(`fetchRest sem resposta: ${url}`);
  return res;
}

/** DELETE via service role — limpeza do que o spec criou no backend de teste.
 *  `filtro` é a query do PostgREST (ex.: "dupla_id=eq.X&numero=eq.1"). */
export async function limparViaServiceRole(
  tabela: string,
  filtro: string
): Promise<void> {
  if (supabaseUrl.includes(PROD_REF))
    throw new Error("E2E_SUPABASE_URL aponta pra produção — cleanup abortado");
  const url = `${supabaseUrl}/rest/v1/${tabela}?${filtro}`;
  const key = process.env.E2E_SUPABASE_SERVICE_ROLE_KEY!;
  const res = await fetchRest(url, {
    method: "DELETE",
    headers: { apikey: key, Authorization: `Bearer ${key}` },
  });
  if (!res.ok) throw new Error(`cleanup ${tabela} falhou: ${res.status}`);
}

/** DELETE de encontros de uma dupla com os filhos da 0071 antes do pai —
 *  encontro 'realizado' minta avaliacao_links (e pode ter avaliacoes_encontro),
 *  ambos com FK NO ACTION: apagar o encontro direto dá 409. */
export async function limparEncontrosDaDupla(duplaId: string): Promise<void> {
  const encs = await buscarViaServiceRole<{ id: string }[]>(
    "encontros",
    `select=id&dupla_id=eq.${duplaId}`
  );
  if (encs.length === 0) return;
  const lista = encs.map((e) => e.id).join(",");
  // 0084: chamados apontam pra registro/avaliação com SET NULL — saem
  // antes dos filhos pra não sobrar chamado órfão no staging. Os selects
  // de filhos são independentes; os deletes seguintes também — em
  // paralelo pra caber no hook (PostgREST de staging soma por ida).
  const [regs, avals] = await Promise.all([
    buscarViaServiceRole<{ id: string }[]>(
      "registros",
      `select=id&encontro_id=in.(${lista})`
    ),
    buscarViaServiceRole<{ id: string }[]>(
      "avaliacoes_encontro",
      `select=id&encontro_id=in.(${lista})`
    ),
  ]);
  // fase 1: chamados morrem antes das origens (a FK é SET NULL — apagar
  // a avaliação/registro primeiro deixaria a linha órfã); fase 2: as
  // origens em si, tabelas independentes em paralelo
  await Promise.all([
    regs.length
      ? limparViaServiceRole(
          "chamados",
          `registro_id=in.(${regs.map((r) => r.id).join(",")})`
        )
      : Promise.resolve(),
    avals.length
      ? limparViaServiceRole(
          "chamados",
          `avaliacao_id=in.(${avals.map((a) => a.id).join(",")})`
        )
      : Promise.resolve(),
  ]);
  await Promise.all([
    limparViaServiceRole(
      "avaliacoes_encontro",
      `encontro_id=in.(${lista})`
    ),
    limparViaServiceRole(
      "avaliacao_links",
      `encontro_id=in.(${lista})`
    ),
  ]);
  await limparViaServiceRole("encontros", `id=in.(${lista})`);
}

/** O encontro nº16 'realizado' da fixture (…00d2) é o ÚLTIMO do cronograma
 *  e2e: inseri-lo dispara o auto-encerramento da 0102 — duplas.status →
 *  'concluida', uma row pendente em encerramentos e os sinos
 *  dupla_formada/dupla_reta_final. Uma dupla concluída derruba tudo que
 *  assume o piso de sempre (PDM read-only, agenda sem "Agendar encontro",
 *  ficha com selo "mentoria concluída", jornada sem "encontro N de 16").
 *  Todo piso que recria a âncora — e todo spec que depende da dupla —
 *  chama isto no final: devolve o status e desfaz o que o trigger mintou. */
export async function convergirDuplaAtiva(duplaId: string): Promise<void> {
  // as três mexem em tabelas independentes — em paralelo corta duas
  // latências de PostgREST (staging frio somava o teto do hook nos pisos)
  await Promise.all([
    atualizarViaServiceRole("duplas", `id=eq.${duplaId}`, {
      status: "ativa",
      encerrada_em: null,
      motivo_encerramento: null,
    }),
    limparViaServiceRole(
      "encerramentos",
      `dupla_id=eq.${duplaId}`
    ),
    limparViaServiceRole(
      "notificacoes",
      `tipo=in.(dupla_formada,dupla_reta_final)&href=eq./duplas/${duplaId}`
    ),
  ]);
}

/** A ficha só mostra o card próprio do recesso (RecessoDuplaCard, onde os
 *  botões da decisão moram) quando o plano "ficar em dia" NÃO está na
 *  tela (518) — e ele aparece pra qualquer dupla devendo 2+ passos
 *  agendáveis. Os fixtures de dívida cobrem quase toda a suíte; o spec
 *  que precisa do card standalone chama isto: cada passo oficial já
 *  vencido ganha um encontro realizado + registro, o planner lê zero
 *  devidos e a ficha cai no caminho "em dia". Dinâmico de propósito — a
 *  cobertura segue as datas oficiais, então o drift do calendário fixo
 *  não quebra o piso de novo. `exceto` segura os nºs que o spec cria
 *  por conta (dívida de propósito, sessão a cobrir) — eles ficam sem
 *  row pra entrarem no plano/cobertura do teste. */
export async function convergirDuplaEmDia(
  duplaId: string,
  criadoPor: string,
  opts?: { exceto?: number[] }
): Promise<void> {
  await limparEncontrosDaDupla(duplaId);
  const [dupla] = await buscarViaServiceRole<{ cronograma_id: string }[]>(
    "duplas",
    `select=cronograma_id&id=eq.${duplaId}&limit=1`
  );
  const hoje = new Date().toLocaleDateString("en-CA", {
    timeZone: "America/Sao_Paulo",
  });
  const passos = await buscarViaServiceRole<
    { numero: number; data: string }[]
  >(
    "ciclo_eventos",
    `select=numero,data&cronograma_id=eq.${dupla.cronograma_id}&tipo=eq.encontro&data=lte.${hoje}&numero=not.is.null&order=numero`
  );
  const exceto = new Set(opts?.exceto ?? []);
  for (const p of passos) {
    if (exceto.has(p.numero)) continue;
    const quando = `${p.data}T19:00:00-03:00`;
    const enc = await inserirViaServiceRole("encontros", {
      dupla_id: duplaId,
      numero: p.numero,
      data_hora: quando,
      realizado_em: quando,
      status: "realizado",
      created_by: criadoPor,
    });
    // realizado sem registro cai como pendência e segue fora do "em dia"
    await inserirViaServiceRole("registros", {
      encontro_id: enc.id,
      avaliacao: "boa",
      tema: "E2E: cobertura do passo",
    });
  }
}

/** DELETE de duplas com TODOS os filhos NO ACTION, não só encontros —
 *  solicitações (thread de propostas + aresta duplas.solicitacao_id),
 *  formulario_links (0099), encerramentos (0037/0102), os
 *  avaliacao_* da dupla toda, chamados diretos e a linhagem remanejada_de.
 *  Cascade (pdm, snapshots, lembretes, devolutivas, interacoes, notas,
 *  encaminhamentos, mural) cuida do resto. Specs antigos que só limpavam
 *  encontros começaram a 409 quando as FKs novas nasceram. */
export async function limparDuplas(ids: string[]): Promise<void> {
  if (!ids.length) return;
  const csv = ids.join(",");
  // sucessora de remanejo aponta pra cá (NO ACTION) — solta a linhagem
  await atualizarViaServiceRole("duplas", `remanejada_de=in.(${csv})`, {
    remanejada_de: null,
  });
  // sols que apontam pra cá (dupla esp e/ou dupla dpp) — propostas antes
  // da sol (FK), a aresta reversa em duplas antes de apagar a row
  const sols = await buscarViaServiceRole<{ id: string }[]>(
    "solicitacoes_especialista",
    `select=id&or=(dupla_id.in.(${csv}),dupla_dpp_id.in.(${csv}))`
  );
  if (sols.length) {
    const scsv = sols.map((s) => s.id).join(",");
    await atualizarViaServiceRole("duplas", `solicitacao_id=in.(${scsv})`, {
      solicitacao_id: null,
    });
    await limparViaServiceRole(
      "solicitacao_propostas",
      `solicitacao_id=in.(${scsv})`
    );
    await limparViaServiceRole("solicitacoes_especialista", `id=in.(${scsv})`);
  }
  // encontros pela varredura da 0071 (registros→chamados, avaliacoes, links)
  for (const id of ids) await limparEncontrosDaDupla(id);
  // filhos NO ACTION diretos da dupla
  await limparViaServiceRole("avaliacoes_encontro", `dupla_id=in.(${csv})`);
  await limparViaServiceRole("avaliacao_links", `dupla_id=in.(${csv})`);
  await limparViaServiceRole("formulario_links", `dupla_id=in.(${csv})`);
  await limparViaServiceRole("encerramentos", `dupla_id=in.(${csv})`);
  await limparViaServiceRole("chamados", `dupla_id=in.(${csv})`);
  await limparViaServiceRole("duplas", `id=in.(${csv})`);
}

/** GET via service role — leitura auxiliar pra cleanup/verificação que a UI
 *  não expõe diretamente (ex.: id da row criada, turma da dupla fixture).
 *  Mesmo hard-stop do delete: spec app nunca fala com prod. */
export async function buscarViaServiceRole<T = Record<string, unknown>[]>(
  tabela: string,
  filtro: string
): Promise<T> {
  if (supabaseUrl.includes(PROD_REF))
    throw new Error("E2E_SUPABASE_URL aponta pra produção — leitura abortada");
  const url = `${supabaseUrl}/rest/v1/${tabela}?${filtro}`;
  const key = process.env.E2E_SUPABASE_SERVICE_ROLE_KEY!;
  const res = await fetchRest(url, {
    headers: { apikey: key, Authorization: `Bearer ${key}` },
  });
  if (!res.ok) throw new Error(`read ${tabela} falhou: ${res.status}`);
  return (await res.json()) as T;
}

/** POST via service role — cria estado que o spec precisa existir (ex.: um
 *  encontro já 'realizado' pra exercitar a avaliação do jovem — o trigger
 *  minta o avaliacao_links no insert). Devolve a row criada. Mesmo
 *  hard-stop: spec app nunca fala com prod. */
export async function inserirViaServiceRole(
  tabela: string,
  corpo: Record<string, unknown>
): Promise<Record<string, unknown>> {
  if (supabaseUrl.includes(PROD_REF))
    throw new Error("E2E_SUPABASE_URL aponta pra produção — insert abortado");
  const url = `${supabaseUrl}/rest/v1/${tabela}`;
  const key = process.env.E2E_SUPABASE_SERVICE_ROLE_KEY!;
  const res = await fetchRest(url, {
    method: "POST",
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      Prefer: "return=representation",
    },
    body: JSON.stringify(corpo),
  });
  if (!res.ok)
    throw new Error(`insert ${tabela} falhou: ${res.status} ${await res.text()}`);
  const rows = (await res.json()) as Record<string, unknown>[];
  return rows[0];
}

/** PATCH via service role — restaura fixture que o spec alterou de propósito
 *  (ex.: a dupla que o remanejo encerrou volta a "ativa"). `filtro` é a query
 *  do PostgREST; `patch` é o corpo do update. */
export async function atualizarViaServiceRole(
  tabela: string,
  filtro: string,
  patch: Record<string, unknown>
): Promise<void> {
  if (supabaseUrl.includes(PROD_REF))
    throw new Error("E2E_SUPABASE_URL aponta pra produção — cleanup abortado");
  const url = `${supabaseUrl}/rest/v1/${tabela}?${filtro}`;
  const key = process.env.E2E_SUPABASE_SERVICE_ROLE_KEY!;
  const res = await fetchRest(url, {
    method: "PATCH",
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      Prefer: "return=minimal",
    },
    body: JSON.stringify(patch),
  });
  if (!res.ok) throw new Error(`patch ${tabela} falhou: ${res.status}`);
}

/** POST /rest/v1/rpc/<fn> via service role — leituras/validações que a UI
 *  não expõe (ex.: especialista_slots_livres pra escolher um slot real da
 *  grade de um especialista antes de semear uma contra-proposta). Mesmo
 *  hard-stop: spec app nunca fala com prod. */
export async function rpcViaServiceRole<T = unknown>(
  fn: string,
  args: Record<string, unknown>
): Promise<T> {
  if (supabaseUrl.includes(PROD_REF))
    throw new Error("E2E_SUPABASE_URL aponta pra produção — RPC abortada");
  const key = process.env.E2E_SUPABASE_SERVICE_ROLE_KEY!;
  const res = await fetchRest(`${supabaseUrl}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(args),
  });
  if (!res.ok)
    throw new Error(`rpc ${fn} falhou: ${res.status} ${await res.text()}`);
  // rpcs void (registrar/falhar_login_handoff) devolvem corpo vazio —
  // res.json() estouraria em "Unexpected end of JSON input"
  const texto = await res.text();
  return (texto ? JSON.parse(texto) : null) as T;
}

/** Access token de um usuário de teste (grant password do GoTrue) — pra
 *  assert de RLS "com o token dele": o que o PostgREST devolve/faz na pele
 *  do papel, não via service role (que ignora policy). O apikey só precisa
 *  ser uma chave válida do projeto — a service serve; o papel resolvido vem
 *  do Bearer nos calls seguintes. Mesmo hard-stop: spec app nunca fala com
 *  prod. */
export async function jwtDoUsuario(
  email: string,
  senha: string
): Promise<string> {
  if (supabaseUrl.includes(PROD_REF))
    throw new Error("E2E_SUPABASE_URL aponta pra produção — login abortado");
  const key = process.env.E2E_SUPABASE_SERVICE_ROLE_KEY!;
  const res = await fetchRest(
    `${supabaseUrl}/auth/v1/token?grant_type=password`,
    {
      method: "POST",
      headers: { apikey: key, "Content-Type": "application/json" },
      body: JSON.stringify({ email, password: senha }),
    }
  );
  if (!res.ok)
    throw new Error(`login ${email} → ${res.status}: ${await res.text()}`);
  const body = (await res.json()) as { access_token?: string };
  if (!body.access_token) throw new Error(`login ${email} sem access_token`);
  return body.access_token;
}

/** Par access+refresh de um usuário de teste — mesma grant do jwtDoUsuario,
 *  mas devolve os dois: o handoff e o /auth/link precisam do refresh real
 *  (uso único, casado com o access) pro setSession do gesto e do resgate.
 *  Mesmo hard-stop: spec app nunca fala com prod. */
export async function tokensDoUsuario(
  email: string,
  senha: string
): Promise<{ access_token: string; refresh_token: string }> {
  if (supabaseUrl.includes(PROD_REF))
    throw new Error("E2E_SUPABASE_URL aponta pra produção — login abortado");
  const key = process.env.E2E_SUPABASE_SERVICE_ROLE_KEY!;
  const res = await fetchRest(
    `${supabaseUrl}/auth/v1/token?grant_type=password`,
    {
      method: "POST",
      headers: { apikey: key, "Content-Type": "application/json" },
      body: JSON.stringify({ email, password: senha }),
    }
  );
  if (!res.ok)
    throw new Error(`login ${email} → ${res.status}: ${await res.text()}`);
  const body = (await res.json()) as {
    access_token?: string;
    refresh_token?: string;
  };
  if (!body.access_token || !body.refresh_token)
    throw new Error(`login ${email} sem par de tokens`);
  return { access_token: body.access_token, refresh_token: body.refresh_token };
}

/** REST autenticado como o usuário do JWT — apikey service + Bearer dele:
 *  o gateway valida a key e o PostgREST resolve a role pelo Bearer (é o
 *  mesmo par que o supabase-js manda, só que com a key elevada). Devolve a
 *  Response crua — assert de RLS quer o status (200 vazio × 4xx), não um
 *  throw cedo. Mesmo hard-stop: spec app nunca fala com prod. */
export async function restComoUsuario(
  path: string,
  jwt: string,
  init: { method?: string; body?: unknown } = {}
): Promise<Response> {
  if (supabaseUrl.includes(PROD_REF))
    throw new Error("E2E_SUPABASE_URL aponta pra produção — request abortado");
  const key = process.env.E2E_SUPABASE_SERVICE_ROLE_KEY!;
  return fetch(`${supabaseUrl}/rest/v1/${path}`, {
    method: init.method ?? "GET",
    headers: {
      apikey: key,
      Authorization: `Bearer ${jwt}`,
      ...(init.body !== undefined
        ? { "Content-Type": "application/json" }
        : {}),
    },
    ...(init.body !== undefined ? { body: JSON.stringify(init.body) } : {}),
  });
}

/** Deterministic e2e PATs for /api/mcp (REALIZA-297): the seed stores
 *  only the sha256 of each in ia_mcp_tokens (MCP_PAT_FIXTURES in
 *  scripts/seed-e2e-staging.mjs) — the plaintexts here MUST match that
 *  map; change one side, change the other. */
export const MCP_PAT = {
  mentor: "rlz_mcp_e2e_mentor_1111111111111111111111111111111111",
  coord: "rlz_mcp_e2e_coord_222222222222222222222222222222222222",
  jovem: "rlz_mcp_e2e_jovem_333333333333333333333333333333333333",
  semPapel: "rlz_mcp_e2e_sem_papel_4444444444444444444444444444444",
} as const;

/** Dia+hora no SeletorDiaHora (530): o #data_hora datetime-local virou dois
 *  campos nativos — input[type=date] pro dia e input[type=time] pra hora
 *  (step 900). Quando o motor manda sugestões os chips cobrem os campos:
 *  "Outro dia"/"Outro horário" revelam o input nativo (o chip é role=radio
 *  e o campo nasce preenchido). `localDT` segue no formato dos helpers
 *  emDias/naTerca ("YYYY-MM-DDTHH:mm"): a fatia do dia vai pro primeiro, a
 *  da hora pro segundo — a ordem importa porque escolher o dia pode
 *  re-selecionar um chip de hora e esconder o input de novo. */
export async function preencherDiaHora(dialog: Locator, localDT: string) {
  const dia = dialog.locator('input[type="date"]');
  if (!(await dia.isVisible().catch(() => false))) {
    await dialog.getByRole("radio", { name: /Outro dia/ }).click();
  }
  await dia.fill(localDT.slice(0, 10));
  const hora = dialog.locator('input[type="time"]');
  if (!(await hora.isVisible().catch(() => false))) {
    await dialog.getByRole("radio", { name: /Outro horário/ }).click();
  }
  await hora.fill(localDT.slice(11, 16));
}

/** Ações secundárias da linha do encontro moram no ⋯ "Ações: Nº encontro" / "Ações da sessão de dd/mm"
 *  (530): a linha guarda UM gesto primário e o resto vira menuitem — um
 *  toque no trigger abre o popup. No-op quando já aberto: dentro do
 *  agirComConfirma a repetição do gesto não fecha o que já abriu. */
export async function abrirMenuEncontro(page: Page, linha: Locator) {
  if (!(await page.getByRole("menu").isVisible().catch(() => false))) {
    await linha
      .getByRole("button", { name: /^Ações(:| da sessão)/ })
      .click();
  }
}

/** Confirma o AgendarEncontroDialog do mentor. Quando o horário cai fora da
 *  grade de disponibilidade de alguém, o primeiro clique só mostra o aviso
 *  ("Quer agendar mesmo assim?") e o botão vira "… mesmo assim" — o segundo
 *  clique grava. Fixtures sem grade não disparam o aviso; com grade, o
 *  horário do spec pode cair fora dela, então o helper cobre os dois. */
export async function confirmarNoDialogAgendar(
  dialog: Locator,
  rotulo: "Confirmar agendamento" | "Confirmar remarcação"
) {
  await dialog.getByRole("button", { name: rotulo }).click();
  const mesmoAssim = dialog.getByRole("button", { name: /mesmo assim$/ });
  const avisou = await mesmoAssim
    .waitFor({ state: "visible", timeout: 2_000 })
    .then(() => true)
    .catch(() => false);
  if (avisou) await mesmoAssim.click();
}
