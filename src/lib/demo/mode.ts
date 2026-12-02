import { cookies, headers } from "next/headers";
import type { AppRole, GradeJanela } from "@/lib/types";
import { baselineMonotonica } from "@/lib/notificacoes-core";
import {
  DEMO_EVAL_COOKIE,
  DEMO_ROLE_COOKIE,
  DEMO_ROLES,
  DEMO_TERMO_COOKIE,
  demoGradeObCookie,
  demoObCookie,
  papelDemoValido,
  type TermoSimulado,
} from "./shared";

// Helpers server-only do modo demo. A leitura é por cookie — as queries
// reais (src/lib/queries*.ts) checam `demoRole()` antes de bater no Supabase,
// então a demo inteira roda sem sessão e sem tocar no banco.

// Secure follows the real request scheme, not NODE_ENV: a prod build over
// LAN HTTP (phone QA at 192.168.x.x:3100) silently drops Secure cookies —
// /demo exited the moment a papel was picked. Vercel sets x-forwarded-proto
// https, so prod keeps Secure.
export const demoCookieOpts = async () => ({
  path: "/",
  maxAge: 60 * 60 * 24 * 30,
  sameSite: "lax" as const,
  secure:
    process.env.NODE_ENV === "production" &&
    (await headers()).get("x-forwarded-proto") === "https",
});

/** Papel ativo da demo — null = sessão normal (autenticada ou não). */
export async function demoRole(): Promise<AppRole | null> {
  const store = await cookies();
  return papelDemoValido(store.get(DEMO_ROLE_COOKIE)?.value);
}

export async function demoAtivo(): Promise<boolean> {
  return (await demoRole()) != null;
}

/** Onboarding da persona já visto — um cookie por papel (demoObCookie):
 *  "rever a apresentação" desmarca só a ativa e trocar de papel mostra o
 *  wizard de cada uma na primeira vez. */
export async function demoOnboarded(papel: AppRole): Promise<boolean> {
  const store = await cookies();
  return store.get(demoObCookie(papel))?.value === "1";
}

export async function definirPapelDemo(papel: AppRole) {
  (await cookies()).set(DEMO_ROLE_COOKIE, papel, await demoCookieOpts());
}


/** Grade criada no onboarding demo da persona. O dataset maduro da Sofia já
 *  tem grade; este overlay começa vazio para exercitar o primeiro acesso e
 *  some ao entrar/sair da demo. */
export async function demoGradeOnboarding(papel: AppRole): Promise<GradeJanela[]> {
  const raw = (await cookies()).get(demoGradeObCookie(papel))?.value;
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(decodeURIComponent(raw));
    return Array.isArray(parsed)
      ? parsed.filter(
          (x): x is GradeJanela =>
            typeof x === "object" && x != null &&
            typeof (x as GradeJanela).id === "string" &&
            Number.isInteger((x as GradeJanela).dia_semana) &&
            typeof (x as GradeJanela).hora_inicio === "string" &&
            typeof (x as GradeJanela).hora_fim === "string"
        )
      : [];
  } catch {
    return [];
  }
}

export async function salvarGradeOnboardingDemo(papel: AppRole, grade: GradeJanela[]) {
  (await cookies()).set(
    demoGradeObCookie(papel),
    encodeURIComponent(JSON.stringify(grade)),
    await demoCookieOpts()
  );
}

export async function limparGradeOnboardingDemo(papel: AppRole) {
  (await cookies()).delete(demoGradeObCookie(papel));
}

export async function marcarOnboardingDemo(papel: AppRole) {
  (await cookies()).set(demoObCookie(papel), "1", await demoCookieOpts());
}

export async function desmarcarOnboardingDemo(papel: AppRole) {
  (await cookies()).delete(demoObCookie(papel));
}

/** Zera os "já vistos" de todas as personas — entrar na demo é sessão nova:
 *  cada papel passa pelo wizard de novo, uma vez por entrada. */
export async function resetarOnboardingDemo() {
  const store = await cookies();
  for (const papel of DEMO_ROLES) {
    store.delete(demoObCookie(papel));
    store.delete(demoGradeObCookie(papel));
  }
}

/** Notificações marcadas como lidas nesta sessão demo — cookie com os ids
 *  (dataset compartilhado é imutável; o "lida" é estado do navegador, não
 *  do dado). Zera junto com o resto no sair/entrar. */
const DEMO_LIDAS_COOKIE = "demo_lidas";
// teto folgado: uuid+aspa ≈ 39B/id, 4KB de cookie cobre ~100 — a demo não
// chega perto; o slice é só proteção contra crescimento sem fim
const DEMO_LIDAS_MAX = 90;

export async function demoLidas(): Promise<Set<string>> {
  const raw = (await cookies()).get(DEMO_LIDAS_COOKIE)?.value;
  if (!raw) return new Set();
  try {
    const parsed: unknown = JSON.parse(raw);
    return new Set(Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : []);
  } catch {
    return new Set();
  }
}

export async function marcarDemoLidas(ids: string[]) {
  const lidas = await demoLidas();
  for (const id of ids) lidas.add(id);
  (await cookies()).set(
    DEMO_LIDAS_COOKIE,
    JSON.stringify([...lidas].slice(-DEMO_LIDAS_MAX)),
    await demoCookieOpts()
  );
}

