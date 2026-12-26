"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Collapsible } from "@base-ui/react/collapsible";
import {
  CaretDown,
  Eye,
  HandHeart,
  Star,
} from "@phosphor-icons/react";
import { toast } from "@/lib/toast";
import { definirVisibilidadeAvaliacao } from "@/lib/actions-avaliacao";
import type { JovemAvaliacao } from "@/lib/queries-avaliacao";
import {
  AVANCEI_AVALIACAO_LABEL,
  SENTIMENTO_AVALIACAO_LABEL,
  TEMA_AVALIACAO_LABEL,
  formatDiaMes,
  formatDiaSemanaHora,
  formatDateTime,
} from "@/lib/ciclo";
import { privacidadeAvaliacao, privacidadeAvaliacoes } from "@/lib/avaliacao-privacidade";
import { listaEncontros } from "@/lib/plano-combinado";
import { AvaliacaoEncontroForm } from "@/components/avaliacao-encontro-form";
import { Estrelas } from "@/components/estrelas";
import { DicaLiza, marcarAcaoFeita } from "@/components/guia-liza";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";

/** Quantas respostas ficam à vista na home; as demais recolhem em
 *  "Ver todas as avaliações". As pendentes sempre aparecem. */
const RECENTES = 2;

/** Uma pendência de avaliação: o encontro realizado que ainda não tem a
 *  estrela do jovem (o link já existe no banco; aqui o caminho é o logado,
 *  sem token). */
export type AvaliacaoPendente = {
  encontroId: string;
  numero: number;
  realizado_em: string | null;
  /** 'dpp' | 'especialista' — decide o toggle de visibilidade do mentor. */
  trilha: string;
  /** dupla da pendência — decide se a média (lote ≥3) já existe na copy
   *  de privacidade (027). */
  duplaId?: string;
  /** "5º encontro com Ricardo" ou "3ª sessão com Sofia", montado na página. */
  rotulo?: string;
  /** Sessão combinada (018): nºs do grupo que esta resposta cobre, âncora
   *  inclusa — >1 vira "a sessão cobre os encontros …" no dialog. */
  sessao?: number[];
};

/** Avaliação enviada + a trilha da dupla (resolvida na página — a tabela
 *  `duplas` não é legível pro papel mentorado, então o join é feito com o
 *  que a view jovem_duplas já entrega). */
export type AvaliacaoFeita = JovemAvaliacao & {
  trilha: string;
  /** Mesmo rótulo das pendências, pra lista ficar coerente. */
  rotulo?: string;
};

/** Dialog controlado da avaliação — o botão "Avaliar" e o retroativo
 *  encadeado usam a mesma superfície. O canal é o logado (encontroId, sem
 *  token): a RPC valida o vínculo pela sessão. */
