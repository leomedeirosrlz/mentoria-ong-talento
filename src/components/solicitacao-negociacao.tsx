"use client";

import { useState, useTransition } from "react";
import {
  ArrowsClockwise,
  CheckCircle,
  DotsThreeVertical,
  ThumbsDown,
  WhatsappLogo,
  XCircle,
} from "@phosphor-icons/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { toast } from "@/lib/toast";

/** corrida de aceite → copy humana (o erro cru da RPC virava toast técnico;
 *  onErro segue recebendo a mensagem original — marcarTomada testa nela) */
const toastErro = (e: string) =>
  toast.error(
    ERRO_JA_ACEITA.test(e)
      ? "Este pedido já foi aceito por outro especialista."
      : e
  );
import {
  aceitarProposta,
  aceitarSolicitacao,
  cancelarSolicitacao,
  contraProporSolicitacao,
  recusarSolicitacao,
} from "@/lib/actions-especialista";
import type {
  AppRole,
  Disponibilidade,
  JovemContato,
  SolicitacaoEspecialista,
  SolicitacaoProposta,
} from "@/lib/types";
import { EquipeWaDialog } from "@/components/jovem-equipe-wa";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmDeleteButton } from "@/components/confirm-delete-button";
import {
  formatDiaHora,
  formatDiaNum,
  formatDiaSemana,
  rotuloSlot,
  slotCompativel,
  tempoRelativo,
  toDateStr,
} from "@/lib/ciclo";
import {
  ocupadoEmChoque,
  type OcupadoRotulado,
} from "@/lib/sugestoes-encontro";
import { cn, ERRO_JA_ACEITA } from "@/lib/utils";

/** "19:00" da grade do especialista — derivado do formatDiaHora pra ficar
 *  no fuso do programa (os helpers de ciclo.ts todos usam America/Sao_Paulo;
 *  Date.getHours() local poderia divergir do rótulo). */
function horaDoSlot(iso: string): string {
  return formatDiaHora(iso).split("às ")[1] ?? "";
}

/** "19h" — chip do slot; hora quebrada ("19:30") fica como veio. */
function horaCurta(iso: string): string {
  return horaDoSlot(iso).replace(/:00$/, "h");
}

/** Rótulo do dia na grade: "Seg 13" + a janela do dia "14–18h" (a faixa do
 *  primeiro ao último horário livre + 1h — slot é hora de início). */
function rotuloDia(iso: string): string {
  const semana = formatDiaSemana(iso);
  const curta = semana ? semana.slice(0, 3) : "";
  const dia = curta
    ? `${curta.charAt(0).toUpperCase()}${curta.slice(1)} ${formatDiaNum(iso)}`
    : formatDiaNum(iso);
  return dia;
}

function faixaDoDia(slotsDia: string[]): string {
  const horas = slotsDia.map((s) => parseInt(horaDoSlot(s), 10));
  const min = Math.min(...horas);
  const max = Math.max(...horas) + 1;
  return `${min}–${max}h`;
}

/** Quem pode recusar: só o especialista procurado/engajado (a recusa é um
 *  não pessoal — pedido broadcast o especialista simplesmente não pega). */
function podeRecusar(s: SolicitacaoEspecialista, meuId: string): boolean {
  return s.especialista_desejado_id === meuId || s.especialista_id === meuId;
}

/** O nome exibido é o social quando existe — o civil segue sendo o campo
 *  de escrita; quem lê (staff, jovem, especialista) reconhece a pessoa pelo
 *  nome que ela usa. */
const nomeDe = (
  p?: { nome: string; nome_social?: string | null } | null
): string | null => (p ? (p.nome_social ?? p.nome) : null);

/** " por Sofia" — quem recusou, quando o nome chega no mural. */
function quemRecusou(sol: SolicitacaoEspecialista) {
  const n = nomeDe(sol.especialista) ?? nomeDe(sol.desejado);
  return n ? ` por ${n}` : "";
}

/** Nome do autor da proposta quando o embed `autor` vem null — o
 *  profiles_select da 0076 devolve null pro profile que o leitor não
 *  alcança (jovem fora da dupla dele; qualquer profile pro papel
 *  mentorado). A solicitação pai resolve os dois lados da mesa sem
 *  consultar profile: especialista engajado/dirigido pelos campos da
 *  própria solicitação; o autor do pedido é o created_by — jovem chega
 *  pelo mentorado_nome plano, staff sem nome plano vira "a equipe". */
