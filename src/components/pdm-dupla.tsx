"use client";

import { ExpandirTexto } from "@/components/expandir-texto";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";
import type { FormEvent } from "react";
import { marcaAcaoPropria } from "@/lib/acao-propria";
import { toast } from "@/lib/toast";
import {
  FlagCheckered,
  Lightbulb,
  PencilSimple,
  Plus,
} from "@phosphor-icons/react";
import {
  pdmReordenar,
  pdmRemoverItem,
  pdmSalvarItem,
  pdmSalvarVisao,
  pdmStatusItem,
} from "@/lib/actions-pdm";
import { formatDate } from "@/lib/ciclo";
import type { PdmDoc, PdmItemStatus, PdmNo } from "@/lib/pdm";
import {
  dedupePdmItens,
  expandeOrdemComOcultos,
  metasAtivas,
  montaArvorePdm,
  PDM_AREAS_VIDA,
  PDM_MAX_METAS,
  PDM_MAX_SUBITENS,
  progressoPdm,
  subitensAtivos,
} from "@/lib/pdm";
import { FormSurface } from "@/components/form-surface";
import { InstrumentoResultado } from "@/components/instrumento-resultado";
import { PdmArvore } from "@/components/pdm-arvore";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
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
import { Textarea } from "@/components/ui/textarea";
import {
  respostaOrigemDoItem,
  type PdmInstrumentoOrigem,
  type PdmOrigemResolvida,
} from "@/lib/pdm-origem";
import { cn } from "@/lib/utils";

// "Plano de desenvolvimento" — o documento vivo da dupla (REALIZA-181).
// Recebe o doc já resolvido pelo servidor (RPC pdm_da_dupla) e delega toda
// escrita às RPCs escopadas via actions. Status, título e prioridade pintam
// primeiro numa camada local síncrona; a action chama refresh() no mesmo roundtrip,
// então o estado otimista é substituído pelo documento servidor sem apagar
// a árvore no meio do caminho. Erro encerra a transição e o React desfaz o
// otimismo — é o rollback, com toast. `podeEditar` = mentor/mentorado da
// dupla viva; coord e supervisor recebem o mesmo bloco em leitura.

type MutacaoPdm =
  | { tipo: "status"; itemId: string; status: PdmItemStatus }
  | { tipo: "ordem"; ids: string[] }
  | { tipo: "titulo"; itemId: string; titulo: string };

function aplicaMutacaoPdm(doc: PdmDoc, mutacao: MutacaoPdm): PdmDoc {
  if (mutacao.tipo === "status") {
    return {
      ...doc,
      itens: doc.itens.map((item) =>
        item.id === mutacao.itemId
          ? {
              ...item,
              status: mutacao.status,
              atingidaEm:
                mutacao.status === "atingida"
                  ? new Date().toISOString()
                  : mutacao.status === "ativa"
                    ? null
                    : item.atingidaEm,
              atualizadoEm: new Date().toISOString(),
            }
          : item
      ),
    };
  }
  if (mutacao.tipo === "ordem") {
    const ordem = new Map(mutacao.ids.map((id, i) => [id, i + 1]));
    return {
      ...doc,
      itens: doc.itens.map((item) =>
        ordem.has(item.id) ? { ...item, ordem: ordem.get(item.id)! } : item
      ),
    };
  }
  return {
    ...doc,
    itens: doc.itens.map((item) =>
      item.id === mutacao.itemId ? { ...item, titulo: mutacao.titulo } : item
    ),
  };
}

function restaurarFocoEPosicao(foco: string | null, scrollY: number) {
  // dois frames: o refresh chega no mesmo Flight da action, mas o commit da
  // árvore nova acontece depois da promise resolver. preventScroll evita o
  // salto ao devolver o foco; a posição só é reposta se o navegador tiver
  // caído pro topo (se a pessoa rolou nesse meio-tempo, a escolha é dela).
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      if (scrollY > 0 && window.scrollY === 0) {
        window.scrollTo({ top: scrollY, behavior: "instant" });
      }
      if (!foco) return;
      const seletor = `[data-pdm-focus="${CSS.escape(foco)}"]`;
      const alvo = document.querySelector<HTMLElement>(seletor);
      if (alvo && document.activeElement !== alvo) {
        alvo.focus({ preventScroll: true });
      }
    })
  );
}

