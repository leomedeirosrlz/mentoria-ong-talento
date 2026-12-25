"use client";

import { useId, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CaretRight, Check, X } from "@phosphor-icons/react";
import { toast } from "@/lib/toast";
import {
  confirmarSugestaoEspecialista,
  dispensarSugestaoEspecialista,
} from "@/lib/actions-jovem";
import { avatarPublicUrl } from "@/lib/avatar";
import type { JovemEspecialista, SolicitacaoEspecialista } from "@/lib/types";
import { Avatar } from "@/components/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FormSurface } from "@/components/form-surface";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { EspecialistaSeletor } from "@/components/especialista-seletor";

const QUALQUER = "qualquer";

/** Prévia do especialista indicado (REALIZA-515) — foto, profissão/áreas e
 *  experiência, o mesmo recorte público da view `jovem_especialistas` (sem
 *  documentos nem contato: isso só abre depois que a trilha começa). O
 *  bloco inteiro leva ao perfil em /jovem/pessoas — decidir sem ver quem
 *  é era apostar às cegas. */
function EspecialistaPreview({ e }: { e: JovemEspecialista }) {
  const nome = e.nome_social || e.nome;
  const atuacao = [e.cargo, e.empresa].filter(Boolean).join(" · ");
  const experiencia = e.experiencia_previa ?? e.bio;
  return (
    <Link
      href={`/jovem/pessoas/${e.id}`}
      aria-label={`Ver perfil de ${nome}`}
      className="-mx-2 flex items-start gap-3 rounded-sm px-2 py-2 outline-none transition-colors hover:bg-[var(--role-mentorado)]/15 focus-visible:ring-2 focus-visible:ring-ring"
    >
      <Avatar
        nome={nome}
        src={e.avatar_path ? avatarPublicUrl(e.avatar_path) : null}
        size={40}
      />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium leading-tight">
          {nome}
        </span>
        {atuacao && (
          <span className="mt-0.5 block truncate text-xs text-muted-foreground">
            {atuacao}
          </span>
        )}
        {!!e.areas?.length && (
          <span className="mt-1.5 flex flex-wrap gap-1">
            {e.areas.slice(0, 3).map((a) => (
              <Badge key={a} variant="secondary" className="font-normal">
                {a}
              </Badge>
            ))}
            {e.areas.length > 3 && (
              <Badge variant="secondary" className="font-normal">
                +{e.areas.length - 3}
              </Badge>
            )}
          </span>
        )}
        {experiencia && (
          <span className="mt-1.5 line-clamp-2 block break-words text-xs leading-relaxed text-muted-foreground">
            {experiencia}
          </span>
        )}
      </span>
      <CaretRight
        size={15}
        aria-hidden
        className="mt-0.5 shrink-0 text-muted-foreground"
      />
    </Link>
  );
}

/** Card da sugestão registrada pelo mentor DPP (WP6): a demanda é do jovem —
 *  confirmar vira pedido de verdade ('aberta', entra nos tetos e no mural);
 *  dispensar cancela e some. Antes de confirmar ele pode ajustar tema,
 *  objetivo e o especialista de destino. */