function nomeAutor(
  p: SolicitacaoProposta,
  s: SolicitacaoEspecialista
): string | null {
  if (p.autor?.nome) return nomeDe(p.autor);
  if (p.autor_id === s.especialista_id) return nomeDe(s.especialista);
  if (p.autor_id === s.especialista_desejado_id) return nomeDe(s.desejado);
  if (p.autor_id === s.created_by)
    return (
      nomeDe(s.solicitante) ??
      (s.origem === "jovem" ? (nomeDe(s.mentorado) ?? null) : "a equipe")
    );
  return null;
}

/** Linha da thread: quem propôs, o horário e o recado — append-only. */
function Thread({ propostas, s, meuId, agoraMs }: {
  propostas: SolicitacaoProposta[];
  s: SolicitacaoEspecialista;
  meuId: string;
  agoraMs: number;
}) {
  if (propostas.length === 0) return null;
  return (
    <ul className="space-y-2 border-l-2 border-border/60 pl-3">
      {propostas.map((p) => (
        <li key={p.id} className="space-y-0.5">
          <p className="text-xs text-muted-foreground">
            <span className="font-medium text-foreground">
              {p.autor_id === meuId ? "Você" : (nomeAutor(p, s) ?? "—")}
            </span>{" "}
            propôs {rotuloSlot(p.slot_proposto)} ·{" "}
            {tempoRelativo(p.created_at, agoraMs)}
          </p>
          {p.mensagem && (
            <p className="text-sm text-foreground/90">“{p.mensagem}”</p>
          )}
        </li>
      ))}
    </ul>
  );
}

/** Form de contra-proposta — o slot sai SEMPRE da grade do especialista da
 *  negociação (a RPC rejeita horário fora dela, dos dois lados da mesa).
 *  Seleção em grade por dia (mock v6 .days): cada horário livre é um radio;
 *  quando o caller passa a `disponibilidade` de quem escolhe, o slot que
 *  encaixa na grade dele ganha o destaque âmbar "encaixa com você". */
