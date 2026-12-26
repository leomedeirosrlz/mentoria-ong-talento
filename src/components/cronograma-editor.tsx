"use client";

// Editor do cronograma (/turmas/[id], REALIZA-103): metadados da turma,
// transições de status, e a lista oficial de eventos — adicionar, editar,
// remover e reordenar (setas gravam `ordem` explícita; a sequência do PDF não
// depende de data, então etapas concluídas sem data ficam onde devem).
// Com duplas vinculadas o aviso lembra que editar mexe no semáforo delas.

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "@/lib/toast";
import {
  CaretDown,
  ArrowDown,
  ArrowUp,
  CheckCircle,
  CircleNotch,
  DotsThreeVertical,
  Flag,
  GraduationCap,
  PencilSimple,
  Plus,
  Trash,
  Warning,
} from "@phosphor-icons/react";
import {
  atualizarCronograma,
  excluirCronograma,
  excluirEvento,
  moverEvento,
  salvarEventoCronograma,
} from "@/lib/actions-cronogramas";
import {
  normalizaEvento,
  type EventoRascunho,
  type TipoEvento,
} from "@/lib/gerador-cronograma";
import { formatDiaMes } from "@/lib/ciclo";
import type { VinculoCronograma } from "@/lib/queries-cronogramas";
import type { CicloEvento, Cronograma, DuplaStatus } from "@/lib/types";
import { CRONOGRAMA_STATUS_LABEL } from "@/components/cronograma-status-badge";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ConfirmDeleteButton } from "@/components/confirm-delete-button";
import { EventoCronogramaDialog } from "@/components/evento-cronograma-dialog";
import { FormSurface } from "@/components/form-surface";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

function rascunhoDe(e: CicloEvento): EventoRascunho {
  return {
    tipo: e.tipo,
    numero: e.numero,
    data: e.data,
    data_fim: e.data_fim,
    titulo: e.titulo,
    fase: e.fase,
    instrumentos: e.instrumentos,
    status: e.status,
    observacao: e.observacao,
  };
}

const rascunhoNovo = (proximoNumero: number): EventoRascunho => ({
  tipo: "encontro",
  numero: proximoNumero,
  data: null,
  data_fim: null,
  titulo: "",
  fase: null,
  instrumentos: [],
  status: "pendente",
  observacao: null,
});

// ---------- ações do cabeçalho ----------

/** Confirm de intenção não-destrutiva (Ativar/Encerrar/Reabrir) — o
 *  ConfirmDeleteButton do projeto é vermelho por desenho; aqui o botão de
 *  confirmação segue a variante default. */
