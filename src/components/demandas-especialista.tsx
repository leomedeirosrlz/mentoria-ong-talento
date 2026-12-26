"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  ArrowRight,
  CaretDown,
  CheckCircle,
  HandHeart,
  MagnifyingGlass,
} from "@phosphor-icons/react";
import { formatDate, rotuloSlot } from "@/lib/ciclo";
import { cn, ERRO_JA_ACEITA } from "@/lib/utils";
import type {
  SolicitacaoEspecialista,
  SolicitacaoProposta,
} from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { FilterChipRow, filterChipCls } from "@/components/ui/filter-chip";
import { SolicitacaoNegociacao } from "@/components/solicitacao-negociacao";

/** Busca/filtro sem acento nem caixa — "fração" acha "fracao" e vice-versa;
 *  o mural é texto livre, então o match honesto é substring normalizada. */
const norm = (v: string) =>
  v
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

/** A RPC não devolve um erro dedicado pra "outro especialista aceitou antes"
 *  — a corrida de aceite termina no status, então "não está mais aberta" é
 *  o sinal. Erros de slot/negociação NÃO entram: pedido parado na mesa de
 *  negociação ainda pode fechar. */

/** Chip de filtro do mural: "todos" desliga, "combina" cruza a demanda com
 *  as áreas do especialista logado, e cada área vira um chip de texto —
 *  sem taxonomia inventada: o que filtra é o que está na ficha dele. */
type FiltroMural = "todos" | "combina" | string;

/** Mural da home do mentor especialista: os pedidos abertos/em negociação
 *  que ele pode atender (broadcast ou direcionados — a RLS já esconde o
 *  pedido dirigido a outro; o filtro fica como cinto da demo) e as sessões
 *  que ele acabou de confirmar. Aceitar/contra-propor/recusar mora no bloco
 *  de negociação — o slot sempre sai da própria agenda. `slots` = os
 *  horários livres do especialista logado (especialista_slots_livres). */
