"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "@/lib/toast";
import { CircleNotch, Pause, Play, Trash } from "@phosphor-icons/react";
import { excluirFormulario, setFormularioAtivo } from "@/lib/forms/actions";
import { ConfirmDeleteButton } from "@/components/confirm-delete-button";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

/** Ação do header da ficha: encerrar/reativar o form. Encerrar corta a
 *  resposta de todo link vivo, então confirma antes; reativar desfaz. */
export function FormularioAcoes({
  id,
  ativo,
  pendentes,
}: {
  id: string;
  ativo: boolean;
  /** links que ainda esperam resposta */
  pendentes: number;
}) {
  const [aberto, setAberto] = useState(false);
  const [pending, start] = useTransition();
  const router = useRouter();

  function alternar() {
    start(async () => {
      const r = await setFormularioAtivo(id, !ativo);
      if (r.error) {
        toast.error(r.error);
        return;
      }
      setAberto(false);
      toast.success(ativo ? "Formulário encerrado." : "Formulário reativado.");
      router.refresh();
    });
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={pending}
        onClick={() => (ativo ? setAberto(true) : alternar())}
      >
        {pending && !aberto ? (
          <CircleNotch className="animate-spin" aria-hidden />
        ) : ativo ? (
          <Pause aria-hidden />
        ) : (
          <Play aria-hidden />
        )}
        {ativo ? "Encerrar formulário" : "Reativar formulário"}
      </Button>
      <Dialog open={aberto} onOpenChange={setAberto}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>Encerrar o formulário?</DialogTitle>
          </DialogHeader>
          <DialogDescription className="leading-relaxed">
            Os links param de aceitar resposta agora.
            {pendentes > 0 &&
              ` ${pendentes === 1 ? "1 link ainda espera" : `${pendentes} links ainda esperam`} resposta.`}{" "}
            Dá pra reativar depois.
          </DialogDescription>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAberto(false)}>
              Voltar
            </Button>
            <Button disabled={pending} onClick={alternar}>
              {pending && <CircleNotch className="animate-spin" aria-hidden />}
              Encerrar formulário
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Excluir mora na zona de perigo no fim da ficha — destrutivo não é CTA
 *  de primeiro nível (o cascade apaga links e respostas; o dialog avisa).
 *  Form oficial (sistema, 0042) nem renderiza isto: o trigger do banco
 *  barra mesmo, esconder evita o beco sem saída. */
export function FormularioExcluir({
  id,
  titulo,
  links,
  respostas,
}: {
  id: string;
  titulo: string;
  links: number;
  respostas: number;
}) {
  return (
    <ConfirmDeleteButton
      titulo={`Excluir "${titulo}"?`}
      descricao={`Apaga o formulário, ${links} ${links === 1 ? "link" : "links"} e ${respostas} ${respostas === 1 ? "resposta recebida" : "respostas recebidas"}. Não dá pra desfazer.`}
      sucesso="Formulário excluído."
      acao="Excluir formulário"
      onConfirm={() => excluirFormulario(id)}
      trigger={
        <Button variant="outline" size="sm" className="text-destructive">
          <Trash aria-hidden />
          Excluir formulário
        </Button>
      }
    />
  );
}