function ConfirmarAcao({
  trigger,
  titulo,
  descricao,
  acao,
  sucesso,
  onConfirm,
}: {
  trigger: React.ReactElement;
  titulo: string;
  descricao: string;
  /** sem ação é só um aviso: o rodapé fica só com "Voltar" */
  acao?: string;
  sucesso?: string;
  onConfirm?: () => Promise<{ error?: string; ok?: boolean }>;
}) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={trigger} />
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>{titulo}</DialogTitle>
        </DialogHeader>
        <DialogDescription className="leading-relaxed">
          {descricao}
        </DialogDescription>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            Voltar
          </Button>
          {onConfirm && (
            <Button
              disabled={pending}
              onClick={() =>
                start(async () => {
                  try {
                    const res = await onConfirm();
                    if ("error" in res && res.error) toast.error(res.error);
                    else {
                      toast.success(sucesso);
                      setOpen(false);
                      router.refresh();
                    }
                  } catch {
                    toast.error("Sem conexão. Tente de novo.");
                  }
                })
              }
            >
              {pending && <CircleNotch className="animate-spin" />}
              {acao}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Ações do cabeçalho do detalhe: status, metadados e exclusão. */
export function CronogramaAcoes({
  cronograma,
  vinculadas,
  totalVinculos,
  readOnly,
}: {
  cronograma: Cronograma;
  /** duplas ativas+pausadas que seguem este calendário */
  vinculadas: number;
  /** todas as duplas vinculadas — a exclusão só é liberada com zero */
  totalVinculos: number;
  readOnly: boolean;
}) {
  const router = useRouter();
  const [metaOpen, setMetaOpen] = useState(false);
  const [pending, start] = useTransition();
  const [statusSel, setStatusSel] = useState(cronograma.status);

  if (readOnly) return null;

  const avisoDuplas =
    vinculadas > 0
      ? ` ${vinculadas} ${vinculadas === 1 ? "dupla segue" : "duplas seguem"} este calendário. Mudanças de datas e números mexem no acompanhamento delas.`
      : "";

  const gatilhoExcluir = (
    <Button
      size="icon"
      variant="ghost"
      aria-label="Excluir cronograma"
      className="text-destructive hover:text-destructive"
    >
      <Trash size={15} aria-hidden />
    </Button>
  );

  return (
    <>
      {cronograma.status === "rascunho" && (
        <ConfirmarAcao
          trigger={
            <Button size="sm">Ativar cronograma</Button>
          }
          titulo="Ativar este cronograma?"
          descricao={`Ele vira o calendário atual da turma e pode ser escolhido ao formar novas duplas.${avisoDuplas} Dá pra encerrar depois.`}
          acao="Ativar cronograma"
          sucesso="Cronograma ativado."
          onConfirm={() => atualizarCronograma(cronograma.id, { status: "ativo" })}
        />
      )}
      {cronograma.status === "ativo" && (
        <ConfirmarAcao
          trigger={
            <Button size="sm" variant="outline">
              Encerrar cronograma
            </Button>
          }
          titulo="Encerrar este cronograma?"
          descricao={`Ele deixa de ser o calendário atual da turma e sai do resumo da semana na agenda.${vinculadas > 0 ? ` ${vinculadas === 1 ? "1 dupla continua" : `${vinculadas} duplas continuam`} seguindo estas datas.` : ""} Dá pra reabrir depois.`}
          acao="Encerrar cronograma"
          sucesso="Cronograma encerrado."
          onConfirm={() => atualizarCronograma(cronograma.id, { status: "encerrado" })}
        />
      )}
      {cronograma.status === "encerrado" && (
        <ConfirmarAcao
          trigger={
            <Button size="sm" variant="outline">
              Reabrir como ativo
            </Button>
          }
          titulo="Reabrir este cronograma?"
          descricao="Ele volta a poder ser o calendário atual da turma."
          acao="Reabrir cronograma"
          sucesso="Cronograma reaberto."
          onConfirm={() => atualizarCronograma(cronograma.id, { status: "ativo" })}
        />
      )}

      {/* metadados — superfície única por viewport (spec 022): 3 campos
          com select = form denso, nunca `md` */}
      <FormSurface
        open={metaOpen}
        onOpenChange={(o) => {
          setMetaOpen(o);
          if (o) setStatusSel(cronograma.status);
        }}
        trigger={
          <Button size="sm" variant="outline" aria-label="Editar dados do cronograma">
            <PencilSimple aria-hidden />
            Editar dados
          </Button>
        }
        titulo="Dados do cronograma"
        descricao="Nome, turma e status. A agenda de encontros muda no editor abaixo."
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              onClick={() => setMetaOpen(false)}
            >
              Cancelar
            </Button>
            <Button type="submit" form="cg-dados-form" disabled={pending}>
              {pending && <CircleNotch className="animate-spin" />}
              {pending ? "Salvando…" : "Salvar"}
            </Button>
          </>
        }
      >
        {/* o submit mora no rodapé da superfície — a associação é pelo
            atributo `form`, então o <form> fica só com os campos */}
        <form
          id="cg-dados-form"
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            start(async () => {
              try {
                const res = await atualizarCronograma(cronograma.id, {
                  nome: String(fd.get("nome") ?? ""),
                  turma: String(fd.get("turma") ?? ""),
                  status: statusSel,
                });
                if ("error" in res && res.error) toast.error(res.error);
                else {
                  toast.success("Cronograma atualizado.");
                  setMetaOpen(false);
                  router.refresh();
                }
              } catch {
                toast.error("Sem conexão. Tente de novo.");
              }
            });
          }}
        >
          <div className="space-y-2">
            <Label htmlFor="cg-nome">Nome do cronograma</Label>
            <Input
              id="cg-nome"
              name="nome"
              required
              maxLength={120}
              defaultValue={cronograma.nome}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="cg-turma">Turma</Label>
            <Input
              id="cg-turma"
              name="turma"
              required
              maxLength={80}
              defaultValue={cronograma.turma}
            />
            {vinculadas > 0 && (
              <p className="text-xs text-muted-foreground">
                As {vinculadas} {vinculadas === 1 ? "dupla vinculada acompanha" : "duplas vinculadas acompanham"} o
                nome da turma. Renomear aqui atualiza a ficha
                delas também.
              </p>
            )}
          </div>
          <div className="space-y-2">
            <Label id="cg-status-label">Status</Label>
            <Select
              value={statusSel}
              items={CRONOGRAMA_STATUS_LABEL}
              onValueChange={(v) => setStatusSel(v as Cronograma["status"])}
            >
              <SelectTrigger aria-labelledby="cg-status-label">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(CRONOGRAMA_STATUS_LABEL).map(([v, l]) => (
                  <SelectItem key={v} value={v}>
                    {l}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {statusSel !== cronograma.status && (
              <p role="status" className="text-xs text-muted-foreground">
                {statusSel === "ativo"
                  ? "Ao salvar, ele pode virar o calendário atual da turma."
                  : "Ao salvar, ele deixa de ser o calendário atual da turma."}
                {avisoDuplas}
              </p>
            )}
          </div>
        </form>
      </FormSurface>

      {totalVinculos > 0 ? (
        // com dupla ligada a exclusão sempre falha: só a explicação
        <ConfirmarAcao
          trigger={gatilhoExcluir}
          titulo="Este cronograma não pode ser excluído"
          descricao={`${totalVinculos === 1 ? "1 dupla está ligada" : `${totalVinculos} duplas estão ligadas`} a ele. Mude as duplas de calendário ou encerre o cronograma.`}
        />
      ) : (
        <ConfirmDeleteButton
          dica="Excluir cronograma"
          titulo={`Excluir "${cronograma.nome}"?`}
          descricao="O cronograma e todos os eventos saem do calendário oficial. Não dá pra desfazer."
          acao="Excluir cronograma"
          sucesso="Cronograma excluído."
          onConfirm={async () => {
            const res = await excluirCronograma(cronograma.id);
            if ("ok" in res) router.push("/turmas");
            return res;
          }}
          trigger={gatilhoExcluir}
        />
      )}
    </>
  );
}

// ---------- lista de eventos ----------

/** Seção do PDF pela posição na sequência: tudo antes do 1º encontro é
 *  preparação; `evento_encerramento` é encerramento; o meio é mentoria.
 *  Sessões anexadas depois do encerramento (rodas de caso e afins) são
 *  formação continuada — sem isso voltavam a cair em "Mentoria ativa" e a
 *  seção aparecia duas vezes com a contagem global. Encontro pós-
 *  encerramento (reposição anexada) segue sendo mentoria: cai no ramo de
 *  baixo e reabre "Mentoria ativa" com contagem própria — honesto. */
function secaoDe(
  i: number,
  e: CicloEvento,
  primeiroEncontro: number,
  encerramento: number
): string {
  if (e.tipo === "evento_encerramento") return "Encerramento";
  if (encerramento >= 0 && i > encerramento && e.tipo !== "encontro") {
    return "Formação continuada";
  }
  if (primeiroEncontro >= 0 && i >= primeiroEncontro) return "Mentoria ativa";
  return "Preparação";
}

/** Marcador tipográfico do tipo — mesmo vocabulário visual da agenda
 *  (dot de cor + palavra discreta, não pill). */
function MarcadorTipo({ tipo }: { tipo: TipoEvento }) {
  const cls = "inline-flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground";
  switch (tipo) {
    case "encontro":
      return (
        <span className={cls}>
          <span aria-hidden className="size-1.5 rounded-full bg-[var(--brand-lime)]" />
          encontro
        </span>
      );
    case "formacao":
      return (
        <span className={cls}>
          <GraduationCap aria-hidden size={13} weight="bold" className="text-[var(--warn-text)]" />
          formação
        </span>
      );
    case "recesso":
      return (
        <span className={cls}>
          <span aria-hidden className="hatch-recesso h-2.5 w-4 rounded-[3px] ring-1 ring-inset ring-border" />
          recesso
        </span>
      );
    case "etapa_preparacao":
      return (
        <span className={cls}>
          <CheckCircle aria-hidden size={13} weight="bold" />
          etapa
        </span>
      );
    case "evento_encerramento":
      return (
        <span className={cls}>
          <Flag aria-hidden size={13} weight="fill" className="text-[var(--ok-text)]" />
          encerramento
        </span>
      );
  }
}

/** "15/10": sem dia da semana nem ano, que a linha do ciclo já diz. */
const diaCurto = (iso: string) => formatDiaMes(iso).slice(0, 5);

function dataFormatada(e: CicloEvento): string {
  if (!e.data) return "a definir";
  if (e.data_fim && e.data_fim !== e.data)
    return `${diaCurto(e.data)} a ${diaCurto(e.data_fim)}`;
  return diaCurto(e.data);
}

/** O que já ficou pra trás e pode vir recolhido. Etapa de preparação sem
 *  concluir continua à vista mesmo com a data vencida: é pendência. */
function jaPassou(e: CicloEvento, hoje: string, atualId?: string | null) {
  if (e.tipo === "etapa_preparacao") return e.status === "concluida";
  const fim = e.data_fim ?? e.data;
  return e.id !== atualId && !!fim && fim < hoje;
}

function EventoAcoes({
  cronogramaId,
  evento,
  primeiro,
  ultimo,
  pending,
  onEditar,
  onMover,
}: {
  cronogramaId: string;
  evento: CicloEvento;
  primeiro: boolean;
  ultimo: boolean;
  pending: boolean;
  onEditar: () => void;
  onMover: (dir: -1 | 1) => void;
}) {
  const [excluindo, setExcluindo] = useState(false);
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={`Ações de "${evento.titulo}"`}
          aria-busy={pending || undefined}
          className={cn(
            buttonVariants({ variant: "ghost", size: "icon" }),
            "size-11 shrink-0 sm:size-8"
          )}
        >
          <DotsThreeVertical size={18} weight="bold" aria-hidden />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuItem disabled={pending} onClick={onEditar}>
            <PencilSimple size={16} data-icon="inline-start" aria-hidden />
            Editar evento
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={pending || primeiro}
            onClick={() => onMover(-1)}
          >
            <ArrowUp size={16} data-icon="inline-start" aria-hidden />
            Mover para cima
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={pending || ultimo}
            onClick={() => onMover(1)}
          >
            <ArrowDown size={16} data-icon="inline-start" aria-hidden />
            Mover para baixo
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            variant="destructive"
            disabled={pending}
            onClick={() => setExcluindo(true)}
          >
            <Trash size={16} data-icon="inline-start" aria-hidden />
            Excluir evento
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <ConfirmDeleteButton
        open={excluindo}
        onOpenChange={setExcluindo}
        titulo={`Excluir "${evento.titulo}"?`}
        acao="Excluir evento"
        descricao={
          evento.tipo === "encontro"
            ? "O encontro oficial sai do calendário da turma. O acompanhamento das duplas recalcula sem ele. A exclusão é definitiva."
            : "O evento sai do calendário oficial da turma. A exclusão é definitiva."
        }
        sucesso={`"${evento.titulo}" removido do cronograma.`}
        onConfirm={() => excluirEvento(cronogramaId, evento.id)}
      />
    </>
  );
}

