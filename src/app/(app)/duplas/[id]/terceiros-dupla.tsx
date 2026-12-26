"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "@/lib/toast";
import {
  CheckCircle,
  CircleNotch,
  DotsThreeVertical,
  NotePencil,
  PaperPlaneTilt,
  PencilSimple,
  Plus,
  UserPlus,
  WhatsappLogo,
  XCircle,
} from "@phosphor-icons/react";
import {
  atualizarContatoTerceiro,
  cancelarContatoTerceiro,
  criarContatoTerceiro,
  registrarRespostaTerceiroManual,
  reemitirConviteTerceiro,
  salvarConsolidadoTerceiros,
} from "@/lib/actions-terceiros";
import type {
  TerceiroContato,
  TerceiroConsolidacao,
  TerceiroViaColeta,
  TerceiroVinculo,
} from "@/lib/terceiros/queries";
import {
  TERCEIROS_MAX,
  TERCEIROS_PISO_SUGERIDO,
  vagasTerceiros,
} from "@/lib/terceiros/regua";
import { formatDate, waLink } from "@/lib/ciclo";
import { CopiarLink } from "@/components/forms/copiar-link";
import { primeiroNome, urlPublica } from "@/components/forms/link-shared";
import { useOrigem } from "@/components/forms/use-origem";
import { ConfirmDeleteButton } from "@/components/confirm-delete-button";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { FormSurface } from "@/components/form-surface";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

// Painel "Avaliação por terceiros" da ficha da dupla (0103 — guia DPP
// semana 1→2; régua flexibilizada na 0195, REALIZA-387). O jovem indica
// pelo menos 3 pessoas que o conhecem bem, até 9 no total — o 3+3+3 do
// guia virou sugestão de composição na copy (vínculo = rótulo). O mentor
// manda a cada uma um link com 2 perguntas abertas, lê as respostas
// identificadas e consolida ANONIMAMENTE pro jovem — que só vê a síntese
// depois de publicada.

const VINCULO_LABEL: Record<TerceiroVinculo, string> = {
  amigo: "Amigo ou amiga",
  familiar: "Familiar",
  colega: "Colega",
  outro: "Outro",
};

const VIA_LABEL: Record<TerceiroViaColeta, string> = {
  telefone: "Telefone",
  presencial: "Presencial",
  papel: "Papel",
  outro: "Outro",
};

const STATUS_BADGE: Record<
  TerceiroContato["status"],
  { label: string; className: string }
> = {
  respondido: {
    label: "respondeu",
    className: "bg-[var(--ok)]/15 text-[var(--ok-text)]",
  },
  pendente: {
    label: "aguardando",
    className: "bg-[var(--warn)]/15 text-[var(--warn-text)]",
  },
  expirado: { label: "expirado", className: "" },
};

/** primeiroNome capitalizado — "Olá, Carlos!" (o compartilhado devolve cru) */
function nomeExib(nome: string | null | undefined): string {
  const p = primeiroNome(nome);
  return p ? p.charAt(0).toUpperCase() + p.slice(1) : "";
}

function msgConviteWhatsApp(
  convidadoNome: string,
  jovemNome: string,
  token: string,
  origem: string,
  /** nome do mentor quando é ele quem envia — um convite sem remetente
   *  vindo do número dele lê anônimo; omitido = texto de equipe */
  remetenteNome?: string
): string {
  const c = nomeExib(convidadoNome);
  const j = nomeExib(jovemNome);
  const url = urlPublica(token, origem, "/t");
  if (remetenteNome) {
    const m = nomeExib(remetenteNome);
    const quem = m ? `${m}, que faz` : "quem faz";
    return `Olá, ${c}! Aqui é ${quem} a mentoria com ${j}. Foi ${j} quem indicou você pra contar como vê essa pessoa. São só 2 perguntas rápidas e sua resposta é confidencial: ${url}`;
  }
  return `Olá, ${c}! Aqui é a equipe do Realiza.vc. ${j} indicou você pra contar como vê essa pessoa. É a avaliação por terceiros do Programa de Mentoria Realiza.vc. São só 2 perguntas rápidas e sua resposta é confidencial: ${url}`;
}

