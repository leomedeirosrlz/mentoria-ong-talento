"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CircleNotch, WarningCircle } from "@phosphor-icons/react";
import { createAuthClient } from "@/lib/supabase/client";
import { limparCookiesDemo } from "@/lib/demo/shared";
import { avisarSenhaAlterada } from "@/lib/actions-conta";
import { pathInterno, sessaoFresca } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { FadeTroca } from "@/components/ui/etapa";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import { Logo } from "@/components/logo";

export function DefinirSenhaForm() {
  const [senha, setSenha] = useState("");
  const [confirmacao, setConfirmacao] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  // campo que errou; null = erro geral (rede, servidor)
  const [campoErro, setCampoErro] = useState<"senha" | "confirmacao" | null>(
    null
  );
  const [loading, setLoading] = useState(false);
  // recovery = veio do link "esqueci a senha" (#type=recovery): muda o
  // título e some o "pular" — quem pediu reset quer a senha, não onboarding
  const [recovery, setRecovery] = useState(false);
  const [fase, setFase] = useState<"carregando" | "ok" | "expirada">("carregando");
  const router = useRouter();
  const params = useSearchParams();
  const supabase = useMemo(() => createAuthClient(), []);

  const next = params.get("next");
  const destino = pathInterno(next) ?? "/";

  // /auth/* é rota pública pro middleware — a página só faz sentido com a
  // sessão que o link acabou de criar. Dois caminhos chegam aqui: o magic
  // link (sessão já depositada pelo handoff) e o recovery do "esqueci a
  // senha" (link implícito traz #access_token no hash — consome antes de
  // medir frescor; o iat do token mintado no clique passa no gate). Sem
  // sessão, volta pro login; sessão velha demais não vira credencial nova.
  useEffect(() => {
    async function entrar() {
      const hash = window.location.hash;
      if (hash.length > 1) {
        const p = new URLSearchParams(hash.slice(1));
        const accessToken = p.get("access_token");
        const refreshToken = p.get("refresh_token");
        const linkQueimado = p.get("error") ?? p.get("error_code");
        const ehRecovery = p.get("type") === "recovery";
        setRecovery(ehRecovery);
        // tira os tokens da barra de endereço em qualquer desfecho
        window.history.replaceState(
          null,
          "",
          window.location.pathname + window.location.search
        );
        if (linkQueimado) {
          setFase("expirada");
          return;
        }
        // só recovery pode plantar sessão aqui — um magiclink solto nesta
        // rota fixaria a conta de quem gerou o link no browser de quem
        // abriu (mesmo guard do ?h= no /login)
        if (accessToken && refreshToken && ehRecovery) {
          const { error } = await supabase.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
          });
          if (error) {
            setFase("expirada");
            return;
          }
        }
      }
      const { data } = await supabase.auth.getSession();
      if (!data.session) router.replace("/login");
      else {
        // sessão real confirmada — sai da demo
        limparCookiesDemo();
        setFase(sessaoFresca(data.session) ? "ok" : "expirada");
      }
    }
    void entrar();
  }, [supabase, router]);

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    if (senha.length < 8) {
      setErro("A senha precisa de pelo menos 8 caracteres.");
      setCampoErro("senha");
      document.getElementById("senha")?.focus();
      return;
    }
    if (senha !== confirmacao) {
      setErro("As duas senhas estão diferentes. Digite de novo.");
      setCampoErro("confirmacao");
      document.getElementById("confirmacao")?.focus();
      return;
    }
    setLoading(true);
    setErro(null);
    setCampoErro(null);
    try {
      // a sessão pode ter envelhecido com o form aberto — revalida antes de
      // gravar a credencial
      const { data } = await supabase.auth.getSession();
      if (!sessaoFresca(data.session)) {
        setFase("expirada");
        return;
      }
      const { error } = await supabase.auth.updateUser({
        password: senha,
        data: { senha_em: new Date().toISOString() },
      });
      if (error) {
        setErro(
          error.code === "weak_password"
            ? "Senha fraca: combine letras e números."
            : "Não foi possível salvar a senha. Tente de novo."
        );
      } else {
        // aviso "senha alterada" pro e-mail da conta — await porque o push
        // abortaria um POST solto; a action nunca lança
        await avisarSenhaAlterada();
        router.push(destino);
      }
    } catch {
      setErro("Sem conexão. Tente de novo.");
    } finally {
      setLoading(false);
    }
  }

  // pular: marca pra não cobrar de novo — a senha continua definível no
  // perfil. No recovery o botão não existe (quem pediu reset não pula).
  // Se a marca falhar NÃO entra: entrar sem gravar senha_dispensada faz a
  // tela voltar no próximo login — um loop de onboarding que parecia bug
  async function pular() {
    setLoading(true);
    setErro(null);
    try {
      const { error } = await supabase.auth.updateUser({
        data: { senha_dispensada: true },
      });
      if (error) {
        setErro("Não foi possível salvar sua escolha. Tente de novo.");
        return;
      }
      router.push(destino);
    } catch {
      setErro("Sem conexão. Tente de novo.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-[100dvh] grid place-items-center bg-background px-4 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))]">
      <div className="w-full max-w-sm">
        <div className="mb-8">
          <Logo size="xl" />
          <h1 className="text-lg font-semibold tracking-tight mt-3">
            {recovery ? "Redefina sua senha" : "Crie sua senha"}
          </h1>
        </div>

        {/* troca de estado do kit: o painel entrante recebe o foco — menos o
            form, que já tem autoFocus próprio no campo de senha */}
        <FadeTroca chave={fase} foco={fase !== "ok"}>
          {fase === "expirada" ? (
            <div className="rounded-xl bg-card shadow-[var(--shadow-border)] p-6">
              <div className="grid size-10 place-items-center rounded-full bg-destructive/10 text-destructive">
                <WarningCircle size={20} weight="bold" aria-hidden="true" />
              </div>
              <p className="mt-4 font-medium">
                {recovery ? "Link expirado" : "Peça um novo link"}
              </p>
              <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
                {recovery
                  ? "O link de redefinição expira e só vale uma vez. Pra pedir outro, vá pra tela de entrar, escolha “Senha” e toque em “Esqueci a senha”."
                  : "Por segurança, peça um novo link de acesso e defina a senha logo em seguida."}
              </p>
              <Button
                type="button"
                className="mt-5 w-full"
                onClick={() => router.push("/login")}
              >
                Ir para o login
              </Button>
            </div>
          ) : fase === "ok" ? (
            <form
              onSubmit={salvar}
              noValidate
              className="rounded-xl bg-card shadow-[var(--shadow-border)] p-6 space-y-4"
            >
              <div className="space-y-2">
                <Label htmlFor="senha">
                  {recovery ? "Nova senha" : "Senha"}
                </Label>
                <PasswordInput
                  id="senha"
                  required
                  minLength={8}
                  autoFocus
                  autoComplete="new-password"
                  aria-describedby={
                    campoErro === "senha" ? "senha-hint senha-erro" : "senha-hint"
                  }
                  aria-invalid={campoErro === "senha" || undefined}
                  value={senha}
                  onChange={(e) => setSenha(e.target.value)}
                />
                <p id="senha-hint" className="text-xs text-muted-foreground">
                  Pelo menos 8 caracteres, com letras e números. Entrar pelo
                  link de e-mail continua funcionando.
                </p>
                {campoErro === "senha" && (
                  <p id="senha-erro" role="alert" className="text-sm text-destructive">
                    {erro}
                  </p>
                )}
              </div>
              <div className="space-y-2">
                <Label htmlFor="confirmacao">Confirmar senha</Label>
                <PasswordInput
                  id="confirmacao"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  aria-describedby={
                    campoErro === "confirmacao" ? "senha-erro" : undefined
                  }
                  aria-invalid={campoErro === "confirmacao" || undefined}
                  value={confirmacao}
                  onChange={(e) => setConfirmacao(e.target.value)}
                />
                {campoErro === "confirmacao" && (
                  <p id="senha-erro" role="alert" className="text-sm text-destructive">
                    {erro}
                  </p>
                )}
              </div>

              {erro && !campoErro && (
                <p role="alert" className="text-sm text-destructive">
                  {erro}
                </p>
              )}

              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? "Salvando…" : "Salvar senha e entrar"}
              </Button>
              {!recovery && (
                <Button
                  type="button"
                  variant="link"
                  size="sm"
                  className="w-full"
                  disabled={loading}
                  onClick={() => void pular()}
                >
                  Prefiro entrar só pelo link
                </Button>
              )}
            </form>
          ) : (
            <div className="rounded-xl bg-card shadow-[var(--shadow-border)] p-6">
              <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
                <CircleNotch size={14} className="animate-spin shrink-0" aria-hidden="true" />
                Confirmando acesso…
              </p>
            </div>
          )}
        </FadeTroca>
      </div>
    </div>
  );
}
