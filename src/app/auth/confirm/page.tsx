import { type EmailOtpType, type Session } from "@supabase/supabase-js";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClientDescartavel } from "@/lib/supabase/server";
import { erroOauthDeQuery } from "@/lib/login-erros";
import { pathInterno } from "@/lib/utils";
import { Confirmado } from "../confirmado/confirmado";
import { ConfirmarAqui } from "./confirmar";

export const metadata: Metadata = {
  title: "Entrando",
};

export default async function ConfirmPage({
  searchParams,
}: {
  searchParams: Promise<{
    h?: string;
    next?: string;
    origem?: string;
    code?: string;
    token_hash?: string;
    type?: string;
    error?: string;
    error_description?: string;
    error_code?: string;
  }>;
}) {
  const {
    h,
    next: rawNext,
    origem,
    code,
    token_hash,
    type,
    error,
    error_description,
    error_code,
  } = await searchParams;
  // só caminhos internos — "//host" e "/\host" seriam open redirect
  const next = pathInterno(rawNext) ?? "/";
  const erroLink = `/login?erro=link-invalido&next=${encodeURIComponent(next)}`;
  const oauth = origem === "oauth";

  // retorno OAuth vem antes do ramo ?h=: o Google nunca manda h (o
  // redirectTo não o inclui), e um h colado à mão rotularia erro do Google
  // como "link inválido" e queimaria o nonce de outro pedido
  if (oauth) {
    if (error) {
      const codigoErro = erroOauthDeQuery(error, error_description, error_code);
      redirect(`/login?erro=${codigoErro}&next=${encodeURIComponent(next)}`);
    }
    // sem code e sem erro: retorno truncado/reaberto do histórico — é o
    // acesso do Google que expirou, não um magic link inválido
    if (!code) {
      redirect(`/login?erro=google-expirado&next=${encodeURIComponent(next)}`);
    }
    return (
      <ConfirmarAqui
        code={code}
        tokenHash={null}
        type={null}
        next={next}
        origemOauth
      />
    );
  }

  // com ?h= o link pertence à aba que pediu: consome o token num client que
  // não grava cookie nenhum e deposita os tokens no handoff — esta aba NUNCA
  // cria sessão (um redirect_to adulterado plantaria a conta de outra pessoa
  // neste navegador). O code_verifier do pkce chega pelos cookies do request.
  if (h) {
    const supabase = await createClientDescartavel();
    let session: Session | null = null;
    if (code) {
      const { data } = await supabase.auth.exchangeCodeForSession(code);
      session = data.session;
    } else if (token_hash && type) {
      const { data } = await supabase.auth.verifyOtp({
        type: type as EmailOtpType,
        token_hash,
      });
      session = data.session;
    }
    if (session?.access_token && session.refresh_token) {
      const { error } = await supabase.rpc("registrar_login_handoff", {
        p_nonce: h,
        p_access: session.access_token,
        p_refresh: session.refresh_token,
      });
      if (!error) return <Confirmado next={next} />;
    }
    // queimou no consumo ou no depósito — marca o nonce pra aba que pediu
    // parar de esperar e falha aqui
    await supabase.rpc("falhar_login_handoff", { p_nonce: h });
    redirect(erroLink);
  }

  // retorno de erro do provedor OAuth (cancelamento, allowlist ou falha) —
  // devolve ao /login com o motivo legível preservando o destino
  if (error) {
    const codigoErro = erroOauthDeQuery(error, error_description, error_code);
    redirect(`/login?erro=${codigoErro}&next=${encodeURIComponent(next)}`);
  }

  // sem ?h= não dá pra saber se o link foi pedido nesta aba — o token NÃO é
  // consumido no GET: a página pede um gesto explícito antes de plantar a
  // sessão neste navegador (o retorno OAuth PKCE, que exige o code_verifier
  // do próprio navegador, já saiu acima)
  const consumivel = Boolean(code) || Boolean(token_hash && type);
  if (!consumivel) redirect(erroLink);
  return (
    <ConfirmarAqui
      code={code ?? null}
      tokenHash={token_hash ?? null}
      type={(type ?? null) as EmailOtpType | null}
      next={next}
      origemOauth={false}
    />
  );
}
