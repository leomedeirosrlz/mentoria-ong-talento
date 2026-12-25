"use client";

import {
  useMemo,
  useOptimistic,
  useRef,
  useState,
  useTransition,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "@/lib/toast";
import { FadeTroca } from "@/components/ui/etapa";
import {
  ArrowClockwise,
  CircleNotch,
  DotsThreeVertical,
  Link as LinkIcon,
  LinkSimple,
  MagnifyingGlass,
  Trash,
  WhatsappLogo,
} from "@phosphor-icons/react";
import {
  excluirLinkFormulario,
  gerarLinksFormulario,
  reemitirLinkFormulario,
  type DestinoLink,
  type LinkEmitido,
} from "@/lib/forms/actions";
import {
  linkStatus,
  LINK_STATUS_LABEL,
  type FormularioSistema,
  type LinkStatus,
} from "@/lib/forms/schema";
import type { LinkResolvido } from "@/lib/forms/queries";
import { ehInstrumentoDeDupla } from "@/lib/forms/instrumentos";
import { comparaNome, waLink } from "@/lib/ciclo";
import type { AppRole } from "@/lib/types";
import { ConfirmDeleteButton } from "@/components/confirm-delete-button";
import { CopiarLink } from "@/components/forms/copiar-link";
import { DestinoCheckRow } from "@/components/forms/destino-check-row";
import { VincularResposta } from "./vincular-resposta";
import {
  LinksProntos,
  type LinkProntoItem,
} from "@/components/forms/links-prontos";
import { ValidadeLinks } from "@/components/forms/validade-links";
import {
  msgLinkWhatsApp,
  primeiroNome,
  urlPublica,
} from "@/components/forms/link-shared";
import { useOrigem } from "@/components/forms/use-origem";
import { demoAtivoClient } from "@/lib/demo/shared";
import { ExitItem, ExitList } from "@/components/motion";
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
import { FilterChipRow, filterChipCls } from "@/components/ui/filter-chip";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
import { cn, normaliza } from "@/lib/utils";

export type DestinoOpcao = {
  tipo: "profile" | "mentorado";
  id: string;
  nome: string;
  whatsapp: string | null;
  /** role do profile ("mentorado" pros jovens) — agrupa o dialog por papel;
   *  a coordenação nem chega aqui (a página a tira dos elegíveis) */
  papel: AppRole | "mentorado" | null;
  /** papel (profiles) ou contexto (mentorado) — chip discreto na lista */
  detalhe: string | null;
};

const keyDe = (d: DestinoOpcao) =>
  `${d.tipo === "profile" ? "p" : "m"}:${d.id}`;

/** Destinatários agrupados por papel (pedido da coordenação: gerar por
 *  cargo). Profiles pré-cadastrados sem papel ainda podem receber form —
 *  caem no último grupo; coordenação não é reconhecida por nenhum. */
const GRUPOS_DESTINO: {
  key: string;
  titulo: string;
  match: (d: DestinoOpcao) => boolean;
}[] = [
  {
    key: "mentor_dpp",
    titulo: "Mentores DPP",
    match: (d) => d.tipo === "profile" && d.papel === "mentor_dpp",
  },
  {
    key: "mentor_especialista",
    titulo: "Mentores especialistas",
    match: (d) => d.tipo === "profile" && d.papel === "mentor_especialista",
  },
  {
    key: "supervisor",
    titulo: "Auxiliares executivos",
    match: (d) => d.tipo === "profile" && d.papel === "supervisor",
  },
  {
    key: "mentorado",
    titulo: "Mentorados",
    match: (d) => d.tipo === "mentorado",
  },
  {
    key: "sem_papel",
    titulo: "Sem papel definido",
    match: (d) => d.tipo === "profile" && d.papel == null,
  },
];

const DATA_CURTA = {
  day: "2-digit",
  month: "short",
  timeZone: "America/Sao_Paulo",
} as const;

const dataCurta = (iso: string) =>
  new Date(iso).toLocaleDateString("pt-BR", DATA_CURTA);

/** Ordem da lista de links: o acionável (pendente) primeiro, o que pede
 *  decisão (expirado → reemitir?) no meio, o encerrado (respondido) no fim. */
const ORDEM_STATUS: Record<LinkStatus, number> = {
  pendente: 0,
  expirado: 1,
  respondido: 2,
};

type OrdemLinks = "status" | "nome" | "recentes" | "expira";

const ORDEM_LINKS_LABEL: Record<OrdemLinks, string> = {
  status: "Pendentes primeiro",
  nome: "Nome A–Z",
  recentes: "Mais recentes",
  expira: "Expira antes",
};

/** "quem responde" ou o genérico — o nome que a linha mostra e o sort usa */
const nomeDe = (l: LinkResolvido) => l.dest_nome ?? "Link genérico";

// link sem validade não expira — "Expira antes" os manda pro fim
const SEM_EXPIRA = "9999-12-31";

/** Reemissão inline de link expirado — mesmo destino, token novo (a action
 *  devolve o token e ele já cai no clipboard). */
function ReemitirLinkButton({
  linkId,
  formularioId,
}: {
  linkId: string;
  formularioId: string;
}) {
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const r = await reemitirLinkFormulario(linkId, formularioId);
          if (r.error || !r.token) {
            toast.error(r.error ?? "Não consegui criar o link. Tente de novo.");
            return;
          }
          try {
            await navigator.clipboard.writeText(urlPublica(r.token));
            toast.success("Novo link criado e copiado.");
          } catch {
            toast.success("Novo link criado. Copie o endereço na lista.");
          }
          router.refresh();
        })
      }
    >
      {pending ? (
        <CircleNotch className="animate-spin" aria-hidden />
      ) : (
        <ArrowClockwise aria-hidden />
      )}
      Criar novo link
    </Button>
  );
}

