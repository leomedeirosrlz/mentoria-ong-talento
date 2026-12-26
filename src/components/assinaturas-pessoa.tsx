"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import {
  CircleNotch,
  Copy,
  DotsThreeVertical,
  FilePdf,
  GearSix,
  PaperPlaneTilt,
  Prohibit,
  Signature,
  Timer,
  UploadSimple,
  WhatsappLogo,
  type Icon,
} from "@phosphor-icons/react";
import { toast } from "@/lib/toast";
import { waLink } from "@/lib/ciclo";
import { useOrigem } from "@/components/forms/use-origem";
import {
  listarAssinaturasPessoa,
  reenviarAssinatura,
  revogarAssinatura,
  solicitarAssinatura,
  subirContraAssinatura,
} from "@/lib/actions-assinaturas";
import {
  msgLinkAssinatura,
  TEMPLATES_POR_TIPO,
} from "@/lib/documentos/texto";
import type { Assinatura, AssinaturaStatus } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { ConfirmDeleteButton } from "@/components/confirm-delete-button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";

/** "dd/mm/aaaa" — no histórico o dia é o que importa, não a hora. */
const fmtDia = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  timeZone: "America/Sao_Paulo",
});

const STATUS: Record<
  AssinaturaStatus,
  { rotulo: string; badge: string; Icone: Icon; icone: string }
> = {
  pendente: {
    rotulo: "pendente",
    badge: "border-[var(--warn)]/60 text-[var(--warn-text)]",
    Icone: Timer,
    icone: "text-[var(--warn-text)]",
  },
  assinado: {
    rotulo: "assinado",
    badge: "border-[var(--ok)]/60 text-[var(--ok-text)]",
    Icone: Signature,
    icone: "text-[var(--ok-text)]",
  },
  revogado: {
    rotulo: "revogado",
    badge: "text-muted-foreground",
    Icone: Prohibit,
    icone: "text-muted-foreground",
  },
  expirado: {
    rotulo: "expirado",
    badge: "text-muted-foreground",
    Icone: Timer,
    icone: "text-muted-foreground",
  },
};

/** Mesma guarda do CopiarResumoButton — clipboard API some em http/insecure. */
async function copiar(texto: string, sucesso: string) {
  if (!navigator.clipboard?.writeText) {
    toast.error("Não foi possível copiar. Selecione e copie manualmente.");
    return;
  }
  try {
    await navigator.clipboard.writeText(texto);
    toast.success(sucesso);
  } catch {
    toast.error("Não foi possível copiar. Selecione e copie manualmente.");
  }
}

/** Contra-assinatura do presidente — imagem única do bucket `documentos`
 *  (sistema/contra-assinatura.png, policy da 0033) que o PDF do termo carimba.
 *  Ajuste global, não da pessoa da ficha — por isso atrás da engrenagem. */