export function PdmDupla({
  duplaId,
  doc,
  podeEditar,
  mentoradoNome,
  instrumentosOrigem = [],
  className,
  enxuto = false,
}: {
  duplaId: string;
  doc: PdmDoc;
  /** mentor ou mentorado da dupla ativa/pausada — espelho de
   *  pdm_pode_editar (a RPC revalida; aqui é só UI). */
  podeEditar: boolean;
  mentoradoNome: string;
  /** instrumentos da dupla reduzidos às respostas respondidas — a ponte
   *  item projetado → resposta, derivada por slot/título sem criar schema. */
  instrumentosOrigem?: PdmInstrumentoOrigem[];
  className?: string;
  /** tela do jovem: a meta da vez domina e o resto abre no toque */
  enxuto?: boolean;
}) {
  // O otimismo precisa pintar no mesmo gesto (<50ms): `useOptimistic` é
  // agendado na prioridade da transition e, no gesto de clique, passava do
  // orçamento. Então a camada imediata é local e síncrona; a transition só
  // acompanha a action/refresh. `doc` novo limpa a camada; erro restaura o
  // snapshot anterior sem clobberar um gesto mais novo já feito por cima.
  const [docLocal, setDocLocal] = useState<PdmDoc | null>(null);
  const docServidor = useRef(doc);
  useEffect(() => {
    if (docServidor.current !== doc) {
      docServidor.current = doc;
      setDocLocal(null);
    }
  }, [doc]);
  const docOtimista = docLocal ?? doc;
  const [salvando, startTransition] = useTransition();
  const [anuncio, setAnuncio] = useState("");

  // dialogs: visão · item (criar/editar) · confirmação de exclusão
  const [visaoAberta, setVisaoAberta] = useState(false);
  const [itemDialog, setItemDialog] = useState<
    | { modo: "nova-meta" }
    | { modo: "nova-submeta"; pai: PdmNo }
    | { modo: "editar"; item: PdmNo }
    | null
  >(null);
  const [excluirItem, setExcluirItem] = useState<PdmNo | null>(null);
  const [origemAberta, setOrigemAberta] = useState<PdmOrigemResolvida | null>(null);

  const dedupe = useMemo(
    () => dedupePdmItens(docOtimista.itens),
    [docOtimista.itens]
  );
  const itensVisiveis = dedupe.itens;
  const arvore = useMemo(() => montaArvorePdm(itensVisiveis), [itensVisiveis]);
  const metas = useMemo(() => metasAtivas(itensVisiveis), [itensVisiveis]);
  const metasDescartadas = useMemo(
    () =>
      arvore.filter((n) => n.status === "descartada"),
    [arvore]
  );
  const nosVisiveis = useMemo(
    () => arvore.filter((n) => n.status !== "descartada"),
    [arvore]
  );
  const daVez = nosVisiveis.find((n) => n.status !== "atingida")?.id;
  const progresso = useMemo(() => progressoPdm(itensVisiveis), [itensVisiveis]);
  const subsAtivos = subitensAtivos(itensVisiveis);
  const cabeMeta = metas.length < PDM_MAX_METAS;
  const cabeSub = subsAtivos < PDM_MAX_SUBITENS;
  const tudoAtingido =
    progresso.total > 0 && progresso.atingidas === progresso.total;

  useEffect(() => {
    if (!origemAberta?.ancora) return;
    const espera = window.setTimeout(() => {
      document
        .getElementById(origemAberta.ancora!)
        ?.scrollIntoView({ block: "start" });
    }, 80);
    return () => window.clearTimeout(espera);
  }, [origemAberta]);

  function executar(
    acao: () => Promise<{ error?: string } | { ok: true; data?: unknown }>,
    okMsg: string,
    mutacao?: MutacaoPdm,
    foco?: string
  ) {
    const scrollY = window.scrollY;
    const anterior = docOtimista;
    const otimista = mutacao ? aplicaMutacaoPdm(anterior, mutacao) : null;
    if (otimista) setDocLocal(otimista);
    const desfaz = () => {
      if (!otimista) return;
      setDocLocal((atual) => (atual === otimista ? anterior : atual));
    };
    startTransition(async () => {
      try {
        const r = await acao();
        if ("error" in r && r.error) {
          desfaz();
          toast.error(
            mutacao ? `${r.error} A alteração foi desfeita.` : r.error
          );
          return;
        }
        if (mutacao?.tipo === "status" && mutacao.status === "atingida") marcaAcaoPropria();
        setAnuncio(okMsg);
        toast.success(okMsg);
      } catch {
        desfaz();
        toast.error(
          mutacao
            ? "Sem conexão. A alteração foi desfeita."
            : "Sem conexão. Tente de novo."
        );
      } finally {
        restaurarFocoEPosicao(foco ?? null, scrollY);
      }
    });
  }

  const acoes = {
    onStatus: (item: PdmNo, status: PdmItemStatus, origem = "status") =>
      executar(
        () => pdmStatusItem(duplaId, item.id, status),
        status === "atingida"
          ? `"${item.titulo}" marcada como atingida.`
          : status === "descartada"
            ? `"${item.titulo}" foi descartada. Segue no histórico.`
            : `"${item.titulo}" voltou a ficar em andamento.`,
        { tipo: "status", itemId: item.id, status },
        `${item.id}:${origem === "menu" ? "menu" : "status"}`
      ),
    onEditar: (item: PdmNo) => setItemDialog({ modo: "editar", item }),
    // renomeação inline da árvore: só o título muda, o resto do item
    // volta intacto pra RPC (a edição completa segue no dialog do ⋯)
    onRenomear: (item: PdmNo, titulo: string) =>
      executar(
        () =>
          pdmSalvarItem(duplaId, {
            itemId: item.id,
            parentId: item.parentId,
            titulo,
            porque: item.porque,
            indicador: item.indicador,
            areaVida: item.areaVida,
            prazoAlvo: item.prazoAlvo,
          }),
        `Título atualizado: "${titulo}".`,
        { tipo: "titulo", itemId: item.id, titulo },
        `${item.id}:titulo`
      ),
    onNovaSubmeta: (pai: PdmNo) =>
      setItemDialog({ modo: "nova-submeta", pai }),
    onMover: (item: PdmNo, direcao: -1 | 1, irmaos: PdmNo[]) => {
      // a RPC valida o conjunto exato de irmãos NÃO-descartados — a árvore
      // mostra descartadas no histórico, mas elas não entram na ordem viva
      const ativos = irmaos.filter((i) => i.status !== "descartada");
      const idx = ativos.findIndex((i) => i.id === item.id);
      const alvo = idx + direcao;
      if (idx < 0 || alvo < 0 || alvo >= ativos.length) return;
      const nova = [...ativos];
      [nova[idx], nova[alvo]] = [nova[alvo], nova[idx]];
      const idsVisiveis = nova.map((i) => i.id);
      executar(
        () =>
          pdmReordenar(
            duplaId,
            item.parentId,
            expandeOrdemComOcultos(idsVisiveis, dedupe.ocultosPorPrincipal)
          ),
        direcao === -1
          ? `"${item.titulo}" subiu pra ${alvo + 1}ª prioridade.`
          : `"${item.titulo}" desceu pra ${alvo + 1}ª prioridade.`,
        { tipo: "ordem", ids: idsVisiveis },
        `${item.id}:menu`
      );
    },
    onExcluir: (item: PdmNo) => setExcluirItem(item),
    onVerOrigem: (item: PdmNo) => {
      const resolvida = respostaOrigemDoItem(item, instrumentosOrigem);
      if (resolvida) setOrigemAberta(resolvida);
    },
  };

  return (
    <section
      // âncora do deep link — "Documentos da dupla" aponta pra cá
      id="pdm"
      aria-label="Plano de desenvolvimento"
      className={cn(
        "rounded-xl bg-card p-4 shadow-[var(--shadow-border)] sm:p-6 lg:p-7",
        enxuto && "max-sm:px-3",
        className
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2
            className={cn(
              enxuto
                ? "text-sm text-muted-foreground"
                : "text-base font-semibold"
            )}
          >
            Plano de desenvolvimento
          </h2>
          {!enxuto && (
            <p className="mt-1 text-xs text-muted-foreground">
              O sonho, as metas e os passos até lá, escritos em dupla.
            </p>
          )}
        </div>
        {tudoAtingido && (
          <Badge className="bg-[var(--ok)]/15 text-[var(--ok-text)]">
            <FlagCheckered data-icon="inline-start" aria-hidden />
            Todas as metas atingidas
          </Badge>
        )}
      </div>

      {/* ---------- Declaração de Visão ---------- */}
      <div className="mt-4 rounded-xl bg-[var(--brand-lime)]/12 p-3.5 sm:p-4">
        <p className="text-sm font-semibold">Declaração de Visão</p>
        {doc.visao ? (
          <>
            {enxuto ? (
              <ExpandirTexto
                linhas={2}
                className="mt-1 text-sm leading-relaxed"
                classNameBotao="mt-0 min-h-8"
              >
                “{doc.visao}”
              </ExpandirTexto>
            ) : (
              <blockquote className="mt-1.5 text-sm leading-relaxed">
                “{doc.visao}”
              </blockquote>
            )}
            <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground sm:text-[11px]">
              {doc.visaoPor ? (
                <span>
                  escrita por {doc.visaoPor.nome}
                  {doc.visaoEm ? ` em ${formatDate(doc.visaoEm)}` : ""}
                </span>
              ) : (
                doc.visaoEm && <span>escrita em {formatDate(doc.visaoEm)}</span>
              )}
              {podeEditar && (
                <Button
                  type="button"
                  variant="link"
                  size="sm"
                  onClick={() => setVisaoAberta(true)}
                >
                  <PencilSimple aria-hidden />
                  Editar
                </Button>
              )}
            </p>
          </>
        ) : podeEditar ? (
          <div className="mt-2">
            <p className="text-xs leading-relaxed text-muted-foreground">
              A frase que aponta o norte da jornada: o que{" "}
              {mentoradoNome.split(" ")[0]} quer ser, alcançar ou conquistar.
              Ela pode sair do exercício de Visão ou ser escrita aqui pela
              dupla.
            </p>
            <Button
              variant="outline"
              size="sm"
              className="mt-2.5"
              onClick={() => setVisaoAberta(true)}
            >
              <PencilSimple size={14} data-icon="inline-start" aria-hidden />
              Escrever a Declaração de Visão
            </Button>
          </div>
        ) : (
          <p className="mt-1.5 text-xs text-muted-foreground">
            Ainda não escrita. Sai do exercício de Visão ou da conversa da
            dupla.
          </p>
        )}
      </div>

      {/* ---------- progresso ---------- */}
      {progresso.total > 0 && (
        <div className="mt-4">
          <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-3">
            <p className="text-xs font-medium text-muted-foreground">
              <span className="font-semibold text-foreground tabular-nums">
                {progresso.atingidas}
              </span>{" "}
              de{" "}
              <span className="font-semibold text-foreground tabular-nums">
                {progresso.total}
              </span>{" "}
              metas atingidas
            </p>
            {!enxuto && (
              <p className="text-xs text-muted-foreground sm:text-[11px]">
                {podeEditar && "Toque no círculo ao atingir a meta. "}A
                primeira é a mais importante.
              </p>
            )}
          </div>
          <div
            className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted"
            role="img"
            aria-label={`${progresso.atingidas} de ${progresso.total} metas atingidas`}
          >
            <div
              className="h-full w-full origin-left rounded-full bg-[var(--brand-lime)] transition-transform"
              style={{ transform: `scaleX(${progresso.pct / 100})` }}
            />
          </div>
        </div>
      )}

      {/* ---------- a árvore ---------- */}
      <div className="mt-4 sm:mt-5">
        {nosVisiveis.length === 0 && metasDescartadas.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border px-4 py-6 text-center">
            <Lightbulb
              size={22}
              aria-hidden
              className="mx-auto text-muted-foreground"
            />
            <p className="mt-2 text-sm font-medium">
              Nenhuma meta no plano ainda
            </p>
            <p className="mx-auto mt-1 max-w-72 text-xs leading-relaxed text-muted-foreground">
              As metas aparecem quando os exercícios de Metas e PDM são
              respondidos{podeEditar && cabeMeta && ", ou podem ser escritas aqui"}.
            </p>
            {podeEditar && cabeMeta && (
              <Button
                variant="outline"
                size="sm"
                className="mt-3"
                onClick={() => setItemDialog({ modo: "nova-meta" })}
              >
                <Plus size={14} data-icon="inline-start" aria-hidden />
                Adicionar a primeira meta
              </Button>
            )}
          </div>
        ) : (
          <>
            <PdmArvore
              nos={nosVisiveis}
              podeEditar={podeEditar}
              podeAdicionarSub={podeEditar && cabeSub}
              acoes={acoes}
              enxuto={enxuto}
              daVez={daVez}
            />
            {metasDescartadas.length > 0 && (
              <details className="group mt-3 rounded-xl border border-dashed border-border">
                <summary className="flex min-h-10 cursor-pointer list-none items-center gap-2 px-3 py-2 text-xs font-medium text-muted-foreground outline-none marker:hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset [&::-webkit-details-marker]:hidden">
                  {metasDescartadas.length}{" "}
                  {metasDescartadas.length === 1
                    ? "meta descartada"
                    : "metas descartadas"}{" "}
                  · fora do plano, no histórico
                </summary>
                <div className="border-t border-dashed border-border px-1 pb-2">
                  <PdmArvore
                    nos={metasDescartadas}
                    podeEditar={podeEditar}
                    podeAdicionarSub={false}
                    acoes={acoes}
                  />
                </div>
              </details>
            )}
            {podeEditar && (
              <div className="mt-3 flex flex-wrap items-center gap-3">
                {cabeMeta ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setItemDialog({ modo: "nova-meta" })}
                  >
                    <Plus size={14} data-icon="inline-start" aria-hidden />
                    Nova meta
                  </Button>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    Limite de {PDM_MAX_METAS} metas por plano: descarte uma
                    pra abrir espaço.
                  </p>
                )}
                {!cabeSub && (
                  <p className="text-xs text-muted-foreground">
                    O plano chegou ao limite de {PDM_MAX_SUBITENS} submetas.
                  </p>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {/* leitor de tela ouve a mudança de prioridade/status sem olhar */}
      <span aria-live="polite" className="sr-only">
        {anuncio}
      </span>
      {salvando && (
        <p className="mt-2 text-xs text-muted-foreground">Salvando…</p>
      )}

      {/* ---------- dialog da visão ---------- */}
      <VisaoDialog
        aberta={visaoAberta}
        visao={doc.visao}
        onFechar={() => setVisaoAberta(false)}
        onSalvar={(v) =>
          executar(
            () => pdmSalvarVisao(duplaId, v),
            "Declaração de Visão salva."
          )
        }
      />

      {/* ---------- dialog do item ---------- */}
      {itemDialog && (
        <ItemDialog
          estado={itemDialog}
          onFechar={() => setItemDialog(null)}
          onSalvar={(input) => {
            const ehNova = itemDialog.modo !== "editar";
            executar(
              () =>
                pdmSalvarItem(duplaId, {
                  itemId:
                    itemDialog.modo === "editar" ? itemDialog.item.id : null,
                  parentId:
                    itemDialog.modo === "nova-submeta"
                      ? itemDialog.pai.id
                      : itemDialog.modo === "editar"
                        ? itemDialog.item.parentId
                        : null,
                  ...input,
                }),
              ehNova ? "Item adicionado ao plano." : "Item atualizado."
            );
          }}
        />
      )}

      {/* ---------- confirmação de exclusão ---------- */}
      {excluirItem && (
        <ExcluirDialog
          item={excluirItem}
          onFechar={() => setExcluirItem(null)}
          onDescartar={() =>
            executar(
              () => pdmStatusItem(duplaId, excluirItem.id, "descartada"),
              `"${excluirItem.titulo}" foi descartada. Segue no histórico.`
            )
          }
          onExcluir={() =>
            executar(
              () => pdmRemoverItem(duplaId, excluirItem.id),
              `"${excluirItem.titulo}" excluída do plano.`
            )
          }
        />
      )}

      {/* ---------- resposta de origem ---------- */}
      <Dialog
        open={origemAberta != null}
        onOpenChange={(v) => !v && setOrigemAberta(null)}
      >
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
          {origemAberta && (
            <>
              <DialogHeader>
                <DialogTitle>
                  Resposta em {origemAberta.instrumento.titulo}
                </DialogTitle>
                <DialogDescription>
                  {origemAberta.certeza === "exata"
                    ? "Este item do plano veio da resposta abaixo. Mudar o plano não muda a resposta."
                    : "Este item foi mudado no plano depois. Abaixo está a resposta mais recente desse exercício."}
                </DialogDescription>
              </DialogHeader>
              <InstrumentoResultado
                sistema={origemAberta.instrumento.sistema}
                campos={origemAberta.instrumento.campos}
                respostas={origemAberta.entrega.respostas}
              />
            </>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}

// ---------- dialogs ----------

function VisaoDialog({
  aberta,
  visao,
  onFechar,
  onSalvar,
}: {
  aberta: boolean;
  visao: string | null;
  onFechar: () => void;
  onSalvar: (v: string) => void;
}) {
  const [texto, setTexto] = useState(visao ?? "");
  return (
    <Dialog open={aberta} onOpenChange={(v) => !v && onFechar()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Declaração de Visão</DialogTitle>
          <DialogDescription>
            Uma frase no futuro, com prazo: o que o(a) jovem quer ser,
            alcançar ou conquistar ao fim da jornada.
          </DialogDescription>
        </DialogHeader>
        <Textarea
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          rows={4}
          maxLength={2000}
          placeholder="Ex.: Em até 3 anos, serei uma profissional formada e independente, sustentando meus estudos e ajudando minha família."
          aria-label="Declaração de Visão"
        />
        {!texto.trim() && (
          <p className="text-xs text-muted-foreground">
            Escreva a frase para poder salvar.
          </p>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onFechar}>
            Cancelar
          </Button>
          <Button
            disabled={!texto.trim()}
            onClick={() => {
              onSalvar(texto.trim());
              onFechar();
            }}
          >
            Salvar visão
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

type ItemInput = {
  titulo: string;
  porque: string | null;
  indicador: string | null;
  areaVida: string | null;
  prazoAlvo: string | null;
};

function ItemDialog({
  estado,
  onFechar,
  onSalvar,
}: {
  estado:
    | { modo: "nova-meta" }
    | { modo: "nova-submeta"; pai: PdmNo }
    | { modo: "editar"; item: PdmNo };
  onFechar: () => void;
  onSalvar: (input: ItemInput) => void;
}) {
  const item = estado.modo === "editar" ? estado.item : null;
  const ehMeta = estado.modo === "nova-meta" || (item?.parentId == null && estado.modo === "editar");
  const [titulo, setTitulo] = useState(item?.titulo ?? "");
  const [porque, setPorque] = useState(item?.porque ?? "");
  const [indicador, setIndicador] = useState(item?.indicador ?? "");
  const [areaVida, setAreaVida] = useState<string | null>(item?.areaVida ?? null);
  const [prazo, setPrazo] = useState(item?.prazoAlvo ?? "");
  // submit sem título: aria-invalid + mensagem inline + foco no campo —
  // um botão disabled sozinho não explica nada (SC-005 da spec 022)
  const [erroTitulo, setErroTitulo] = useState<string | null>(null);
  const tituloRef = useRef<HTMLInputElement>(null);

  const tituloDialog =
    estado.modo === "nova-meta"
      ? "Nova meta"
      : estado.modo === "nova-submeta"
        ? "Nova submeta"
        : ehMeta
          ? "Editar meta"
          : "Editar submeta";

  function salvar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const t = titulo.trim();
    if (!t) {
      setErroTitulo(
        ehMeta ? "Dê um nome pra meta." : "Dê um nome pra submeta."
      );
      tituloRef.current?.focus();
      return;
    }
    onSalvar({
      titulo: t,
      porque: porque.trim() || null,
      indicador: indicador.trim() || null,
      areaVida: ehMeta ? areaVida : null,
      prazoAlvo: prazo || null,
    });
    onFechar();
  }

  return (
    <FormSurface
      open
      onOpenChange={(v) => !v && onFechar()}
      titulo={tituloDialog}
      descricao={
        estado.modo === "nova-submeta"
          ? `Dentro de "${estado.pai.titulo}": o que precisa acontecer pra essa meta sair do papel?`
          : ehMeta
            ? "Uma boa meta diz o que fazer, até quando e como saber que deu certo. A primeira da lista é a mais importante."
            : "O passo concreto dentro da meta: realizável de imediato, com prazo quando fizer sentido."
      }
      footer={
        <>
          <Button variant="outline" onClick={onFechar}>
            Cancelar
          </Button>
          <Button type="submit" form="pdm-item-form">
            {estado.modo === "editar" ? "Salvar" : "Adicionar"}
          </Button>
        </>
      }
    >
      {/* o <form> fica no corpo e o submit do rodapé associa via `form` —
          Enter em qualquer campo submete; noValidate porque a validação
          honesta é a nossa (foco + mensagem inline), não a bolha nativa */}
      <form
        id="pdm-item-form"
        className="space-y-4"
        noValidate
        onSubmit={salvar}
      >
        <div className="space-y-1.5">
          <Label htmlFor="pdm-titulo">{ehMeta ? "Meta" : "Submeta"}</Label>
          <Input
            ref={tituloRef}
            id="pdm-titulo"
            required
            value={titulo}
            onChange={(e) => {
              setTitulo(e.target.value);
              if (erroTitulo) setErroTitulo(null);
            }}
            aria-invalid={erroTitulo ? true : undefined}
            aria-describedby={erroTitulo ? "pdm-titulo-erro" : undefined}
            maxLength={500}
            placeholder={
              ehMeta
                ? "Ex.: Conseguir o primeiro emprego"
                : "Ex.: Montar o currículo"
            }
            autoFocus
          />
          {erroTitulo && (
            <p
              id="pdm-titulo-erro"
              className="mt-1.5 text-sm leading-snug text-destructive"
            >
              {erroTitulo}
            </p>
          )}
        </div>
        {ehMeta && (
          <div className="space-y-1.5">
            <Label htmlFor="pdm-porque">
              Por que é importante (o porquê do jovem)
            </Label>
            <Textarea
              id="pdm-porque"
              value={porque}
              onChange={(e) => setPorque(e.target.value)}
              rows={2}
              maxLength={2000}
            />
          </div>
        )}
        <div className="space-y-1.5">
          <Label htmlFor="pdm-indicador">
            Indicador de sucesso (como saber que cumpriu)
          </Label>
          <Input
            id="pdm-indicador"
            value={indicador}
            onChange={(e) => setIndicador(e.target.value)}
            maxLength={500}
            placeholder="Ex.: Média 7,0 no boletim"
          />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {ehMeta && (
            <div className="space-y-1.5">
              <Label htmlFor="pdm-area">Área da vida</Label>
              <Select
                value={areaVida}
                onValueChange={(v) => setAreaVida(v as string | null)}
              >
                <SelectTrigger id="pdm-area">
                  <SelectValue placeholder="Escolher…" />
                </SelectTrigger>
                {/* 16 áreas: ancora junto ao trigger em vez de alinhar o
                    item marcado por cima — o popup nunca cobre a
                    superfície (override só deste call site; o default
                    alignItemWithTrigger do kit segue intacto) */}
                <SelectContent alignItemWithTrigger={false}>
                  {PDM_AREAS_VIDA.map((a) => (
                    <SelectItem key={a} value={a}>
                      {a}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="pdm-prazo">Prazo-alvo</Label>
            <Input
              id="pdm-prazo"
              type="date"
              value={prazo}
              onChange={(e) => setPrazo(e.target.value)}
            />
          </div>
        </div>
      </form>
    </FormSurface>
  );
}

function ExcluirDialog({
  item,
  onFechar,
  onDescartar,
  onExcluir,
}: {
  item: PdmNo;
  onFechar: () => void;
  onDescartar: () => void;
  onExcluir: () => void;
}) {
  const temFilhos = item.filhos.length > 0;
  return (
    <Dialog open onOpenChange={(v) => !v && onFechar()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Excluir “{item.titulo}”?</DialogTitle>
          <DialogDescription>
            Excluir apaga o item{temFilhos ? " e as submetas dentro dele" : ""}{" "}
            pra sempre. Se a meta saiu do plano mas faz parte da história da
            dupla, prefira <strong>descartar</strong>: ela sai da vista e
            continua no documento.
          </DialogDescription>
        </DialogHeader>
        {/* 3 ações: Voltar outline primeiro, a destrutiva por último.
            O "(recomendado)" não vai no botão — a descrição acima já carrega
            o "prefira descartar" como microcopy */}
        <DialogFooter>
          <Button variant="outline" onClick={onFechar}>
            Voltar
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              onDescartar();
              onFechar();
            }}
          >
            Descartar
          </Button>
          <Button
            variant="destructive"
            onClick={() => {
              onExcluir();
              onFechar();
            }}
          >
            Excluir de vez
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
