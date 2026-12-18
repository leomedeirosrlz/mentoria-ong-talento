"use client";

// Consentimento OAuth do servidor MCP (Authorization Path do Supabase
// Auth): o GoTrue manda o navegador pra cá com ?authorization_id=… e
// esta página aprova/nega com o login que a pessoa já tem no app.
// Sem sessão, o retorno pro /login carrega o destino completo em
// ?next= — o fluxo de login existente (senha/magic link) devolve pra
// cá depois de entrar, sem perder o authorization_id.
import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import type { OAuthAuthorizationDetails } from "@supabase/supabase-js";
import { createAuthClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";

export function ConsentForm() {
  const params = useSearchParams();
  const router = useRouter();
  // createAuthClient (nunca-demo), nunca o createClient demo-aware:
  // com o cookie demo_role o stub não tem auth.oauth e o consentimento
  // travava em "Carregando" — aqui quem fala é sempre o Auth real
  const supabase = useMemo(() => createAuthClient(), []);
  const authorizationId =
    params.get("authorization_id") ?? params.get("authorizationId") ?? "";

  const [detalhes, setDetalhes] = useState<OAuthAuthorizationDetails | null>(
    null
  );
  const [erro, setErro] = useState<string | null>(null);
  const [processando, setProcessando] = useState(false);

  useEffect(() => {
    let cancelado = false;
    (async () => {
      if (!authorizationId) {
        setErro(
          "Link de autorização inválido ou expirado. Volte ao cliente MCP e tente conectar de novo."
        );
        return;
      }
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) {
        const retorno = `/oauth/consent?authorization_id=${encodeURIComponent(authorizationId)}`;
        router.replace(`/login?next=${encodeURIComponent(retorno)}`);
        return;
      }
      const { data, error } = await supabase.auth.oauth.getAuthorizationDetails(
        authorizationId
      );
      if (cancelado) return;
      if (error || !data) {
        setErro(
          "Não consegui carregar os dados desta autorização. Volte ao cliente MCP e tente conectar de novo."
        );
        return;
      }
      // já consentido antes: o GoTrue devolve o redirect pronto com o
      // code — seguir direto pro cliente, sem tela de consentimento
      if ("redirect_url" in data) {
        window.location.href = data.redirect_url;
        return;
      }
      setDetalhes(data);
    })();
    return () => {
      cancelado = true;
    };
  }, [authorizationId, router, supabase]);

  async function decidir(aprovar: boolean) {
    setProcessando(true);
    setErro(null);
    try {
      const { data, error } = aprovar
        ? await supabase.auth.oauth.approveAuthorization(authorizationId, {
            skipBrowserRedirect: true,
          })
        : await supabase.auth.oauth.denyAuthorization(authorizationId, {
            skipBrowserRedirect: true,
          });
      if (error || !data) {
        setErro(
          aprovar
            ? "Não consegui autorizar o acesso. Tente de novo; se continuar, volte ao cliente MCP e reconecte."
            : "Não consegui registrar a recusa. Tente de novo."
        );
        setProcessando(false);
        return;
      }
      window.location.href = data.redirect_url;
    } catch {
      setErro("Algo saiu do ar no meio do caminho. Tente de novo.");
      setProcessando(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center px-5 py-10">
      <p className="text-2xl font-black italic tracking-tight">
        REALIZA<span className="text-[var(--role-mentorado)]">.</span>VC
      </p>
      <div className="mt-6 rounded-xl bg-card p-6 shadow-[var(--shadow-border)]">
        {erro ? (
          <>
            <h1 className="text-lg font-semibold tracking-tight">
              Autorização não carregou
            </h1>
            <p role="alert" className="mt-3 text-sm text-muted-foreground">
              {erro}
            </p>
          </>
        ) : !detalhes ? (
          <p role="status" className="text-sm text-muted-foreground">
            Carregando…
          </p>
        ) : (
          <>
            <h1 className="text-lg font-semibold tracking-tight">
              Autorizar acesso ao {detalhes.client.name}?
            </h1>
            <p className="mt-3 text-sm text-muted-foreground">
              Este cliente (ex.: Claude) vai acessar o servidor MCP do
              Realiza <strong>com as suas permissões</strong> — só o que
              você já enxerga no app — enquanto durar a conexão.
            </p>
            <dl className="mt-4 space-y-2 text-sm">
              <div>
                <dt className="text-muted-foreground">Conta</dt>
                <dd className="font-medium">{detalhes.user.email}</dd>
              </div>
              {detalhes.scope ? (
                <div>
                  <dt className="text-muted-foreground">Escopos pedidos</dt>
                  <dd className="font-medium">{detalhes.scope}</dd>
                </div>
              ) : null}
            </dl>
            <div className="mt-6 flex gap-3">
              <Button
                type="button"
                variant="outline"
                className="flex-1"
                disabled={processando}
                onClick={() => decidir(false)}
              >
                Negar
              </Button>
              <Button
                type="button"
                className="flex-1"
                disabled={processando}
                onClick={() => decidir(true)}
              >
                Autorizar
              </Button>
            </div>
          </>
        )}
      </div>
    </main>
  );
}
