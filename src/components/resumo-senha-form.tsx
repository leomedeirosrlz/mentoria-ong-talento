"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CircleNotch, LockKey } from "@phosphor-icons/react";
import { desbloquearResumo } from "@/lib/actions-resumo";
import { Button } from "@/components/ui/button";
import { FadeTroca } from "@/components/ui/etapa";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";

/** Gate de senha do /resumo/<slug> (REALIZA-170). A verificação mora na
 *  RPC via server action — aqui é só o form. No sucesso o router.refresh()
 *  re-renderiza o server component já com o cookie httpOnly que a action
 *  gravou; o painel "abrindo" cobre a espera no lugar do reload seco. */
export function ResumoSenhaForm({ slug }: { slug: string }) {
  const router = useRouter();
  const [erro, setErro] = useState<string | null>(null);
  const [desbloqueado, setDesbloqueado] = useState(false);
  const [pendente, startTransition] = useTransition();

  function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const campo = e.currentTarget.elements.namedItem("senha") as HTMLInputElement;
    const senha = campo.value;
    if (!senha.trim()) {
      setErro("Digite a senha recebida da coordenação.");
      campo.focus();
      return;
    }
    setErro(null);
    startTransition(async () => {
      let r: Awaited<ReturnType<typeof desbloquearResumo>>;
      try {
        r = await desbloquearResumo(slug, senha.trim());
      } catch {
        setErro("Sem conexão. Confira a internet e tente de novo.");
        campo.focus();
        return;
      }
      if (r.ok) {
        // o refresh re-renderiza a rota com o cookie e mostra o relatório
        // (o form nunca recebe os dados) — o painel "abrindo" segura a
        // transição até a árvore nova chegar
        setDesbloqueado(true);
        router.refresh();
        return;
      }
      setErro(r.erro);
      campo.focus();
    });
  }

  // troca de estado do kit: o painel entrante recebe o foco — o submit
  // desmonta junto e o "abrindo" fica até o refresh trocar a árvore
  return (
    <FadeTroca chave={desbloqueado ? "abrindo" : "form"} foco>
      {desbloqueado ? (
        <div className="rounded-xl bg-card p-6 text-center shadow-[var(--shadow-border)] sm:p-8">
          <p
            role="status"
            className="flex items-center justify-center gap-2 text-sm text-muted-foreground"
          >
            <CircleNotch
              size={16}
              className="animate-spin shrink-0"
              aria-hidden
            />
            Abrindo o relatório…
          </p>
        </div>
      ) : (
        <div className="rounded-xl bg-card p-6 text-center shadow-[var(--shadow-border)] sm:p-8">
          <div className="mx-auto grid size-12 place-items-center rounded-full bg-muted text-muted-foreground">
            <LockKey size={24} aria-hidden />
          </div>
          <h1 className="mt-4 text-lg font-semibold">Relatório protegido</h1>
          <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
            Este resumo do Programa de Mentoria é compartilhado com uma senha. Digite a senha que a
            coordenação enviou junto com o link.
          </p>
          <form onSubmit={enviar} noValidate className="mx-auto mt-5 max-w-xs space-y-3 text-left">
            <div className="space-y-1.5">
              <Label htmlFor="resumo-senha">Senha do relatório</Label>
              <PasswordInput
                id="resumo-senha"
                name="senha"
                autoComplete="off"
                autoFocus
                required
                placeholder="xxxx-xxxx"
                autoCapitalize="none"
                aria-invalid={!!erro}
                aria-describedby={erro ? "resumo-senha-erro" : undefined}
              />
            </div>
            {erro && (
              <p id="resumo-senha-erro" role="alert" className="text-sm text-destructive">
                {erro}
              </p>
            )}
            <Button type="submit" className="w-full" disabled={pendente}>
              {pendente ? "Verificando…" : "Abrir relatório"}
            </Button>
          </form>
        </div>
      )}
    </FadeTroca>
  );
}
