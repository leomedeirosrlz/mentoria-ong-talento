"use client";

import { useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle,
  CircleNotch,
  Megaphone,
  UserFocus,
} from "@phosphor-icons/react";
import { toast } from "@/lib/toast";
import {
  buscarSlotsEspecialista,
  pedirEspecialistaJovem,
} from "@/lib/actions-jovem";
import {
  rotuloSlot,
  slotCompativel,
  toDateStr,
} from "@/lib/ciclo";
import {
  ocupadoEmChoque,
  type OcupadoRotulado,
} from "@/lib/sugestoes-encontro";
import { pedidoPrecisaDemanda } from "@/lib/jovem-especialista";
import type { Disponibilidade, JovemEspecialista } from "@/lib/types";
import { avatarPublicUrl } from "@/lib/avatar";
import { Avatar } from "@/components/avatar";
import { Button } from "@/components/ui/button";
import { FormSurface } from "@/components/form-surface";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

const primeiro = (nome: string | null | undefined) =>
  (nome ?? "").split(" ")[0] || "o especialista";

/** Opção do passo "pra quem" — o card inteiro é um botão de escolha. */
function OpcaoAlvo({
  selecionado,
  icone,
  titulo,
  texto,
  onClick,
}: {
  selecionado: boolean;
  icone: React.ReactNode;
  titulo: string;
  texto: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selecionado}
      className={cn(
        "flex items-start gap-2.5 rounded-lg border p-3 text-left transition-colors",
        selecionado
          ? "border-primary bg-primary/5"
          : "border-border hover:bg-muted/50"
      )}
    >
      <span
        aria-hidden
        className={cn(
          "mt-0.5 shrink-0",
          selecionado ? "text-primary" : "text-muted-foreground"
        )}
      >
        {icone}
      </span>
      <span>
        <span className="block text-sm font-medium">{titulo}</span>
        <span className="block text-xs leading-relaxed text-muted-foreground">
          {texto}
        </span>
      </span>
    </button>
  );
}

/** Demanda de 10+ no primeiro pedido; o motivo é opcional, mas se vier
 *  precisa de 3+. */
function validaTexto(precisaDemanda: boolean, texto: string): string | null {
  const n = texto.trim().length;
  if (precisaDemanda) {
    return n < 10 ? "Conte um pouco mais (pelo menos 10 caracteres)." : null;
  }
  return n > 0 && n < 3 ? "Escreva pelo menos 3 caracteres." : null;
}

const fmtDiaSlot = new Intl.DateTimeFormat("pt-BR", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "America/Sao_Paulo",
});
const fmtHoraSlot = new Intl.DateTimeFormat("pt-BR", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "America/Sao_Paulo",
});