/** ⋯ da linha do link (REALIZA-186) — as secundárias por estado: WhatsApp
 *  no link vivo com destinatário (o genérico não tem telefone — diria
 *  "sem WhatsApp", razão falsa), "Vincular a um jovem" no genérico legado
 *  e Excluir por último. Vincular e excluir abrem dialogs controlados que
 *  vivem fora do popup (padrão mais-menu/material-actions). */
function LinkAcoes({
  link,
  status,
  formularioAtivo,
  formularioTitulo,
  mentorados,
  origem,
  onExcluir,
}: {
  link: LinkResolvido;
  status: LinkStatus;
  formularioAtivo: boolean;
  formularioTitulo: string;
  mentorados: { id: string; nome: string }[];
  origem: string;
  onExcluir: () => Promise<{ error?: string; ok?: boolean }>;
}) {
  const [excluindo, setExcluindo] = useState(false);
  const [vinculando, setVinculando] = useState(false);

  const mostrarWa =
    status === "pendente" &&
    formularioAtivo &&
    link.dest_tipo !== "generico";
  const wa = mostrarWa
    ? waLink(
        link.dest_whatsapp,
        msgLinkWhatsApp(formularioTitulo, link.dest_nome, link.token, origem)
      )
    : null;
  const mostrarVincular = link.dest_tipo === "generico" && !link.multi_uso;

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={`Ações do link de "${nomeDe(link)}"`}
          className={cn(
            buttonVariants({ variant: "ghost", size: "icon" }),
            "size-11 shrink-0 sm:size-8"
          )}
        >
          <DotsThreeVertical size={18} weight="bold" aria-hidden />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          {mostrarWa && (
            <DropdownMenuItem
              disabled={!wa}
              render={
                wa ? (
                  <a href={wa} target="_blank" rel="noopener noreferrer" />
                ) : undefined
              }
            >
              <WhatsappLogo size={16} data-icon="inline-start" aria-hidden />
              Enviar no WhatsApp
              {!wa && (
                <span className="ml-auto text-xs text-muted-foreground">
                  sem número
                </span>
              )}
            </DropdownMenuItem>
          )}
          {mostrarVincular && (
            <DropdownMenuItem onClick={() => setVinculando(true)}>
              <LinkSimple size={16} data-icon="inline-start" aria-hidden />
              Vincular a um jovem
            </DropdownMenuItem>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem
            variant="destructive"
            onClick={() => setExcluindo(true)}
          >
            <Trash size={16} data-icon="inline-start" aria-hidden />
            Excluir link
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {mostrarVincular && (
        <VincularResposta
          open={vinculando}
          onOpenChange={setVinculando}
          linkId={link.id}
          formularioTitulo={formularioTitulo}
          respondidoEm={null}
          mentorados={mentorados}
        />
      )}
      <ConfirmDeleteButton
        open={excluindo}
        onOpenChange={setExcluindo}
        titulo={link.dest_nome ? `Excluir o link de ${link.dest_nome}?` : "Excluir o link genérico?"}
        descricao="O endereço deixa de funcionar na hora e não volta."
        acao="Excluir link"
        sucesso="Link excluído."
        onConfirm={onExcluir}
      />
    </>
  );
}

export function FormularioLinks({
  formularioId,
  formularioTitulo,
  formularioAtivo,
  formularioSistema,
  links,
  destinatarios,
}: {
  formularioId: string;
  formularioTitulo: string;
  formularioAtivo: boolean;
  /** instrumento oficial (0042) — a 360º ganha nota do wiring no checklist */
  formularioSistema?: FormularioSistema | null;
  links: LinkResolvido[];
  destinatarios: DestinoOpcao[];
}) {
  const [open, setOpen] = useState(false);
  const [selecionados, setSelecionados] = useState<Set<string>>(new Set());
  const [busca, setBusca] = useState("");
  const [cobrou, setCobrou] = useState(false);
  const buscaRef = useRef<HTMLInputElement>(null);
  const [validade, setValidade] = useState<string>("0");
  // links emitidos na sessão do dialog — o estado "links prontos" (A2)
  const [prontos, setProntos] = useState<LinkEmitido[] | null>(null);
  // filtro local da lista — chips de status + busca por nome (cliente,
  // sem round-trip: a lista inteira já está na página)
  const [filtroStatus, setFiltroStatus] = useState<LinkStatus | "todos">("todos");
  const [buscaLink, setBuscaLink] = useState("");
  const [ordemLinks, setOrdemLinks] = useState<OrdemLinks>("status");
  // os 4 instrumentos de jornada só emitem pela ficha da dupla
  // (emitir_link_instrumento carrega dupla_id + momento); a avaliação da
  // trilha de especialista sai sozinha no encerramento (0104) — nos dois
  // casos o link manual daqui é rejeitado pela action: esconder é melhor
  // que falhar
  const instrumento = ehInstrumentoDeDupla(formularioSistema);
  const avaliacaoTrilha = formularioSistema === "avaliacao_especialista";
  const [pending, start] = useTransition();
  // opções do "Vincular a um jovem" nos links genéricos legados (REALIZA-16)
  // — a mesma lista de mentorados que alimenta o dialog de emissão
  const mentoradosOpcoes = useMemo(
    () =>
      destinatarios
        .filter((d) => d.tipo === "mentorado")
        .map((d) => ({ id: d.id, nome: d.nome })),
    [destinatarios]
  );
  // remoção otimista: a linha sai na hora pelo ExitItem (e chip/contagem já
  // descontam); erro da action faz rollback e ela volta com a entrada —
  // na demo o delete sempre erra, então nem sai do lugar
  const [linksView, removerLink] = useOptimistic(
    links,
    (cur: LinkResolvido[], id: string) => cur.filter((l) => l.id !== id)
  );
  const router = useRouter();
  // origem do deploy depois do mount — SSR/hidratação emitem o texto do
  // WhatsApp com URL relativa e o absoluto entra na re-render seguinte
  const origem = useOrigem();

  // quem já tem link pendente segue selecionável — a action reusa o token e
  // o chip "já tem link" avisa que gerar de novo não cria outro endereço
  const comLinkVigente = useMemo(() => {
    const s = new Set<string>();
    for (const l of linksView) {
      if (linkStatus(l) !== "pendente") continue;
      if (l.dest_profile_id) s.add(`p:${l.dest_profile_id}`);
      if (l.dest_mentorado_id) s.add(`m:${l.dest_mentorado_id}`);
    }
    return s;
  }, [linksView]);

  // quem já respondeu ganha o chip "já respondeu" — gerar de novo criaria um
  // segundo link pra quem já cumpriu (uso único é por link, não por pessoa)
  const comResposta = useMemo(() => {
    const s = new Set<string>();
    for (const l of linksView) {
      if (linkStatus(l) !== "respondido") continue;
      if (l.dest_profile_id) s.add(`p:${l.dest_profile_id}`);
      if (l.dest_mentorado_id) s.add(`m:${l.dest_mentorado_id}`);
    }
    return s;
  }, [linksView]);

  // form encerrado + pendente = ação morta — o hint da seção explica por que
  // os botões de envio somem das rows
  const temPendente = useMemo(
    () => linksView.some((l) => linkStatus(l) === "pendente"),
    [linksView]
  );

  const filtrados = useMemo(() => {
    const n = normaliza(busca.trim());
    if (!n) return destinatarios;
    return destinatarios.filter(
      (d) =>
        normaliza(d.nome).includes(n) ||
        normaliza(d.detalhe).includes(n) ||
        // o papel não aparece mais na linha (é o título do grupo) — segue
        // buscável cru ("dpp" acha mentor_dpp)
        normaliza(d.papel).includes(n)
    );
  }, [destinatarios, busca]);

  const grupos = useMemo(
    () =>
      GRUPOS_DESTINO.map((g) => ({ ...g, itens: filtrados.filter(g.match) }))
        .filter((g) => g.itens.length > 0),
    [filtrados]
  );

  // default: pendente → expirado → respondido (sort estável mantém
  // created_at dentro de cada grupo); as demais ordens trocam a chave
  // principal e desempatam por status/nome
  const linksOrdenados = useMemo(() => {
    const porStatus = (a: LinkResolvido, b: LinkResolvido) =>
      ORDEM_STATUS[linkStatus(a)] - ORDEM_STATUS[linkStatus(b)];
    const porNome = (a: LinkResolvido, b: LinkResolvido) =>
      comparaNome(nomeDe(a), nomeDe(b));
    return [...linksView].sort(
      ordemLinks === "nome"
        ? (a, b) => porNome(a, b) || porStatus(a, b)
        : ordemLinks === "recentes"
          ? (a, b) => b.created_at.localeCompare(a.created_at)
          : ordemLinks === "expira"
            ? (a, b) =>
                (a.expira_em ?? SEM_EXPIRA).localeCompare(
                  b.expira_em ?? SEM_EXPIRA
                ) || porStatus(a, b) || porNome(a, b)
            : porStatus
    );
  }, [linksView, ordemLinks]);

  // contagem por status alimenta os chips — o número junto do chip é a
  // própria explicação de por que filtrar
  const contagens = useMemo(() => {
    const c: Record<LinkStatus, number> = {
      pendente: 0,
      expirado: 0,
      respondido: 0,
    };
    for (const l of linksView) c[linkStatus(l)]++;
    return c;
  }, [linksView]);

  const linksVisiveis = useMemo(() => {
    const n = normaliza(buscaLink.trim());
    return linksOrdenados.filter((l) => {
      if (filtroStatus !== "todos" && linkStatus(l) !== filtroStatus)
        return false;
      if (!n) return true;
      return normaliza(nomeDe(l)).includes(n);
    });
  }, [linksOrdenados, filtroStatus, buscaLink]);

  const itensProntos = useMemo<LinkProntoItem[]>(
    () =>
      (prontos ?? []).map((l) => {
        const d = destinatarios.find(
          (x) => x.id === l.dest_id && x.tipo === l.tipo
        );
        const nome =
          d?.nome ?? (l.tipo === "generico" ? "Link genérico" : "Destinatário");
        return {
          key: l.id,
          nome,
          token: l.token,
          whatsapp: d?.whatsapp ?? null,
          mensagem: msgLinkWhatsApp(formularioTitulo, d?.nome, l.token, origem),
          validade: l.expira_em ? `até ${dataCurta(l.expira_em)}` : null,
        };
      }),
    [prontos, destinatarios, formularioTitulo, origem]
  );

  function aoAbrir(o: boolean) {
    setOpen(o);
    if (!o) {
      // fechar limpa a sessão de escolha — reabrir começa do zero
      setSelecionados(new Set());
      setBusca("");
      setProntos(null);
      setCobrou(false);
    }
  }

  function toggle(key: string) {
    setSelecionados((s) => {
      const out = new Set(s);
      if (out.has(key)) out.delete(key);
      else out.add(key);
      return out;
    });
  }

  function toggleGrupo(itens: DestinoOpcao[], marcar: boolean) {
    setSelecionados((s) => {
      const out = new Set(s);
      for (const d of itens) {
        const key = keyDe(d);
        if (marcar) out.add(key);
        else out.delete(key);
      }
      return out;
    });
  }

  function toastResultado(r: { criados?: number; reutilizados?: number }) {
    const partes = [];
    if (r.criados)
      partes.push(
        `${r.criados} ${r.criados === 1 ? "link criado" : "links criados"}`
      );
    if (r.reutilizados)
      partes.push(
        `${r.reutilizados} já ${r.reutilizados === 1 ? "tinha link" : "tinham links"}`
      );
    if (partes.length) toast.success(partes.join(" · ") + ".");
  }

  function gerarSelecionados() {
    const destinos: DestinoLink[] = destinatarios
      .filter((d) => selecionados.has(keyDe(d)))
      .map((d) => ({ tipo: d.tipo, id: d.id }) as DestinoLink);
    if (!destinos.length) {
      setCobrou(true);
      buscaRef.current?.focus();
      return;
    }
    start(async () => {
      const r = await gerarLinksFormulario({
        formularioId,
        destinos,
        diasValidade: validade === "0" ? null : Number(validade),
      });
      if (r.error) {
        toast.error(r.error);
        return;
      }
      toastResultado(r);
      setSelecionados(new Set());
      setBusca("");
      // o dialog segue aberto no estado "links prontos" — cada destinatário
      // com Copiar + WhatsApp sem perseguir a lista embaixo
      if (r.links?.length) setProntos(r.links);
      else setOpen(false);
      router.refresh();
    });
  }

  return (
    <div className="space-y-4">
      {instrumento && (
        <p className="rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground">
          Instrumento oficial da jornada: os links são emitidos pela ficha
          da dupla, em <em>Instrumentos da dupla</em>.
        </p>
      )}
      {avaliacaoTrilha && (
        <p className="rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground">
          Avaliação oficial da trilha: o link é emitido sozinho quando a
          trilha de especialista é encerrada.
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {!instrumento && !avaliacaoTrilha && (
        <Dialog open={open} onOpenChange={aoAbrir}>
          <DialogTrigger render={<Button size="sm" />}>
            <LinkIcon aria-hidden />
            Criar links
          </DialogTrigger>
          <DialogContent size="2xl">
            <DialogHeader>
              <DialogTitle>Criar links de resposta</DialogTitle>
              <DialogDescription>
                Cada pessoa recebe um link único: a resposta fica vinculada a
                ela (e à dupla, quando houver).
              </DialogDescription>
            </DialogHeader>

            {/* troca de estado do kit: o painel entrante recebe o foco —
                o botão que gerou os links desmonta junto */}
            <FadeTroca chave={prontos ? "prontos" : "form"} foco>
              {prontos ? (
                <LinksProntos
                  itens={itensProntos}
                  onOutros={() => setProntos(null)}
                />
              ) : (
                <div className="space-y-4">
                  {!formularioAtivo && (
                    <p className="rounded-lg bg-[var(--warn)]/10 px-3 py-2 text-xs text-[var(--warn-text)]">
                      O formulário está encerrado: os links só aceitam
                      resposta depois que você reativar.
                    </p>
                  )}
                  {formularioSistema === "avaliacao_360" && (
                    <p className="rounded-lg bg-[var(--brand-lime)]/10 px-3 py-2 text-xs text-foreground">
                      Quando uma resposta 360º chega por um link com dupla, o
                      item do checklist de encerramento marca sozinho.
                    </p>
                  )}

                  <div className="relative">
                    <MagnifyingGlass
                      aria-hidden
                      size={16}
                      className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground"
                    />
                    <Input
                      ref={buscaRef}
                      type="search"
                      aria-label="Buscar destinatário"
                      placeholder="Buscar por nome"
                      value={busca}
                      onChange={(e) => setBusca(e.target.value)}
                      className="pl-8"
                    />
                  </div>

                  <div className="scroll-fina max-h-64 space-y-4 overflow-y-auto pr-1">
                    {grupos.map((g) => {
                      const selNoGrupo = g.itens.filter((d) =>
                        selecionados.has(keyDe(d))
                      ).length;
                      const todos = selNoGrupo === g.itens.length;
                      const alguns = selNoGrupo > 0 && !todos;
                      return (
                        <fieldset key={g.key}>
                          <legend className="sr-only">{g.titulo}</legend>
                          <label className="flex min-h-9 cursor-pointer flex-wrap items-center gap-x-3 rounded-lg px-2 transition-colors hover:bg-muted">
                            <Checkbox
                              checked={todos}
                              indeterminate={alguns}
                              onCheckedChange={() => toggleGrupo(g.itens, !todos)}
                            />
                            <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                              {g.titulo}
                            </span>
                            <span className="ml-auto basis-full pl-7 text-xs text-muted-foreground sm:basis-auto sm:pl-0">
                              Selecionar todos
                              {/* "0 de N" é ruído — o contador só aparece
                                  quando há seleção de fato */}
                              {selNoGrupo > 0 && (
                                <>
                                  {" · "}
                                  <span className="tabular-nums">
                                    {selNoGrupo} de {g.itens.length}{" "}
                                    selecionados
                                  </span>
                                </>
                              )}
                            </span>
                          </label>
                          <ul className="mt-0.5 space-y-0.5">
                            {g.itens.map((d) => {
                              const key = keyDe(d);
                              const vigente = comLinkVigente.has(key);
                              const jaRespondeu = comResposta.has(key);
                              return (
                                <li key={key}>
                                  <DestinoCheckRow
                                    nome={d.nome}
                                    // vigente ganha: "já tem link" explica a
                                    // reutilização do token na geração
                                    detalhe={
                                      vigente
                                        ? "já tem link"
                                        : jaRespondeu
                                          ? "já respondeu"
                                          : d.detalhe
                                    }
                                    checked={selecionados.has(key)}
                                    onToggle={() => toggle(key)}
                                  />
                                </li>
                              );
                            })}
                          </ul>
                        </fieldset>
                      );
                    })}
                    {destinatarios.length > 0 && filtrados.length === 0 && (
                      <p className="px-2 text-sm text-muted-foreground">
                        Nenhum destinatário encontrado pra essa busca.
                      </p>
                    )}
                    {destinatarios.length === 0 && (
                      <p className="text-sm text-muted-foreground">
                        Nenhuma pessoa cadastrada. Cadastre em{" "}
                        <Link
                          href="/pessoas"
                          className="underline underline-offset-2"
                        >
                          Pessoas
                        </Link>
                        .
                      </p>
                    )}
                  </div>

                  <ValidadeLinks value={validade} onChange={setValidade} />

                  {cobrou && selecionados.size === 0 && (
                    <p role="alert" className="text-sm text-destructive">
                      Marque pelo menos uma pessoa na lista.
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
                      onClick={gerarSelecionados}
                      disabled={pending}
                    >
                      {pending && (
                        <CircleNotch className="animate-spin" aria-hidden />
                      )}
                      {selecionados.size
                        ? `Criar ${selecionados.size} ${selecionados.size === 1 ? "link" : "links"}`
                        : "Criar links"}
                    </Button>
                  </DialogFooter>
                </div>
              )}
            </FadeTroca>
          </DialogContent>
        </Dialog>
        )}
      </div>

      {/* REALIZA-16 — não há mais link genérico manual: toda emissão pede
          destinatário (âncora de identidade). Divulgação aberta continua
          existindo só como link de inscrição (origem='intake', multi_uso)
          dos formulários oficiais — anônimo por desenho e reconciliado por
          promoção a cadastro, nunca resposta solta. */}

      {/* pendente em form encerrado é ação morta — as rows escondem
          Copiar/WhatsApp e este aviso diz por quê */}
      {!formularioAtivo && temPendente && (
        <p className="rounded-lg bg-[var(--warn)]/10 px-3 py-2 text-xs text-[var(--warn-text)]">
          Formulário encerrado: reative pra voltar a coletar respostas.
        </p>
      )}

      {/* gates na base (`links`), não na view otimista — senão apagar o
          último link trocava a <ul> pelo estado vazio no meio do exit */}
      {links.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {/* chips de status — um gesto filtra a lista sem sair da página;
              a contagem junto do chip já diz se vale o clique */}
          <FilterChipRow tag="ul" className="gap-1.5" aria-label="Filtrar links por status">
            <li>
              <button
                type="button"
                aria-pressed={filtroStatus === "todos"}
                onClick={() => setFiltroStatus("todos")}
                className={filterChipCls(filtroStatus === "todos")}
              >
                Todos · {linksView.length}
              </button>
            </li>
            {(["pendente", "expirado", "respondido"] as const).map((s) => (
              <li key={s}>
                <button
                  type="button"
                  aria-pressed={filtroStatus === s}
                  onClick={() =>
                    setFiltroStatus(filtroStatus === s ? "todos" : s)
                  }
                  className={filterChipCls(filtroStatus === s)}
                >
                  {LINK_STATUS_LABEL[s]} · {contagens[s]}
                </button>
              </li>
            ))}
          </FilterChipRow>
          <div className="relative min-w-40 flex-1 sm:max-w-56">
            <MagnifyingGlass
              size={14}
              aria-hidden
              className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              type="search"
              aria-label="Buscar link por nome"
              placeholder="Buscar por nome"
              value={buscaLink}
              onChange={(e) => setBuscaLink(e.target.value)}
              className="h-11 pl-8 text-base md:h-8 md:text-xs"
            />
          </div>
          {/* ordenar convive com o filtro de status — primeiro o que a
              coord quer ver (chips), depois a ordem em que desfila */}
          <Select
            value={ordemLinks}
            onValueChange={(v) => setOrdemLinks(v as OrdemLinks)}
            items={ORDEM_LINKS_LABEL}
          >
            <SelectTrigger
              size="sm"
              aria-label="Ordenar"
              className="w-auto sm:w-52"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent alignItemWithTrigger={false}>
              {(
                Object.entries(ORDEM_LINKS_LABEL) as [OrdemLinks, string][]
              ).map(([v, l]) => (
                <SelectItem key={v} value={v}>
                  {l}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      {links.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
          Nenhum link ainda. Use “Criar links” e escolha quem vai responder.
        </p>
      ) : linksVisiveis.length === 0 && linksView.length === links.length ? (
        <p className="rounded-lg border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
          Nenhum link com esse filtro.
        </p>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-xl bg-card shadow-[var(--shadow-border)]">
          <ExitList>
            {linksVisiveis.map((l) => {
              const status = linkStatus(l);
              return (
                <ExitItem
                  key={l.id}
                  className="px-4 py-3 transition-colors duration-700 sm:px-5"
                >
                  {/* a 390px o wrap jogava nome, badge e ações em 3 linhas
                      desalinhadas — agora são 2 linhas deliberadas: nome+badge
                      (token/meta abaixo) e as ações encostadas à direita; a
                      partir de sm: volta à linha única */}
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                    <div className="min-w-0 flex-1 basis-full sm:basis-auto">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="truncate text-sm font-medium">
                          {l.dest_nome ?? "Link genérico"}
                        </span>
                        <Badge
                          variant={
                            status === "respondido"
                              ? "default"
                              : status === "expirado"
                                ? "secondary"
                                : "outline"
                          }
                          className={cn(
                            "shrink-0",
                            status === "respondido" &&
                              "bg-[var(--ok)]/15 text-[var(--ok-text)]",
                            status === "expirado" &&
                              "bg-[var(--warn)]/15 text-[var(--warn-text)]"
                          )}
                        >
                          {LINK_STATUS_LABEL[status]}
                        </Badge>
                        {/* genérico legado (pré-0116): link sem âncora —
                            marcado até ser vinculado ou excluído */}
                        {l.dest_tipo === "generico" && !l.multi_uso && (
                          <Badge
                            variant="secondary"
                            className="shrink-0 bg-[var(--warn)]/15 text-[var(--warn-text)]"
                          >
                            sem vínculo
                          </Badge>
                        )}
                      </div>
                      {/* sem fragmento de token na linha — era ruído técnico
                          que parecia ID copiável; a meta que sobra (dupla,
                          validade, uso) é o que ajuda a reconhecer o link */}
                      {(() => {
                        const meta: string[] = [];
                        if (l.dupla)
                          meta.push(
                            `${primeiroNome(l.dupla.mentor_nome)} ↔ ${primeiroNome(l.dupla.mentorado_nome)}`
                          );
                        if (status === "pendente" && l.expira_em)
                          meta.push(`até ${dataCurta(l.expira_em)}`);
                        if (status === "expirado" && l.expira_em)
                          meta.push(`expirou ${dataCurta(l.expira_em)}`);
                        if (status === "respondido" && l.usado_em)
                          meta.push(dataCurta(l.usado_em));
                        return meta.length > 0 ? (
                          <p className="mt-0.5 truncate text-xs text-muted-foreground">
                            {meta.join(" · ")}
                          </p>
                        ) : null;
                      })()}
                    </div>
                    <div className="flex basis-full items-center justify-end gap-1.5 sm:basis-auto">
                      {/* primária por estado (REALIZA-186): copiar no link
                          vivo, reemitir no expirado — a linha respondida não
                          tem ação nenhuma. O resto vai pro ⋯ */}
                      {status === "pendente" && formularioAtivo && (
                        <CopiarLink token={l.token} />
                      )}
                      {status === "expirado" && (
                        <ReemitirLinkButton
                          linkId={l.id}
                          formularioId={formularioId}
                        />
                      )}
                      {status !== "respondido" && (
                        <LinkAcoes
                          link={l}
                          status={status}
                          formularioAtivo={formularioAtivo}
                          formularioTitulo={formularioTitulo}
                          mentorados={mentoradosOpcoes}
                          origem={origem}
                          onExcluir={() => {
                            // dentro do start do ConfirmDeleteButton — vale
                            // como transição pro otimista; na demo a action
                            // sempre erra, então a linha nem sai
                            if (!demoAtivoClient()) removerLink(l.id);
                            return excluirLinkFormulario(l.id, formularioId);
                          }}
                        />
                      )}
                    </div>
                  </div>
                </ExitItem>
              );
            })}
          </ExitList>
        </ul>
      )}
    </div>
  );
}