export function AvaliacaoPendenteDialog({
  pendente,
  primeiroNome,
  temMedia = true,
  open,
  onOpenChange,
  erroSemConexao,
  posicao,
  onProxima,
}: {
  pendente: AvaliacaoPendente;
  primeiroNome?: string | null;
  /** A dupla já tem ≥3 avaliações (lote da média) — a copy promete média
   *  só quando ela existe (027/FR-003). */
  temMedia?: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  erroSemConexao?: string;
  /** "Avaliação 1 de 2" — só quando há sequência. */
  posicao?: { atual: number; total: number };
  /** Enviada esta, abre a seguinte em vez de fechar. */
  onProxima?: () => void;
}) {
  const router = useRouter();
  const topo = useRef<HTMLDivElement>(null);
  const passo = posicao?.atual ?? 1;
  useEffect(() => {
    // o envio acontece no fim do form: a próxima começa do topo
    if (passo === 1) return;
    topo.current?.scrollIntoView?.({ block: "start" });
    topo.current?.focus({ preventScroll: true });
  }, [passo]);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {/* xl: 576px no desktop — largura de leitura pro form (010);
          confirmações curtas seguem nos tamanhos menores */}
      <DialogContent size="xl">
        <DialogHeader ref={topo} tabIndex={-1} className="outline-none">
          {posicao && (
            <p className="text-xs font-medium text-muted-foreground">
              Avaliação {posicao.atual} de {posicao.total}
            </p>
          )}
          {/* data+dia primeiro: com várias pendentes na fila, é o que
              distingue qual encontro está sendo avaliado (REALIZA-524) */}
          <DialogTitle>
            {formatDiaSemanaHora(pendente.realizado_em)} ·{" "}
            {pendente.rotulo ?? `${pendente.numero}º encontro`}: como foi?
          </DialogTitle>
          <DialogDescription>
            1 minuto, só a nota é obrigatória.{" "}
            {privacidadeAvaliacao(pendente.trilha, temMedia)}
            {pendente.sessao && pendente.sessao.length > 1 && (
              <>
                {" "}
                A sessão cobre os encontros{" "}
                {listaEncontros(pendente.sessao)}. Uma resposta vale
                pelos {pendente.sessao.length}.
              </>
            )}
          </DialogDescription>
        </DialogHeader>
        <DicaLiza guia="jovem-avaliar" />
        <AvaliacaoEncontroForm
          key={pendente.encontroId}
          embutido
          encontroId={pendente.encontroId}
          trilha={pendente.trilha}
          temMedia={temMedia}
          primeiroNome={primeiroNome}
          erroSemConexao={erroSemConexao}
          onEnviado={({ pedirApoio }) => {
            marcarAcaoFeita("jovem-avaliar");
            if (onProxima) onProxima();
            else onOpenChange(false);
            toast.success(
              pedirApoio
                ? "Pedido enviado. A coordenação foi avisada e fala com você."
                : "Avaliação enviada. Obrigado por contar!"
            );
            router.refresh();
          }}
        />
        <div className="flex flex-wrap justify-center gap-2">
          {/* esta pode já ter sido respondida pelo link: o erro não pode
              segurar as outras */}
          {onProxima && (
            <Button variant="ghost" size="sm" onClick={onProxima}>
              Pular esta
            </Button>
          )}
          <Button variant="ghost" size="sm" onClick={() => onOpenChange(false)}>
            Agora não
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Botão "Avaliar" + dialog do form — usado na lista do /jovem, na linha
 *  da agenda e na página de materiais. O canal é o logado (encontroId, sem
 *  token): a RPC valida o vínculo pela sessão. */
export function AvaliarPendenteButton({
  pendente,
  primeiroNome,
  variant = "default",
  size = "sm",
  temMedia = true,
}: {
  pendente: AvaliacaoPendente;
  primeiroNome: string;
  variant?: "default" | "outline";
  size?: "sm" | "xs";
  /** A dupla já tem ≥3 avaliações (lote da média) — a copy promete média
   *  só quando ela existe (027/FR-003). */
  temMedia?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        data-guia="jovem-avaliar"
        size={size}
        variant={variant}
        onClick={() => setOpen(true)}
      >
        <Star size={15} aria-hidden />
        Avaliar
      </Button>
      <AvaliacaoPendenteDialog
        pendente={pendente}
        primeiroNome={primeiroNome}
        temMedia={temMedia}
        open={open}
        onOpenChange={setOpen}
      />
    </>
  );
}

/** Botão "ver resposta" + dialog do que o jovem escreveu — com o toggle
 *  de visibilidade do mentor (DPP) dentro. `quiet` é a versão sem moldura
 *  da linha de histórico: as estrelas já dizem o resultado, o clique só
 *  abre o detalhe (aria-label carrega a affordance que a borda carregava). */
export function VerAvaliacaoButton({
  avaliacao,
  label = "Ver resposta",
  quiet = false,
  temMedia = true,
}: {
  avaliacao: AvaliacaoFeita;
  label?: React.ReactNode;
  quiet?: boolean;
  /** a dupla da avaliação já tem o lote da média (≥3 respostas) — a copy
   *  do toggle e os toasts não prometem média que não existe (027/FR-003). */
  temMedia?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      {quiet ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Ver sua avaliação"
          title="Ver sua avaliação"
          className="inline-flex min-h-11 items-center rounded-md px-1.5 transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:min-h-8"
        >
          {label}
        </button>
      ) : (
        <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
          <Eye size={15} aria-hidden />
          {label}
        </Button>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        {/* xl: leitura da resposta (resumo + comentário em largura cheia);
            o md fica pro FORM de avaliar, coluna única com menos ar */}
        <DialogContent size="xl">
          <DialogHeader>
            <DialogTitle>
              {avaliacao.rotulo
                ? `Sua avaliação: ${avaliacao.rotulo}`
                : avaliacao.encontro?.numero
                  ? `Sua avaliação do ${avaliacao.encontro.numero}º encontro`
                  : "Sua avaliação"}
            </DialogTitle>
            <DialogDescription>
              Enviada em {formatDateTime(avaliacao.created_at)}
            </DialogDescription>
          </DialogHeader>
          <DetalheAvaliacao a={avaliacao} temMedia={temMedia} />
        </DialogContent>
      </Dialog>
    </>
  );
}

function instante(iso: string | null | undefined): number {
  return iso ? Date.parse(iso) || 0 : 0;
}

/** Suas avaliações do /jovem (REALIZA-109): só o histórico — as pendentes
 *  moram na lista única "Para fazer agora" (REALIZA-493), sem repetir o
 *  pedido em duas seções. As duas respostas mais recentes ficam à vista,
 *  as demais em "Ver todas as avaliações" e a privacidade em "Quem vê
 *  suas respostas?". O toggle "meu mentor pode ler" mora no detalhe. */
export function JovemAvaliacoes({
  pendentes,
  feitas,
}: {
  /** Só alimenta a frase de privacidade — o gesto "Avaliar" é da lista
   *  única "Para fazer agora" (REALIZA-493). */
  pendentes: AvaliacaoPendente[];
  feitas: AvaliacaoFeita[];
}) {
  if (!pendentes.length && !feitas.length) return null;

  const feitasOrdenadas = [...feitas].sort(
    (a, b) =>
      instante(b.encontro?.realizado_em ?? b.created_at) -
      instante(a.encontro?.realizado_em ?? a.created_at)
  );
  const recentes = feitasOrdenadas.slice(0, RECENTES);
  const anteriores = feitasOrdenadas.slice(RECENTES);
  // a média é por dupla e só existe no lote de ≥3 (FR-003): a copy do
  // toggle e o texto de privacidade prometem média só quando ela existe
  const dppPorDupla = new Map<string, number>();
  for (const a of feitas)
    if (a.trilha !== "especialista")
      dppPorDupla.set(a.dupla_id, (dppPorDupla.get(a.dupla_id) ?? 0) + 1);
  const temMediaDe = (duplaId: string) => (dppPorDupla.get(duplaId) ?? 0) >= 3;
  // uma frase só: a da trilha única, ou a combinada quando há as duas
  const privacidade = privacidadeAvaliacoes(
    [...pendentes.map((p) => p.trilha), ...feitas.map((a) => a.trilha)],
    [...dppPorDupla.values()].some((n) => n >= 3)
  );

  function renderFeita(a: AvaliacaoFeita) {
    return (
      <li key={`f-${a.id}`} className="flex items-center gap-3 py-2">
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-x-2 text-sm font-medium">
            {a.rotulo ??
              (a.encontro?.numero ? `${a.encontro.numero}º encontro` : "Encontro")}
            <Estrelas n={a.estrelas} size={12} />
          </p>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
            {formatDiaMes(a.encontro?.realizado_em ?? a.created_at)}
            {a.pedir_apoio && (
              <Badge
                variant="outline"
                className="border-[var(--info-border)] bg-[var(--info-bg)] text-[var(--info-text)]"
              >
                <HandHeart size={12} data-icon="inline-start" aria-hidden />
                Ajuda pedida
              </Badge>
            )}
          </p>
        </div>
        <VerAvaliacaoButton avaliacao={a} temMedia={temMediaDe(a.dupla_id)} />
      </li>
    );
  }

  const trigger =
    "flex min-h-11 w-full items-center justify-between gap-2 px-4 text-left text-sm font-medium text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-ring/50 [&[aria-expanded=true]>svg]:rotate-180";

  return (
    <div>
      {recentes.length > 0 && (
        <ul className="divide-y divide-border/60 px-4 pt-1">
          {recentes.map(renderFeita)}
        </ul>
      )}

      {anteriores.length > 0 && (
        <Collapsible.Root className="mt-1 border-t border-border/60">
          <Collapsible.Trigger className="flex min-h-11 w-full items-center justify-between gap-2 px-4 text-left text-sm font-medium text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-ring/50 [&[aria-expanded=true]>svg]:rotate-180">
            Ver todas as avaliações
            <span className="ms-auto text-xs font-normal">
              +{anteriores.length} anteriores
            </span>
            <CaretDown size={16} aria-hidden className="shrink-0 transition-transform" />
          </Collapsible.Trigger>
          <Collapsible.Panel>
            <ul className="divide-y divide-border/60 px-4 pb-1">
              {anteriores.map(renderFeita)}
            </ul>
          </Collapsible.Panel>
        </Collapsible.Root>
      )}

      {/* a privacidade é o argumento pra responder de verdade, mas não
          precisa ocupar seis linhas fixas: abre sob demanda */}
      <Collapsible.Root className="border-t border-border/60">
        <Collapsible.Trigger className={trigger}>
          Quem vê suas respostas?
          <CaretDown size={16} aria-hidden className="ms-auto shrink-0 transition-transform" />
        </Collapsible.Trigger>
        <Collapsible.Panel>
          <p className="px-4 pb-3 text-xs leading-relaxed text-muted-foreground">
            {privacidade}
          </p>
        </Collapsible.Panel>
      </Collapsible.Root>
    </div>
  );
}

function DetalheAvaliacao({
  a,
  temMedia = true,
}: {
  a: AvaliacaoFeita;
  /** a dupla já tem o lote da média (≥3) — sem ele, "valer só na média"
   *  é promessa vazia (027/FR-003). */
  temMedia?: boolean;
}) {
  const [visivel, setVisivel] = useState(a.avaliacao_visivel_mentor);
  const [pending, start] = useTransition();
  const router = useRouter();

  function toggle(v: boolean) {
    const anterior = visivel;
    setVisivel(v); // otimista — o banco é a fronteira; desfaz em erro
    start(async () => {
      const r = await definirVisibilidadeAvaliacao(a.id, v);
      if (r.error) {
        setVisivel(anterior);
        toast.error(r.error);
      } else {
        toast.success(
          v
            ? "Seu mentor agora lê esta avaliação."
            : temMedia
              ? "Voltou a valer só na média."
              : "Seu mentor deixa de ver esta avaliação. Ainda não há média para ele ver."
        );
        router.refresh();
      }
    });
  }

  // resumo de uma linha: nota + as metas curtas no mesmo fôlego; o
  // comentário e os temas ganham bloco próprio abaixo
  const metas = [
    a.sentimento
      ? (SENTIMENTO_AVALIACAO_LABEL[a.sentimento] ?? a.sentimento)
      : null,
    a.avancei ? (AVANCEI_AVALIACAO_LABEL[a.avancei] ?? a.avancei) : null,
    `Enviada em ${formatDateTime(a.created_at)}`,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="space-y-4">
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <Estrelas n={a.estrelas} size={18} />
        <span className="text-sm font-semibold tabular-nums">
          {a.estrelas} de 5
        </span>
        <span className="text-sm text-muted-foreground">{metas}</span>
      </p>

      {a.temas?.length ? (
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
            Conversaram sobre
          </p>
          <div className="mt-1.5 flex flex-wrap gap-1">
            {a.temas.map((t) => (
              <Badge key={t} variant="outline">
                {TEMA_AVALIACAO_LABEL[t] ?? t}
              </Badge>
            ))}
          </div>
        </div>
      ) : null}

      {a.comentario && (
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
            Seu comentário
          </p>
          <p className="mt-1 text-sm leading-relaxed whitespace-pre-wrap">
            {a.comentario}
          </p>
        </div>
      )}

      {a.pedir_apoio && (
        <p className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--warn-text)]">
          <HandHeart size={15} aria-hidden />
          Você pediu ajuda nesta. A equipe já foi avisada.
        </p>
      )}

      {/* quem lê, honesto por trilha (K6): na especialista a estrela SEMPRE
          aparece pro mentor DPP (decisão 0092) — o resto da resposta fica
          entre o jovem e a equipe; no DPP o mentor só lê a resposta
          inteira quando o toggle do jovem autoriza */}
      {a.trilha === "especialista" && (
        <p className="text-xs text-muted-foreground">
          Nas sessões de especialista, sua nota aparece pro seu mentor. O
          resto desta resposta fica entre você e a equipe.
        </p>
      )}
      {a.trilha === "dpp" && (
        <div className="border-t border-border/60 pt-3">
          <label
            className={cn(
              "flex items-start gap-3 text-sm",
              pending && "opacity-60"
            )}
          >
            <Switch
              checked={visivel}
              onCheckedChange={toggle}
              disabled={pending}
              aria-label="Meu mentor pode ler esta avaliação"
              className="mt-0.5"
            />
            <span>
              <span className="font-medium">
                Meu mentor pode ler esta avaliação:
              </span>{" "}
              <span className="text-muted-foreground">
                {temMedia
                  ? "normalmente ele só vê a média de vocês. Com a chave ligada, ele lê esta resposta inteira."
                  : "ele não vê suas avaliações; a média só aparece a partir de 3 respostas. Com a chave ligada, ele lê esta resposta inteira."}
              </span>
            </span>
          </label>
        </div>
      )}
    </div>
  );
}