/** "Segunda, 28 de dezembro" — o título do grupo de dia. */
function rotuloDiaSlot(iso: string): string {
  const t = fmtDiaSlot.format(new Date(iso)).replace("-feira", "");
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/** "10h", "14h30". */
function rotuloHoraSlot(iso: string): string {
  const [h, m] = fmtHoraSlot.format(new Date(iso)).split(":");
  return m === "00" ? `${Number(h)}h` : `${Number(h)}h${m}`;
}

/** Horários agrupados por dia: o dia aparece uma vez, o chip diz só a hora.
 *  Sem `selecionado` o chip é um atalho (não é estado ligado/desligado). */
export function SlotsPorDia({
  slots,
  selecionado,
  onEscolher,
  dicaDe,
  destaque,
}: {
  slots: string[];
  selecionado?: string | null;
  onEscolher: (slot: string) => void;
  dicaDe?: (slot: string) => string;
  destaque?: (slot: string) => boolean;
}) {
  const grupos = new Map<string, string[]>();
  for (const s of slots) {
    const dia = toDateStr(new Date(s));
    grupos.set(dia, [...(grupos.get(dia) ?? []), s]);
  }
  return (
    <div className="space-y-2.5">
      {[...grupos.entries()].map(([dia, ss]) => (
        <div key={dia} className="space-y-1">
          <p className="text-xs font-medium text-muted-foreground">
            {rotuloDiaSlot(ss[0]!)}
          </p>
          <ul className="flex flex-wrap gap-1.5">
            {ss.map((s) => (
              <li key={s}>
                <button
                  type="button"
                  aria-pressed={
                    selecionado === undefined ? undefined : selecionado === s
                  }
                  title={dicaDe?.(s) ?? `Pedir sessão ${rotuloSlot(s)}`}
                  onClick={() => onEscolher(s)}
                  className={cn(
                    "inline-flex min-h-11 min-w-14 items-center justify-center rounded-md border px-3 text-sm tabular-nums transition-colors",
                    selecionado === s
                      ? "border-primary bg-primary/10 font-medium text-foreground"
                      : destaque?.(s)
                        ? "border-[var(--ok)]/60 bg-[var(--ok)]/10 font-medium text-[var(--ok-text)] hover:bg-[var(--ok)]/20"
                        : "border-border hover:border-primary hover:bg-primary/10"
                  )}
                >
                  {rotuloHoraSlot(s)}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

/** Dialog do pedido de especialista do jovem (REALIZA-112): alvo (um
 *  especialista do catálogo jovem_especialistas ou o mural), horário
 *  opcional da grade real dele e o texto — demanda (10–1000) no primeiro
 *  pedido, motivo curto quando já existe trilha (o gate é o da RPC 0074).
 *  O que a UI mostra o banco revalida — o submit repassa os erros da RPC
 *  como vieram (dedup, teto, slot fora da agenda). */
export function PedirEspecialistaDialog({
  especialistas,
  trilhasAtivas,
  slotsPorEsp,
  preEspId,
  preSlot,
  trigger,
  open: openProp,
  onOpenChange: onOpenChangeProp,
  onEnviado,
}: {
  /** Catálogo jovem_especialistas — nome/social/avatar/áreas, sem contato. */
  especialistas: JovemEspecialista[];
  /** profile_ids dos especialistas com trilha ativa/pausada do jovem — vazia
   *  liga o gate da demanda (primeiro pedido conta o porquê). */
  trilhasAtivas: string[];
  /** Slots livres já trazidos pelo server (a agenda passa o do próprio
   *  especialista); o resto o dialog busca on-demand na escolha. */
  slotsPorEsp?: Record<string, string[]>;
  /** Prefill — a agenda abre já apontando pro especialista/slot clicado. */
  preEspId?: string | null;
  preSlot?: string | null;
  trigger?: React.ReactElement;
  /** controlado externamente (os chips de slot da agenda são o trigger) */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Chamado quando o pedido sai (antes do refresh) — o catálogo usa pra
   *  limpar a preferência marcada (o router.refresh sozinho preserva o
   *  useState do wrapper, a limpeza precisa ser explícita). */
  onEnviado?: () => void;
}) {
  const formId = useId();
  const [openInt, setOpenInt] = useState(false);
  const open = openProp ?? openInt;
  const setOpen = onOpenChangeProp ?? setOpenInt;
  const [pending, start] = useTransition();
  const router = useRouter();

  const [modo, setModo] = useState<"dirigido" | "qualquer" | null>(null);
  const [espId, setEspId] = useState<string | null>(null);
  const [slotSel, setSlotSel] = useState<string | null>(null);
  const [texto, setTexto] = useState("");
  const [cacheSlots, setCacheSlots] = useState<Record<string, string[]>>({});
  const [carregandoEsp, setCarregandoEsp] = useState<string | null>(null);
  const [falta, setFalta] = useState<"alvo" | "esp" | "texto" | null>(null);

  // reset ao abrir — ajuste durante o render, o padrão que o React recomenda
  // pra estado derivado de props (mesmo jeito do Avatar)
  const [estavaAberto, setEstavaAberto] = useState(open);
  if (open !== estavaAberto) {
    setEstavaAberto(open);
    if (open) {
      setModo(preEspId ? "dirigido" : null);
      setEspId(preEspId ?? null);
      setSlotSel(preSlot ?? null);
      setTexto("");
      setFalta(null);
      setCarregandoEsp(null);
      setCacheSlots(slotsPorEsp ?? {});
    }
  }

  const esp = especialistas.find((e) => e.id === espId) ?? null;
  const slotsDoEsp = espId ? cacheSlots[espId] : undefined;
  // gate por PAR (trigger 0074): dirigido a um nome fora das trilhas ainda
  // é "primeiro pedido" e pede a demanda rica — motivo-curto só vale pra
  // trilha própria ou broadcast (qualquer trilha viva libera)
  const precisaDemanda = pedidoPrecisaDemanda(
    trilhasAtivas,
    modo === "dirigido" ? espId : null
  );

  function escolherEsp(id: string) {
    setEspId(id);
    setSlotSel(preSlot && id === preEspId ? preSlot : null);
    if (cacheSlots[id] === undefined && carregandoEsp !== id) {
      setCarregandoEsp(id);
      buscarSlotsEspecialista(id)
        .then((r) => setCacheSlots((c) => ({ ...c, [id]: r.slots })))
        .catch(() => setCacheSlots((c) => ({ ...c, [id]: [] })))
        .finally(() =>
          setCarregandoEsp((c) => (c === id ? null : c))
        );
    }
  }

  const erroTexto = validaTexto(precisaDemanda, texto);

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const pendencia = !modo
      ? "alvo"
      : modo === "dirigido" && !espId
        ? "esp"
        : erroTexto
          ? "texto"
          : null;
    setFalta(pendencia);
    if (pendencia) {
      const alvo = document.getElementById(
        pendencia === "texto" ? "pedido-texto" : `${formId}-${pendencia}`
      );
      const foco =
        pendencia === "texto" ? alvo : alvo?.querySelector("button");
      foco?.focus();
      foco?.scrollIntoView?.({ block: "center" });
      return;
    }
    const dirigido = modo === "dirigido" && espId;
    start(async () => {
      try {
        const res = await pedirEspecialistaJovem({
          especialistaId: dirigido ? espId : null,
          slot: dirigido ? slotSel : null,
          demanda: precisaDemanda ? texto.trim() : null,
          motivo: precisaDemanda ? null : texto.trim() || null,
        });
        if (res?.error) {
          toast.error(res.error);
          return;
        }
        toast.success(
          esp
            ? `Pedido enviado pra ${primeiro(esp.nome_social || esp.nome)}!`
            : "Pedido enviado pro mural dos especialistas!"
        );
        setOpen(false);
        onEnviado?.();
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
      trigger={
        openProp === undefined
          ? (trigger ?? (
              <Button size="sm">
                <UserFocus size={16} aria-hidden />
                Pedir um especialista
              </Button>
            ))
          : undefined
      }
      titulo="Pedir apoio de um especialista"
      descricao="Especialistas são mentores pra temas pontuais: uma prova, um projeto, uma decisão. Você manda o pedido, a pessoa responde e vocês marcam a sessão juntos."
      size="xl"
      confirmarFechar={modo != null && texto.trim().length > 0}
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
            form={formId}
            disabled={pending}
            aria-busy={pending}
          >
            {pending ? (
              <CircleNotch size={16} className="animate-spin" aria-hidden />
            ) : (
              <CheckCircle size={16} aria-hidden />
            )}
            {pending ? "Enviando…" : "Enviar pedido"}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={submit} noValidate className="space-y-4">
          <div id={`${formId}-alvo`} className="grid gap-2 sm:grid-cols-2">
            <OpcaoAlvo
              selecionado={modo === "dirigido"}
              icone={<UserFocus size={18} />}
              titulo="Um especialista específico"
              texto="Você escolhe quem recebe o pedido."
              onClick={() => setModo("dirigido")}
            />
            <OpcaoAlvo
              selecionado={modo === "qualquer"}
              icone={<Megaphone size={18} />}
              titulo="Qualquer especialista"
              texto="O pedido vai pro mural de todos."
              onClick={() => {
                setModo("qualquer");
                setEspId(null);
                setSlotSel(null);
              }}
            />
          </div>

          {falta === "alvo" && !modo && (
            <p role="alert" className="text-sm text-destructive">
              Escolha para quem vai o pedido.
            </p>
          )}

          {/* revelação progressiva = cascata do kit (.animate-enter + --i
              pela ordem do documento) — não é troca de etapa, é conteúdo
              que aparece conforme a escolha avança */}
          {modo === "dirigido" && (
            <div className="animate-enter space-y-2" style={{ "--i": 0 } as React.CSSProperties}>
              <p className="text-sm font-medium">Quem você quer procurar?</p>
              {falta === "esp" && !espId && (
                <p role="alert" className="text-sm text-destructive">
                  Escolha um especialista.
                </p>
              )}
              <ul id={`${formId}-esp`} className="space-y-1.5">
                {especialistas.map((e) => {
                  const nome = e.nome_social || e.nome;
                  return (
                    <li key={e.id}>
                      <button
                        type="button"
                        onClick={() => escolherEsp(e.id)}
                        aria-pressed={espId === e.id}
                        className={cn(
                          "flex w-full items-center gap-3 rounded-lg border px-3 py-2 text-left transition-colors",
                          espId === e.id
                            ? "border-primary bg-primary/5"
                            : "border-border/70 hover:bg-muted/40"
                        )}
                      >
                        <Avatar
                          nome={nome}
                          src={
                            e.avatar_path
                              ? avatarPublicUrl(e.avatar_path)
                              : null
                          }
                          size={34}
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium">
                            {nome}
                          </span>
                          {e.areas?.length ? (
                            <span className="block truncate text-xs text-muted-foreground">
                              {e.areas.join(" · ")}
                            </span>
                          ) : null}
                        </span>
                        {espId === e.id && (
                          <CheckCircle
                            size={16}
                            weight="fill"
                            className="shrink-0 text-primary"
                            aria-hidden
                          />
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {modo === "dirigido" && esp && (
            <div className="animate-enter space-y-2" style={{ "--i": 1 } as React.CSSProperties}>
              <p className="text-sm font-medium">
                Horário pra sessão{" "}
                <span className="font-normal text-muted-foreground">
                  (opcional)
                </span>
              </p>
              {slotsDoEsp === undefined ? (
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <CircleNotch size={13} className="animate-spin" aria-hidden />
                  Buscando os horários livres de{" "}
                  {primeiro(esp.nome_social || esp.nome)}…
                </p>
              ) : slotsDoEsp.length === 0 ? (
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {primeiro(esp.nome_social || esp.nome)} não abriu horários
                  livres nas próximas semanas. Envie o pedido e quem aceitar
                  propõe um horário com você.
                </p>
              ) : (
                <div className="space-y-2.5">
                  <button
                    type="button"
                    aria-pressed={slotSel === null}
                    onClick={() => setSlotSel(null)}
                    className={cn(
                      "inline-flex min-h-11 items-center rounded-md border px-3 text-sm transition-colors",
                      slotSel === null
                        ? "border-primary bg-primary/10 font-medium text-foreground"
                        : "border-border hover:border-primary hover:bg-primary/5"
                    )}
                  >
                    Deixar {primeiro(esp.nome_social || esp.nome)} propor
                  </button>
                  <SlotsPorDia
                    slots={slotsDoEsp.slice(0, 12)}
                    selecionado={slotSel}
                    onEscolher={setSlotSel}
                  />
                </div>
              )}
            </div>
          )}

          {modo === "qualquer" && (
            <p className="animate-enter rounded-lg border border-dashed border-border px-3 py-2 text-xs leading-relaxed text-muted-foreground" style={{ "--i": 1 } as React.CSSProperties}>
              Seu nome e o pedido aparecem no mural de todos os especialistas.
              Quem puder te atender aceita e propõe um horário.
            </p>
          )}

          {modo && (
            <div className="animate-enter space-y-2" style={{ "--i": 2 } as React.CSSProperties}>
              {precisaDemanda ? (
                <>
                  <div className="flex items-baseline justify-between gap-2">
                    <Label htmlFor="pedido-texto">
                      No que você precisa de ajuda?
                    </Label>
                    <span
                      aria-hidden
                      className="text-xs tabular-nums text-muted-foreground"
                    >
                      {texto.length}/1.000
                    </span>
                  </div>
                  <Textarea
                    id="pedido-texto"
                    required
                    minLength={10}
                    maxLength={1000}
                    rows={4}
                    value={texto}
                    onChange={(e) => setTexto(e.target.value)}
                    placeholder="Conte do seu jeito. O especialista lê antes de aceitar."
                    aria-invalid={
                      falta === "texto" && erroTexto ? true : undefined
                    }
                    aria-describedby={
                      falta === "texto" && erroTexto
                        ? "pedido-texto-erro"
                        : undefined
                    }
                  />
                  {falta === "texto" && erroTexto ? (
                    <p
                      id="pedido-texto-erro"
                      role="alert"
                      className="text-sm text-destructive"
                    >
                      {erroTexto}
                    </p>
                  ) : (
                    <p className="text-xs text-muted-foreground">
                      Mínimo de 10 caracteres.
                    </p>
                  )}
                </>
              ) : (
                <>
                  <Label htmlFor="pedido-texto">
                    O que isso te ajuda a alcançar?{" "}
                    <span className="font-normal text-muted-foreground">
                      (opcional)
                    </span>
                  </Label>
                  <Textarea
                    id="pedido-texto"
                    minLength={3}
                    maxLength={500}
                    rows={2}
                    value={texto}
                    onChange={(e) => setTexto(e.target.value)}
                    placeholder="Ex.: seguir com o que começamos."
                    aria-invalid={
                      falta === "texto" && erroTexto ? true : undefined
                    }
                    aria-describedby={
                      falta === "texto" && erroTexto
                        ? "pedido-texto-erro"
                        : undefined
                    }
                  />
                  {falta === "texto" && erroTexto && (
                    <p
                      id="pedido-texto-erro"
                      role="alert"
                      className="text-sm text-destructive"
                    >
                      {erroTexto}
                    </p>
                  )}
                </>
              )}
            </div>
          )}

        </form>
      </FormSurface>
    );
  }

/** Confirmação curta do toque num slot: o horário escolhido, o contexto
 *  opcional e pronto — o formulário inteiro (catálogo + mural) só abre se
 *  a pessoa quiser mudar especialista/horário. O submit usa a mesma action
 *  e o mesmo gate do dialog completo (demanda rica num primeiro pedido,
 *  motivo curto com trilha viva). */
export function ConfirmarSlotDialog({
  espId,
  espNome,
  slot,
  precisaDemanda,
  open,
  onOpenChange,
  onExpandir,
  onEnviado,
}: {
  espId: string;
  espNome: string;
  slot: string;
  precisaDemanda: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** "Mudar especialista ou horário" — troca pro dialog completo. */
  onExpandir: () => void;
  onEnviado?: () => void;
}) {
  const [texto, setTexto] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
  const nome1 = primeiro(espNome);
  const [cobrou, setCobrou] = useState(false);
  const erroSlot = validaTexto(precisaDemanda, texto);
  const [estavaAberto, setEstavaAberto] = useState(open);
  if (open !== estavaAberto) {
    setEstavaAberto(open);
    if (open) {
      setTexto("");
      setCobrou(false);
    }
  }

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (erroSlot) {
      setCobrou(true);
      document.getElementById("slot-texto")?.focus();
      return;
    }
    start(async () => {
      try {
        const res = await pedirEspecialistaJovem({
          especialistaId: espId,
          slot,
          demanda: precisaDemanda ? texto.trim() : null,
          motivo: precisaDemanda ? null : texto.trim() || null,
        });
        if (res?.error) {
          toast.error(res.error);
          return;
        }
        toast.success(`Pedido enviado pra ${nome1}!`);
        onOpenChange(false);
        onEnviado?.();
        router.refresh();
      } catch {
        toast.error("Sem conexão. Tente de novo.");
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="md">
        <DialogHeader>
          <DialogTitle>Pedir sessão com {nome1}</DialogTitle>
          <DialogDescription className="leading-relaxed">
            {rotuloSlot(slot)} · 1h. {nome1} recebe o pedido e confirma com
            você.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="space-y-3">
          <div className="space-y-2">
            {precisaDemanda ? (
              <>
                <Label htmlFor="slot-texto">
                  No que você precisa de ajuda?
                </Label>
                <Textarea
                  id="slot-texto"
                  required
                  minLength={10}
                  maxLength={1000}
                  rows={3}
                  value={texto}
                  onChange={(e) => setTexto(e.target.value)}
                  placeholder="Conte do seu jeito. O especialista lê antes de aceitar."
                  aria-invalid={cobrou && erroSlot ? true : undefined}
                  aria-describedby={
                    cobrou && erroSlot ? "slot-texto-erro" : undefined
                  }
                />
                {cobrou && erroSlot ? (
                  <p
                    id="slot-texto-erro"
                    role="alert"
                    className="text-sm text-destructive"
                  >
                    {erroSlot}
                  </p>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    Mínimo de 10 caracteres.
                  </p>
                )}
              </>
            ) : (
              <>
                <Label htmlFor="slot-texto">
                  O que isso te ajuda a alcançar?{" "}
                  <span className="font-normal text-muted-foreground">
                    (opcional)
                  </span>
                </Label>
                <Textarea
                  id="slot-texto"
                  minLength={3}
                  maxLength={500}
                  rows={2}
                  value={texto}
                  onChange={(e) => setTexto(e.target.value)}
                  placeholder="Ex.: seguir com o que começamos."
                  aria-invalid={cobrou && erroSlot ? true : undefined}
                  aria-describedby={
                    cobrou && erroSlot ? "slot-texto-erro" : undefined
                  }
                />
                {cobrou && erroSlot && (
                  <p
                    id="slot-texto-erro"
                    role="alert"
                    className="text-sm text-destructive"
                  >
                    {erroSlot}
                  </p>
                )}
              </>
            )}
          </div>
          <DialogFooter sticky>
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                onOpenChange(false);
                onExpandir();
              }}
            >
              Mudar especialista ou horário
            </Button>
            <Button
              type="submit"
              disabled={pending}
              aria-busy={pending}
            >
              {pending ? (
                <CircleNotch size={16} className="animate-spin" aria-hidden />
              ) : (
                <CheckCircle size={16} aria-hidden />
              )}
              {pending ? "Enviando…" : "Pedir esse horário"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Os chips de horário do especialista viram "pedir esse horário",
 *  agrupados por dia — um clique abre a confirmação curta (não o pedido
 *  inteiro). Com a `disponibilidade` do jovem à mão, o slot que encaixa na
 *  grade dele ganha o destaque lima `--ok` (a régua da mesa de negociação:
 *  âmbar sugeria cautela onde o sinal é positivo) e a legenda visível
 *  explica o destaque. */
export function JovemEspSlots({
  espId,
  slots,
  disponibilidade,
  ocupados,
  ...dialogProps
}: Omit<
  React.ComponentProps<typeof PedirEspecialistaDialog>,
  "preEspId" | "preSlot" | "open" | "onOpenChange" | "trigger"
> & {
  espId: string;
  slots: string[];
  /** Grade do jovem — slots que encaixam ganham o destaque lima. */
  disponibilidade?: Disponibilidade | null;
  /** Agenda do jovem — o slot que encaixa na grade mas choca com um
   *  compromisso dele não pode prometer "encaixa" (507, mesma régua da
   *  mesa de negociação); fica neutro e o title diz o choque. */
  ocupados?: OcupadoRotulado[] | null;
}) {
  const [slotSel, setSlotSel] = useState<string | null>(null);
  const [fullOpen, setFullOpen] = useState(false);
  const choqueEm = (s: string) =>
    ocupados?.length ? ocupadoEmChoque(new Date(s), ocupados) : null;
  const compat = (s: string) =>
    disponibilidade != null &&
    slotCompativel(disponibilidade, s) &&
    !choqueEm(s);
  const algumCompat = slots.some(compat);
  const espNome =
    dialogProps.especialistas.find((e) => e.id === espId)?.nome_social ||
    dialogProps.especialistas.find((e) => e.id === espId)?.nome ||
    "o especialista";
  const precisaDemanda = pedidoPrecisaDemanda(
    dialogProps.trilhasAtivas,
    espId
  );
  return (
    <>
      <div className="space-y-2.5">
        <SlotsPorDia
          slots={slots.slice(0, 12)}
          onEscolher={setSlotSel}
          destaque={compat}
          dicaDe={(s) =>
            `Pedir sessão ${rotuloSlot(s)}${
              compat(s)
                ? " · encaixa com você"
                : choqueEm(s)
                  ? " · você já tem algo nesse horário"
                  : ""
            }`
          }
        />
        {algumCompat && (
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <span
              aria-hidden
              className="inline-block size-2 shrink-0 rounded-full bg-[var(--ok)]"
            />
            Em verde: encaixam na sua disponibilidade
          </p>
        )}
      </div>
      {slotSel != null && (
        <ConfirmarSlotDialog
          espId={espId}
          espNome={espNome}
          slot={slotSel}
          precisaDemanda={precisaDemanda}
          // fechando pro dialog completo o slot fica — ele é o prefill
          open={!fullOpen}
          onOpenChange={(o) => {
            if (!o) setSlotSel(null);
          }}
          onExpandir={() => setFullOpen(true)}
          onEnviado={dialogProps.onEnviado}
        />
      )}
      <PedirEspecialistaDialog
        {...dialogProps}
        open={fullOpen}
        onOpenChange={(o) => {
          setFullOpen(o);
          // fechou o completo: a seleção do chip também encerra, senão a
          // confirmação curta reabria sozinha por cima
          if (!o) setSlotSel(null);
        }}
        preEspId={espId}
        preSlot={slotSel}
      />
    </>
  );
}