export function ContraPropostaForm({
  solicitacaoId,
  slots,
  disponibilidade,
  ocupados,
  onFechar,
  onErro,
}: {
  solicitacaoId: string;
  slots: string[];
  /** Grade de quem escolhe (o jovem na mesa dele) — pinta os encaixes;
   *  sem a prop os slots renderizam neutros. */
  disponibilidade?: Disponibilidade | null;
  /** Agenda de quem escolhe — o slot que encaixa na grade mas choca com
   *  um compromisso não pode prometer "encaixa" (507: o aceite dele já
   *  seria barrado pelo choque); fica neutro e avisa "ocupado". */
  ocupados?: OcupadoRotulado[] | null;
  onFechar: () => void;
  /** opcional — o chamador observa erros de domínio (ex.: aceite em corrida). */
  onErro?: (mensagem: string) => void;
}) {
  const [slot, setSlot] = useState<string | null>(null);
  const [mensagem, setMensagem] = useState("");
  const [pendente, start] = useTransition();
  // agrupa os slots por dia no fuso do programa (toDateStr é TZ-aware)
  const porDia = new Map<string, string[]>();
  for (const sl of slots) {
    const dia = toDateStr(new Date(sl));
    (porDia.get(dia) ?? porDia.set(dia, []).get(dia)!).push(sl);
  }
  const choqueEm = (sl: string) =>
    ocupados?.length ? ocupadoEmChoque(new Date(sl), ocupados) : null;
  // encaixa = grade + agenda livre — um choque não pode herdar o âmbar
  const encaixa = (sl: string) =>
    disponibilidade != null &&
    slotCompativel(disponibilidade, sl) &&
    !choqueEm(sl);
  const algumCompat = slots.some(encaixa);

  if (slots.length === 0) {
    return (
      <p className="text-xs text-muted-foreground">
        Sem horário livre na agenda do especialista nas próximas 3 semanas.
      </p>
    );
  }
  return (
    <div className="space-y-2 rounded-lg border border-border/60 bg-muted/30 p-3">
      <div
        role="radiogroup"
        aria-label="Horários livres do especialista"
        className="space-y-1.5"
      >
        {[...porDia.entries()].map(([dia, slotsDia]) => (
          <div
            key={dia}
            className="flex flex-wrap items-center gap-1.5 rounded-lg border border-border/60 bg-card px-2 py-1.5"
          >
            <span className="w-16 shrink-0 text-xs leading-tight font-semibold">
              {rotuloDia(slotsDia[0])}
              <span className="block font-normal text-muted-foreground">
                {faixaDoDia(slotsDia)}
              </span>
            </span>
            {slotsDia.map((sl) => {
              const compat = encaixa(sl);
              const choque = choqueEm(sl);
              return (
                <label key={sl} className="inline-flex flex-col items-center">
                  <input
                    type="radio"
                    name={`cp-slot-${solicitacaoId}`}
                    value={sl}
                    checked={slot === sl}
                    onChange={() => setSlot(sl)}
                    className="peer sr-only"
                    aria-label={`${rotuloSlot(sl)}${compat ? " · encaixa com você" : choque ? " · você já tem algo nesse horário" : ""}`}
                  />
                  <span
                    title={
                      compat
                        ? "encaixa com você"
                        : choque
                          ? "Você já tem algo nesse horário"
                          : undefined
                    }
                    className={cn(
                      "inline-flex min-h-11 min-w-14 cursor-pointer items-center justify-center rounded-lg border border-input bg-card px-2 text-sm font-semibold tabular-nums transition-colors",
                      "peer-checked:border-foreground peer-checked:bg-foreground peer-checked:text-background peer-hover:bg-muted peer-focus-visible:ring-2 peer-focus-visible:ring-ring/50",
                      compat &&
                        "border-[var(--warn)]/70 bg-[var(--role-mentorado)]/15"
                    )}
                  >
                    {horaCurta(sl)}
                  </span>
                  {compat && (
                    <span
                      aria-hidden
                      className="mt-0.5 text-xs leading-none font-medium text-[var(--warn-text)] sm:text-[10px]"
                    >
                      encaixa
                    </span>
                  )}
                  {choque && (
                    <span
                      aria-hidden
                      className="mt-0.5 text-xs leading-none font-medium text-muted-foreground sm:text-[10px]"
                    >
                      ocupado
                    </span>
                  )}
                </label>
              );
            })}
          </div>
        ))}
      </div>
      {algumCompat && (
        <p className="text-xs text-muted-foreground sm:text-[11px]">
          <span
            aria-hidden
            className="mr-1 inline-block size-2 rounded-full bg-[var(--warn)] align-middle"
          />
          Em âmbar = encaixa com a sua grade de disponibilidade.
        </p>
      )}
      <Textarea
        value={mensagem}
        onChange={(e) => setMensagem(e.target.value)}
        placeholder="Mensagem (opcional)"
        rows={2}
        aria-label="Mensagem da contra-proposta"
      />
      <div className="flex gap-2">
        <Button
          size="sm"
          disabled={!slot || pendente}
          onClick={() =>
            start(async () => {
              const r = await contraProporSolicitacao(
                solicitacaoId,
                slot!,
                mensagem.trim() || null
              );
              if (r.error) {
                toastErro(r.error);
                onErro?.(r.error);
              }
              else {
                toast.success("Contra-proposta enviada.");
                onFechar();
              }
            })
          }
        >
          <ArrowsClockwise size={15} />
          Propor
        </Button>
        <Button size="sm" variant="ghost" onClick={onFechar}>
          Fechar
        </Button>
      </div>
    </div>
  );
}

/** Form de recusa — a justificativa é obrigatória (a RPC exige ≥3 chars) e
 *  chega ao autor como notificação. */
