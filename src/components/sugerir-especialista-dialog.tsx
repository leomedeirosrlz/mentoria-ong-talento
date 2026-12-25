"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Collapsible } from "@base-ui/react/collapsible";
import { Sparkle } from "@phosphor-icons/react";
import { toast } from "@/lib/toast";
import { sugerirEspecialistaMentor } from "@/lib/actions-especialista";
import { EspecialistaSeletor } from "@/components/especialista-seletor";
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
import { Textarea } from "@/components/ui/textarea";
import type { JovemEspecialista } from "@/lib/types";

const QUALQUER = "qualquer";

/** "Sugerir especialista" (WP6 / D10) — o mentor DPP registra a demanda em
 *  nome do jovem, mas quem decide é ele: nasce 'sugerida' (fora do mural e
 *  dos tetos) e só vira pedido real quando o jovem confirma na página de
 *  especialistas. Diferente da solicitação direta, que já cai na mesa dos
 *  especialistas sem passar pela vontade dele. */
export function SugerirEspecialistaDialog({
  mentoradoId,
  duplaDppId,
  especialistas,
  nomeJovem,
  trigger,
  open: openProp,
  onOpenChange: onOpenChangeProp,
}: {
  mentoradoId: string;
  duplaDppId: string;
  // catálogo rico (especialistas_catalogo, 0239) — a escolha é por cards
  especialistas: JovemEspecialista[];
  nomeJovem: string;
  /** Elemento do trigger — default é o botão padrão da casa. `null` suprime:
   *  o menu "Mais" da ficha abre o dialog controlado (REALIZA-157). */
  trigger?: React.ReactElement | null;
  /** Modo controlado (opcional): o pai segura o estado. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const [openInt, setOpenInt] = useState(false);
  const open = openProp ?? openInt;
  const setOpen = onOpenChangeProp ?? setOpenInt;
  const [pending, start] = useTransition();
  const [demandaLen, setDemandaLen] = useState(0);
  const [esp, setEsp] = useState(QUALQUER);
  // 526: lista do seletor aberta → o topo respondido cede pra dar área útil
  // ao pool; fecha, restaura (campos nunca cedem com a demanda vazia — um
  // obrigatório escondido não explicaria o submit bloqueado)
  const [poolAberto, setPoolAberto] = useState(false);
  const topoCede = poolAberto && demandaLen >= 10;
  const router = useRouter();
  const primeiro = nomeJovem.split(" ")[0];

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    start(async () => {
      try {
        const res = await sugerirEspecialistaMentor({
          mentoradoId,
          duplaDppId,
          demanda: String(fd.get("demanda") ?? ""),
          objetivo: String(fd.get("objetivo") ?? "") || null,
          especialistaId: esp === QUALQUER ? null : esp,
        });
        if (res?.error) {
          toast.error(res.error);
          return;
        }
        toast.success(
          `Sugestão registrada. ${primeiro} confirma ou ajusta na página de especialistas.`
        );
        setOpen(false);
        router.refresh();
      } catch {
        toast.error("Sem conexão. Tente de novo.");
      }
    });
  }

  // estado fresco por abertura — ajuste na borda de subida do `open`: no
  // modo controlado a abertura vem da prop e o Base UI não reemite
  // onOpenChange (mesmo padrão do RemanejarDuplaDialog)
  const [abertoAntes, setAbertoAntes] = useState(open);
  if (open !== abertoAntes) {
    setAbertoAntes(open);
    if (open) {
      setDemandaLen(0);
      setEsp(QUALQUER);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {trigger !== null && (
        <DialogTrigger
          render={
            trigger ?? (
              <Button variant="outline" size="sm">
                <Sparkle size={16} />
                Sugerir especialista
              </Button>
            )
          }
        />
      )}
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>Sugerir especialista pro jovem</DialogTitle>
          <DialogDescription>
            A sugestão vai primeiro para {primeiro}. A mentoria com o
            especialista só começa se {primeiro} confirmar.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          {/* topo cedendo (526): aberto o pool, os campos respondidos
              recolhem por height; keepMounted segura o FormData dos
              textareas não-controlados */}
          <Collapsible.Root open={!topoCede}>
            <Collapsible.Panel
              keepMounted
              className="h-[var(--collapsible-panel-height)] overflow-hidden transition-[height] duration-150 data-ending-style:h-0 data-starting-style:h-0 [&[hidden]:not([hidden='until-found'])]:hidden"
            >
              <div className="space-y-4">
                <div className="space-y-2">
                  <div className="flex items-baseline justify-between gap-2">
                    <Label htmlFor="sug-mentor-demanda">
                      No que o jovem precisa de ajuda?
                    </Label>
                    <span
                      aria-hidden
                      className="text-xs tabular-nums text-muted-foreground"
                    >
                      {demandaLen}/1.000
                    </span>
                  </div>
                  <Textarea
                    id="sug-mentor-demanda"
                    name="demanda"
                    required
                    minLength={10}
                    maxLength={1000}
                    rows={3}
                    onChange={(e) => setDemandaLen(e.target.value.length)}
                    placeholder="ex.: vai concorrer a uma vaga e trava na entrevista"
                  />
                  <p className="text-xs text-muted-foreground">
                    {primeiro} vai ler este texto para decidir. Mínimo de 10
                    letras.
                  </p>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="sug-mentor-objetivo">
                    O que isso ajuda o jovem a alcançar (opcional)
                  </Label>
                  <Textarea
                    id="sug-mentor-objetivo"
                    name="objetivo"
                    maxLength={500}
                    rows={2}
                    placeholder="ex.: passar na entrevista do jovem aprendiz"
                  />
                </div>
              </div>
            </Collapsible.Panel>
          </Collapsible.Root>
          <EspecialistaSeletor
            idBase="sug-mentor-esp"
            label="Pensando em alguém? (opcional)"
            rotuloQualquer="Deixar a coordenação direcionar"
            descricaoQualquer="A sugestão chega sem nome e a coordenação aponta quem encaixa."
            catalogo={especialistas}
            selecionado={esp === QUALQUER ? null : esp}
            onSelecionar={(id) => setEsp(id ?? QUALQUER)}
            linkPerfil={(e) => `/pessoas/${e.id}`}
            onAbertoChange={setPoolAberto}
          />
          <DialogFooter sticky>
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "Registrando…" : "Registrar sugestão"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
