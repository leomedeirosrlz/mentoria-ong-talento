"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { EnderecoCivilFields } from "@/components/endereco-civil-fields";
import { BotaoLapis } from "@/app/(app)/perfil/perfil-form";
import {
  confirmarMeuCadastro,
  salvarMeuEnderecoCivil,
} from "@/lib/actions-cadastro";
import {
  enderecoCivilCompleto,
  formatarEnderecoResumo,
} from "@/lib/endereco-civil";
import { toast } from "@/lib/toast";
import type { Endereco } from "@/lib/types";

/** Seção fixa de endereço civil. O cartão nunca expõe RG/CPF/responsável:
 *  o servidor passa só o subobjeto de endereço e o modal edita só ele. */
export function EnderecoCivilSecao({
  endereco,
  modo,
  precisaConfirmar,
  id = "endereco",
}: {
  endereco: Endereco | null;
  modo: "adulto" | "jovem";
  precisaConfirmar?: boolean;
  id?: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const completo = enderecoCivilCompleto(endereco);
  const resumo = formatarEnderecoResumo(endereco);

  async function salvar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSalvando(true);
    try {
      const res = await salvarMeuEnderecoCivil(new FormData(e.currentTarget));
      if ("error" in res) {
        toast.error(res.error);
        return;
      }
      toast.success("Endereço salvo.");
      setOpen(false);
      router.refresh();
    } catch {
      toast.error("Sem conexão. Tente de novo.");
    } finally {
      setSalvando(false);
    }
  }

  async function confirmar() {
    setConfirmando(true);
    try {
      const res = await confirmarMeuCadastro();
      if ("error" in res) {
        toast.error(res.error);
        return;
      }
      toast.success("Cadastro confirmado.");
      router.refresh();
    } catch {
      toast.error("Sem conexão. Tente de novo.");
    } finally {
      setConfirmando(false);
    }
  }

  return (
    <section
      id={id}
      className="scroll-mt-20 rounded-xl bg-card p-6 shadow-[var(--shadow-border)]"
    >
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold">
              {modo === "jovem" ? "Seu endereço" : "Endereço"}
            </h2>
            {completo ? (
              <Badge className="bg-[var(--ok)]/15 font-normal text-[var(--ok-text)]">
                completo
              </Badge>
            ) : (
              <Badge
                variant="outline"
                className="border-[var(--warn)]/60 font-normal text-[var(--warn-text)]"
              >
                pendente
              </Badge>
            )}
            {endereco?.sem_cep_br === true && (
              <Badge variant="secondary" className="font-normal">
                Exterior (sem CEP BR)
              </Badge>
            )}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {modo === "jovem"
              ? "Seu endereço pessoal, usado pela coordenação. Não aparece para colegas e não altera os dados do responsável."
              : "Seu endereço civil, usado pela coordenação e pelo programa. Não aparece no seu perfil público."}
          </p>
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger
            render={
              <BotaoLapis
                label={
                  modo === "jovem" ? "Editar seu endereço" : "Editar endereço"
                }
                className="-mr-1.5 -my-1.5"
              />
            }
          />
          <DialogContent size="xl">
            <DialogHeader>
              <DialogTitle>
                {modo === "jovem" ? "Seu endereço" : "Endereço"}
              </DialogTitle>
              <DialogDescription>
                Preencha o endereço brasileiro ou marque a opção de exterior.
                Esses dados não aparecem no perfil público.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={salvar} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <EnderecoCivilFields defaults={endereco} />
              </div>
              <DialogFooter sticky>
                <DialogClose render={<Button type="button" variant="outline" />}>
                  Cancelar
                </DialogClose>
                <Button type="submit" disabled={salvando}>
                  {salvando ? "Salvando…" : "Salvar endereço"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <dl className="mt-4 space-y-4">
        <div className="flex items-start gap-3">
          <div className="flex min-w-0 flex-1 flex-col gap-0.5 text-sm">
            <dt className="min-w-0 text-muted-foreground [overflow-wrap:anywhere]">
              Endereço
            </dt>
            <dd className="min-w-0 flex-1 whitespace-pre-wrap [overflow-wrap:anywhere]">
              {resumo || "Não informado"}
            </dd>
          </div>
        </div>
      </dl>

      {precisaConfirmar && (
        <div className="mt-5 flex flex-col gap-3 rounded-lg border border-border bg-muted/30 px-3.5 py-3 sm:flex-row sm:items-center">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">Confirme seus dados</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              A coordenação já preencheu parte do cadastro. Confira e confirme
              quando estiver tudo certo.
            </p>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={confirmando}
            onClick={confirmar}
            className="shrink-0"
          >
            {confirmando ? "Confirmando…" : "Está tudo certo, confirmar"}
          </Button>
        </div>
      )}
    </section>
  );
}