export function CronogramaEventos({
  cronograma,
  eventos,
  vinculadas,
  readOnly,
  hoje,
  atualId,
}: {
  cronograma: Cronograma;
  /** já ordenado por `ordem` (eventosDoCronograma no server) */
  eventos: CicloEvento[];
  vinculadas: number;
  readOnly: boolean;
  /** só vem com o calendário em andamento: é o que liga o recolhimento */
  hoje?: string;
  /** o encontro da vez */
  atualId?: string | null;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [editando, setEditando] = useState<CicloEvento | null>(null);
  const [novoAberto, setNovoAberto] = useState(false);
  const [posicao, setPosicao] = useState<string>("fim");
  const [abertas, setAbertas] = useState<Set<string>>(new Set());

  const proximoNumero = useMemo(
    () =>
      eventos.reduce(
        (m, e) => (e.tipo === "encontro" && e.numero != null ? Math.max(m, e.numero) : m),
        0
      ) + 1,
    [eventos]
  );

  const primeiroEncontro = eventos.findIndex((e) => e.tipo === "encontro");
  const encerramento = eventos.findIndex(
    (e) => e.tipo === "evento_encerramento"
  );

  // contagem por seção — os headers já separam (Preparação / Mentoria ativa /
  // Encerramento / Formação continuada), só faltava dizer quantos itens cada
  // uma carrega
  const secaoContagem = useMemo(() => {
    const m = new Map<string, number>();
    eventos.forEach((e, i) => {
      const s = secaoDe(i, e, primeiroEncontro, encerramento);
      m.set(s, (m.get(s) ?? 0) + 1);
    });
    return m;
  }, [eventos, primeiroEncontro, encerramento]);

  const passados = useMemo(() => {
    const m = new Map<string, number>();
    eventos.forEach((e, i) => {
      if (!hoje || !jaPassou(e, hoje, atualId)) return;
      const s = secaoDe(i, e, primeiroEncontro, encerramento);
      m.set(s, (m.get(s) ?? 0) + 1);
    });
    return m;
  }, [eventos, hoje, atualId, primeiroEncontro, encerramento]);

  function alternar(secao: string) {
    setAbertas((atual) => {
      const nova = new Set(atual);
      if (!nova.delete(secao)) nova.add(secao);
      return nova;
    });
  }

  function resumoPassados(secao: string, n: number) {
    if (secao === "Preparação")
      return `${n} ${n === 1 ? "etapa concluída" : "etapas concluídas"}`;
    return `${n} ${n === 1 ? "já passou" : "já passaram"}`;
  }

  /** Wrapper comum das mutations de evento: toast + refresh; devolve se
   *  deu certo pro caller fechar o dialog. */
  function agir(
    fn: () => Promise<{ error?: string; ok?: boolean }>,
    ok: string
  ): Promise<boolean> {
    return new Promise((resolve) =>
      start(async () => {
        try {
          const res = await fn();
          if ("error" in res && res.error) {
            toast.error(res.error);
            resolve(false);
          } else {
            toast.success(ok);
            router.refresh();
            resolve(true);
          }
        } catch {
          toast.error("Sem conexão. Tente de novo.");
          resolve(false);
        }
      })
    );
  }

  const opcoesPosicao = useMemo(() => {
    const m: Record<string, string> = { fim: "No fim da sequência" };
    eventos.forEach((e, i) => {
      m[`apos:${i}`] = `Depois de ${i + 1}. ${e.titulo}`;
    });
    return m;
  }, [eventos]);

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold tracking-tight">
          Calendário oficial
          <span className="ml-2 text-sm font-normal text-muted-foreground">
            {eventos.length} {eventos.length === 1 ? "evento" : "eventos"}
          </span>
        </h2>
        {!readOnly && (
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <Select
              value={posicao}
              items={opcoesPosicao}
              onValueChange={(v) => v && setPosicao(v)}
            >
              <SelectTrigger
                size="sm"
                aria-label="Posição do novo evento na sequência"
                className="max-w-56"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(opcoesPosicao).map(([v, l]) => (
                  <SelectItem key={v} value={v}>
                    {l}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              size="sm"
              variant="outline"
              disabled={pending}
              onClick={() => setNovoAberto(true)}
            >
              <Plus aria-hidden />
              Adicionar evento
            </Button>
          </div>
        )}
      </div>

      {vinculadas > 0 && !readOnly && (
        <p className="flex items-start gap-2 rounded-lg bg-muted/60 px-4 py-2.5 text-sm text-muted-foreground">
          <Warning aria-hidden size={16} className="mt-0.5 shrink-0 text-[var(--warn-text)]" />
          <span>
            {vinculadas} {vinculadas === 1 ? "dupla segue" : "duplas seguem"} este
            calendário. Mudar datas, números ou remover encontros altera o
            acompanhamento e a trilha delas.
          </span>
        </p>
      )}

      {eventos.length === 0 ? (
        <div className="rounded-xl bg-card px-6 py-10 text-center shadow-[var(--shadow-border)]">
          <p className="font-medium">Nenhum evento ainda.</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {readOnly
              ? "O calendário desta turma está vazio."
              : "Adicione o primeiro evento, ou apague o rascunho e crie de novo."}
          </p>
        </div>
      ) : (
        <ol className="overflow-hidden rounded-xl bg-card shadow-[var(--shadow-border)]">
          {eventos.map((e, i) => {
            const secao = secaoDe(i, e, primeiroEncontro, encerramento);
            const anterior = i > 0 ? secaoDe(i - 1, eventos[i - 1], primeiroEncontro, encerramento) : null;
            const n = passados.get(secao) ?? 0;
            const aberta = abertas.has(secao);
            const oculto = !aberta && !!hoje && jaPassou(e, hoje, atualId);
            const titulo = secao !== anterior;
            if (oculto && !titulo) return null;
            return (
              <li key={e.id}>
                {titulo && n > 0 && (
                  <button
                    type="button"
                    aria-expanded={aberta}
                    onClick={() => alternar(secao)}
                    className={cn(
                      "flex min-h-11 w-full cursor-pointer items-center gap-2 px-4 py-2 text-left text-sm transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset sm:px-5",
                      i > 0 && "border-t"
                    )}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="font-semibold">{secao}</span>
                      <span className="text-muted-foreground">
                        , {resumoPassados(secao, n)}
                      </span>
                    </span>
                    <CaretDown
                      aria-hidden
                      size={14}
                      className={cn("shrink-0 transition-transform", aberta && "rotate-180")}
                    />
                  </button>
                )}
                {titulo && n === 0 && (
                  <div
                    className={cn(
                      "px-4 pb-1 pt-3 text-sm font-semibold sm:px-5",
                      i > 0 && "border-t"
                    )}
                  >
                    {secao}
                    <span className="ml-1.5 font-normal text-muted-foreground">
                      · {secaoContagem.get(secao)}{" "}
                      {secaoContagem.get(secao) === 1 ? "evento" : "eventos"}
                    </span>
                  </div>
                )}
                {!oculto && (
                <div
                  className={cn(
                    "flex items-start gap-2 px-3 py-2.5 sm:items-center sm:gap-3 sm:px-5",
                    i > 0 && (secao === anterior || n > 0) && "border-t border-border/50"
                  )}
                >
                  <span className="w-5 shrink-0 pt-0.5 text-right text-xs tabular-nums text-muted-foreground sm:pt-0">
                    {i + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                      {e.tipo === "encontro" && e.numero != null && (
                        <span className="text-sm font-semibold tabular-nums">
                          {e.numero}º
                        </span>
                      )}
                      <span className={cn("text-sm", e.id === atualId && "font-semibold")}>
                        {e.titulo}
                      </span>
                      <MarcadorTipo tipo={e.tipo} />
                      {e.tipo === "etapa_preparacao" && e.status === "concluida" && (
                        <Badge variant="secondary">concluída</Badge>
                      )}
                    </div>
                    {e.fase || e.instrumentos.length > 0 || e.observacao ? (
                      // a data é o próprio gatilho: sem linha a mais por evento
                      <details className="group/ev text-xs text-muted-foreground">
                        <summary className="flex min-h-8 cursor-pointer list-none flex-wrap items-center gap-x-2 rounded-sm pointer-coarse:min-h-11 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
                          <span className="tabular-nums">{dataFormatada(e)}</span>
                          <span className="inline-flex items-center gap-1 underline underline-offset-2">
                            Detalhes
                            <CaretDown
                              aria-hidden
                              size={12}
                              className="transition-transform group-open/ev:rotate-180"
                            />
                          </span>
                        </summary>
                        <div className="space-y-0.5 pb-1">
                          {e.fase && <p>{e.fase}</p>}
                          {e.instrumentos.length > 0 && (
                            <p>{e.instrumentos.join(" · ")}</p>
                          )}
                          {e.observacao && <p>{e.observacao}</p>}
                        </div>
                      </details>
                    ) : (
                      <p className="mt-0.5 text-xs tabular-nums text-muted-foreground">
                        {dataFormatada(e)}
                      </p>
                    )}
                  </div>
                  {!readOnly && (
                    <EventoAcoes
                      cronogramaId={cronograma.id}
                      evento={e}
                      primeiro={i === 0}
                      ultimo={i === eventos.length - 1}
                      pending={pending}
                      onEditar={() => setEditando(e)}
                      onMover={(dir) =>
                        agir(
                          () => moverEvento(cronograma.id, e.id, dir),
                          "Evento movido."
                        )
                      }
                    />
                  )}
                </div>
                )}
              </li>
            );
          })}
        </ol>
      )}

      {editando && (
        <EventoCronogramaDialog
          open
          onOpenChange={(o) => !o && setEditando(null)}
          inicial={rascunhoDe(editando)}
          titulo={`Editar "${editando.titulo}"`}
          salvarLabel="Salvar evento"
          pending={pending}
          onSalvar={(r) =>
            agir(
              () =>
                salvarEventoCronograma({
                  id: editando.id,
                  cronograma_id: cronograma.id,
                  rascunho: r,
                }),
              "Evento atualizado."
            ).then((ok) => ok && setEditando(null))
          }
        />
      )}

      <EventoCronogramaDialog
        open={novoAberto}
        onOpenChange={setNovoAberto}
        inicial={rascunhoNovo(proximoNumero)}
        titulo="Novo evento no cronograma"
        salvarLabel="Adicionar evento"
        pending={pending}
        onSalvar={(r) =>
          agir(() => {
            const p = posicao.startsWith("apos:")
              ? Number(posicao.slice(5)) + 1
              : undefined;
            return salvarEventoCronograma({
              cronograma_id: cronograma.id,
              rascunho: normalizaEvento(r),
              posicao: p,
            });
          }, "Evento adicionado.").then((ok) => ok && setNovoAberto(false))
        }
      />
    </section>
  );
}

// ---------- duplas vinculadas ----------

const DUPLA_STATUS_LABEL: Record<DuplaStatus, string> = {
  ativa: "ativa",
  pausada: "pausada",
  concluida: "concluída",
  encerrada: "encerrada",
};

export function CronogramaDuplas({ vinculos }: { vinculos: VinculoCronograma[] }) {
  if (!vinculos.length) return null;
  const porMentor = new Map<string, number>();
  for (const v of vinculos)
    if (v.mentorNome && v.mentorNome !== "—")
      porMentor.set(v.mentorNome, (porMentor.get(v.mentorNome) ?? 0) + 1);
  const acumulam = [...porMentor]
    .filter(([, n]) => n > 1)
    .map(([nome, n]) => `${nome.split(" ")[0]} com ${n} duplas`)
    .join(", ");
  return (
    <section aria-label="Duplas deste calendário">
      {acumulam && <p className="mb-2 text-sm text-muted-foreground">{acumulam}</p>}
      <ul className="divide-y overflow-hidden rounded-xl bg-card shadow-[var(--shadow-border)]">
        {vinculos.map((v) => (
          <li key={v.duplaId}>
            <Link
              href={`/duplas/${v.duplaId}`}
              className="flex min-h-11 items-center gap-3 px-4 py-2.5 transition-colors hover:bg-muted/50 sm:min-h-10 sm:px-5"
            >
              <span className="min-w-0 flex-1 truncate text-sm">
                {v.mentoradoNome} <span className="text-muted-foreground">com</span>{" "}
                {v.mentorNome}
              </span>
              <Badge variant={v.status === "ativa" ? "secondary" : "outline"}>
                {DUPLA_STATUS_LABEL[v.status]}
              </Badge>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
