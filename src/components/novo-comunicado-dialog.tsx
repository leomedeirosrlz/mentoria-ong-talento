"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Megaphone } from "@phosphor-icons/react";
import { toast } from "@/lib/toast";
import { publicarComunicado } from "@/lib/actions";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

// mesma matriz de audiência dos materiais + 'equipe' (coord + auxiliares
// executivos — aviso interno sem pingar mentores)
const AUDIENCIA_LABEL = {
  todos: "Todos",
  dpp: "Mentores DPP",
  especialista: "Mentores especialistas",
  equipe: "Coordenação e auxiliares executivos",
  coordenacao: "Só a coordenação",
} as const;

// a descrição curta de cada opção ancora o critério — sem ela "urgente"
// vira botão de ênfase e banaliza
const PRIORIDADE_OPCOES = [
  { valor: "normal", rotulo: "Normal", descricao: "informativo" },
  { valor: "importante", rotulo: "Importante", descricao: "pede atenção ou ação" },
  { valor: "urgente", rotulo: "Urgente", descricao: "crítico ou com prazo" },
] as const;

// default = lima (ação principal da tela); outline = secundária, quando a
// home já tem uma ação preenchida
export function NovoComunicadoDialog({
  variant = "default",
}: {
  variant?: "default" | "outline";
}) {
  const [open, setOpen] = useState(false);
  // tudo controlado: fechar sem querer não pode apagar o que foi escrito
  const [titulo, setTitulo] = useState("");
  const [corpo, setCorpo] = useState("");
  const [audiencia, setAudiencia] = useState<string>("todos");
  const [prioridade, setPrioridade] = useState<string>("normal");
  const [pending, start] = useTransition();
  const router = useRouter();

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    start(async () => {
      const r = await publicarComunicado(fd);
      if (r.error) {
        toast.error(r.error);
        return;
      }
      const falhas = r.emailFalhas?.length ?? 0;
      if (falhas) {
        toast.warning(
          `Aviso publicado, mas ${falhas} ${falhas === 1 ? "e-mail falhou" : "e-mails falharam"}. Reenvie pelo menu do aviso.`
        );
      } else {
        toast.success("Aviso publicado.");
      }
      setTitulo("");
      setCorpo("");
      setAudiencia("todos");
      setPrioridade("normal");
      setOpen(false);
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button size="sm" variant={variant} />}>
        <Megaphone size={15} aria-hidden />
        Novo aviso
      </DialogTrigger>
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>Novo aviso</DialogTitle>
          <DialogDescription>
            Aparece no início, notifica e vai por e-mail pra quem você escolher.
            E-mail enviado não dá pra desfazer.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-2">
              <Label htmlFor="aviso-titulo">Título</Label>
              <span aria-hidden className="text-xs tabular-nums text-muted-foreground">
                {titulo.length}/140
              </span>
            </div>
            <Input
              id="aviso-titulo"
              name="titulo"
              required
              maxLength={140}
              value={titulo}
              onChange={(e) => setTitulo(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-2">
              <Label htmlFor="aviso-corpo">Texto</Label>
              <span aria-hidden className="text-xs tabular-nums text-muted-foreground">
                {corpo.length}/5000
              </span>
            </div>
            <Textarea
              id="aviso-corpo"
              name="corpo"
              required
              rows={4}
              maxLength={5000}
              value={corpo}
              onChange={(e) => setCorpo(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label id="audiencia-label">Quem recebe</Label>
            <Select
              name="audiencia"
              value={audiencia}
              onValueChange={(v) => setAudiencia(v ?? "todos")}
              items={AUDIENCIA_LABEL}
            >
              <SelectTrigger
                id="audiencia-select"
                aria-labelledby="audiencia-label audiencia-select"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(AUDIENCIA_LABEL).map(([v, l]) => (
                  <SelectItem key={v} value={v}>{l}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {/* radio nativo (padrão OpcaoPilula de registros-filtros): o input
              sr-only entra no FormData, setas do teclado e leitor de tela
              vêm de graça; o label estiliza via has-checked */}
          <fieldset className="space-y-1.5">
            <legend className="text-sm font-medium leading-none select-none">
              Prioridade
            </legend>
            <div className="grid gap-1.5 sm:grid-cols-3">
              {PRIORIDADE_OPCOES.map((p) => (
                <label
                  key={p.valor}
                  className={cn(
                    "flex min-h-11 cursor-pointer flex-col items-center justify-center rounded-lg border px-2.5 py-1.5 text-center text-sm transition-colors",
                    "hover:bg-muted has-checked:border-foreground has-checked:bg-foreground has-checked:font-medium has-checked:text-background",
                    "has-focus-visible:ring-2 has-focus-visible:ring-ring has-focus-visible:ring-offset-2 has-focus-visible:ring-offset-background"
                  )}
                >
                  <input
                    type="radio"
                    name="prioridade"
                    value={p.valor}
                    checked={prioridade === p.valor}
                    onChange={() => setPrioridade(p.valor)}
                    className="sr-only"
                  />
                  {p.rotulo}
                  <span className="text-xs leading-tight font-normal opacity-70">
                    {p.descricao}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          <DialogFooter sticky>
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "Publicando…" : "Publicar aviso"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
