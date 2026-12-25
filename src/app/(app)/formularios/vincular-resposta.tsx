"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "@/lib/toast";
import { CircleNotch, LinkSimple } from "@phosphor-icons/react";
import { vincularRespostaOrfa } from "@/lib/forms/actions";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { PessoaSelect } from "@/components/pessoa-select";

// "Vincular a um jovem" (REALIZA-16): a resposta de um link genérico legado
// (anônimo, pré-0116) ganha dest_mentorado_id — e a dupla DPP dele quando
// existe — sem tocar no payload. O picker é o PessoaSelect (REALIZA-391):
// a lista de mentorados carregada na página, filtrada pela busca fuzzy no
// popup (padrão nova-dupla-dialog — opções resolvidas no servidor, nada
// de busca assíncrona).

export function VincularResposta({
  linkId,
  formularioTitulo,
  respondidoEm,
  mentorados,
  open,
  onOpenChange,
}: {
  linkId: string;
  formularioTitulo: string;
  /** data da resposta — entra na confirmação pra coord saber o que está
   *  vinculando ("form + quando + quem") */
  respondidoEm: string | null;
  mentorados: { id: string; nome: string }[];
  /** controlado externamente (ex.: item de ⋯ menu — sem trigger próprio) */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const [interno, setInterno] = useState(false);
  const isOpen = open ?? interno;
  const setOpen = onOpenChange ?? setInterno;
  const [sel, setSel] = useState<string | null>(null);
  const [cobrou, setCobrou] = useState(false);
  const [pending, start] = useTransition();
  const router = useRouter();
  const escolhido = mentorados.find((m) => m.id === sel) ?? null;

  function confirmar() {
    if (!escolhido) {
      setCobrou(true);
      document.getElementById("vinculo-mentorado")?.focus();
      return;
    }
    start(async () => {
      const r = await vincularRespostaOrfa(linkId, escolhido.id);
      if (r.error) {
        toast.error(r.error);
        setOpen(false);
        router.refresh();
        return;
      }
      if (r.aviso) toast.warning(r.aviso);
      toast.success(`Resposta vinculada a ${escolhido.nome}.`);
      setOpen(false);
      setSel(null);
      router.refresh();
    });
  }

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) {
          setSel(null);
          setCobrou(false);
        }
      }}
    >
      {open === undefined && (
        <DialogTrigger
          render={<Button type="button" variant="outline" size="sm" />}
        >
          <LinkSimple aria-hidden />
          Vincular a um jovem
        </DialogTrigger>
      )}
      <DialogContent size="md">
        <DialogHeader>
          <DialogTitle>Vincular resposta a um jovem</DialogTitle>
          <DialogDescription>
            Esta resposta de “{formularioTitulo}”
            {respondidoEm
              ? `, de ${new Date(respondidoEm).toLocaleDateString("pt-BR")},`
              : ""}{" "}
            chegou por link genérico, sem identificação. Escolha de quem ela é.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2">
          <Label id="vinculo-mentorado-label">Jovem</Label>
          <PessoaSelect
            value={sel}
            onValueChange={setSel}
            itens={mentorados.map((m) => ({ value: m.id, label: m.nome }))}
            id="vinculo-mentorado"
            aria-labelledby="vinculo-mentorado-label vinculo-mentorado"
            placeholder="Selecione"
            vazio="Nenhum jovem cadastrado"
          />
          {escolhido && (
            <p className="rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground">
              A resposta passa a contar na jornada de {escolhido.nome}. Quem
              vinculou fica registrado.
            </p>
          )}
          {cobrou && !escolhido && (
            <p role="alert" className="text-sm text-destructive">
              Escolha o jovem.
            </p>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            Voltar
          </Button>
          <Button onClick={confirmar} disabled={pending}>
            {pending && (
              <CircleNotch className="animate-spin" aria-hidden />
            )}
            Vincular resposta
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