/** "Lidas" é estado da sessão — entrar na demo de novo recomeça zerado. */
export async function limparDemoLidas() {
  (await cookies()).delete(DEMO_LIDAS_COOKIE);
}

/** Baseline do painel por persona — objeto pequeno keyed por papel. Trocar
 *  de persona não zera a baseline da anterior; entrar/sair da demo zera a
 *  sessão inteira como as lidas. */
const DEMO_AVISO_BASELINE_COOKIE = "demo_aviso_baselines";

type DemoBaselines = Partial<Record<AppRole, string>>;

async function demoBaselinesAvisos(): Promise<DemoBaselines> {
  const raw = (await cookies()).get(DEMO_AVISO_BASELINE_COOKIE)?.value;
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    return Object.fromEntries(
      Object.entries(parsed).filter(
        ([papel, iso]) => papelDemoValido(papel) && typeof iso === "string"
      )
    ) as DemoBaselines;
  } catch {
    return {};
  }
}

export async function demoBaselineAvisos(papel: AppRole): Promise<string | null> {
  return (await demoBaselinesAvisos())[papel] ?? null;
}

/** `tetoDataset` = created_at mais novo do dataset do papel. O dataset ancora
 *  itens em "hoje às HH:MM" (haDias(0, ...)), que antes do horário ficam no
 *  futuro; com o clamp só no relógio, abrir o painel não zeraria o badge
 *  até lá. Na demo o teto da régua é o maior entre agora e esse created_at —
 *  continua limitado ao que existe no dataset, nunca ao que o client manda. */
export async function registrarDemoBaselineAvisos(
  papel: AppRole,
  vistoAteEm: string | null,
  tetoDataset: string | null = null
): Promise<string | null> {
  const todas = await demoBaselinesAvisos();
  const agora = new Date().toISOString();
  const efetiva = baselineMonotonica({
    atual: todas[papel] ?? null,
    vistoAteEm,
    agora: tetoDataset && tetoDataset > agora ? tetoDataset : agora,
  });
  if (efetiva) todas[papel] = efetiva;
  (await cookies()).set(
    DEMO_AVISO_BASELINE_COOKIE,
    JSON.stringify(todas),
    await demoCookieOpts()
  );
  return efetiva;
}

export async function limparDemoBaselinesAvisos() {
  (await cookies()).delete(DEMO_AVISO_BASELINE_COOKIE);
}

/** Leituras de material marcadas na sessão demo (0196) — mesma mecânica
 *  das lidas de notificação: cookie de refs, zera na troca de sessão. */
const DEMO_MAT_LIDOS_COOKIE = "demo_materiais_lidos";

export async function demoLidosMateriais(): Promise<Set<string>> {
  const raw = (await cookies()).get(DEMO_MAT_LIDOS_COOKIE)?.value;
  if (!raw) return new Set();
  try {
    const parsed: unknown = JSON.parse(raw);
    return new Set(
      Array.isArray(parsed)
        ? parsed.filter((x): x is string => typeof x === "string")
        : []
    );
  } catch {
    return new Set();
  }
}

export async function marcarDemoMaterialLido(ref: string) {
  const lidos = await demoLidosMateriais();
  lidos.add(ref);
  (await cookies()).set(
    DEMO_MAT_LIDOS_COOKIE,
    JSON.stringify([...lidos].slice(-DEMO_LIDAS_MAX)),
    await demoCookieOpts()
  );
}

export async function limparDemoMateriaisLidos() {
  (await cookies()).delete(DEMO_MAT_LIDOS_COOKIE);
}

/** Sessão de evals (runs criados + células dirigidas + lápides) — mesma
 *  regra das lidas: entra de novo, recomeça zerado. */
export async function limparDemoEval() {
  (await cookies()).delete(DEMO_EVAL_COOKIE);
}

/** Assinatura simulada do termo nesta sessão demo (o writer client é
 *  gravarTermoSimulado, shared.ts). Os espelhos leem daqui pra virar a
 *  pendência da persona em "assinado" com o snapshot que ela digitou. */
export async function demoTermoSimulado(): Promise<TermoSimulado | null> {
  const raw = (await cookies()).get(DEMO_TERMO_COOKIE)?.value;
  if (!raw) return null;
  try {
    const t = JSON.parse(decodeURIComponent(raw)) as TermoSimulado;
    return t?.papel && t?.nome && t?.civis && t?.em ? t : null;
  } catch {
    return null;
  }
}

/** Estado de sessão como as lidas: zerada na entrada da demo e na saída —
 *  trocar de papel mantém (a assinatura é da persona, não do papel ativo). */
export async function limparTermoSimulado() {
  (await cookies()).delete(DEMO_TERMO_COOKIE);
}

export async function limparDemo() {
  const store = await cookies();
  store.delete(DEMO_ROLE_COOKIE);
  store.delete(DEMO_LIDAS_COOKIE);
  store.delete(DEMO_AVISO_BASELINE_COOKIE);
  store.delete(DEMO_TERMO_COOKIE);
  store.delete(DEMO_MAT_LIDOS_COOKIE);
  for (const papel of DEMO_ROLES) store.delete(demoGradeObCookie(papel));
  await limparDemoEval();
  await resetarOnboardingDemo();
}