/** Expiração é lazy no banco (só vira 'expirado' quando o link é tocado) —
 *  a tela já trata um pendente vencido como expirado pra não entregar
 *  badge "aguardando" + link morto (molde da lista de links do /f). */
function statusEfetivo(c: TerceiroContato): TerceiroContato["status"] {
  if (c.status === "pendente" && new Date(c.expira_em) < new Date())
    return "expirado";
  return c.status;
}

function LinhaContato({
  contato,
  duplaId,
  jovemNome,
  podeGerenciar,
  jornadaViva,
  remetenteNome,
}: {
  contato: TerceiroContato;
  duplaId: string;
  jovemNome: string;
  podeGerenciar: boolean;
  jornadaViva: boolean;
  remetenteNome?: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [editando, setEditando] = useState(false);
  // cancelar via item do ⋯ — o confirm é controlado, sem trigger próprio
  const [cancelando, setCancelando] = useState(false);
  // lançamento manual da resposta (449/463) — pendente e expirado
  const [registrando, setRegistrando] = useState(false);
  const origem = useOrigem();
  const status = statusEfetivo(contato);
  const badge = STATUS_BADGE[status];

  function reemitir() {
    start(async () => {
      // rede caída rejeita a action — sem o catch o erro subia pro boundary
      const r = await reemitirConviteTerceiro(contato.id).catch(() => null);
      if (!r) {
        toast.error("Sem conexão. Tente de novo.");
        return;
      }
      if ("error" in r) {
        toast.error(r.error);
        return;
      }
      // o token novo (ou o reutilizado) já vai pra área de transferência —
      // senão o mentor fecha o toast e o link "novo" continua invisível
      try {
        await navigator.clipboard.writeText(
          urlPublica(r.token, origem, "/t")
        );
        toast.success(
          r.reutilizado
            ? "O link pendente é o mesmo. Copiado de novo."
            : "Novo link copiado. O antigo parou de funcionar."
        );
      } catch {
        toast.success(
          r.reutilizado
            ? "O link pendente é o mesmo. Copie na linha do contato."
            : "Link novo gerado. Copie na linha do contato."
        );
      }
      router.refresh();
    });
  }

  return (
    <li className="py-3 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-start gap-2">
        <div className="min-w-48 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-medium">{contato.nome}</p>
            <Badge variant="outline" className="font-normal">
              {VINCULO_LABEL[contato.vinculo]}
            </Badge>
            <Badge
              variant={status === "expirado" ? "outline" : "default"}
              className={badge.className}
            >
              {badge.label}
            </Badge>
          </div>
          {status === "respondido" && contato.respondido_em && (
            <p className="mt-0.5 text-xs tabular-nums text-muted-foreground">
              Respondeu em {formatDate(contato.respondido_em)}
            </p>
          )}
          {/* selo de origem (449/463): resposta lançada manualmente carrega
              quem registrou + como foi coletada — fica visível sem abrir */}
          {contato.resposta?.origem === "manual" && (
            <Badge variant="secondary" className="mt-1 font-normal">
              <NotePencil size={12} aria-hidden />
              registro manual
              {contato.resposta.coletado_via
                ? ` · ${VIA_LABEL[contato.resposta.coletado_via].toLowerCase()}`
                : ""}
            </Badge>
          )}
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {/* primária por estado (REALIZA-186): copiar no pendente, reemitir
              no expirado. Pendente leva ⋯ (WhatsApp/editar/cancelar); o
              expirado fica com 2 botões mesmo (reemitir + editar) */}
          {status === "pendente" && podeGerenciar && jornadaViva && (
            <CopiarLink token={contato.token} caminho="/t" />
          )}
          {status === "expirado" && podeGerenciar && jornadaViva && (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={reemitir}
                disabled={pending}
              >
                {pending ? (
                  <CircleNotch className="animate-spin" aria-hidden />
                ) : (
                  <PaperPlaneTilt aria-hidden />
                )}
                Criar novo link
              </Button>
              {/* expirado também edita: o caminho de consertar indicação
                  errada é editar a row + reemitir (a delete policy segue
                  só-pendente — cancelar um expirado não tem efeito) */}
              <Button
                variant="ghost"
                size="sm"
                className="text-muted-foreground"
                onClick={() => setEditando(true)}
              >
                Editar
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger
                  aria-label={`Ações do contato ${contato.nome}`}
                  className={cn(
                    buttonVariants({ variant: "ghost", size: "icon" }),
                    "size-11 shrink-0 sm:size-8"
                  )}
                >
                  <DotsThreeVertical size={18} weight="bold" aria-hidden />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <DropdownMenuItem onClick={() => setRegistrando(true)}>
                    <NotePencil
                      size={16}
                      data-icon="inline-start"
                      aria-hidden
                    />
                    Registrar resposta
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </>
          )}
          {status === "pendente" && podeGerenciar && jornadaViva && (
            <DropdownMenu>
              <DropdownMenuTrigger
                aria-label={`Ações do contato ${contato.nome}`}
                className={cn(
                  buttonVariants({ variant: "ghost", size: "icon" }),
                  "size-11 shrink-0 sm:size-8"
                )}
              >
                <DotsThreeVertical size={18} weight="bold" aria-hidden />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                {(() => {
                  // mesmo href do NudgeButton: /api/nudge loga o contato
                  // antes de saltar pro wa.me — sem telefone não há item
                  const wa = waLink(
                    contato.whatsapp,
                    msgConviteWhatsApp(
                      contato.nome,
                      jovemNome,
                      contato.token,
                      origem,
                      remetenteNome
                    )
                  );
                  return wa ? (
                    <DropdownMenuItem
                      render={
                        <a
                          href={`/api/nudge?d=${encodeURIComponent(duplaId)}&to=${encodeURIComponent(wa)}&t=contato`}
                          target="_blank"
                          rel="noopener noreferrer"
                        />
                      }
                    >
                      <WhatsappLogo
                        size={16}
                        data-icon="inline-start"
                        aria-hidden
                      />
                      Enviar no WhatsApp
                    </DropdownMenuItem>
                  ) : null;
                })()}
                <DropdownMenuItem onClick={() => setEditando(true)}>
                  <PencilSimple
                    size={16}
                    data-icon="inline-start"
                    aria-hidden
                  />
                  Editar contato
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setRegistrando(true)}>
                  <NotePencil
                    size={16}
                    data-icon="inline-start"
                    aria-hidden
                  />
                  Registrar resposta
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  variant="destructive"
                  onClick={() => setCancelando(true)}
                >
                  <XCircle size={16} data-icon="inline-start" aria-hidden />
                  Cancelar convite
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          {(status === "pendente" || status === "expirado") &&
            podeGerenciar &&
            jornadaViva && (
            <>
              {/* montagem condicional (como o ItemDialog do PDM): a
                  superfície remonta a cada abertura e os campos nascem
                  limpos — sem reset manual de estado */}
              {editando && (
                <EditarContatoDialog
                  contato={contato}
                  onFechar={() => setEditando(false)}
                />
              )}
              {registrando && (
                <RegistrarRespostaDialog
                  duplaId={duplaId}
                  contato={contato}
                  jovemNome={jovemNome}
                  onFechar={() => setRegistrando(false)}
                />
              )}
              {status === "pendente" && (
                <ConfirmDeleteButton
                  open={cancelando}
                  onOpenChange={setCancelando}
                  titulo={`Cancelar o convite de ${primeiroNome(contato.nome)}?`}
                  descricao="O link para de funcionar na hora. Quem ainda não respondeu perde o acesso."
                  acao="Cancelar convite"
                  onConfirm={() => cancelarContatoTerceiro(contato.id)}
                  sucesso={`Convite de ${primeiroNome(contato.nome)} cancelado.`}
                />
              )}
            </>
          )}
        </div>
      </div>

      {status === "respondido" && contato.resposta && (
        <details className="group mt-2">
          <summary className="cursor-pointer select-none text-xs font-medium text-muted-foreground underline-offset-2 outline-none transition-colors hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring">
            Ver resposta de {primeiroNome(contato.nome)}
          </summary>
          <div className="mt-2 space-y-2 rounded-lg bg-muted/50 p-3 text-sm">
            {contato.resposta.origem === "manual" && (
              <p className="text-xs text-muted-foreground">
                Registrada por{" "}
                {contato.resposta.registrado?.nome ?? "a equipe"}
                {contato.resposta.coletado_via
                  ? ` · coleta por ${VIA_LABEL[contato.resposta.coletado_via].toLowerCase()}`
                  : ""}
                {" · consentimento declarado"}
              </p>
            )}
            <div>
              <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
                Pontos fortes
              </p>
              <p className="mt-0.5 whitespace-pre-wrap leading-relaxed">
                {contato.resposta.pontos_fortes}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
                Aspectos a melhorar
              </p>
              <p className="mt-0.5 whitespace-pre-wrap leading-relaxed">
                {contato.resposta.a_melhorar}
              </p>
            </div>
          </div>
        </details>
      )}
    </li>
  );
}

function EditarContatoDialog({
  contato,
  onFechar,
}: {
  contato: TerceiroContato;
  onFechar: () => void;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [nome, setNome] = useState(contato.nome);
  const [vinculo, setVinculo] = useState<TerceiroVinculo>(contato.vinculo);
  const [whatsapp, setWhatsapp] = useState(contato.whatsapp ?? "");

  function salvar() {
    start(async () => {
      const r = await atualizarContatoTerceiro(contato.id, {
        nome,
        vinculo,
        whatsapp: whatsapp || null,
      }).catch(() => null);
      if (!r) {
        toast.error("Sem conexão. Tente de novo.");
        return;
      }
      if ("error" in r) {
        toast.error(r.error);
        return;
      }
      toast.success("Contato atualizado.");
      onFechar();
      router.refresh();
    });
  }

  // 022/US6 — 3 campos = form denso: superfície única por viewport
  // (Dialog lg no desktop, Sheet de rodapé no celular)
  return (
    <FormSurface
      open
      onOpenChange={(v) => !v && onFechar()}
      titulo="Editar contato"
      descricao="O link continua o mesmo. Só o cadastro muda."
      footer={
        <>
          <Button type="button" variant="outline" onClick={onFechar}>
            Cancelar
          </Button>
          <Button onClick={salvar} disabled={pending}>
            {pending ? (
              <CircleNotch className="animate-spin" aria-hidden />
            ) : null}
            Salvar
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <div className="space-y-1.5">
          <Label htmlFor={`nome-${contato.id}`}>Nome</Label>
          <Input
            id={`nome-${contato.id}`}
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            maxLength={120}
          />
        </div>
        <div className="space-y-1.5">
          <Label id={`vinculo-${contato.id}-label`}>Vínculo</Label>
          <Select
            value={vinculo}
            onValueChange={(v) => v && setVinculo(v)}
            items={VINCULO_LABEL}
          >
            <SelectTrigger
              id={`vinculo-${contato.id}`}
              aria-labelledby={`vinculo-${contato.id}-label vinculo-${contato.id}`}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(Object.keys(VINCULO_LABEL) as TerceiroVinculo[]).map((v) => (
                <SelectItem key={v} value={v}>
                  {VINCULO_LABEL[v]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`wa-${contato.id}`}>WhatsApp (opcional)</Label>
          <Input
            id={`wa-${contato.id}`}
            value={whatsapp}
            onChange={(e) => setWhatsapp(e.target.value)}
            placeholder="11999998888"
            inputMode="tel"
            maxLength={25}
          />
        </div>
      </div>
    </FormSurface>
  );
}

/** Lançamento manual (449/463): a pessoa respondeu por fora (telefone,
 *  presencial, papel…) e o mentor/coord transcreve. As perguntas são as
 *  mesmas do link público; a resposta nasce imutável como a do link.
 *  `contato === null` = pessoa nova (cria a indicação sem whatsapp junto). */
function RegistrarRespostaDialog({
  duplaId,
  contato,
  jovemNome,
  onFechar,
}: {
  duplaId: string;
  contato: TerceiroContato | null;
  jovemNome: string;
  onFechar: () => void;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const pessoaNova = contato === null;
  const [nome, setNome] = useState("");
  const [vinculo, setVinculo] = useState<TerceiroVinculo>("amigo");
  const [fortes, setFortes] = useState("");
  const [melhorar, setMelhorar] = useState("");
  const [via, setVia] = useState<TerceiroViaColeta>("telefone");
  const [consentimento, setConsentimento] = useState(false);
  const jovem = nomeExib(jovemNome) || "o jovem";
  const [falta, setFalta] = useState<{ id: string; msg: string } | null>(null);

  function oQueFalta() {
    if (pessoaNova && nome.trim().length < 2)
      return { id: "manual-nome", msg: "Escreva o nome da pessoa." };
    if (!fortes.trim())
      return { id: "manual-fortes", msg: "Escreva os pontos fortes." };
    if (!melhorar.trim())
      return { id: "manual-melhorar", msg: "Escreva o que pode melhorar." };
    if (!consentimento)
      return {
        id: "manual-consentimento",
        msg: "Marque que a pessoa autorizou o registro.",
      };
    return null;
  }

  function registrar() {
    const f = oQueFalta();
    setFalta(f);
    if (f) {
      document.getElementById(f.id)?.focus();
      return;
    }
    start(async () => {
      const r = await registrarRespostaTerceiroManual(duplaId, {
        contatoId: contato?.id ?? null,
        nome: pessoaNova ? nome : undefined,
        vinculo: pessoaNova ? vinculo : undefined,
        pontosFortes: fortes,
        aMelhorar: melhorar,
        coletadoVia: via,
        consentimento,
      }).catch(() => null);
      if (!r) {
        toast.error("Sem conexão. Tente de novo.");
        return;
      }
      if ("error" in r) {
        toast.error(r.error);
        return;
      }
      toast.success(
        `Resposta de ${primeiroNome(contato?.nome ?? nome)} registrada.`
      );
      onFechar();
      router.refresh();
    });
  }

  // 022/US6 — o mais denso dos três (até 6 campos + consentimento):
  // xl no desktop, Sheet de rodapé no celular
  return (
    <FormSurface
      open
      onOpenChange={(v) => !v && onFechar()}
      titulo={
        pessoaNova
          ? "Registrar resposta de pessoa nova"
          : `Registrar resposta de ${primeiroNome(contato.nome)}`
      }
      descricao="Use quando a pessoa respondeu por telefone, conversa ou papel. Depois de salvar, não dá para editar."
      size="xl"
      footer={
        <>
          <Button type="button" variant="outline" onClick={onFechar}>
            Cancelar
          </Button>
          <Button onClick={registrar} disabled={pending}>
            {pending ? (
              <CircleNotch className="animate-spin" aria-hidden />
            ) : (
              <NotePencil aria-hidden />
            )}
            Registrar resposta
          </Button>
        </>
      }
    >
      <div className="space-y-3" onChange={() => setFalta(null)}>
        {pessoaNova && (
          <>
            <div className="space-y-1.5">
              <Label htmlFor="manual-nome">Nome</Label>
              <Input
                id="manual-nome"
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                placeholder="Nome da pessoa que respondeu"
                maxLength={120}
                autoFocus
                aria-invalid={falta?.id === "manual-nome" || undefined}
              />
              <Falta de={falta} id="manual-nome" />
            </div>
            <div className="space-y-1.5">
              <Label id="manual-vinculo-label">Vínculo</Label>
              <Select
                value={vinculo}
                onValueChange={(v) => v && setVinculo(v)}
                items={VINCULO_LABEL}
              >
                <SelectTrigger
                  id="manual-vinculo"
                  aria-labelledby="manual-vinculo-label manual-vinculo"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(VINCULO_LABEL) as TerceiroVinculo[]).map(
                    (v) => (
                      <SelectItem key={v} value={v}>
                        {VINCULO_LABEL[v]}
                      </SelectItem>
                    )
                  )}
                </SelectContent>
              </Select>
            </div>
          </>
        )}
        <div className="space-y-1.5">
          <Label htmlFor="manual-fortes">
            Quais são os pontos fortes de {jovem}?
          </Label>
          <Textarea
            id="manual-fortes"
            value={fortes}
            onChange={(e) => setFortes(e.target.value)}
            rows={3}
            maxLength={4000}
            autoFocus={!pessoaNova}
            aria-invalid={falta?.id === "manual-fortes" || undefined}
          />
          <Falta de={falta} id="manual-fortes" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="manual-melhorar">
            E o que {jovem} poderia melhorar?
          </Label>
          <Textarea
            id="manual-melhorar"
            value={melhorar}
            onChange={(e) => setMelhorar(e.target.value)}
            rows={3}
            maxLength={4000}
            aria-invalid={falta?.id === "manual-melhorar" || undefined}
          />
          <Falta de={falta} id="manual-melhorar" />
        </div>
        <div className="space-y-1.5">
          <Label id="manual-via-label">Como a resposta foi coletada?</Label>
          <Select
            value={via}
            onValueChange={(v) => v && setVia(v)}
            items={VIA_LABEL}
          >
            <SelectTrigger
              id="manual-via"
              aria-labelledby="manual-via-label manual-via"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(Object.keys(VIA_LABEL) as TerceiroViaColeta[]).map((v) => (
                <SelectItem key={v} value={v}>
                  {VIA_LABEL[v]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <label className="flex cursor-pointer items-start gap-2.5 rounded-lg bg-muted/40 px-3 py-2.5 text-sm transition-colors hover:bg-muted/70">
          <Checkbox
            id="manual-consentimento"
            checked={consentimento}
            onCheckedChange={(v) => {
              setConsentimento(v);
              setFalta(null);
            }}
            className="mt-0.5"
          />
          <span>
            A pessoa autorizou o registro desta resposta na plataforma.
          </span>
        </label>
        <Falta de={falta} id="manual-consentimento" />
      </div>
    </FormSurface>
  );
}

/** Erro do campo que falta, logo abaixo dele. */
function Falta({
  de,
  id,
}: {
  de: { id: string; msg: string } | null;
  id: string;
}) {
  return de?.id === id ? (
    <p role="alert" className="text-sm text-destructive">
      {de.msg}
    </p>
  ) : null;
}

function NovoContatoDialog({
  duplaId,
  vagas,
  onClose,
}: {
  duplaId: string;
  vagas: number;
  onClose: () => void;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [nome, setNome] = useState("");
  const [vinculo, setVinculo] = useState<TerceiroVinculo>("amigo");
  const [whatsapp, setWhatsapp] = useState("");
  const origem = useOrigem();
  const [falta, setFalta] = useState<{ id: string; msg: string } | null>(null);

  function criar() {
    if (nome.trim().length < 2) {
      setFalta({ id: "novo-nome", msg: "Escreva o nome da pessoa." });
      document.getElementById("novo-nome")?.focus();
      return;
    }
    start(async () => {
      const r = await criarContatoTerceiro(duplaId, {
        nome,
        vinculo,
        whatsapp: whatsapp || null,
      }).catch(() => null);
      if (!r) {
        toast.error("Sem conexão. Tente de novo.");
        return;
      }
      if ("error" in r) {
        toast.error(r.error);
        return;
      }
      try {
        await navigator.clipboard.writeText(urlPublica(r.token, origem, "/t"));
        toast.success("Convite criado. Link copiado pra enviar.");
      } catch {
        toast.success("Convite criado. Copie o link na linha do contato.");
      }
      onClose();
      router.refresh();
    });
  }

  return (
    <FormSurface
      open
      onOpenChange={(v) => !v && onClose()}
      titulo="Indicar pessoa"
      descricao={`Cada pessoa recebe um link próprio e responde 2 perguntas, sem senha. Vale misturar amigos, familiares e colegas. ${
        vagas === 1 ? "Resta 1 vaga" : `Restam ${vagas} vagas`
      }.`}
      footer={
        <>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button onClick={criar} disabled={pending}>
            {pending ? (
              <CircleNotch className="animate-spin" aria-hidden />
            ) : (
              <UserPlus aria-hidden />
            )}
            Criar convite
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <div className="space-y-1.5">
          <Label htmlFor="novo-nome">Nome</Label>
          <Input
            id="novo-nome"
            value={nome}
            onChange={(e) => {
              setNome(e.target.value);
              setFalta(null);
            }}
            placeholder="Nome da pessoa indicada"
            maxLength={120}
            autoFocus
            aria-invalid={falta ? true : undefined}
          />
          <Falta de={falta} id="novo-nome" />
        </div>
        <div className="space-y-1.5">
          <Label id="novo-vinculo-label">Vínculo</Label>
          <Select
            value={vinculo}
            onValueChange={(v) => v && setVinculo(v)}
            items={VINCULO_LABEL}
          >
            <SelectTrigger
              id="novo-vinculo"
              aria-labelledby="novo-vinculo-label novo-vinculo"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(Object.keys(VINCULO_LABEL) as TerceiroVinculo[]).map((v) => (
                <SelectItem key={v} value={v}>
                  {VINCULO_LABEL[v]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="novo-wa">WhatsApp (opcional)</Label>
          <Input
            id="novo-wa"
            value={whatsapp}
            onChange={(e) => setWhatsapp(e.target.value)}
            placeholder="11999998888"
            inputMode="tel"
            maxLength={25}
            aria-describedby="novo-wa-dica"
          />
          <p id="novo-wa-dica" className="text-xs text-muted-foreground">
            Com o número, você envia o link direto no WhatsApp.
          </p>
        </div>
      </div>
    </FormSurface>
  );
}

function Consolidacao({
  duplaId,
  consolidacao,
  podeGerenciar,
}: {
  duplaId: string;
  consolidacao: TerceiroConsolidacao | null;
  podeGerenciar: boolean;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [texto, setTexto] = useState(consolidacao?.consolidado ?? "");
  const publicado = consolidacao?.publicado_em != null;

  function salvar(publicar: boolean) {
    start(async () => {
      const r = await salvarConsolidadoTerceiros(duplaId, texto, publicar).catch(() => null);
      if (!r) {
        toast.error("Sem conexão. Tente de novo.");
        return;
      }
      if ("error" in r) {
        toast.error(r.error);
        return;
      }
      toast.success(
        publicar
          ? "Resumo publicado. O jovem já vê na área dele."
          : publicado
            ? "Despublicado. O jovem não vê mais."
            : "Rascunho salvo."
      );
      router.refresh();
    });
  }

  if (!podeGerenciar) {
    if (!consolidacao?.consolidado) return null;
    return (
      <div className="rounded-lg bg-muted/50 p-3">
        <div className="flex items-center gap-2">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
            Resumo para o jovem
          </p>
          {publicado ? (
            <Badge className="bg-[var(--ok)]/15 text-[var(--ok-text)]">
              publicado
            </Badge>
          ) : (
            <Badge variant="secondary">rascunho · o jovem não vê</Badge>
          )}
        </div>
        <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed">
          {consolidacao.consolidado}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-2 border-t border-border/60 pt-3">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
          Resumo para o jovem
        </p>
        {publicado ? (
          <Badge className="bg-[var(--ok)]/15 text-[var(--ok-text)]">
            <CheckCircle aria-hidden /> publicado
          </Badge>
        ) : (
          <Badge variant="secondary">rascunho · o jovem não vê</Badge>
        )}
      </div>
      <p className="text-sm leading-relaxed text-muted-foreground">
        Escreva o que se repetiu nas respostas, sem dizer quem falou. O jovem
        lê só este texto.
      </p>
      <Textarea
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        placeholder="Ex.: O que mais apareceu foi… Os pontos a olhar são…"
        rows={4}
        maxLength={8000}
        className="text-sm"
      />
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => salvar(false)}
          disabled={pending}
        >
          {pending ? <CircleNotch className="animate-spin" aria-hidden /> : null}
          {publicado ? "Despublicar" : "Salvar rascunho"}
        </Button>
        <Button
          type="button"
          size="sm"
          onClick={() => salvar(true)}
          disabled={pending || !texto.trim()}
        >
          {publicado ? "Atualizar publicação" : "Publicar pro jovem"}
        </Button>
        {!texto.trim() && (
          <span className="text-xs text-muted-foreground">
            Escreva o resumo para publicar.
          </span>
        )}
      </div>
    </div>
  );
}

export function TerceirosDupla({
  duplaId,
  contatos,
  consolidacao,
  mentoradoNome,
  podeGerenciar,
  jornadaViva,
  remetenteNome,
  className,
}: {
  duplaId: string;
  contatos: TerceiroContato[];
  consolidacao: TerceiroConsolidacao | null;
  mentoradoNome: string;
  /** mentor da dupla + coord gerenciam; supervisor lê identificado
   *  (RLS deixa) mas não cria nem consolida */
  podeGerenciar: boolean;
  /** ativa|pausada — dupla fechada vira só leitura */
  jornadaViva: boolean;
  /** nome do mentor quando é ele quem opera — assina o convite do
   *  WhatsApp como pessoa (sem ele o texto sai em voz de equipe) */
  remetenteNome?: string;
  className?: string;
}) {
  const [dialogAberto, setDialogAberto] = useState(false);
  const [registrandoNovo, setRegistrandoNovo] = useState(false);
  const respondidos = contatos.filter((c) => c.status === "respondido").length;
  const vagas = vagasTerceiros(contatos.length);
  const aberto = contatos.length > 0;

  return (
    <section
      className={cn(
        "rounded-xl bg-card p-4 shadow-[var(--shadow-border)]",
        className
      )}
    >
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-base font-semibold">Avaliação por terceiros</h2>
        {aberto && (
          <Badge variant="secondary" className="tabular-nums">
            {respondidos}/{contatos.length} respostas
          </Badge>
        )}
        {aberto && respondidos === contatos.length && contatos.length > 0 && (
          <Badge className="bg-[var(--ok)]/15 text-[var(--ok-text)]">
            <CheckCircle aria-hidden /> completo
          </Badge>
        )}
      </div>
      <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
        Pessoas que conhecem bem o jovem contam como o veem. Indique pelo menos{" "}
        {TERCEIROS_PISO_SUGERIDO} (até {TERCEIROS_MAX}), no 1º ou 2º encontro.
        Depois você escreve um resumo sem nomes, e o jovem só vê o resumo.
      </p>

      {aberto && (
        <ul className="mt-2 divide-y divide-border/60">
          {contatos.map((c) => (
            <LinhaContato
              key={c.id}
              contato={c}
              duplaId={duplaId}
              jovemNome={mentoradoNome}
              podeGerenciar={podeGerenciar}
              jornadaViva={jornadaViva}
              remetenteNome={remetenteNome}
            />
          ))}
        </ul>
      )}

      {!aberto && (
        <p className="mt-2 rounded-lg bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
          Ninguém indicado ainda. Peça ao jovem nomes de quem o conhece bem.
        </p>
      )}

      {podeGerenciar && jornadaViva && vagas > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {/* os dois forms abrem em FormSurface (Dialog no desktop, Sheet
              de rodapé no celular) e montam sob demanda — os campos
              nascem limpos a cada abertura */}
          <Button
            variant="outline"
            size="sm"
            aria-haspopup="dialog"
            onClick={() => setDialogAberto(true)}
          >
            <Plus aria-hidden />
            Indicar pessoa
          </Button>
          {/* resposta coletada por fora entra direto — sem convite/link,
              a indicação nasce junto no lançamento (449/463) */}
          <Button
            variant="ghost"
            size="sm"
            className="text-muted-foreground"
            aria-haspopup="dialog"
            onClick={() => setRegistrandoNovo(true)}
          >
            <NotePencil aria-hidden />
            Registrar resposta
          </Button>
          {dialogAberto && (
            <NovoContatoDialog
              duplaId={duplaId}
              vagas={vagas}
              onClose={() => setDialogAberto(false)}
            />
          )}
          {registrandoNovo && (
            <RegistrarRespostaDialog
              duplaId={duplaId}
              contato={null}
              jovemNome={mentoradoNome}
              onFechar={() => setRegistrandoNovo(false)}
            />
          )}
        </div>
      )}

      {(aberto || consolidacao?.consolidado) && (
        <div className="mt-3">
          <Consolidacao
            duplaId={duplaId}
            consolidacao={consolidacao}
            podeGerenciar={podeGerenciar && jornadaViva}
          />
        </div>
      )}
    </section>
  );
}
