"use client";

import { CaretRight } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { DialogoEmail, DialogoSenha } from "@/app/(app)/perfil/perfil-form";
import { SignOutButton } from "@/components/signout-button";
import { TemaToggle } from "@/components/tema-toggle";
import { Switch } from "@/components/ui/switch";
import { setContatoCompartilhado } from "@/lib/actions-jovem";
import type { Tema } from "@/lib/tema";
import { toast } from "@/lib/toast";

const LINHA =
  "flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-md py-2 text-left text-sm outline-none transition-colors hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring";

/** Conta e privacidade num cartão de linhas. A frase sob a chave fica porque
 *  é consentimento (0076). Sem WhatsApp na ficha, a chave aparece desligada e
 *  explicada, nunca escondida. */
export function ContaJovem({
  email,
  tema,
  compartilhado,
  temWhatsapp,
}: {
  email: string;
  tema: Tema;
  /** jovem_perfil.contato_compartilhado */
  compartilhado: boolean;
  /** a view compartilha mentorados.whatsapp (a ficha): sem ele não há efeito */
  temWhatsapp: boolean;
}) {
  const [ligado, setLigado] = useState(compartilhado);
  const [pending, start] = useTransition();
  const router = useRouter();

  function alternar(v: boolean) {
    const anterior = ligado;
    setLigado(v); // otimista: o banco é a fronteira, desfaz em erro
    start(async () => {
      try {
        const r = await setContatoCompartilhado(v);
        if (r.error) {
          setLigado(anterior);
          toast.error(r.error);
        } else {
          toast.success(
            v
              ? "Seu WhatsApp agora aparece pros colegas da turma."
              : "Seu WhatsApp voltou a ficar só com a equipe."
          );
          router.refresh();
        }
      } catch {
        setLigado(anterior);
        toast.error("Sem conexão. Tente de novo.");
      }
    });
  }

  return (
    <section className="divide-y divide-border/60 rounded-xl bg-card px-4 pt-3 pb-1 shadow-[var(--shadow-border)] sm:px-6">
      <div className="flex items-center justify-between gap-3 pb-1">
        <h2 className="text-lg font-semibold tracking-tight">Conta e privacidade</h2>
        <SignOutButton variant="outline" size="sm" iconSize={15} formClassName="contents" />
      </div>
      <DialogoEmail
        email={email}
        trigger={
          <button type="button" className={LINHA}>
            <span className="shrink-0">E-mail</span>
            <span className="min-w-0 flex-1 text-right text-muted-foreground [overflow-wrap:anywhere]">
              {email}
            </span>
            <CaretRight size={14} aria-hidden className="shrink-0 text-muted-foreground" />
          </button>
        }
      />
      <DialogoSenha
        email={email}
        trigger={
          <button type="button" className={LINHA}>
            <span className="flex-1">Senha</span>
            <CaretRight size={14} aria-hidden className="shrink-0 text-muted-foreground" />
          </button>
        }
      />
      <label className="flex min-h-14 cursor-pointer items-center justify-between gap-3 py-2">
        <span className="min-w-0">
          <span className="block text-sm">WhatsApp visível para colegas</span>
          <span className="block text-xs text-muted-foreground">
            {temWhatsapp
              ? "Colegas da sua turma veem seu número em Pessoas."
              : "Seu cadastro ainda não tem WhatsApp. Quando tiver, essa opção passa a valer."}
          </span>
        </span>
        <Switch
          checked={ligado}
          onCheckedChange={alternar}
          disabled={pending || !temWhatsapp}
          aria-label="WhatsApp visível para colegas"
        />
      </label>
      {/* na coluna estreita do computador o nome vai para cima das opções */}
      <div className="flex items-center justify-between gap-2 py-2 lg:flex-col lg:items-start">
        <p className="min-w-0 text-sm">Aparência</p>
        <TemaToggle tema={tema} />
      </div>
    </section>
  );
}
