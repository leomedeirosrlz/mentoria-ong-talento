"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { X } from "@phosphor-icons/react";
import { responderPlano } from "@/lib/actions-plano";
import { toast } from "@/lib/toast";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

/** "Não serve pra mim" das homes (REALIZA-520): o mesmo gesto do card da
 *  ficha — o gesto encerra o plano e um acordo novo pode nascer
 *  por plano_propor. Outline pra não competir com o CTA primário.
 *  QA 25/11: como o gesto encerra o combinado, pede confirmação antes
 *  do POST — mesmo diálogo do card. */
export function PlanoContestarButton({
  planoId,
  duplaId,
}: {
  planoId: string;
  duplaId?: string | null;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [confirmando, setConfirmando] = useState(false);
  // resposta dada nesta sessão trava o botão — o revalidate demora um
  // tiquinho e o gesto não pode viajar duplicado
  const [respondido, setRespondido] = useState(false);

  const responder = () =>
    start(async () => {
      const r = await responderPlano(
        planoId,
        "contestar",
        undefined,
        duplaId ?? undefined
      ).catch(() => ({
        error: "Não consegui enviar. Confira a internet e toque de novo.",
      }));
      if ("error" in r) {
        toast.error(r.error);
        return;
      }
      setRespondido(true);
      toast.success("Plano encerrado. A outra pessoa da dupla recebe um aviso.");
      router.refresh();
    });

  if (respondido) return null;

  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        className="min-h-11 shrink-0 whitespace-nowrap px-2.5 text-muted-foreground md:pointer-fine:min-h-8"
        disabled={pending}
        onClick={() => setConfirmando(true)}
      >
        <X aria-hidden />
        {pending ? "Enviando..." : "Não serve pra mim"}
      </Button>
      <Dialog open={confirmando} onOpenChange={setConfirmando}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>Encerrar este plano?</DialogTitle>
          </DialogHeader>
          <DialogDescription className="leading-relaxed">
            O plano deixa de valer e a outra pessoa da dupla recebe um aviso.
            Depois, vocês podem combinar um plano novo.
          </DialogDescription>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setConfirmando(false)}
            >
              Voltar
            </Button>
            <Button
              variant="destructive"
              disabled={pending}
              onClick={() => {
                setConfirmando(false);
                responder();
              }}
            >
              Encerrar plano
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
