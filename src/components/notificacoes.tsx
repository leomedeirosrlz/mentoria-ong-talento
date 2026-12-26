"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowsClockwise,
  Bell,
  CalendarCheck,
  CalendarDots,
  CalendarPlus,
  CalendarX,
  ChatCircleText,
  ChatsCircle,
  Check,
  CheckCircle,
  ClipboardText,
  FlagCheckered,
  Funnel,
  HandHeart,
  HourglassMedium,
  Lifebuoy,
  Megaphone,
  Sparkle,
  Star,
  ThumbsDown,
  UserCheck,
  UserList,
  UserPlus,
  UsersThree,
  XCircle,
} from "@phosphor-icons/react";
import { toast } from "@/lib/toast";
import {
  listarNotificacoes,
  marcarNotificacaoLida,
  marcarTodasNotificacoesLidas,
  registrarAberturaNotificacoes,
} from "@/lib/actions";
import { Button } from "@/components/ui/button";
import { AvisosNavegador, LembretePushNavegador } from "@/components/avisos-navegador";
import { ExpandirTexto } from "@/components/expandir-texto";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { tempoRelativo } from "@/lib/ciclo";
import { cn, pathInterno } from "@/lib/utils";
import type { Notificacao, NotificacoesEstado } from "@/lib/types";

type Estado = NotificacoesEstado;

type Ctx = Estado & {
  marcar: (id: string) => void;
  marcarTodas: () => void;
  reconhecerAbertura: () => void;
};

const NotificacoesCtx = createContext<Ctx | null>(null);

const POLL_MS = 60_000;

/** Notificações antigas de chamado apontam `/chamados?c=<id>`; para o jovem
 *  essa fila não existe e o redirect de papel perderia o recorte. No shell
 *  dele o sino reescreve o deep link pra conversa que mora na home. */
export function hrefChamadoDoJovem(href: string): string {
  const url = new URL(href, "https://realiza.local");
  if (url.pathname !== "/chamados") return href;
  const c = url.searchParams.get("c");
  return `/jovem${c ? `?c=${encodeURIComponent(c)}` : ""}#apoio`;
}

/** Um provider por shell — as duas instâncias do sino (top bar mobile e
 *  sidebar desktop) compartilham estado e um único poll. Leituras são
 *  otimistas: nada de router.refresh() re-renderizando a página inteira. */
