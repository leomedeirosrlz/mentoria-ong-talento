import { NextResponse } from "next/server";
import { demoRole } from "@/lib/demo/mode";
import { createClient } from "@/lib/supabase/server";
import { COOKIE_PUSH, rotuloAparelho, validarInscricao } from "@/lib/push/payload";

// Inscrição do Web Push da PRÓPRIA pessoa logada. Sem sessão não existe
// inscrição (nada de inscrição anônima). O dono sai do JWT (profile da
// sessão), nunca do corpo — e a RLS de push_subscriptions repete a regra
// no banco: cada um lê e escreve só as próprias linhas.

type Sessao =
  | { erro: NextResponse }
  | { supabase: Awaited<ReturnType<typeof createClient>>; profileId: string };

async function sessao(): Promise<Sessao> {
  // persona da demo não tem profile real — não há onde guardar inscrição
  if (await demoRole()) {
    return { erro: NextResponse.json({ error: "Indisponível na demonstração." }, { status: 403 }) };
  }
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const sub = claims?.claims?.sub as string | undefined;
  if (!sub) {
    return { erro: NextResponse.json({ error: "Sessão expirada. Entre de novo." }, { status: 401 }) };
  }
  const { data: perfil } = await supabase
    .from("profiles")
    .select("id")
    .eq("user_id", sub)
    .eq("ativo", true)
    .maybeSingle();
  if (!perfil) {
    return { erro: NextResponse.json({ error: "Conta sem acesso ativo." }, { status: 403 }) };
  }
  return { supabase, profileId: perfil.id };
}

export async function GET(request: Request) {
  const s = await sessao();
  if ("erro" in s) return s.erro;
  const endpoint = new URL(request.url).searchParams.get("endpoint");
  if (!endpoint) return NextResponse.json({ inscrita: false });
  const { data } = await s.supabase
    .from("push_subscriptions")
    .select("id")
    .eq("endpoint", endpoint)
    .eq("user_id", s.profileId)
    .maybeSingle();
  return NextResponse.json({ inscrita: !!data });
}

export async function POST(request: Request) {
  const s = await sessao();
  if ("erro" in s) return s.erro;
  let corpo: unknown;
  try {
    corpo = await request.json();
  } catch {
    return NextResponse.json({ error: "Inscrição inválida." }, { status: 400 });
  }
  const inscricao = validarInscricao(corpo);
  if (!inscricao) {
    return NextResponse.json({ error: "Inscrição inválida." }, { status: 400 });
  }
  // upsert pelo endpoint: o mesmo navegador reinscrito só renova as chaves.
  // Endpoint que já é de OUTRA conta não é tomado — a RLS barra o update
  // (linha invisível pra quem não é dono) e a resposta é 409
  const { data, error } = await s.supabase
    .from("push_subscriptions")
    .upsert(
      {
        user_id: s.profileId,
        endpoint: inscricao.endpoint,
        p256dh: inscricao.keys.p256dh,
        auth: inscricao.keys.auth,
        user_agent: rotuloAparelho(request.headers.get("user-agent")),
        updated_at: new Date().toISOString(),
      },
      { onConflict: "endpoint" }
    )
    .select("id")
    .single();
  if (error || !data) {
    if (error?.code === "42501" || error?.code === "23505" || error?.code === "PGRST116") {
      return NextResponse.json(
        {
          error:
            "Este navegador já recebe avisos de outra conta. Entre nela e desative, ou use outro navegador.",
        },
        { status: 409 }
      );
    }
    console.error("push inscrição: falha ao salvar", { code: error?.code ?? null });
    return NextResponse.json({ error: "Não foi possível ativar os avisos agora." }, { status: 500 });
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE_PUSH, data.id, {
    httpOnly: true,
    sameSite: "lax",
    secure: new URL(request.url).protocol === "https:",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
  return res;
}

export async function DELETE(request: Request) {
  const s = await sessao();
  if ("erro" in s) return s.erro;
  let endpoint: unknown;
  try {
    endpoint = ((await request.json()) as { endpoint?: unknown }).endpoint;
  } catch {
    endpoint = null;
  }
  if (typeof endpoint !== "string" || !endpoint) {
    return NextResponse.json({ error: "Inscrição inválida." }, { status: 400 });
  }
  const { error } = await s.supabase
    .from("push_subscriptions")
    .delete()
    .eq("endpoint", endpoint)
    .eq("user_id", s.profileId);
  if (error) {
    console.error("push inscrição: falha ao remover", { code: error.code ?? null });
    return NextResponse.json({ error: "Não foi possível desativar os avisos agora." }, { status: 500 });
  }
  const res = new NextResponse(null, { status: 204 });
  res.cookies.set(COOKIE_PUSH, "", { path: "/", maxAge: 0 });
  return res;
}