export function DemandasEspecialista({
  solicitacoes,
  propostas,
  slots,
  meuId,
  minhasAreas,
  mentoradosProprios,
  inicialAberto = false,
}: {
  solicitacoes: SolicitacaoEspecialista[];
  /** solicitacao_id → thread — só as negociações em andamento vêm da query. */
  propostas: Record<string, SolicitacaoProposta[]>;
  slots: string[];
  meuId: string;
  /** Áreas do especialista logado (profiles.areas) — alimentam o chip
   *  "Combina com você" e os chips de tema; vazio esconde a fileira. */
  minhasAreas?: string[];
  /** mentorado_ids das duplas DPP vivas do visitante — repassado à mesa
   *  de negociação pra esconder o lado especialista no pedido do próprio
   *  mentorado (a RPC 0097 barra o aceite; aqui a mesa nem oferece). */
  mentoradosProprios?: string[];
  /** Especialista abre direto no trabalho dela; coordenação/supervisor seguem recolhidos. */
  inicialAberto?: boolean;
}) {
  const router = useRouter();
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<FiltroMural>("todos");
  const [verTodos, setVerTodos] = useState(false);
  /** Pedidos que a corrida de aceite levou — o card fica no lugar (a RPC já
   *  respondeu "não está mais aberta") mas sem ações, até o refresh tirar
   *  ele do mural. */
  const [tomadas, setTomadas] = useState<ReadonlySet<string>>(new Set());

  const emAberto = solicitacoes.filter((s) => {
    const efetivo = s.status_efetivo ?? s.status;
    if (efetivo !== "aberta" && efetivo !== "contra_proposta") return false;
    // pedido dirigido a outro especialista não é meu (a RLS nem devolve —
    // a demo pode trazer; omitir é a UX certa: agir daria erro de domínio)
    return (
      !s.especialista_desejado_id ||
      s.especialista_desejado_id === meuId ||
      s.especialista_id === meuId ||
      s.created_by === meuId
    );
  });

  const areas = minhasAreas ?? [];
  const buscaNorm = norm(busca.trim());

  const textoPedido = (s: SolicitacaoEspecialista) =>
    norm(`${s.mentorado?.nome ?? ""} ${s.demanda ?? ""} ${s.motivo ?? ""}`);

  const visiveis = emAberto.filter((s) => {
    if (buscaNorm && !textoPedido(s).includes(buscaNorm)) return false;
    if (filtro === "todos") return true;
    // a demanda/motivo são o que o pedido declara — o match com a área é
    // por fronteira de palavra no texto normalizado: substring crua fazia
    // a área "IA" casar dentro de "família" (sem inventar categoria a
    // partir de texto livre — só o casamento é mais estrito)
    const temas = norm(`${s.demanda ?? ""} ${s.motivo ?? ""}`);
    const menciona = (a: string) =>
      a.trim().length >= 2 &&
      new RegExp(`(?:^|\\s)${norm(a).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`).test(temas);
    if (filtro === "combina") {
      return areas.some(menciona);
    }
    return menciona(filtro);
  });

  // o que espera resposta desta pessoa nunca fica atrás do "Ver os outros"
  const esperaPorMim = (s: SolicitacaoEspecialista) =>
    s.especialista_desejado_id === meuId ||
    (s.status_efetivo ?? s.status) === "contra_proposta";
  const mostrados =
    verTodos || buscaNorm || filtro !== "todos"
      ? visiveis
      : visiveis.filter((s, i) => i < 2 || esperaPorMim(s));
  const escondidos = visiveis.length - mostrados.length;

  const aceitas = solicitacoes.filter(
    (s) =>
      (s.status_efetivo ?? s.status) === "aceita" &&
      s.especialista_id === meuId
  );

  const doMeuJovem = (s: SolicitacaoEspecialista) =>
    Boolean(mentoradosProprios?.includes(s.mentorado_id));
  const semHorario = slots.length === 0;
  const precisaDeHorario =
    semHorario &&
    emAberto.some((s) => s.created_by !== meuId && !doMeuJovem(s));

  const marcarTomada = (id: string) => (mensagem: string) => {
    if (!ERRO_JA_ACEITA.test(mensagem)) return;
    setTomadas((atual) => new Set(atual).add(id));
    // o refresh relê o mural — o pedido aceito some sozinho; o estado
    // inline cobre a janela até a resposta chegar
    router.refresh();
  };

  const resumo =
    aceitas.length > 0
      ? `${aceitas.length} ${aceitas.length === 1 ? "sessão confirmada" : "sessões confirmadas"}`
      : null;

  // recolhido por padrão: o mural é trabalho do especialista, a coordenação
  // e o supervisor só abrem quando precisam. O contador no título resume
  return (
    <section aria-label="Pedidos de mentoria especializada">
      <details id="mural-especialista" className="group scroll-mt-20" open={inicialAberto || undefined}>
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-lg py-2 pr-1 outline-none focus-visible:ring-3 focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
          <h2 className="text-lg font-semibold tracking-tight">
            Pedidos de especialista{" "}
            <span className="text-sm font-normal tabular-nums text-muted-foreground">
              ({emAberto.length})
            </span>
          </h2>
          {resumo && <span className="ms-auto truncate text-xs text-muted-foreground">{resumo}</span>}
          <CaretDown
            size={14}
            aria-hidden
            className={cn(
              "shrink-0 text-muted-foreground transition-transform duration-200 group-open:rotate-180",
              !resumo && "ms-auto"
            )}
          />
        </summary>
        <div className="mt-3 space-y-3">
        {/* a busca é o filtro principal — demanda/motivo são texto livre, então
            chip algum descreve o mural melhor do que o que o especialista
            digitou. Os chips são atalhos honestos: as próprias áreas dele. */}
        {emAberto.length > 0 && (
          <div className="space-y-2">
            <div className="relative">
              <MagnifyingGlass
                aria-hidden
                size={15}
                className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                value={busca}
                onChange={(e) => setBusca(e.currentTarget.value)}
                placeholder="Buscar por jovem ou assunto…"
                aria-label="Buscar pedidos"
                className="pl-8"
              />
            </div>
            {areas.length > 0 && (
              <FilterChipRow
                role="group"
                aria-label="Filtrar pedidos"
                className="w-full gap-1.5"
              >
                <button
                  type="button"
                  onClick={() => setFiltro("todos")}
                  className={filterChipCls(filtro === "todos")}
                >
                  Todos
                </button>
                <button
                  type="button"
                  onClick={() => setFiltro("combina")}
                  className={filterChipCls(filtro === "combina")}
                >
                  Combina com você
                </button>
                {areas.map((a) => (
                  <button
                    key={a}
                    type="button"
                    onClick={() => setFiltro(a)}
                    className={filterChipCls(filtro === a)}
                  >
                    {a}
                  </button>
                ))}
              </FilterChipRow>
            )}
          </div>
        )}

        {/* o mesmo aviso uma vez só, com o caminho: repetido em cada pedido
            ele não levava a lugar nenhum */}
        {precisaDeHorario && (
          <p className="text-sm">
            Você não tem horário livre nas próximas semanas, então ainda não dá
            para aceitar pedidos.
            <Link
              href="/perfil#horarios"
              className="flex min-h-11 w-fit items-center font-semibold underline underline-offset-4 md:pointer-fine:min-h-8"
            >
              Abrir meus horários
            </Link>
          </p>
        )}

        {emAberto.length === 0 && aceitas.length === 0 ? (
          <Card mobileFlat="section">
            <CardContent className="flex flex-col items-center gap-2 py-8 text-center">
              <span className="grid size-11 place-items-center rounded-full bg-muted text-muted-foreground">
                <HandHeart aria-hidden size={18} />
              </span>
              <p className="text-sm text-muted-foreground">
                Nenhum pedido aberto no momento.
              </p>
            </CardContent>
          </Card>
        ) : emAberto.length > 0 && visiveis.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Nenhum pedido com esses filtros. Limpe a busca pra ver todos.
          </p>
        ) : (
          <ul className="space-y-3">
            {mostrados.map((s) => {
              const praMim = s.especialista_desejado_id === meuId;
              const negociando =
                (s.status_efetivo ?? s.status) === "contra_proposta";
              const tomada = tomadas.has(s.id);
              const meuPedido = s.created_by === meuId;
              const pedidoDoMeuJovem =
                !meuPedido && doMeuJovem(s) && !propostas[s.id]?.length && !s.slot_proposto;
              // pedido aberto a todos, sem horário meu pra oferecer: a mesa só
              // teria um menu que não leva a nada
              const semAcao =
                semHorario &&
                !meuPedido &&
                !doMeuJovem(s) &&
                !s.slot_proposto &&
                s.especialista_id == null &&
                s.especialista_desejado_id == null;
              return (
                <li key={s.id}>
                  <Card mobileFlat="section">
                    <CardContent className="space-y-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium">
                            {/* nome vem sempre — a view solicitacoes_mural dá
                                mentorado_nome no escopo do papel; o embed
                                traz o nome_social quando a RLS alcança */}
                            {s.mentorado?.nome_social ?? s.mentorado?.nome}
                          </span>
                          {praMim && (
                            <Badge
                              variant="outline"
                              className="border-[var(--warn)]/60 text-[var(--warn-text)]"
                            >
                              Direcionado a você
                            </Badge>
                          )}
                          {s.origem === "jovem" && (
                            <Badge variant="secondary">pedido do jovem</Badge>
                          )}
                          {negociando && (
                            <Badge variant="secondary">em negociação</Badge>
                          )}
                        </div>
                        {(s.demanda ?? s.motivo) && (
                          <p className="text-sm">{s.demanda ?? s.motivo}</p>
                        )}
                        <p className="text-xs text-muted-foreground">
                          Solicitado por{" "}
                          {s.solicitante?.nome_social ?? s.solicitante?.nome ?? "—"}{" "}
                          ·{" "}
                          {formatDate(s.created_at)}
                        </p>
                      </div>
                      {/* a corrida de aceite termina no servidor — quando a RPC
                          responde "não está mais aberta", o card fica honesto e
                          sem ações até o refresh tirá-lo do mural */}
                      {tomada ? (
                        <p className="text-sm text-muted-foreground">
                          Outro especialista já aceitou este pedido.
                        </p>
                      ) : pedidoDoMeuJovem ? (
                        <p className="text-xs text-muted-foreground">
                          É um pedido do seu jovem, então quem atende é outro
                          especialista.
                        </p>
                      ) : semAcao ? null : (
                        <SolicitacaoNegociacao
                          s={s}
                          propostas={propostas[s.id] ?? []}
                          slots={slots}
                          meuId={meuId}
                          papel="mentor_especialista"
                          mentoradosProprios={mentoradosProprios}
                          onAceito={(duplaId) => {
                            if (duplaId) router.push(`/duplas/${duplaId}`);
                          }}
                          onErro={marcarTomada(s.id)}
                        />
                      )}
                    </CardContent>
                  </Card>
                </li>
              );
            })}
          </ul>
        )}
        {escondidos > 0 && (
          <Button variant="outline" onClick={() => setVerTodos(true)}>
            {escondidos === 1 ? "Ver o outro pedido" : `Ver os outros ${escondidos} pedidos`}
          </Button>
        )}

        {aceitas.length > 0 && (
          <Card mobileFlat="section">
            <CardContent className="space-y-1">
              <p className="pb-1 text-sm font-semibold">
                Sessões confirmadas
              </p>
              <ul className="divide-y divide-border/60">
                {aceitas.slice(0, 3).map((s) => (
                  <li key={s.id} className="py-2 first:pt-0 last:pb-0">
                    <Link
                      href={s.dupla_id ? `/duplas/${s.dupla_id}` : "/agenda"}
                      prefetch={false}
                      className="group flex min-h-11 items-center gap-2 text-sm md:pointer-fine:min-h-0"
                    >
                      <CheckCircle
                        aria-hidden
                        size={15}
                        className="shrink-0 text-[var(--ok-text)]"
                      />
                      <span className="min-w-0 flex-1">
                        Sessão com{" "}
                        {s.mentorado?.nome_social ?? s.mentorado?.nome ?? "o jovem"}
                        {s.slot_proposto
                          ? ` · ${rotuloSlot(s.slot_proposto)}`
                          : ""}
                      </span>
                      <ArrowRight
                        aria-hidden
                        size={14}
                        className="shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
                      />
                    </Link>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        )}
        </div>
      </details>
    </section>
  );
}
