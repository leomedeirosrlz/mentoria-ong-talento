"use client";

import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FormSurface } from "@/components/form-surface";
import { EnderecoCivilFields } from "@/components/endereco-civil-fields";
import { BotaoLapis, Grupo } from "@/app/(app)/perfil/perfil-form";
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
  const formId = useId();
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
    <Grupo
      id={id}
      titulo={modo === "jovem" ? "Seu endereço" : "Endereço"}
      aberto={precisaConfirmar}
      resumo={resumo || "Não informado"}
      acao={
        <>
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
        <FormSurface
          open={open}
          onOpenChange={setOpen}
          size="xl"
          trigger={
            <BotaoLapis
              label={
                modo === "jovem" ? "Editar seu endereço" : "Editar endereço"
              }
              className="-my-1.5"
            />
          }
          titulo={modo === "jovem" ? "Seu endereço" : "Endereço"}
          descricao="Preencha o endereço brasileiro ou marque a opção de exterior. Esses dados não aparecem no perfil público."
          footer={
            <>
              <Button
                type="button"
                variant="ghost"
                onClick={() => setOpen(false)}
                className="h-10 w-full text-muted-foreground hover:text-foreground sm:h-9 sm:w-auto"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                form={formId}
                disabled={salvando}
                className="h-11 w-full rounded-xl px-4 font-semibold sm:h-9 sm:w-auto sm:rounded-lg"
              >
                {salvando ? "Salvando…" : "Salvar endereço"}
              </Button>
            </>
          }
        >
          <form id={formId} onSubmit={salvar} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <EnderecoCivilFields defaults={endereco} />
            </div>
          </form>
        </FormSurface>
        </>
      }
    >
      <p className="text-sm [overflow-wrap:anywhere]">{resumo || "Não informado"}</p>
      {endereco?.sem_cep_br === true && (
        <p className="mt-1 text-sm text-muted-foreground">Exterior (sem CEP BR)</p>
      )}
      <p className="mt-1 text-xs text-muted-foreground">
        {modo === "jovem"
          ? "Só a coordenação usa. Não aparece para colegas."
          : "Só a coordenação e o programa usam. Não aparece no seu perfil público."}
      </p>

      {precisaConfirmar && (
        <div className="mt-5 flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-center">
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
    </Grupo>
  );
}
