"use client";

import {
  useId,
  useMemo,
  useState,
  useTransition,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import { FadeTroca } from "@/components/ui/etapa";
import { toast } from "@/lib/toast";
import {
  CheckCircle,
  CircleNotch,
  EnvelopeSimple,
  MinusCircle,
  PaperPlaneTilt,
  Warning,
  WarningCircle,
  WhatsappLogo,
} from "@phosphor-icons/react";
import {
  enviarInstrumentoLote,
  type LoteInstrumentoLinha,
} from "@/lib/actions-email";
import { waLink } from "@/lib/ciclo";
import {
  INSTRUMENTO_INFO,
  type InstrumentoSistema,
} from "@/lib/forms/schema";
import { DestinoCheckRow } from "@/components/forms/destino-check-row";
import { CopiarLink } from "@/components/forms/copiar-link";
import {
  msgLinkWhatsApp,
  msgLinkWhatsAppRepasse,
} from "@/components/forms/link-shared";
import { useOrigem } from "@/components/forms/use-origem";

import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

// REALIZA-51 — "Enviar em lote" no painel da jornada (/materiais): a coord
// seleciona as duplas pendentes da estação, confirma e o relatório por
// linha mostra o que saiu — e-mail pro jovem (ou repasse pelo mentor,
// quando ele não tem e-mail cadastrado — decisão da issue). Nas linhas
// não-enviadas o deep link do WhatsApp é o caminho manual, mesmo padrão
// da ficha da dupla.

/** Dupla elegível do painel — nomes já vêm da linha; e-mail/whatsapp do
 *  destinatário não atravessam pelas PROPS (revisão de segurança): aqui
 *  só os flags que montam a prévia "quem recebe". O retorno da server
 *  action, esse sim, traz `waFone`/token no relatório por linha — ok
 *  porque o componente é coord-only. */
export type DuplaLote = {
  duplaId: string;
  jovemNome: string;
  mentorNome: string;
  jovemTemEmail: boolean;
  mentorTemEmail: boolean;
  /** Contexto extra da linha (ex.: "concluída em jan/2026" no lote 6m) —
   *  entra como prefixo do detalhe quando presente. */
  detalhe?: string;
};

/** Contrato do disparo — a action do lote (qualquer um dos dois tipos)
 *  devolve o mesmo relatório por linha. */
export type DisparoLote = (
  duplaIds: string[]
) => Promise<
  | { error: string }
  | {
      ok: true;
      enviados: number;
      falhas: number;
      pulados: number;
      envioLiberado: boolean;
      linhas: LoteInstrumentoLinha[];
    }
>;

function destinoDe(d: DuplaLote): "jovem" | "mentor" | "nenhum" {
  if (d.jovemTemEmail) return "jovem";
  if (d.mentorTemEmail) return "mentor";
  return "nenhum";
}

/** Dupla pausada aparece na lista, mas só recebe se a pessoa marcar. */
export function preMarcadas(linhas: DuplaLote[]): Set<string> {
  return new Set(
    linhas.filter((l) => l.detalhe !== "pausada").map((l) => l.duplaId)
  );
}

/** Curto de propósito: detalhe longo come o nome do jovem no celular. */
function detalheDestino(d: DuplaLote): string {
  const destino = destinoDe(d);
  if (destino === "jovem") return "e-mail do jovem";
  if (destino === "mentor") return `via ${d.mentorNome.split(" ")[0]}`;
  return "sem e-mail";
}

/** O dialog do lote — genérico: recebe o nome do instrumento, a copy do
 *  cabeçalho, a prévia do e-mail e a action que dispara. As duas
 *  especializações moram embaixo (instrumento da jornada e desfecho 6m). */
export function EnviarLinkLote({
  instrumento,
  estacaoTitulo,
  descricao,
  linhas,
  envioLiberado,
  contador,
  disparar: dispararAcao,
  previewEmail,
}: {
  /** Nome do formulário na copy ("Definindo Minhas Metas", "Depois da
   *  mentoria") — vai na msg do WhatsApp e na prévia do e-mail. */
  instrumento: string;
  /** Nome do que está sendo disparado ("Visão", "Depois da mentoria · 6
   *  meses") — o cabeçalho diz o que está sendo enviado. */
  estacaoTitulo: string;
  /** Frase sob o título do dialog — explica o fluxo do lote em uma linha. */
  descricao: string;
  linhas: DuplaLote[];
  envioLiberado: boolean;
  /** Contagem de elegíveis no gatilho ("Enviar em lote · N") — o icard do
   *  v5c traz o número de cara; sem ele o gatilho fica só o rótulo. */
  contador?: number;
  disparar: DisparoLote;
  /** Prévia do e-mail que sai (título + corpo de exemplo). */
  previewEmail: { titulo: string; corpo: ReactNode };
}) {
  const uid = useId();
  const listaId = `${uid}-duplas`;
  const router = useRouter();
  const origem = useOrigem();
  const [open, setOpen] = useState(false);
  const [sel, setSel] = useState<Set<string>>(
    () => preMarcadas(linhas)
  );
  const [report, setReport] = useState<LoteInstrumentoLinha[] | null>(null);
  const [pending, start] = useTransition();

  const porDupla = useMemo(
    () => new Map(linhas.map((l) => [l.duplaId, l])),
    [linhas]
  );

  const selecionadas = linhas.filter((l) => sel.has(l.duplaId));
  const nJovem = selecionadas.filter((d) => destinoDe(d) === "jovem").length;
  const nMentor = selecionadas.filter((d) => destinoDe(d) === "mentor").length;
  const nNenhum = selecionadas.length - nJovem - nMentor;
  // quem não tem e-mail nenhum recebe link, não e-mail
  const nEmails = envioLiberado ? nJovem + nMentor : 0;
  const [cobrou, setCobrou] = useState(false);
  const nFalhas =
    report?.filter((l) => l.status === "falha").length ?? 0;

  function toggle(id: string) {
    setSel((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  }

  function disparar(alvo?: string[]) {
    const duplaIds = alvo ?? selecionadas.map((l) => l.duplaId);
    if (!duplaIds.length) {
      setCobrou(true);
      document
        .getElementById(listaId)
        ?.parentElement?.querySelector<HTMLElement>('[role="checkbox"]')
        ?.focus();
      return;
    }
    start(async () => {
      let r;
      try {
        r = await dispararAcao(duplaIds);
      } catch {
        toast.error("Sem conexão. Tente de novo.");
        return;
      }
      if ("error" in r) {
        toast.error(r.error);
        return;
      }
      // retry parcial: funde o resultado novo nas linhas antigas
      setReport((prev) =>
        prev && alvo
          ? prev.map((l) => r.linhas.find((n) => n.duplaId === l.duplaId) ?? l)
          : r.linhas
      );
      if (!r.envioLiberado) {
        toast.info(
          "Links criados. O envio de e-mail está desligado neste ambiente."
        );
      } else if (r.enviados > 0) {
        toast.success(
          `${r.enviados} ${r.enviados === 1 ? "e-mail enviado" : "e-mails enviados"}.`
        );
      }
      router.refresh();
    });
  }

  function aoAbrir(o: boolean) {
    setOpen(o);
    if (o) {
      setReport(null);
      setCobrou(false);
      setSel(preMarcadas(linhas));
    }
  }

  const waDe = (l: LoteInstrumentoLinha) =>
    l.waFone && l.token
      ? waLink(
          l.waFone,
          // o número é do mentor quando o jovem não tem WhatsApp — o texto
          // pede a ponte em vez de convidar o próprio mentor a responder
          l.waRepasse
            ? msgLinkWhatsAppRepasse(
                instrumento,
                l.waNome,
                l.waJovemNome,
                l.token,
                origem
              )
            : msgLinkWhatsApp(instrumento, l.waNome, l.token, origem)
        )
      : null;

  return (
    <Dialog open={open} onOpenChange={aoAbrir}>
      <DialogTrigger
        render={
          <Button variant="outline" size="sm">
            <PaperPlaneTilt aria-hidden />
            Enviar em lote
            {contador != null && (
              <span className="tabular-nums"> · {contador}</span>
            )}
          </Button>
        }
      />
      <DialogContent size="2xl">
        <DialogHeader>
          <DialogTitle>Enviar “{estacaoTitulo}” em lote</DialogTitle>
          <DialogDescription>{descricao}</DialogDescription>
        </DialogHeader>

        {/* troca de estado do kit: o painel entrante recebe o foco e anuncia
            o desfecho — o role="status" que narrava o relatório some porque
            o foco já faz o anúncio (sem aria-live duplicado) */}
        <FadeTroca chave={report ? "relatorio" : "selecao"} foco>
          {report ? (
            <div className="space-y-3">
              <ResumoRelatorio linhas={report} />
              <ul className="max-h-72 divide-y divide-border/60 overflow-y-auto">
                {report.map((l) => {
                  const d = porDupla.get(l.duplaId);
                  const wa = waDe(l);
                  return (
                    <li
                      key={l.duplaId}
                      className="flex flex-wrap items-center gap-x-3 gap-y-1.5 py-2"
                    >
                      <StatusIcon status={l.status} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">
                          {d?.jovemNome ?? "Jovem"}
                          <span className="ml-1.5 text-xs font-normal text-muted-foreground">
                            mentor {d?.mentorNome ?? "sem nome"}
                          </span>
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {l.status === "enviado"
                            ? l.via === "mentor"
                              ? "e-mail enviado pelo mentor"
                              : "e-mail enviado pro jovem"
                            : l.motivo}
                          {l.reutilizado && " · link reaproveitado"}
                        </p>
                      </div>
                      {l.status !== "enviado" && l.status !== "simulado" && (
                        <span className="flex items-center gap-1.5">
                          {wa && (
                            <a
                              href={wa}
                              target="_blank"
                              rel="noopener noreferrer"
                              className={buttonVariants({ variant: "outline", size: "xs" })}
                            >
                              <WhatsappLogo aria-hidden />
                              WhatsApp
                            </a>
                          )}
                          {l.token && <CopiarLink token={l.token} />}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
              {/* mesmo arranjo dos outros estados de relatório: voltar é
                  terciária à esquerda, ação do estado por último */}
              <DialogFooter>
                <Button
                  type="button"
                  variant="ghost"
                  className="sm:me-auto"
                  onClick={() => setReport(null)}
                >
                  Voltar à seleção
                </Button>
                <DialogClose
                  render={<Button type="button" variant="outline" />}
                >
                  Fechar
                </DialogClose>
                {nFalhas > 0 && (
                  <Button
                    type="button"
                    disabled={pending}
                    onClick={() =>
                      disparar(
                        report
                          .filter((l) => l.status === "falha")
                          .map((l) => l.duplaId)
                      )
                    }
                  >
                    {pending && (
                      <CircleNotch className="animate-spin" aria-hidden />
                    )}
                    Tentar de novo nas falhas
                  </Button>
                )}
              </DialogFooter>
            </div>
          ) : (
            <div className="space-y-4">
              {!envioLiberado && (
                <p className="flex items-start gap-2 rounded-lg bg-[var(--warn)]/10 px-3 py-2 text-xs leading-relaxed text-[var(--warn-text)]">
                  <Warning size={14} weight="fill" aria-hidden className="mt-0.5 shrink-0" />
                  O envio de e-mail está desligado neste ambiente. Os links
                  são criados do mesmo jeito e o relatório deixa o WhatsApp
                  de cada um pronto pra mandar à mão.
                </p>
              )}

              <fieldset>
                <legend
                  id={listaId}
                  className="mb-1.5 flex w-full items-center justify-between text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground"
                >
                  Duplas ({selecionadas.length} de {linhas.length})
                  <button
                    type="button"
                    className="min-h-11 font-normal normal-case tracking-normal underline underline-offset-2 hover:text-foreground sm:min-h-0"
                    onClick={() =>
                      setSel(
                        sel.size === linhas.length
                          ? new Set()
                          : new Set(linhas.map((l) => l.duplaId))
                      )
                    }
                  >
                    {sel.size === linhas.length
                      ? "Desmarcar todas"
                      : "Selecionar todas"}
                  </button>
                </legend>
                <ul
                  aria-labelledby={listaId}
                  className="max-h-56 divide-y divide-border/60 overflow-y-auto rounded-lg border border-border/60"
                >
                  {linhas.map((d) => (
                    <li key={d.duplaId}>
                      <DestinoCheckRow
                        nome={d.jovemNome}
                        detalhe={`${d.detalhe ? `${d.detalhe} · ` : ""}${detalheDestino(d)}`}
                        checked={sel.has(d.duplaId)}
                        onToggle={() => toggle(d.duplaId)}
                      />
                    </li>
                  ))}
                </ul>
              </fieldset>

              {selecionadas.length > 0 && (
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {nJovem > 0 && (
                    <>
                      <strong className="font-semibold text-foreground">
                        {nJovem}
                      </strong>{" "}
                      {nJovem === 1 ? "vai" : "vão"} direto pro jovem
                    </>
                  )}
                  {nMentor > 0 && (
                    <>
                      {nJovem > 0 ? " · " : ""}
                      <strong className="font-semibold text-foreground">
                        {nMentor}
                      </strong>{" "}
                      {nMentor === 1 ? "cai" : "caem"} pro mentor repassar
                    </>
                  )}
                  {nNenhum > 0 && (
                    <>
                      {nJovem + nMentor > 0 ? " · " : ""}
                      <strong className="font-semibold text-foreground">
                        {nNenhum}
                      </strong>{" "}
                      sem e-mail nenhum: {nNenhum === 1 ? "sai" : "saem"} pra
                      WhatsApp manual
                    </>
                  )}
                  .{nEmails > 0 && " E-mail enviado não dá pra desfazer."}
                </p>
              )}

              <details className="group">
                <summary className="cursor-pointer select-none text-xs font-medium text-muted-foreground underline-offset-2 outline-none transition-colors hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring">
                  Prévia do e-mail
                </summary>
                <div className="mt-1.5 rounded-lg border border-border/60 bg-muted/40 px-3 py-2.5 text-xs leading-relaxed">
                  <p className="font-semibold">{previewEmail.titulo}</p>
                  <p className="mt-1 text-muted-foreground">
                    {previewEmail.corpo}
                  </p>
                </div>
              </details>

              {cobrou && selecionadas.length === 0 && (
                <p role="alert" className="text-sm text-destructive">
                  Marque pelo menos uma dupla.
                </p>
              )}

              <DialogFooter sticky>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => aoAbrir(false)}
                >
                  Cancelar
                </Button>
                <Button
                  type="button"
                  onClick={() => disparar()}
                  disabled={pending}
                >
                  {pending ? (
                    <CircleNotch className="animate-spin" aria-hidden />
                  ) : (
                    <EnvelopeSimple aria-hidden />
                  )}
                  {nEmails > 0
                    ? `Enviar ${nEmails} ${nEmails === 1 ? "e-mail" : "e-mails"}`
                    : selecionadas.length
                      ? `Criar ${selecionadas.length} ${
                          selecionadas.length === 1 ? "link" : "links"
                        }`
                      : "Enviar e-mails"}
                </Button>
              </DialogFooter>
            </div>
          )}
        </FadeTroca>
      </DialogContent>
    </Dialog>
  );
}

function StatusIcon({ status }: { status: LoteInstrumentoLinha["status"] }) {
  const Icon =
    status === "enviado"
      ? CheckCircle
      : status === "falha"
        ? WarningCircle
        : MinusCircle;
  const cor =
    status === "enviado"
      ? "text-[var(--ok-text)]"
      : status === "falha"
        ? "text-[var(--warn-text)]"
        : "text-muted-foreground";
  return <Icon size={16} weight="fill" aria-hidden className={cor} />;
}

function ResumoRelatorio({ linhas }: { linhas: LoteInstrumentoLinha[] }) {
  const enviados = linhas.filter((l) => l.status === "enviado").length;
  const desligado = linhas.filter(
    (l) => l.status === "envio_desligado"
  ).length;
  const falhas = linhas.filter((l) => l.status === "falha").length;
  const pulados = linhas.filter((l) => l.status === "pulado").length;
  const simulados = linhas.filter((l) => l.status === "simulado").length;
  const partes = [
    enviados > 0 &&
      `${enviados} ${enviados === 1 ? "e-mail enviado" : "e-mails enviados"}`,
    desligado > 0 &&
      `${desligado} ${desligado === 1 ? "link criado" : "links criados"} (envio desligado)`,
    falhas > 0 && `${falhas} ${falhas === 1 ? "falhou" : "falharam"}`,
    pulados > 0 &&
      `${pulados} ${pulados === 1 ? "pulada" : "puladas"}`,
    simulados > 0 && `${simulados} simuladas (demonstração)`,
  ].filter(Boolean);
  return (
    <p className="text-sm">
      <strong className="font-semibold">{partes.join(" · ")}.</strong>
      {linhas.some((l) => l.token) && (
        <span className="mt-1 block text-xs text-muted-foreground">
          Nas linhas sem e-mail o link já está criado: mande pelo WhatsApp
          ou copie o endereço.
        </span>
      )}
    </p>
  );
}

/** Lote do instrumento da estação (REALIZA-51) — wrapper do
 *  EnviarLinkLote com a action e a copy dos instrumentos da jornada. */
export function EnviarInstrumentoLote({
  sistema,
  estacaoTitulo,
  linhas,
  envioLiberado,
  contador,
}: {
  sistema: InstrumentoSistema;
  /** Nome da estação do painel ("Visão", "Roda formal") — o cabeçalho diz
   *  o que está sendo disparado; o e-mail leva o título oficial do form. */
  estacaoTitulo: string;
  linhas: DuplaLote[];
  envioLiberado: boolean;
  contador?: number;
}) {
  const instrumento = INSTRUMENTO_INFO[sistema].titulo;
  return (
    <EnviarLinkLote
      instrumento={instrumento}
      estacaoTitulo={estacaoTitulo}
      descricao="O link do instrumento sai por e-mail pro jovem. Quem não tem e-mail cadastrado recebe pelo mentor."
      linhas={linhas}
      envioLiberado={envioLiberado}
      contador={contador}
      disparar={(duplaIds) => enviarInstrumentoLote({ sistema, duplaIds })}
      previewEmail={{
        titulo: instrumento,
        corpo: (
          <>
            “Oi, Ana! Chegou a sua vez de responder{" "}
            <strong>{instrumento}</strong>, um exercício da sua mentoria.
            Responda no seu tempo pelo botão “Responder o exercício”. Não
            precisa de senha nem de cadastro.”
          </>
        ),
      }}
    />
  );
}

/** Lote do "Depois da mentoria · 6 meses" (REALIZA-216) saiu do programa na
 *  0134 — o formulário morreu e a fila 6m ficou sem instrumento. A action
 *  enviarDesfechoLote e a RPC emitir_desfecho_6m_lote seguem no backend como
 *  vocabulário dorminte (o botão da coordenação não chama mais). */