export function NotificacoesProvider({
  inicial,
  contaId,
  children,
}: {
  inicial: Estado;
  /** conta da sessão — chave da marca do lembrete de push por conta */
  contaId?: string;
  children: React.ReactNode;
}) {
  const [estado, setEstado] = useState<Estado>(inicial);
  // ids marcados localmente — o poll/refetch nunca reverte lida_em pra null
  // (resposta emitida antes do UPDATE commitar chegaria com o item não-lido)
  const marcadas = useRef(new Set<string>());
  const emVoo = useRef<Promise<Estado | null> | null>(null);
  const ultimoAnunciado = useRef(inicial.novas);
  const [anuncio, setAnuncio] = useState("");
  // sobe junto do anúncio aria-live: é o sinal reaproveitado pelo lembrete
  // de push quando chega aviso com o app aberto (sem polling novo)
  const [sinalPush, setSinalPush] = useState(0);

  // navegação traz dados frescos do SSR — ajusta durante o render (padrão
  // oficial pra "props mudaram"), sem efeito cascata
  const [ultimoInicial, setUltimoInicial] = useState(inicial);
  if (inicial !== ultimoInicial) {
    setUltimoInicial(inicial);
    // preserva marcações locais ainda não confirmadas pelo server — senão um
    // refresh chegando entre o clique e o commit reverteria o item pra não-lido
    setEstado((s) => {
      const lidaLocal = (id: string) =>
        s.itens.find((i) => i.id === id)?.lida_em;
      return {
        itens: inicial.itens.map((n) =>
          !n.lida_em && lidaLocal(n.id)
            ? { ...n, lida_em: lidaLocal(n.id)! }
            : n
        ),
        novas: inicial.novas,
        baselineEm: inicial.baselineEm,
      };
    });
  }

  const recarregar = useCallback((): Promise<Estado | null> => {
    // abrir o painel durante o poll reusa a mesma promise — null aqui é erro
    // real de carga, nunca apenas "já tinha leitura em voo"
    if (emVoo.current) return emVoo.current;
    const voo = (async () => {
      try {
        const r = await listarNotificacoes();
        if (r.ok) {
          const raw = r.itens ?? [];
          const itens = raw.map((n) =>
            !n.lida_em && marcadas.current.has(n.id)
              ? { ...n, lida_em: new Date().toISOString() }
              : n
          );
          const proximo = {
            itens,
            novas: r.novas ?? 0,
            baselineEm: r.baselineEm ?? null,
          };
          setEstado(proximo);
          return proximo;
        }
        if (r.error) console.error("notificacoes reload:", r.error);
      } catch (e) {
        console.error("notificacoes poll:", e);
      }
      return null;
    })();
    emVoo.current = voo;
    void voo.finally(() => {
      if (emVoo.current === voo) emVoo.current = null;
    });
    return voo;
  }, []);

  const reconhecerAbertura = useCallback(async () => {
    const atual = await recarregar();
    if (!atual) {
      toast.error("Não deu para carregar suas notificações agora. Tente de novo.");
      return;
    }
    const vistoAteEm = atual.itens[0]?.created_at ?? null;
    if (!vistoAteEm) return; // painel vazio: não há leva para reconhecer
    const r = await registrarAberturaNotificacoes(vistoAteEm);
    if (r?.error) {
      toast.error(r.error);
      return;
    }
    // relê depois da gravação: a contagem exata já considera a corrida de
    // chegada posterior ao vistoAteEm que o servidor reconheceu
    await recarregar();
  }, [recarregar]);

  // aria-live: anuncia só quando a contagem sobe — decremento é ação do próprio
  // usuário (já tem feedback no clique), não precisa de live region
  useEffect(() => {
    if (estado.novas > ultimoAnunciado.current) {
      setSinalPush((n) => n + 1);
      setAnuncio(
        estado.novas === 1
          ? "1 notificação nova"
          : `${estado.novas} notificações novas`
      );
      // esvazia depois de anunciar — texto idêntico não re-anuncia na live
      // region, então "3 não lidas" → lê → 3 novas precisa do reset pra soar
      const t = setTimeout(() => setAnuncio(""), 2000);
      return () => clearTimeout(t);
    }
    ultimoAnunciado.current = estado.novas;
  }, [estado.novas]);

  useEffect(() => {
    const t = setInterval(recarregar, POLL_MS);
    const onVis = () => {
      if (document.visibilityState === "visible") recarregar();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [recarregar]);

  const marcar = useCallback((id: string) => {
    marcadas.current.add(id);
    setEstado((s) => {
      const alvo = s.itens.find((i) => i.id === id);
      if (!alvo || alvo.lida_em) return s;
      return {
        ...s,
        itens: s.itens.map((i) =>
          i.id === id ? { ...i, lida_em: new Date().toISOString() } : i
        ),
      };
    });
    void marcarNotificacaoLida(id).then((r) => {
      if (r?.error) {
        marcadas.current.delete(id);
        toast.error(r.error);
        void recarregar();
      }
    });
  }, [recarregar]);

  const marcarTodas = useCallback(() => {
    const vistoAteEm = estado.itens[0]?.created_at ?? null;
    setEstado((s) => {
      s.itens.forEach((i) => marcadas.current.add(i.id));
      return {
        ...s,
        itens: s.itens.map((i) => ({
          ...i,
          lida_em: i.lida_em ?? new Date().toISOString(),
        })),
        novas: 0,
      };
    });
    void marcarTodasNotificacoesLidas(vistoAteEm).then((r) => {
      if (r?.error) {
        marcadas.current.clear();
        toast.error(r.error);
        void recarregar();
      } else {
        void recarregar();
      }
    });
  }, [estado.itens, recarregar]);

  return (
    <NotificacoesCtx.Provider
      value={{ ...estado, marcar, marcarTodas, reconhecerAbertura }}
    >
      {children}
      <LembretePushNavegador contaId={contaId} sinal={sinalPush} />
      <p aria-live="polite" className="sr-only">
        {anuncio}
      </p>
    </NotificacoesCtx.Provider>
  );
}

const ICONE: Record<Notificacao["tipo"], typeof Bell> = {
  comunicado: Megaphone,
  pedido_apoio: HandHeart,
  apoio_resolvido: CheckCircle,
  dupla_formada: UsersThree,
  // 0102 — a bandeira quadriculada é a reta final da jornada
  dupla_reta_final: FlagCheckered,
  demanda_especialista: UserPlus,
  solicitacao_registrada: ClipboardText,
  especialista_aceitou: UserCheck,
  solicitacao_cancelada: XCircle,
  trilha_encerrada: FlagCheckered,
  formulario_respondido: ClipboardText,
  // 0071 — a estrela é o prompt do encontro pro jovem; o apoio dele é o
  // canal de segurança (mesmo ícone do pedido do mentor, origem diferente)
  avaliacao_pendente: Star,
  apoio_jovem: HandHeart,
  // 0072 — agenda bilateral: marcou/alterou/desfez, o trigger credita quem agiu
  encontro_marcado: CalendarPlus,
  encontro_alterado: CalendarDots,
  encontro_desfeito: CalendarX,
  // 0074 — negociação do pedido: triagem no coord, proposta trocada, recusa
  solicitacao_triagem: Funnel,
  solicitacao_proposta: ArrowsClockwise,
  solicitacao_recusada: ThumbsDown,
  // 0084 — chamados: o lifebuoy é o canal; marco/ação ficam por tom textual
  chamado_aberto: Lifebuoy,
  chamado_atribuido: UserCheck,
  chamado_atualizacao: ChatCircleText,
  chamado_resposta_autor: ChatCircleText,
  chamado_resolvido: CheckCircle,
  chamado_reaberto: ArrowsClockwise,
  chamado_mencao: ChatsCircle,
  // 0093 — sugestão de trilha esp cai no sino do jovem; a devolutiva do
  // encerramento, no do mentor DPP (a estrela é a trilha em toda a casa)
  sugestao_especialista: Sparkle,
  devolutiva_especialista: FlagCheckered,
  // 0094 — o "Lembrar" (D5) cai no sino do destinatário
  lembrete: ChatsCircle,
  // 0103 — alguém do círculo do jovem respondeu a avaliação por terceiros
  terceiro_respondeu: UserList,
  // 0108 — lembretes do prazo de 3 meses da trilha esp (tick diário): a
  // ampulheta é o mesmo glifo do TrilhaPrazoBadge; pro coord o check de
  // calendário marca a tarefa (agendar o encerramento/§13)
  trilha_prazo: HourglassMedium,
  trilha_prazo_coord: CalendarCheck,
  // 0225 — plano "ficar em dia": proposta/aceite/contestação
  plano_proposto: ArrowsClockwise,
  plano_aceito: CalendarCheck,
  plano_contestado: ThumbsDown,
  // 0219/0220 — lembrete do plano segue o glifo do "Lembrar"; a intervenção
  // é sugestão da Liza, o sparkle é o glifo dela na casa
  plano_lembrete: ChatsCircle,
  plano_intervencao: Sparkle,
};

export function NotificacoesBell({
  side,
  align,
}: {
  side: "bottom" | "right";
  align: "start" | "end" | "center";
}) {
  const ctx = useContext(NotificacoesCtx);
  const pathname = usePathname();
  const [aberto, setAberto] = useState(false);
  const [agoraMs, setAgoraMs] = useState(() => Date.now());
  const novas = ctx?.novas ?? 0;
  // o badge dá um pop só quando a contagem SOBE (mesmo gatilho do anúncio
  // aria-live do provider) — decremento é ação do próprio usuário, já tem
  // feedback no clique. popEm guarda a contagem que já disparou o pop.
  const [popEm, setPopEm] = useState<number | null>(null);
  const prevNovas = useRef(novas);
  useEffect(() => {
    if (novas > prevNovas.current) setPopEm(novas);
    prevNovas.current = novas;
  }, [novas]);
  if (!ctx) return null;
  const { itens, marcar, marcarTodas, reconhecerAbertura } = ctx;

  return (
    <Popover
      open={aberto}
      onOpenChange={(o) => {
        setAberto(o);
        if (o) {
          setAgoraMs(Date.now());
          void reconhecerAbertura();
        }
      }}
    >
      <PopoverTrigger
        aria-label={
          novas > 0
            ? novas === 1
              ? "Notificações, 1 nova"
              : `Notificações, ${novas} novas`
            : "Notificações"
        }
        className="relative grid size-11 place-items-center rounded-lg text-muted-foreground transition-colors outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <Bell size={20} weight={novas > 0 ? "fill" : "regular"} aria-hidden />
        {/* lime, não danger — contagem não-lida não é alerta; o vermelho
            fica reservado a apoio/risco */}
        {novas > 0 && (
          // key={novas} + popEm===novas: a classe confirm-pop (keyframes
          // do /auth/confirmado) entra só no render em que a contagem subiu
          // — decremento remonta o número sem animação
          <span
            key={novas}
            aria-hidden
            className={cn(
              "absolute right-1 top-1 grid min-w-4 place-items-center rounded-full bg-[var(--brand-lime)] px-1 text-[11px] font-semibold leading-4 text-[var(--brand-ink)] tabular-nums",
              popEm === novas && "confirm-pop"
            )}
          >
            {novas > 9 ? "9+" : novas}
          </span>
        )}
      </PopoverTrigger>
      <PopoverContent
        side={side}
        align={align}
        sideOffset={8}
        // no celular o painel ocupa a tela toda menos a margem de colisão:
        // em 320px o corpo virava "…" e o painel parecia solto do sino
        className="w-[calc(100vw-1rem)] p-0 sm:w-96"
      >
        <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
          <PopoverTitle className="text-sm">Notificações</PopoverTitle>
          {itens.some((n) => !n.lida_em) && (
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={marcarTodas}
              className="-my-2 text-muted-foreground"
            >
              Marcar todas como lidas
            </Button>
          )}
        </div>
        {itens.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
            <span className="grid size-11 place-items-center rounded-full bg-muted text-muted-foreground">
              <Bell size={18} aria-hidden />
            </span>
            <p className="text-sm text-muted-foreground">Nenhuma notificação ainda.</p>
          </div>
        ) : (
          <ul className="scroll-fina max-h-[min(24rem,var(--available-height,24rem))] divide-y divide-border/60 overflow-y-auto">
            {itens.map((n) => {
              const Icone = ICONE[n.tipo] ?? Bell;
              const lida = !!n.lida_em;
              return (
                <li key={n.id} className={cn(!lida && "bg-muted/40")}>
                  {/* coluna: link/botão (ícone+título+tempo) em cima e o corpo
                      fora dele embaixo — expandir é gesto próprio, nunca
                      navega nem marca lida (027 FR-008/009) */}
                  <div className="min-w-0">
                    {(() => {
                      // com href é navegação real → <a>: Cmd+click, nova aba e
                      // preview de URL funcionam; sem href continua botão
                      const hrefInterno = pathInterno(n.href);
                      const hrefOk =
                        hrefInterno && pathname.startsWith("/jovem")
                          ? hrefChamadoDoJovem(hrefInterno)
                          : hrefInterno;
                      const conteudo = (
                        <>
                          <span className={cn("mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground", lida && "opacity-65")}>
                            <Icone size={14} aria-hidden />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="sr-only">{lida ? "Lida. " : "Não lida. "}</span>
                            {/* título em 2 linhas + horário na linha própria —
                                o par truncate+shrink-0 comia títulos longos */}
                            <span className={cn("line-clamp-2 text-sm leading-snug", lida ? "text-muted-foreground" : "font-medium")}>
                              {n.titulo}
                            </span>
                            <span className="mt-0.5 block text-xs text-muted-foreground sm:text-[11px]">
                              {tempoRelativo(n.created_at, agoraMs)}
                            </span>
                          </span>
                        </>
                      );
                      const classe = cn(
                        "flex w-full min-w-0 items-start gap-3 px-4 pt-3 text-left transition-colors outline-none hover:bg-muted/60 focus-visible:bg-muted/60",
                        n.corpo ? "pb-1" : "pb-3"
                      );
                      const aoClicar = () => {
                        if (!lida) marcar(n.id);
                        if (hrefOk) setAberto(false);
                      };
                      return hrefOk ? (
                        <Link href={hrefOk} prefetch={false} onClick={aoClicar} className={classe}>
                          {conteudo}
                        </Link>
                      ) : (
                        <button type="button" onClick={aoClicar} className={classe}>
                          {conteudo}
                        </button>
                      );
                    })()}
                    {/* ps-14 alinha o corpo com a coluna do texto (px-4 +
                        ícone 28px + gap-3); o title é o piso sem hover (010) */}
                    {(n.corpo || !lida) && (
                      <div className="flex flex-wrap items-center gap-x-4 pe-4 ps-14 pb-2">
                        {n.corpo && (
                          <ExpandirTexto
                            linhas={2}
                            title={n.corpo}
                            rotuloMais="Ler mais"
                            rotuloMenos="Ler menos"
                            className="w-full text-xs leading-normal text-muted-foreground"
                            classNameBotao="min-h-11 md:min-h-8"
                          >
                            {n.corpo}
                          </ExpandirTexto>
                        )}
                        {!lida && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="xs"
                            onClick={() => marcar(n.id)}
                            className="-mr-2 ml-auto h-auto min-h-11 text-muted-foreground md:pointer-fine:min-h-8"
                          >
                            <Check aria-hidden />
                            Marcar como lida
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        <AvisosNavegador />
      </PopoverContent>
    </Popover>
  );
}


