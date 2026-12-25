"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { FlagCheckered } from "@phosphor-icons/react";
import { toast } from "@/lib/toast";
import { registrarEncerramento } from "@/lib/actions-encerramento";
import { CHECKLIST_ENCERRAMENTO } from "@/lib/encerramento";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { FormSurface } from "@/components/form-surface";
import type { Encerramento } from "@/lib/types";

/** Dialog "Registrar encerramento" — o rito de fechamento da dupla DPP (guia:
 *  feedback final/mútuo, revisão do PDM, avaliação 360) e a decisão: a jornada
 *  foi percorrida até o fim (concluída) ou terminou antes (encerrada). */
export function EncerrarDuplaDialog({
  duplaId,
  encerramento,
  trigger,
  somenteConclusao = false,
}: {
  duplaId: string;
  /** Row atual (pode existir pendente desde o último encontro, 0102). */
  encerramento: Encerramento | null;
  trigger?: React.ReactElement;
  /** Dupla já 'concluida' pelo fechamento automático (0102) — o rito que
   *  falta é só a conclusão; "encerrar antes do fim" deixaria de fazer
   *  sentido (a jornada já terminou) */
  somenteConclusao?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [tipo, setTipo] = useState<"concluida" | "encerrada">("concluida");
  const [erro, setErro] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const faltando = CHECKLIST_ENCERRAMENTO.filter((c) => !fd.has(c.key));
    if (tipo === "concluida" && faltando.length) {
      setErro("Para concluir a jornada, marque todos os itens do fechamento.");
      e.currentTarget
        .querySelector<HTMLElement>('[role="checkbox"][aria-checked="false"]')
        ?.focus();
      return;
    }
    setErro(null);
    start(async () => {
      try {
        const res = await registrarEncerramento(duplaId, fd);
        if (res?.error) {
          toast.error(res.error);
          return;
        }
        toast.success(
          tipo === "concluida"
            ? "Jornada concluída. Encerramento registrado."
            : "Dupla encerrada. Encerramento registrado."
        );
        setOpen(false);
        router.refresh();
      } catch {
        toast.error("Sem conexão. Tente de novo.");
      }
    });
  }

  return (
    <FormSurface
      open={open}
      onOpenChange={setOpen}
      size="lg"
      trigger={
        trigger ?? (
          <Button variant="outline" size="sm">
            <FlagCheckered size={15} />
            Registrar encerramento
          </Button>
        )
      }
      titulo="Registrar encerramento"
      descricao={
        somenteConclusao
          ? "O último encontro já aconteceu. Falta marcar o que foi feito no fechamento."
          : "Marque o que foi feito no fechamento e como a jornada terminou."
      }
      footer={
        <>
          <Button
            type="button"
            variant="outline"
            onClick={() => setOpen(false)}
          >
            Cancelar
          </Button>
          <Button
            type="submit"
            form="encerrar-dupla-form"
            disabled={pending}
          >
            {pending
              ? "Registrando…"
              : tipo === "concluida"
                ? "Concluir a jornada"
                : "Encerrar dupla"}
          </Button>
        </>
      }
    >
      <form id="encerrar-dupla-form" onSubmit={submit} className="space-y-4">
        <fieldset>
          <legend className="mb-1 text-sm font-medium">
            Checklist do fechamento
          </legend>
          {CHECKLIST_ENCERRAMENTO.map((item) => (
            <label
              key={item.key}
              className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm transition-colors hover:bg-muted/70 md:pointer-fine:min-h-8"
            >
              <Checkbox
                name={item.key}
                // o que já chegou volta marcado — uma resposta 360º que
                // entrou pela RPC não pode sumir num resave silencioso
                defaultChecked={!!encerramento?.checklist?.[item.key]}
                onCheckedChange={() => setErro(null)}
              />
              {item.label}
            </label>
          ))}
        </fieldset>

        {erro && (
          <p
            role="alert"
            className="rounded-lg border border-[var(--danger)]/40 bg-[var(--danger)]/5 px-3.5 py-3 text-sm"
          >
            {erro}
          </p>
        )}

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Decisão</legend>
          <label
            className="flex min-h-11 cursor-pointer items-start gap-2.5 rounded-lg border border-border px-3 py-2.5 text-sm transition-colors has-checked:border-[var(--ok)]/60 has-checked:bg-[var(--ok)]/5"
          >
            <input
              type="radio"
              name="tipo"
              value="concluida"
              checked={tipo === "concluida"}
              onChange={() => {
                setTipo("concluida");
                setErro(null);
              }}
              className="mt-0.5 accent-primary"
            />
            <span>
              <span className="font-medium">Concluir a jornada</span>
              <span className="block text-xs text-muted-foreground">
                A dupla percorreu o ciclo até o encontro de encerramento.
                Checklist completo obrigatório.
              </span>
            </span>
          </label>
          {!somenteConclusao && (
            <label
              className="flex min-h-11 cursor-pointer items-start gap-2.5 rounded-lg border border-border px-3 py-2.5 text-sm transition-colors has-checked:border-[var(--warn)]/60 has-checked:bg-[var(--warn)]/5"
            >
              <input
                type="radio"
                name="tipo"
                value="encerrada"
                checked={tipo === "encerrada"}
                onChange={() => {
                  setTipo("encerrada");
                  setErro(null);
                }}
                className="mt-0.5 accent-primary"
              />
              <span>
                <span className="font-medium">Encerrar antes do fim</span>
                <span className="block text-xs text-muted-foreground">
                  A jornada termina antes. O que estiver marcado no checklist
                  entra no registro.
                </span>
              </span>
            </label>
          )}
        </fieldset>

        <p className="text-xs text-muted-foreground">
          Mentor, auxiliar executivo e jovem são avisados. Encontros e registros
          continuam na ficha. Dá para reabrir a dupla em “Editar”, mas este
          registro não pode ser refeito.
        </p>
      </form>
    </FormSurface>
  );
}