export function SugestaoEspecialistaCard({
  s,
  catalogo,
}: {
  s: SolicitacaoEspecialista;
  catalogo: JovemEspecialista[];
}) {
  const formId = useId();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [demanda, setDemanda] = useState(s.demanda ?? "");
  const [objetivo, setObjetivo] = useState(s.motivo ?? "");
  const [esp, setEsp] = useState(s.especialista_desejado_id ?? QUALQUER);
  const [dispensando, setDispensando] = useState(false);
  const [cobrou, setCobrou] = useState(false);
  const router = useRouter();
  const faltaDemanda = demanda.trim().length < 10;

  const autor = s.solicitante?.nome ?? "Seu mentor";
  const sugerido = s.especialista_desejado_id
    ? catalogo.find((e) => e.id === s.especialista_desejado_id)
    : undefined;

  function confirmar() {
    if (faltaDemanda) {
      setCobrou(true);
      document.getElementById("sug-demanda")?.focus();
      return;
    }
    start(async () => {
      try {
        const res = await confirmarSugestaoEspecialista({
          id: s.id,
          especialistaId: esp === QUALQUER ? null : esp,
          demanda,
          objetivo,
        });
        if (res?.error) {
          toast.error(res.error);
          return;
        }
        toast.success("Pedido enviado. O especialista já pode responder.");
        setOpen(false);
        router.refresh();
      } catch {
        toast.error("Sem conexão. Tente de novo.");
      }
    });
  }

  function dispensar() {
    start(async () => {
      try {
        const res = await dispensarSugestaoEspecialista(s.id);
        if (res?.error) {
          toast.error(res.error);
          return;
        }
        toast.success("Sugestão dispensada.");
        setDispensando(false);
        router.refresh();
      } catch {
        toast.error("Sem conexão. Tente de novo.");
      }
    });
  }

  const dirty =
    demanda !== (s.demanda ?? "") ||
    objetivo !== (s.motivo ?? "") ||
    esp !== (s.especialista_desejado_id ?? QUALQUER);

  return (
    <div className="rounded-xl border border-[var(--role-mentorado)]/40 bg-[var(--role-mentorado)]/10 p-4">
      <div className="min-w-0">
        <p className="text-sm font-semibold">
          {autor} sugeriu um especialista pra você
        </p>
        <p className="mt-1 text-sm leading-relaxed break-words text-muted-foreground">
          {s.demanda}
        </p>
        {s.motivo && (
          <p className="mt-1.5 text-sm leading-relaxed break-words">
            <span className="font-medium">O que você quer alcançar:</span> {s.motivo}
          </p>
        )}
        {sugerido ? (
          <div className="mt-3 border-t border-[var(--role-mentorado)]/25 pt-3">
            <p className="text-sm font-medium">Pensando em:</p>
            <div className="mt-1">
              <EspecialistaPreview e={sugerido} />
            </div>
          </div>
        ) : s.desejado?.nome ? (
          // indicado fora do catálogo (inativo/removido): nome sem ficha
          // inventada — o resto o diálogo resolve na seleção
          <p className="mt-3 border-t border-[var(--role-mentorado)]/25 pt-3 text-sm break-words">
            <span className="font-medium">Pensando em:</span>{" "}
            {s.desejado.nome}
          </p>
        ) : (
          <p className="mt-3 border-t border-[var(--role-mentorado)]/25 pt-3 text-sm text-muted-foreground">
            Sem nome ainda: a coordenação conecta você com quem faz sentido pro
            tema.
          </p>
        )}
      </div>
      <div className="mt-4 flex flex-col gap-2 border-t border-[var(--role-mentorado)]/25 pt-3 sm:flex-row sm:items-center">
        <Button
          size="sm"
          onClick={() => setOpen(true)}
          disabled={pending}
          className="w-full sm:w-auto"
        >
          <Check size={15} aria-hidden />
          Quero seguir
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => setDispensando(true)}
          disabled={pending}
          className="w-full sm:w-auto"
        >
          <X size={15} aria-hidden />
          Agora não
        </Button>
      </div>

      <Dialog open={dispensando} onOpenChange={setDispensando}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>Dispensar a sugestão?</DialogTitle>
          </DialogHeader>
          <DialogDescription className="leading-relaxed">
            Nenhum pedido é enviado e a sugestão sai da sua página.
          </DialogDescription>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDispensando(false)}>
              Voltar
            </Button>
            <Button variant="destructive" onClick={dispensar} disabled={pending}>
              {pending ? "Salvando…" : "Dispensar sugestão"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <FormSurface
        open={open}
        onOpenChange={setOpen}
        titulo="Confirmar pedido de especialista"
        descricao="Seu mentor sugeriu, mas quem decide é você. Ajuste o que quiser antes de enviar."
        size="lg"
        confirmarFechar={dirty}
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
            >
              Cancelar
            </Button>
            <Button type="submit" form={formId} disabled={pending}>
              {pending ? "Enviando…" : "Enviar pedido"}
            </Button>
          </>
        }
      >
        <form
          id={formId}
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            confirmar();
          }}
          className="space-y-4"
        >
          <div className="space-y-2">
            <Label htmlFor="sug-demanda">No que você precisa de ajuda?</Label>
            <Textarea
              id="sug-demanda"
              value={demanda}
              onChange={(e) => setDemanda(e.target.value)}
              minLength={10}
              maxLength={1000}
              rows={3}
              aria-invalid={cobrou && faltaDemanda ? true : undefined}
              aria-describedby={
                cobrou && faltaDemanda ? "sug-demanda-erro" : undefined
              }
            />
            {cobrou && faltaDemanda && (
              <p id="sug-demanda-erro" role="alert" className="text-sm text-destructive">
                Escreva um pouco mais: pelo menos 10 letras.
              </p>
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor="sug-objetivo">
              O que isso te ajuda a alcançar? (opcional)
            </Label>
            <Textarea
              id="sug-objetivo"
              value={objetivo}
              onChange={(e) => setObjetivo(e.target.value)}
              maxLength={500}
              rows={2}
            />
          </div>
          <EspecialistaSeletor
            idBase="sug-esp"
            label="Especialista (opcional)"
            rotuloQualquer="Qualquer especialista disponível"
            catalogo={catalogo}
            selecionado={esp === QUALQUER ? null : esp}
            onSelecionar={(id) => setEsp(id ?? QUALQUER)}
            linkPerfil={(e) => `/jovem/pessoas/${e.id}`}
          />
          {esp === QUALQUER && (
            <p className="text-xs text-muted-foreground">
              Sem nome ainda: a coordenação conecta você com quem faz sentido
              pro tema.
            </p>
          )}
        </form>
      </FormSurface>
    </div>
  );
}