function ContraAssinaturaDialog() {
  const [open, setOpen] = useState(false);
  const [nomeArquivo, setNomeArquivo] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const fileRef = useRef<HTMLInputElement>(null);

  function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type !== "image/png" || file.size > 1024 * 1024) {
      e.target.value = "";
      setNomeArquivo(null);
      setErro("Use um PNG de até 1 MB (fundo transparente).");
      return;
    }
    setErro(null);
    setNomeArquivo(file.name);
  }

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const file = fd.get("arquivo");
    if (!(file instanceof File) || file.size === 0) {
      setErro("Escolha uma imagem PNG.");
      document.getElementById("escolher-contra-assinatura")?.focus();
      return;
    }
    start(async () => {
      try {
        const res = await subirContraAssinatura(fd);
        if ("error" in res) {
          toast.error(res.error);
          return;
        }
        toast.success("Contra-assinatura atualizada. Vale nos próximos PDFs.");
        setOpen(false);
      } catch {
        toast.error("Sem conexão. Tente de novo.");
      }
    });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) {
          setNomeArquivo(null);
          setErro(null);
        }
      }}
    >
      <DialogTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Contra-assinatura do presidente"
            title="Contra-assinatura do presidente"
            className="text-muted-foreground"
          />
        }
      >
        <GearSix size={15} />
      </DialogTrigger>
      <DialogContent size="md">
        <DialogHeader>
          <DialogTitle>Contra-assinatura do presidente</DialogTitle>
          <DialogDescription className="leading-relaxed">
            A imagem sai em todos os termos de voluntário assinados. Subir de
            novo substitui a atual. Os PDFs já gerados continuam válidos.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <input
            ref={fileRef}
            type="file"
            name="arquivo"
            accept="image/png"
            className="hidden"
            tabIndex={-1}
            aria-hidden="true"
            onChange={onPick}
          />
          <div className="flex items-center gap-2">
            <Button
              id="escolher-contra-assinatura"
              type="button"
              variant="outline"
              size="sm"
              onClick={() => fileRef.current?.click()}
            >
              <UploadSimple size={14} />
              Escolher PNG
            </Button>
            <span className="min-w-0 truncate text-xs text-muted-foreground">
              {nomeArquivo ?? "PNG com fundo transparente, até 1 MB"}
            </span>
          </div>
          {erro && (
            <p role="alert" className="text-sm text-[var(--danger-text)]">
              {erro}
            </p>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={pending}>
              {pending && <CircleNotch size={14} className="animate-spin" />}
              {pending ? "Enviando…" : "Subir imagem"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// texto do wa.me vem de documentos/texto.ts (msgLinkAssinatura) — o termo
// do voluntário fala com a própria pessoa, o do jovem com a família

/** ⋯ da assinatura pendente (REALIZA-186) — WhatsApp (quando há telefone,
 *  o wa.me vem pronto do pai), Reenviar e Revogar por último abrindo o
 *  confirm controlado fora do popup. */
function AssinaturaAcoes({
  assinatura,
  waUrl,
  reenviando,
  onReenviar,
  confirmacao,
  onRevogar,
}: {
  assinatura: Assinatura;
  /** wa.me resolvido ou null (sem telefone — o item nem aparece) */
  waUrl: string | null;
  reenviando: boolean;
  onReenviar: () => void;
  confirmacao: { titulo: string; descricao: string };
  onRevogar: () => Promise<{ error?: string; ok?: boolean }>;
}) {
  const [revogando, setRevogando] = useState(false);
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={`Ações de "${assinatura.template?.titulo ?? "Documento"}"`}
          className={cn(
            buttonVariants({ variant: "ghost", size: "icon" }),
            "size-11 shrink-0 sm:size-8"
          )}
        >
          <DotsThreeVertical size={18} weight="bold" aria-hidden />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          {waUrl && (
            <DropdownMenuItem
              render={
                <a href={waUrl} target="_blank" rel="noopener noreferrer" />
              }
            >
              <WhatsappLogo size={16} data-icon="inline-start" aria-hidden />
              Enviar no WhatsApp
            </DropdownMenuItem>
          )}
          <DropdownMenuItem disabled={reenviando} onClick={onReenviar}>
            {reenviando ? (
              <CircleNotch
                size={16}
                className="animate-spin"
                data-icon="inline-start"
                aria-hidden
              />
            ) : (
              <PaperPlaneTilt size={16} data-icon="inline-start" aria-hidden />
            )}
            {reenviando ? "Reenviando…" : "Reenviar link"}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            variant="destructive"
            onClick={() => setRevogando(true)}
          >
            <Prohibit size={16} data-icon="inline-start" aria-hidden />
            Revogar assinatura
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <ConfirmDeleteButton
        open={revogando}
        onOpenChange={setRevogando}
        titulo={confirmacao.titulo}
        descricao={confirmacao.descricao}
        sucesso="Assinatura revogada."
        acao="Revogar assinatura"
        onConfirm={onRevogar}
      />
    </>
  );
}

/** Seção "Assinaturas" da ficha — irmã do DocumentoPessoa dentro dos dialogs
 *  de edição de /pessoas (que só a coordenação abre). O dialog desmonta o
 *  conteúdo ao fechar, então carregar no mount = recarregar a cada abertura. */
export function AssinaturasPessoa({
  tipo,
  id,
  nome,
  whatsapp,
  voluntario,
}: {
  tipo: "profile" | "mentorado";
  id: string;
  /** nome da pessoa — entra no texto de confirmação da revogação */
  nome: string;
  /** contato pra onde vai o link (jovem/responsável) — sem ele o botão
   *  WhatsApp não aparece e resta o "Copiar link" */
  whatsapp?: string | null;
  /** flag "sou voluntário" do cadastro: false tira o termo do pool de
   *  emissão — a ficha só mostra assinaturas já emitidas, se houver */
  voluntario?: boolean | null;
}) {
  const [itens, setItens] = useState<Assinatura[] | null>(null);
  const [falhou, setFalhou] = useState(false);
  const [reenviando, setReenviando] = useState<string | null>(null);
  const [solicitandoSlug, setSolicitandoSlug] = useState<string | null>(null);
  const primeiroNome = nome.split(" ")[0];
  // window.location.origin SSR-safe — no render o servidor não conhece a
  // origem do deploy (mesmo padrão dos links de /f, link-shared.ts)
  const origem = useOrigem();

  /** Releitura depois das mutações — a lista é estado local do client,
   *  router.refresh() não a alcança. */
  const carregar = useCallback(async () => {
    try {
      const res = await listarAssinaturasPessoa(tipo, id);
      if ("error" in res) {
        setFalhou(true);
        return;
      }
      setItens(res.itens);
      setFalhou(false);
    } catch {
      setFalhou(true);
    }
  }, [tipo, id]);

  // o dialog desmonta ao fechar — mount = abertura. setState vai em callback
  // (.then/.catch), mesmo padrão do fetch de mentor_profiles em pessoa-actions
  useEffect(() => {
    let vivo = true;
    listarAssinaturasPessoa(tipo, id)
      .then((res) => {
        if (!vivo) return;
        if ("error" in res) setFalhou(true);
        else {
          setItens(res.itens);
          setFalhou(false);
        }
      })
      .catch(() => {
        if (vivo) setFalhou(true);
      });
    return () => {
      vivo = false;
    };
  }, [tipo, id]);

  /** Emite o documento escolhido e já deixa o link na mão. Pending por
   *  slug — com 2 templates o rótulo "Gerando link…" não pode mentir no
   *  botão que não foi clicado. */
  async function solicitar(slug: string) {
    setSolicitandoSlug(slug);
    try {
      const res = await solicitarAssinatura({ tipo, id, slug });
      if ("error" in res) {
        toast.error(res.error);
        return;
      }
      // um link por documento — o menor emite o par de uma vez; cada linha
      // rotulada pelo doc pra não misturar destinatário na hora de enviar
      const rotuloDe = (s: string) =>
        TEMPLATES_POR_TIPO[tipo].find((t) => t.slug === s)?.rotulo ?? s;
      const texto = res.links
        .map((l) =>
          res.links.length > 1
            ? `${rotuloDe(l.slug)}: ${origem}${l.link}`
            : `${origem}${l.link}`
        )
        .join("\n");
      await copiar(
        texto,
        res.links.length > 1
          ? "2 links copiados. Encaminhe cada um ao destinatário certo."
          : whatsapp
            ? "Link copiado. Envie direto pelo botão WhatsApp abaixo."
            : "Link copiado. Envie por WhatsApp ou e-mail."
      );
      // faltante não bloqueia — quem assina completa no ato — mas a coord
      // precisa saber que o doc saiu com lacuna (pode valer preencher a
      // ficha antes de a pessoa abrir)
      if (res.faltantes?.length) {
        toast.warning(
          `Ficha incompleta: falta ${res.faltantes.join(" · ")}. ` +
            "Quem assina pode completar na hora, ou edite a ficha antes."
        );
      }
      await carregar();
    } catch {
      toast.error("Sem conexão. Tente de novo.");
    } finally {
      setSolicitandoSlug(null);
    }
  }

  /** Reenvio = token novo (o anterior morre na RPC) — o link novo já copia. */
  async function reenviar(a: Assinatura) {
    setReenviando(a.id);
    try {
      const res = await reenviarAssinatura(a.id);
      if ("error" in res) {
        toast.error(res.error);
        return;
      }
      await copiar(
        `${origem}${res.link}`,
        "Novo link copiado. O anterior foi desativado."
      );
      await carregar();
    } catch {
      toast.error("Sem conexão. Tente de novo.");
    } finally {
      setReenviando(null);
    }
  }

  async function revogar(a: Assinatura) {
    const res = await revogarAssinatura(a.id);
    if (!("error" in res)) void carregar();
    return res;
  }

  // um botão por template: só oferece emitir o que ainda não está pendente.
  // O clique emite o CONJUNTO devido (pro menor, os dois saem juntos na
  // action — o botão do irmão pendente só traz o link existente de volta).
  // O pool depende do tipo de ficha (profile → termo do voluntário,
  // mentorado → os dois documentos do jovem)
  const pendentesPorSlug = new Set(
    (itens ?? [])
      .filter((a) => a.status === "pendente")
      .map((a) => a.template?.slug)
  );
  const emissiveis = TEMPLATES_POR_TIPO[tipo].filter(
    (t) =>
      !pendentesPorSlug.has(t.slug) &&
      !(tipo === "profile" && t.slug === "termo-voluntario" && voluntario === false)
  );

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-medium">Assinaturas</p>
        {/* o termo do voluntário é self-service — mas a contra-assinatura é
            config global, então a engrenagem só aparece na ficha de pessoa */}
        {tipo === "profile" && <ContraAssinaturaDialog />}
      </div>

      {itens !== null && emissiveis.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {emissiveis.map((t) => (
            <Button
              key={t.slug}
              type="button"
              variant="outline"
              size="sm"
              className="h-auto min-h-11 md:pointer-fine:h-auto md:pointer-fine:min-h-8 max-w-full whitespace-normal py-1 text-left"
              disabled={solicitandoSlug !== null}
              aria-busy={solicitandoSlug === t.slug}
              onClick={() => solicitar(t.slug)}
            >
              {solicitandoSlug === t.slug ? (
                <CircleNotch size={14} className="animate-spin" />
              ) : (
                <PaperPlaneTilt size={14} />
              )}
              {solicitandoSlug === t.slug ? "Gerando link…" : `Gerar link: ${t.rotulo}`}
            </Button>
          ))}
        </div>
      )}

      {itens === null && !falhou && (
        <div className="space-y-2" aria-label="Carregando assinaturas">
          <Skeleton className="h-5 w-4/5" />
          <Skeleton className="h-5 w-3/5" />
        </div>
      )}

      {falhou && (
        <div className="flex items-center gap-2">
          <p className="text-xs text-muted-foreground">
            Não foi possível carregar as assinaturas.
          </p>
          <Button
            type="button"
            variant="ghost"
            size="xs"
            onClick={() => {
              setFalhou(false);
              void carregar();
            }}
          >
            Tentar de novo
          </Button>
        </div>
      )}

      {itens !== null && itens.length === 0 && (
        <p className="text-xs text-muted-foreground">Nenhuma assinatura ainda.</p>
      )}

      {itens !== null && itens.length > 0 && (
        <ul className="space-y-3">
          {itens.map((a) => {
            // o status "expirado" só grava quando o token é tocado (0033) —
            // um pendente com prazo vencido JÁ está morto; renderiza como
            // expirado em vez de prometer link que não funciona
            const vencido =
              a.status === "pendente" &&
              a.token_expira_em != null &&
              new Date(a.token_expira_em) < new Date();
            const st = STATUS[vencido ? "expirado" : a.status];
            const terminal =
              a.status === "expirado" ||
              a.status === "revogado" ||
              vencido;
            return (
              <li key={a.id}>
                <div className="flex items-center gap-2">
                  <st.Icone size={15} aria-hidden className={cn("shrink-0", st.icone)} />
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">
                    {a.template?.titulo ?? "Documento"}
                  </span>
                  <Badge variant="outline" className={cn("shrink-0", st.badge)}>
                    {st.rotulo}
                  </Badge>
                </div>
                <p className="pl-6 text-xs text-muted-foreground">
                  {a.status === "assinado" && a.assinado_em
                    ? `assinado em ${fmtDia.format(new Date(a.assinado_em))}`
                    : `emitido em ${fmtDia.format(new Date(a.created_at))}`}
                  {a.status === "pendente" && a.token_expira_em
                    ? ` · ${vencido ? "expirou" : "expira"} em ${fmtDia.format(new Date(a.token_expira_em))}`
                    : ""}
                  {a.assinatura_texto ? ` · ${a.assinatura_texto}` : ""}
                </p>
                <div className="flex flex-wrap items-center gap-x-1 pl-4">
                  {terminal && a.template?.slug && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      disabled={solicitandoSlug !== null}
                      aria-busy={solicitandoSlug === a.template!.slug}
                      onClick={() => solicitar(a.template!.slug)}
                    >
                      <PaperPlaneTilt size={13} />
                      Reemitir
                    </Button>
                  )}
                  {a.status === "pendente" && !vencido && (
                    <>
                      {/* primária visível (REALIZA-186): copiar funciona pra
                          qualquer canal — WhatsApp/reenviar/revogar vão pro ⋯ */}
                      <Button
                        type="button"
                        variant="ghost"
                        size="xs"
                        onClick={() =>
                          copiar(
                            `${origem}/assinar/${a.token}`,
                            "Link copiado. Envie ao responsável."
                          )
                        }
                      >
                        <Copy size={13} />
                        Copiar link
                      </Button>
                      <AssinaturaAcoes
                        assinatura={a}
                        waUrl={waLink(
                          whatsapp,
                          msgLinkAssinatura(
                            a.template?.slug,
                            nome,
                            `${origem}/assinar/${a.token}`
                          )
                        )}
                        reenviando={reenviando === a.id}
                        onReenviar={() => reenviar(a)}
                        confirmacao={{
                          titulo: `Revogar a assinatura de ${primeiroNome}?`,
                          descricao: `O link de "${a.template?.titulo ?? "Documento"}" deixa de funcionar. Para regularizar, é preciso gerar outro. Não dá para desfazer.`,
                        }}
                        onRevogar={() => revogar(a)}
                      />
                    </>
                  )}
                  {a.status === "assinado" && (
                    <a
                      href={`/api/assinatura/${a.id}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="-my-2 inline-flex min-h-11 items-center gap-1.5 rounded-[min(var(--radius-md),10px)] px-2 text-xs text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline sm:my-0 sm:min-h-6"
                    >
                      <FilePdf size={13} />
                      Ver PDF
                    </a>
                  )}
                  {/* revogar só tem efeito em doc vivo — em linha terminal a
                      ação útil é reemitir (acima), não revogar de novo. No
                      assinado a linha tem só 2 ações (PDF + revogar), fica
                      fora do ⋯ mesmo */}
                  {a.status === "assinado" && (
                    <ConfirmDeleteButton
                      titulo={`Revogar a assinatura de ${primeiroNome}?`}
                      descricao={`"${a.template?.titulo ?? "Documento"}" deixa de valer e o PDF sai desta ficha. Para regularizar, é preciso assinar de novo. Não dá para desfazer.`}
                      sucesso="Assinatura revogada."
                      acao="Revogar assinatura"
                      onConfirm={() => revogar(a)}
                      trigger={
                        <Button
                          type="button"
                          variant="ghost"
                          size="xs"
                          className="text-muted-foreground"
                        >
                          Revogar
                        </Button>
                      }
                    />
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