function RecusaForm({
  solicitacaoId,
  onFechar,
  onErro,
}: {
  solicitacaoId: string;
  onFechar: () => void;
  /** opcional — o chamador observa erros de domínio (ex.: aceite em corrida). */
  onErro?: (mensagem: string) => void;
}) {
  const [texto, setTexto] = useState("");
  const [pendente, start] = useTransition();
  return (
    <div className="space-y-2 rounded-lg border border-border/60 bg-muted/30 p-3">
      <Textarea
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        placeholder="Por que não dá pra assumir? (obrigatório)"
        rows={2}
        aria-label="Motivo da recusa"
      />
      <div className="flex gap-2">
        <Button
          size="sm"
          variant="destructive"
          disabled={texto.trim().length < 3 || pendente}
          onClick={() =>
            start(async () => {
              const r = await recusarSolicitacao(solicitacaoId, texto.trim());
              if (r.error) {
                toastErro(r.error);
                onErro?.(r.error);
              }
              else {
                toast.success("Pedido recusado. O autor foi avisado.");
                onFechar();
              }
            })
          }
        >
          <ThumbsDown size={15} />
          Recusar pedido
        </Button>
        <Button size="sm" variant="ghost" onClick={onFechar}>
          Voltar
        </Button>
      </div>
    </div>
  );
}

/** Bloco de negociação de um pedido de especialista (0074): mostra o horário
 *  na mesa, a thread de propostas e os botões do lado que age — o aceite do
 *  especialista vai por aceitar_solicitacao, o do autor por aceitar_proposta;
 *  a contra-proposta é bilateral; a recusa e o cancelamento têm dono. Fora da
 *  vez do visitante o bloco é só leitura com o "aguardando" honesto. */
