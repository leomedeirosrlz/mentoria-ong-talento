"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { type EmailOtpType } from "@supabase/supabase-js";
import { CircleNotch, SignIn, WarningCircle } from "@phosphor-icons/react";
import { createAuthClient } from "@/lib/supabase/client";
import { limparCookiesDemo } from "@/lib/demo/shared";
import { erroOauthDeExchange } from "@/lib/login-erros";
import { gravarUltimoMetodoClient } from "@/lib/ultimo-metodo";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/logo";

// /auth/confirm sem ?h=: o link não prova que foi pedido nesta aba, então o
// token só é consumido depois do gesto explícito — um GET que já plantasse a
// sessão deixaria um link alheio logar a vítima no navegador dela (fixação).
// O mesmo gesto serve pro link de troca de e-mail (type=email_change): o
// verifyOtp aplica a mudança e cria a sessão aqui — a copy acompanha.
// Exceção: retorno OAuth PKCE (`origemOauth`), onde o code só troca se o
// cookie `code_verifier` deste mesmo navegador estiver presente.
export function ConfirmarAqui({
  code,
  tokenHash,
  type,
  next,
  origemOauth = false,
}: {
  code: string | null;
  tokenHash: string | null;
  type: EmailOtpType | null;
  next: string;
  origemOauth?: boolean;
}) {
  const router = useRouter();
  const supabase = useMemo(() => createAuthClient(), []);
  const [entrando, setEntrando] = useState(false);
  const [falhou, setFalhou] = useState(false);
  const oauthRodou = useRef(false);
  const trocaEmail = type === "email_change";

  useEffect(() => {
    if (!origemOauth || !code || oauthRodou.current) return;
    oauthRodou.current = true;
    // erro do exchange mapeado no central (login-erros): expirado/usado,
    // rede e o resto viram ?erro= distintos — antes tudo caía em ?erro=google
    const voltarComErro = (e: unknown) => {
      router.replace(
        `/login?erro=${erroOauthDeExchange(e)}&next=${encodeURIComponent(next)}`
      );
    };
    void (async () => {
      try {
        const { data, error } = await supabase.auth.exchangeCodeForSession(code);
        if (error || !data.session) {
          voltarComErro(error);
          return;
        }
        limparCookiesDemo();
        gravarUltimoMetodoClient("google");
        router.replace(next);
      } catch (e) {
        voltarComErro(e);
      }
    })();
  }, [origemOauth, code, supabase, router, next]);

  if (origemOauth) {
    return (
      <div className="min-h-[100dvh] grid place-items-center bg-background px-4 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))]">
        <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
          <CircleNotch size={16} className="animate-spin shrink-0" aria-hidden="true" />
          Entrando com Google…
        </p>
      </div>
    );
  }

  async function entrar() {
    setEntrando(true);
    try {
      // o client do browser persiste a sessão aqui — é o gesto que faltava
      // no GET. pkce sem verifier (link pedido em outro navegador) falha e
      // cai no card de link inválido
      const { data, error } = code
        ? await supabase.auth.exchangeCodeForSession(code)
        : await supabase.auth.verifyOtp({
            type: type!,
            token_hash: tokenHash!,
          });
      if (error || !data.session) {
        setFalhou(true);
        return;
      }
      limparCookiesDemo();
      // gesto do magic link (ou troca de e-mail) deu sessão aqui — o método
      // de entrada foi o link
      if (!trocaEmail) gravarUltimoMetodoClient("link");
      // primeiro acesso passa pelo onboarding de senha, senão vai pro destino
      const meta = data.session.user.user_metadata;
      const resolveuSenha = !!meta?.senha_em || !!meta?.senha_dispensada;
      router.replace(
        resolveuSenha ? next : `/auth/definir-senha?next=${encodeURIComponent(next)}`
      );
    } catch {
      setFalhou(true);
    } finally {
      setEntrando(false);
    }
  }

  if (falhou) {
    return (
      <div className="min-h-[100dvh] grid place-items-center bg-background px-4 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))]">
        <div className="max-w-xs text-center">
          <Logo className="mx-auto mb-6" />
          <div
            role="alert"
            className="mx-auto grid size-10 place-items-center rounded-full bg-destructive/10 text-destructive"
          >
            <WarningCircle size={20} weight="bold" aria-hidden="true" />
          </div>
          <p className="mt-4 font-semibold">Link inválido ou expirado</p>
          <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
            Peça um novo link pra entrar. Se precisar de ajuda, escreva para
            mentoria@realiza.vc.
          </p>
          <Button
            type="button"
            className="mt-5 w-full"
            onClick={() => router.replace("/login")}
          >
            Pedir novo link
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] grid place-items-center bg-background px-4 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))]">
      <div className="max-w-xs text-center">
          <Logo className="mx-auto mb-6" />
        <div className="mx-auto grid size-10 place-items-center rounded-full bg-muted text-foreground">
          <SignIn size={20} weight="bold" aria-hidden="true" />
        </div>
        <p className="mt-4 font-semibold">
          {trocaEmail ? "Confirmar novo e-mail" : "Entrar neste navegador?"}
        </p>
        <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
          {trocaEmail
            ? "Ao continuar, o e-mail da sua conta passa a ser o novo endereço e a sessão é criada neste navegador."
            : "Ao continuar, a sessão é criada aqui. Se você pediu este link em outro navegador ou app de e-mail, volte pra página que fez o pedido. Ela entra sozinha."}
        </p>
        <Button
          type="button"
          className="mt-5 w-full"
          disabled={entrando}
          onClick={() => void entrar()}
        >
          {entrando ? (
            <span className="flex items-center justify-center gap-2">
              <CircleNotch size={15} className="animate-spin" aria-hidden="true" />
              Entrando…
            </span>
          ) : trocaEmail ? (
            "Confirmar troca de e-mail"
          ) : (
            "Entrar neste navegador"
          )}
        </Button>
        <a
          href="/login"
          className="mt-2 inline-flex min-h-11 items-center text-sm text-muted-foreground underline underline-offset-2 transition-colors hover:text-foreground"
        >
          Voltar para o login
        </a>
      </div>
    </div>
  );
}