export function SolicitacaoNegociacao({
  s,
  propostas,
  slots,
  meuId,
  papel,
  equipe,
  nomeJovem,
  disponibilidade,
  ocupados,
  mentoradosProprios,
  onAceito,
  onErro,
}: {
  s: SolicitacaoEspecialista;
  propostas: SolicitacaoProposta[];
  /** Slots livres do especialista da negociação — o horário proposto sempre
   *  sai da grade dele (a RPC valida dos dois lados). Quem renderiza busca
   *  via getSlotsLivres; vazio desativa a contra-proposta. */
  slots: string[];
  /** profile.id do visitante — define a vez ("sua proposta" não se responde). */
  meuId: string;
  papel: AppRole | null;
  /** Contatos da coordenação (jovem_contatos) — o fallback do jovem nos
   *  estados sem saída (expirou, idas e vindas demais): o especialista NÃO
   *  é contato dele antes do aceite, então "falar com alguém" = a equipe. */
  equipe?: JovemContato[];
  /** Primeiro nome do mentorado — assina a mensagem pré-preenchida do
   *  WhatsApp da equipe. */
  nomeJovem?: string;
  /** Grade de disponibilidade de quem escolhe o horário — na mesa do jovem
   *  é a dele (jovem_perfil.disponibilidade); pinta "encaixa com você" nos
   *  slots da grade de dias da contra-proposta. Null/ausente = sem destaque. */
  disponibilidade?: Disponibilidade | null;
  /** Compromissos já marcados de quem aceita — só o jovem alimenta (a mesa
   *  dele recebe ocupadosDoJovem com rótulo). Uma proposta em choque não
   *  grava: o aviso inline aponta o encontro antes do aceite (481). */
  ocupados?: OcupadoRotulado[];
  /** opcional — chamado com a dupla criada/efetivada quando o aceite fecha
   *  (o mural navega pra ficha da nova dupla). */
  onAceito?: (duplaId?: string) => void;
  /** opcional — chamado com a mensagem quando uma ação da mesa falha (o
   *  mural do especialista marca "já aceita por outro" na corrida de aceite). */
  onErro?: (mensagem: string) => void;
  /** mentorado_ids das duplas DPP vivas do visitante — quem já mentora o
   *  jovem numa trilha DPP não pode se aceitar como especialista dele (a
   *  trilha pede um segundo adulto; a RPC 0097 também barra). */
  mentoradosProprios?: string[];
}) {
  const pathname = usePathname();
  const [agoraMs] = useState(() => Date.now());
  const [abrindo, setAbrindo] = useState<"proposta" | "recusa" | null>(null);
  const [pendente, start] = useTransition();
  const [slotAceite, setSlotAceite] = useState<string | null>(null);
  // cancelar via item do ⋯ (REALIZA-186) — o confirm é controlado
  const [cancelando, setCancelando] = useState(false);
  // o choque que o último "Aceitar" barrou — ligado ao slot na mesa, some
  // sozinho quando a proposta na mesa troca
  const [avisoChoque, setAvisoChoque] = useState<{
    slot: string;
    rotulo: string;
  } | null>(null);

  const efetivo = s.status_efetivo ?? s.status;
  const emNegociacao = efetivo === "aberta" || efetivo === "contra_proposta";

  // os dois lados da mesa — o coord não-autor é parte só pelo cancelamento
  const souAutor = s.created_by === meuId || papel === "coordenacao";
  const souEsp =
    papel === "mentor_especialista" &&
    !mentoradosProprios?.includes(s.mentorado_id) &&
    (s.especialista_id === meuId ||
      s.especialista_desejado_id === meuId ||
      (s.especialista_id == null && s.especialista_desejado_id == null));

  const ultima = propostas.at(-1);
  // não se responde a própria proposta — a vez é do outro lado
  const espereOutro = ultima != null && ultima.autor_id === meuId;
  // o autor só responde quando a última proposta é do especialista engajado
  const autorPodeAceitar =
    efetivo === "contra_proposta" &&
    s.especialista_id != null &&
    ultima?.autor_id === s.especialista_id;

  if (!emNegociacao) {
    // estados encerrados — o que aconteceu conta história, não pede ação
    if (efetivo === "recusada" && s.justificativa_recusa) {
      // pro jovem, a voz é a dele: quem não pegou + a saída honesta
      const quem = nomeDe(s.especialista) ?? nomeDe(s.desejado);
      return papel === "mentorado" ? (
        <p className="text-sm text-muted-foreground">
          {quem ? `${quem} não pôde pegar o pedido` : "O pedido não rolou"}:
          “{s.justificativa_recusa}”. Você pode fazer um novo pedido.
        </p>
      ) : (
        <p className="text-sm text-muted-foreground">
          Recusado{quemRecusou(s)}: “{s.justificativa_recusa}”
        </p>
      );
    }
    if (efetivo === "expirada") {
      // a expiração é lazy — o registro segue "aberto" no banco; o autor (ou
      // a coord) pode cancelar pra limpar o mural, ou faz novo pedido
      const souAutorAqui = s.created_by === meuId || papel === "coordenacao";
      return (
        <div className="space-y-2">
          <p className="text-sm text-muted-foreground">
            {papel === "mentorado"
              ? "O horário proposto passou e o pedido expirou. Cancela esse pra pedir de novo, ou fala com a coordenação."
              : "O horário proposto passou e o pedido expirou. Um novo pedido precisa ser feito."}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {souAutorAqui && (
              <ConfirmDeleteButton
                titulo="Cancelar pedido?"
                descricao="O horário já passou. O pedido sai da sua lista."
                acao="Cancelar pedido"
                sucesso="Pedido cancelado."
                onConfirm={() => cancelarSolicitacao(s.id)}
                trigger={
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-muted-foreground"
                  >
                    <XCircle size={15} />
                    Cancelar pedido
                  </Button>
                }
              />
            )}
            {papel === "mentorado" && equipe?.length ? (
              <EquipeWaDialog
                equipe={equipe}
                nomeJovem={nomeJovem ?? ""}
                trigger={
                  <Button
                    variant="outline"
                    size="sm"
                    className="text-muted-foreground"
                  >
                    <WhatsappLogo size={15} aria-hidden />
                    Falar com a coordenação
                  </Button>
                }
              />
            ) : null}
          </div>
        </div>
      );
    }
    return null;
  }

  const ultimoNome =
    ultima && ultima.autor_id !== meuId
      ? (nomeAutor(ultima, s) ?? "a outra parte")
      : null;

  const temMenuEsp = propostas.length < 4 || podeRecusar(s, meuId);
  const temMenuAutor = Boolean(
    s.especialista_id && propostas.length < 4 && papel !== "coordenacao"
  );
  const ACEITAR_INLINE_CLS =
    "h-auto min-h-11 min-w-0 shrink whitespace-normal py-1.5 text-left leading-tight md:pointer-fine:h-7 md:pointer-fine:min-h-0 md:pointer-fine:py-0 md:pointer-fine:whitespace-nowrap";
  const MENU_ICON_CLS = "size-11 shrink-0 md:pointer-fine:size-8";

  return (
    <div className="space-y-3">
      {s.slot_proposto && (
        <p className="text-sm">
          <span className="text-muted-foreground">
            {papel === "mentorado" ? "Horário na mesa: " : "Horário proposto: "}
          </span>
          <span className="font-medium">{rotuloSlot(s.slot_proposto)}</span>
          {ultimoNome && (
            <span className="text-muted-foreground"> · por {ultimoNome}</span>
          )}
        </p>
      )}

      <Thread propostas={propostas} s={s} meuId={meuId} agoraMs={agoraMs} />

      {espereOutro ? (
        <p className="text-xs text-muted-foreground">
          Você propôs um horário. Agora é esperar a resposta.
        </p>
      ) : souEsp ? (
        <div className="space-y-2">
          {/* a vez do especialista: aceitar o horário na mesa (ou escolher
              um quando o pedido não trouxe) e/ou propor outro */}
          {abrindo !== "recusa" && (
            <div
              className={cn(
                "flex items-center gap-2",
                s.slot_proposto && temMenuEsp ? "flex-nowrap" : "flex-wrap"
              )}
            >
              {s.slot_proposto ? (
                <Button
                  size="sm"
                  disabled={pendente}
                  className={cn(temMenuEsp && ACEITAR_INLINE_CLS)}
                  onClick={() =>
                    start(async () => {
                      const r = await aceitarSolicitacao(s.id);
                      if (r.error) {
                        toastErro(r.error);
                        onErro?.(r.error);
                      } else {
                        toast.success("Pedido aceito. Sessão marcada.");
                        onAceito?.(r.duplaId);
                      }
                    })
                  }
                >
                  <CheckCircle size={15} className="shrink-0" />
                  <span>Aceitar {rotuloSlot(s.slot_proposto)}</span>
                </Button>
              ) : slots.length === 0 ? (
                <div className="text-xs text-muted-foreground">
                  <p>
                    Você não tem horário livre nas próximas semanas, então
                    ainda não dá para aceitar.
                  </p>
                  {/* na home o aviso único da lista já leva aos horários */}
                  {pathname !== "/" && (
                    <Link
                      href="/perfil#horarios"
                      className="flex min-h-11 w-fit items-center font-semibold text-foreground underline underline-offset-4 md:pointer-fine:min-h-8"
                    >
                      Abrir meus horários
                    </Link>
                  )}
                </div>
              ) : (
                <>
                  <div className="min-w-44">
                    <Select
                      value={slotAceite}
                      onValueChange={(v) => setSlotAceite(v as string)}
                      items={Object.fromEntries(
                        slots.map((sl) => [sl, rotuloSlot(sl)])
                      )}
                    >
                      <SelectTrigger size="sm" aria-label="Horário da sessão">
                        <SelectValue placeholder="Horário da agenda" />
                      </SelectTrigger>
                      <SelectContent>
                        {slots.map((sl) => (
                          <SelectItem key={sl} value={sl}>
                            {rotuloSlot(sl)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <Button
                    size="sm"
                    disabled={!slotAceite || pendente}
                    onClick={() =>
                      start(async () => {
                        const r = await aceitarSolicitacao(s.id, slotAceite!);
                        if (r.error) {
                          toastErro(r.error);
                          onErro?.(r.error);
                        } else {
                          toast.success("Pedido aceito. Sessão marcada.");
                          onAceito?.(r.duplaId);
                        }
                      })
                    }
                  >
                    <CheckCircle size={15} />
                    Aceitar
                  </Button>
                  {!slotAceite && (
                    <p className="order-last w-full text-xs text-muted-foreground">
                      Escolha um horário para poder aceitar.
                    </p>
                  )}
                </>
              )}
              {/* REALIZA-186: propor/recusar saíram dos botões soltos pro
                  ⋯ — o aceitar é a primária da vez. O item "Propor" some no
                  teto da RPC (5ª proposta) como antes; recusar por último */}
              {temMenuEsp && (
                <DropdownMenu>
                  <DropdownMenuTrigger
                    aria-label={`Ações do pedido de ${nomeDe(s.mentorado) ?? "especialista"}`}
                    className={cn(
                      buttonVariants({ variant: "ghost", size: "icon" }),
                      MENU_ICON_CLS
                    )}
                  >
                    <DotsThreeVertical
                      size={18}
                      weight="bold"
                      aria-hidden
                    />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-56">
                    {propostas.length < 4 && (
                      <DropdownMenuItem
                        disabled={abrindo === "proposta"}
                        onClick={() => setAbrindo("proposta")}
                      >
                        <ArrowsClockwise
                          size={16}
                          data-icon="inline-start"
                          aria-hidden
                        />
                        Propor outro horário
                      </DropdownMenuItem>
                    )}
                    {podeRecusar(s, meuId) && (
                      <>
                        {propostas.length < 4 && <DropdownMenuSeparator />}
                        <DropdownMenuItem
                          variant="destructive"
                          onClick={() => setAbrindo("recusa")}
                        >
                          <ThumbsDown
                            size={16}
                            data-icon="inline-start"
                            aria-hidden
                          />
                          Recusar pedido
                        </DropdownMenuItem>
                      </>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>
          )}
          {abrindo === "proposta" && (
            <ContraPropostaForm
              solicitacaoId={s.id}
              slots={slots}
              disponibilidade={disponibilidade}
              ocupados={ocupados}
              onFechar={() => setAbrindo(null)}
              onErro={onErro}
            />
          )}
          {abrindo === "recusa" && (
            <RecusaForm
              solicitacaoId={s.id}
              onFechar={() => setAbrindo(null)}
              onErro={onErro}
            />
          )}
          {/* o aviso do teto existia só pro autor — o especialista é quem
              costuma propor mais; sem ele a mesa parecia bugada */}
          {propostas.length >= 4 && (
            <p className="text-xs text-muted-foreground">
              Já foram muitas propostas. Combinem o horário por WhatsApp ou
              ligação.
            </p>
          )}
        </div>
      ) : souAutor ? (
        <div className="space-y-2">
          {/* primeiro o estado do pedido, depois o que dá pra fazer */}
          {propostas.length >= 4 ? (
            <div className="space-y-1.5">
              <p className="text-xs text-muted-foreground">
                {papel === "mentorado"
                  ? "Já foram muitas idas e vindas. Se o horário não fechar, fala com a coordenação."
                  : "Já foram muitas propostas. Combinem o horário por WhatsApp ou ligação."}
              </p>
              {papel === "mentorado" && equipe?.length ? (
                <EquipeWaDialog
                  equipe={equipe}
                  nomeJovem={nomeJovem ?? ""}
                  trigger={
                    <Button
                      variant="outline"
                      size="sm"
                      className="text-muted-foreground"
                    >
                      <WhatsappLogo size={15} aria-hidden />
                      Falar com a coordenação
                    </Button>
                  }
                />
              ) : null}
            </div>
          ) : !autorPodeAceitar && efetivo === "contra_proposta" ? (
            <p className="text-xs text-muted-foreground">
              Aguardando {nomeDe(s.especialista) ?? "o especialista"} responder.
            </p>
          ) : efetivo === "aberta" ? (
            <p className="text-xs text-muted-foreground">
              {papel === "mentorado"
                ? nomeDe(s.desejado)
                  ? `Aguardando ${nomeDe(s.desejado)} responder.`
                  : "Aguardando um especialista responder."
                : // o texto do pedido já está no card da ficha; falta a quem foi
                  `Enviado para ${nomeDe(s.desejado) ?? "todos os especialistas"}. Ninguém respondeu ainda. Quando alguém aceitar ou propor outro horário, ${
                    s.created_by === meuId ? "você recebe" : "quem pediu recebe"
                  } um aviso no sino.`}
            </p>
          ) : null}
          {/* a vez do autor só existe quando a proposta na mesa é do
              especialista — fora isso é cancelar ou esperar */}
          {abrindo !== "proposta" && (
            <div
              className={cn(
                "flex items-center gap-2",
                autorPodeAceitar && s.slot_proposto && temMenuAutor
                  ? "flex-nowrap"
                  : "flex-wrap"
              )}
            >
              {autorPodeAceitar && s.slot_proposto && (
                <Button
                  size="sm"
                  disabled={pendente}
                  className={cn(temMenuAutor && ACEITAR_INLINE_CLS)}
                  onClick={() => {
                    // 481: o aceite que colide com a agenda dele não grava —
                    // o aviso inline nomeia o choque e a contra-proposta é
                    // a saída (a RPC segue como rede de segurança)
                    const choque = ocupadoEmChoque(
                      new Date(s.slot_proposto!),
                      ocupados
                    );
                    if (choque) {
                      setAvisoChoque({
                        slot: s.slot_proposto!,
                        rotulo:
                          choque.rotuloArtigo ||
                          choque.rotulo ||
                          "outro compromisso",
                      });
                      return;
                    }
                    setAvisoChoque(null);
                    start(async () => {
                      const r = await aceitarProposta(s.id);
                      if (r.error) {
                        toastErro(r.error);
                        onErro?.(r.error);
                      } else {
                        toast.success("Horário aceito. Sessão marcada.");
                        onAceito?.(r.duplaId);
                      }
                    });
                  }}
                >
                  <CheckCircle size={15} className="shrink-0" />
                  <span>Aceitar {rotuloSlot(s.slot_proposto)}</span>
                </Button>
              )}
              {/* REALIZA-186: o aceitar fica visível; propor + cancelar vão
                  pro ⋯. A RPC trava na 5ª proposta ("combinem por outro
                  canal") — o item some no teto, a saída honesta é o canal
                  humano. Coord é parte só pra aceitar/cancelar — a RPC de
                  contra-proposta não tem ramo dela. Quando o ⋯ teria só o
                  cancelar, o botão direto segue (menu de item único é
                  camada morta) */}
              {temMenuAutor ? (
                <DropdownMenu>
                  <DropdownMenuTrigger
                    aria-label={`Ações do pedido de ${nomeDe(s.mentorado) ?? "especialista"}`}
                    className={cn(
                      buttonVariants({ variant: "ghost", size: "icon" }),
                      MENU_ICON_CLS
                    )}
                  >
                    <DotsThreeVertical
                      size={18}
                      weight="bold"
                      aria-hidden
                    />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-56">
                    <DropdownMenuItem onClick={() => setAbrindo("proposta")}>
                      <ArrowsClockwise
                        size={16}
                        data-icon="inline-start"
                        aria-hidden
                      />
                      Propor outro horário
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      variant="destructive"
                      onClick={() => setCancelando(true)}
                    >
                      <XCircle size={16} data-icon="inline-start" aria-hidden />
                      Cancelar pedido
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              ) : (
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-muted-foreground"
                  onClick={() => setCancelando(true)}
                >
                  <XCircle size={15} />
                  Cancelar pedido
                </Button>
              )}
              <ConfirmDeleteButton
                open={cancelando}
                onOpenChange={setCancelando}
                titulo="Cancelar pedido?"
                descricao={
                  // a RPC só avisa quem está engajado ou foi escolhido
                  nomeDe(s.especialista) ?? nomeDe(s.desejado)
                    ? `O pedido é encerrado e ${
                        nomeDe(s.especialista) ?? nomeDe(s.desejado)
                      } é avisado.`
                    : "O pedido é encerrado e deixa de aparecer para os especialistas."
                }
                acao="Cancelar pedido"
                sucesso="Pedido cancelado."
                onConfirm={() => cancelarSolicitacao(s.id)}
              />
            </div>
          )}
          {avisoChoque && avisoChoque.slot === s.slot_proposto && (
            <p role="status" className="text-sm text-destructive">
              Nesse horário você tem {avisoChoque.rotulo}. Propõe outro
              horário.
            </p>
          )}
          {abrindo === "proposta" && (
            <ContraPropostaForm
              solicitacaoId={s.id}
              slots={slots}
              disponibilidade={disponibilidade}
              ocupados={ocupados}
              onFechar={() => setAbrindo(null)}
              onErro={onErro}
            />
          )}
        </div>
      ) : papel === "mentorado" ? (
        // pedido aberto pela equipe no nome do jovem — ele enxerga, mas
        // quem senta na mesa é o staff
        <p className="text-xs text-muted-foreground">
          Esse pedido foi aberto pela equipe pra você. Quem combina o
          horário é ela com {nomeDe(s.especialista) ?? "o especialista"}.
        </p>
      ) : (
        <p className="text-xs text-muted-foreground">
          Quem fez o pedido está combinando o horário com{" "}
          {nomeDe(s.especialista) ?? "um especialista"}.
        </p>
      )}
    </div>
  );
}
