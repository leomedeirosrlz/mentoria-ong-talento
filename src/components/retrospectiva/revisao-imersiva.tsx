"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowCounterClockwise,
  ArrowLeft,
  ArrowRight,
  CaretDown,
  CaretUp,
  Check,
  FastForward,
  PaperPlaneTilt,
  Scissors,
  WarningOctagon,
  X,
} from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { CenaSpec } from "@/lib/retrospectiva-edicao-cenas";
import type { MontagemPersistida } from "@/lib/retrospectiva-geracoes-core";
import {
  rotuloEstadoItem,
  rotuloPapelLeitura,
  type ItemFilaRevisao,
  type ResumoProgressoFila,
} from "@/lib/retrospectiva-fila-progresso";
import { cn } from "@/lib/utils";
import { StoriesPlayerAgregado } from "./stories-player-agregado";

type AlertaChecklist = { id: string; detalhe?: string };
type DiffPublicada = {
  total: number;
  mudadas: number;
  novas: number;
  sumidas: number;
};

export function RevisaoImersivaDialog({
  item,
  montagem,
  indice,
  resumo,
  alertas,
  rotulosChecklist,
  diff,
  conectores,
  pendente,
  erro,
  temAnterior,
  temProxima,
  temProximaPendente,
  onFechar,
  onAnterior,
  onProxima,
  onProximaPendente,
  onAprovar,
  onPublicar,
  onRejeitar,
  onOmitirConector,
  onRegenerar,
}: {
  item: ItemFilaRevisao;
  montagem: MontagemPersistida;
  indice: number;
  resumo: ResumoProgressoFila;
  alertas: AlertaChecklist[];
  rotulosChecklist: Record<string, string>;
  diff: DiffPublicada | null;
  conectores: Extract<CenaSpec, { tipo: "conector" }>[];
  pendente: boolean;
  erro: string | null;
  temAnterior: boolean;
  temProxima: boolean;
  temProximaPendente: boolean;
  onFechar: () => void;
  onAnterior: () => void;
  onProxima: () => void;
  onProximaPendente: () => void;
  onAprovar: () => void;
  onPublicar: () => void;
  onRejeitar: (motivo: string) => void;
  onOmitirConector: (chave: string) => void;
  onRegenerar: () => void;
}) {
  const dialogoRef = useRef<HTMLDialogElement>(null);
  const [painelAberto, setPainelAberto] = useState<{
    id: string;
    estado: ItemFilaRevisao["estado"];
    montagem: MontagemPersistida;
    tipo: "motivo" | "omitir" | "alertas";
  } | null>(null);
  const [motivo, setMotivo] = useState("");
  // No celular e em tela baixa o dock cobre o pé da cena; recolher mostra tudo.
  const [recolhido, setRecolhido] = useState(false);
  const ultimaNavegacaoLateral = useRef(-Infinity);

  const painelValido =
    painelAberto &&
    painelAberto.id === item.id &&
    painelAberto.estado === item.estado &&
    painelAberto.montagem === montagem
      ? painelAberto.tipo
      : null;
  const motivoAberto = painelValido === "motivo";
  const omitirAberto = painelValido === "omitir";
  const alertasAberto = painelValido === "alertas";

  const alternarPainel = (tipo: "motivo" | "omitir" | "alertas") => {
    setPainelAberto((atual) => {
      const mesmo =
        atual &&
        atual.id === item.id &&
        atual.estado === item.estado &&
        atual.montagem === montagem &&
        atual.tipo === tipo;
      if (mesmo) return null;
      if (tipo === "motivo") setMotivo("");
      return { id: item.id, estado: item.estado, montagem, tipo };
    });
  };
  const fecharPainel = () => setPainelAberto(null);

  useEffect(() => {
    const dialogo = dialogoRef.current;
    if (dialogo && !dialogo.open) {
      dialogo.showModal();
    }
    return () => {
      if (dialogo?.open) dialogo.close();
    };
  }, []);

  useEffect(() => {
    function aoTeclar(evento: KeyboardEvent) {
      if (evento.defaultPrevented || evento.repeat) return;
      const alvo = evento.target as HTMLElement | null;
      const digitando = Boolean(
        alvo &&
          (alvo.tagName === "INPUT" ||
            alvo.tagName === "TEXTAREA" ||
            alvo.tagName === "SELECT" ||
            alvo.isContentEditable),
      );
      if (digitando) {
        if (evento.key === "Escape") {
          evento.preventDefault();
          setPainelAberto(null);
        }
        return;
      }

      const emLeitura = Boolean(
        dialogoRef.current?.querySelector('[data-leitura="true"]'),
      );
      if (emLeitura) return;

      const tecla = evento.key.toLowerCase();
      const semModPrincipal = !evento.ctrlKey && !evento.metaKey;

      // Navegação entre retrospectivas da fila (fora do eixo simples do player)
      if (
        semModPrincipal &&
        (evento.key === "[" ||
          (evento.key === "ArrowLeft" && (evento.shiftKey || evento.altKey)))
      ) {
        evento.preventDefault();
        if (temAnterior && !pendente) onAnterior();
        return;
      }
      if (
        semModPrincipal &&
        (evento.key === "]" ||
          (evento.key === "ArrowRight" && (evento.shiftKey || evento.altKey)))
      ) {
        evento.preventDefault();
        if (temProxima && !pendente) onProxima();
        return;
      }
      if (
        semModPrincipal &&
        !evento.altKey &&
        evento.shiftKey &&
        tecla === "n"
      ) {
        evento.preventDefault();
        if (temProximaPendente && !pendente) onProximaPendente();
        return;
      }

      if (evento.ctrlKey || evento.metaKey || evento.altKey || evento.shiftKey) {
        return;
      }
      if (pendente) return;

      if (tecla === "a" && item.estado === "rascunho") {
        evento.preventDefault();
        onAprovar();
      } else if (tecla === "p" && item.estado === "revisada") {
        evento.preventDefault();
        onPublicar();
      } else if (
        tecla === "r" &&
        (item.estado === "rascunho" || item.estado === "revisada")
      ) {
        evento.preventDefault();
        setPainelAberto((atual) =>
          atual &&
          atual.id === item.id &&
          atual.estado === item.estado &&
          atual.montagem === montagem &&
          atual.tipo === "motivo"
            ? null
            : { id: item.id, estado: item.estado, montagem, tipo: "motivo" },
        );
      } else if (tecla === "o" && item.estado === "rascunho") {
        evento.preventDefault();
        setPainelAberto((atual) =>
          atual &&
          atual.id === item.id &&
          atual.estado === item.estado &&
          atual.montagem === montagem &&
          atual.tipo === "omitir"
            ? null
            : { id: item.id, estado: item.estado, montagem, tipo: "omitir" },
        );
      } else if (tecla === "g" && item.estado === "rascunho") {
        evento.preventDefault();
        onRegenerar();
      }
    }

    window.addEventListener("keydown", aoTeclar, { capture: true });
    return () =>
      window.removeEventListener("keydown", aoTeclar, { capture: true });
  }, [
    item.estado,
    item.id,
    montagem,
    onAnterior,
    onAprovar,
    onProxima,
    onProximaPendente,
    onPublicar,
    onRegenerar,
    pendente,
    temAnterior,
    temProxima,
    temProximaPendente,
  ]);

  const status = rotuloEstadoItem(item.estado);
  const papel = rotuloPapelLeitura(item.papel_leitura);
  const navegarLateral = (direcao: 1 | -1) => {
    if (pendente) return;
    const agora = performance.now();
    if (agora - ultimaNavegacaoLateral.current < 320) return;
    if (direcao > 0 ? !temProxima : !temAnterior) return;
    ultimaNavegacaoLateral.current = agora;
    if (direcao > 0) onProxima();
    else onAnterior();
  };
  const progresso =
    resumo.pendentes === 0
      ? `Tudo revisado (${resumo.decididas}/${resumo.total})`
      : `${resumo.pendentes} pendente${resumo.pendentes === 1 ? "" : "s"} · ${resumo.decididas} decidida${resumo.decididas === 1 ? "" : "s"}`;
  const painelVisivel = Boolean(
    erro || alertasAberto || motivoAberto || omitirAberto,
  );

  return (
    <dialog
      ref={dialogoRef}
      aria-label={`Revisão imersiva: ${item.leitor_nome ?? "Leitor"}`}
      data-revisao-imersiva="true"
      onCancel={(evento) => {
        evento.preventDefault();
        if (dialogoRef.current?.querySelector('[data-leitura="true"]')) return;
        if (painelValido) {
          fecharPainel();
          return;
        }
        onFechar();
      }}
      className="fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none overflow-hidden border-0 bg-[#1b1e18] p-0 text-[#FAF8F0] backdrop:bg-[#1b1e18]"
    >
      {/* O palco ocupa a tela inteira, como para quem lê; os controles flutuam por cima. */}
      <div className="absolute inset-0">
        <StoriesPlayerAgregado
          key={item.id}
          cenas={montagem.sequencia}
          sairPara="/retrospectivas"
          seed={`revisao-${item.id}`}
          ocultarFechar
          onFechar={onFechar}
          onNavegarLateral={navegarLateral}
          className="h-full!"
        />
      </div>

      <div
        data-no-story-tap="true"
        data-controles-revisao={recolhido ? "recolhidos" : "abertos"}
        className="pointer-events-none absolute inset-x-0 bottom-0 z-50 flex flex-col items-center gap-2 pr-[max(0.75rem,env(safe-area-inset-right))] pb-[max(0.75rem,env(safe-area-inset-bottom))] pl-[max(0.75rem,env(safe-area-inset-left))] [@media(max-height:560px)]:gap-1.5 [@media(max-height:560px)]:pb-[max(0.5rem,env(safe-area-inset-bottom))]"
      >
        {painelVisivel && (
          <div
            className={cn(
              VIDRO,
              "pointer-events-auto w-full max-w-2xl overflow-y-auto rounded-[20px] p-3 max-h-[min(42dvh,24rem)] [@media(max-height:560px)]:max-h-[46dvh]",
            )}
          >
            <div className="space-y-3">
              {erro && (
                <p className="rounded-xl border border-rose-400/45 bg-rose-950/60 px-3 py-2 text-sm text-rose-100">
                  {erro}
                </p>
              )}

              {alertasAberto && (
                <div className="space-y-2 text-xs sm:text-sm">
                  {alertas.length > 0 && (
                    <div className="rounded-xl border border-amber-400/35 bg-amber-950/40 p-3">
                      <p className="mb-1 font-semibold uppercase tracking-wide text-amber-300">
                        Alertas automáticos
                      </p>
                      <ul className="space-y-1 text-amber-100">
                        {alertas.map((alerta) => (
                          <li key={alerta.id}>
                            <strong>
                              {rotulosChecklist[alerta.id] ?? alerta.id}
                            </strong>
                            {alerta.detalhe ? `: ${alerta.detalhe}` : ""}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {diff && item.publicadaAnterior && (
                    <p className="rounded-xl border border-white/12 bg-white/5 px-3 py-2 text-white/85">
                      Versão {item.versao} contra publicada v
                      {item.publicadaAnterior.versao}:{" "}
                      {diff.mudadas === 0 && diff.novas === 0 && diff.sumidas === 0
                        ? "mesma sequência de cenas."
                        : `${diff.mudadas} alterada(s), ${diff.novas} nova(s), ${diff.sumidas} removida(s) de ${diff.total}.`}
                    </p>
                  )}
                </div>
              )}

              {motivoAberto &&
                (item.estado === "rascunho" || item.estado === "revisada") && (
                  <form
                    className="space-y-2"
                    onSubmit={(evento) => {
                      evento.preventDefault();
                      onRejeitar(motivo);
                    }}
                  >
                    <label
                      htmlFor="motivo-rejeicao-imersivo"
                      className="block text-xs font-semibold uppercase tracking-wide text-white/75"
                    >
                      Motivo da rejeição
                    </label>
                    <Textarea
                      id="motivo-rejeicao-imersivo"
                      value={motivo}
                      onChange={(evento) => setMotivo(evento.target.value)}
                      rows={2}
                      autoFocus
                      placeholder="O que precisa mudar nesta edição?"
                      className="rounded-xl border-white/20 bg-black/30 text-base text-[#FAF8F0] placeholder:text-white/45 sm:text-sm"
                    />
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="submit"
                        variant="destructive"
                        disabled={pendente || motivo.trim().length < 3}
                        className="min-h-11 rounded-full px-4"
                      >
                        Confirmar rejeição
                      </Button>
                      <Button
                        type="button"
                        variant={null}
                        size={null}
                        onClick={fecharPainel}
                        className={cn(PILULA, "px-4")}
                      >
                        Cancelar
                      </Button>
                    </div>
                  </form>
                )}

              {omitirAberto && item.estado === "rascunho" && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold uppercase tracking-wide text-white/75">
                      Omitir conector (vira texto neutro)
                    </p>
                    <Button
                      type="button"
                      variant={null}
                      size={null}
                      onClick={fecharPainel}
                      className={cn(PILULA, "min-h-9 px-3 text-xs")}
                    >
                      Fechar
                    </Button>
                  </div>
                  {conectores.length === 0 ? (
                    <p className="text-xs text-white/70">
                      Nenhum conector encontrado nesta edição.
                    </p>
                  ) : (
                    <div className="grid gap-1.5 sm:grid-cols-2">
                      {conectores.map((cena) => (
                        <Button
                          key={cena.chave}
                          type="button"
                          variant={null}
                          size={null}
                          disabled={pendente}
                          onClick={() => onOmitirConector(cena.chave)}
                          className="flex min-h-11 flex-col items-start gap-0.5 rounded-xl border border-white/12 bg-white/6 px-3 py-2 text-left text-xs font-normal whitespace-normal text-[#FAF8F0] transition-colors hover:bg-white/12 disabled:opacity-40"
                        >
                          <span className="font-medium text-[#c7e08a]">
                            capítulo {cena.indiceCapitulo + 1} · {cena.juncao}
                          </span>
                          <span className="line-clamp-2 text-white/75">
                            {cena.texto}
                          </span>
                        </Button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {recolhido ? (
          <Button
            type="button"
            variant={null}
            size={null}
            onClick={() => setRecolhido(false)}
            aria-label="Mostrar controles da revisão"
            className={cn(
              PILULA,
              CRISTAL,
              "pointer-events-auto max-w-[calc(100vw-1.5rem)] gap-2 pl-3 pr-4 hover:bg-[rgba(14,22,22,0.9)]",
            )}
          >
            <CaretUp size={16} weight="bold" />
            <span className="shrink-0 font-mono text-xs font-semibold tabular-nums text-[#c7e08a]">
              {indice + 1} de {resumo.total}
            </span>
            <span className="min-w-0 truncate text-sm font-semibold text-[#FAF8F0]">
              {item.leitor_nome ?? "Leitor"}
            </span>
            <SeloPapel papel={papel} />
            <SeloEstado estado={item.estado} rotulo={status.rotulo} />
            {erro && (
              <span className="size-2 rounded-full bg-rose-400" aria-hidden />
            )}
          </Button>
        ) : (
          <div className="pointer-events-none flex w-full max-w-[calc(100vw-1.5rem)] flex-wrap items-center justify-center gap-2 [@media(max-height:560px)]:gap-1.5">
            {/* Identidade: posição, nome e papel têm prioridade; sem caixa-mãe. */}
            <div
              data-cluster-revisao="identidade"
              className={cn(
                CRISTAL,
                "pointer-events-auto flex min-w-0 max-w-full flex-1 basis-[min(100%,19rem)] items-center gap-1.5 rounded-2xl p-1.5 sm:flex-none sm:basis-auto",
              )}
            >
              <Button
                type="button"
                variant={null}
                size={null}
                onClick={onFechar}
                aria-label="Voltar à fila"
                title="Voltar à fila (Esc)"
                className={cn(PILULA, "shrink-0 px-3")}
              >
                <ArrowLeft size={16} />
                <span className="hidden sm:inline">Fila</span>
              </Button>

              <div className="min-w-0 flex-1 px-1 py-0.5 sm:max-w-[22rem]">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="min-w-0 break-words text-[15px] font-semibold leading-tight tracking-tight text-[#FAF8F0] sm:text-lg">
                    {item.leitor_nome ?? "Leitor"}
                  </span>
                  <SeloPapel papel={papel} />
                  <SeloEstado estado={item.estado} rotulo={status.rotulo} />
                </div>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[11px] tabular-nums text-white/70 sm:text-xs">
                  <span className="font-mono font-semibold text-[#c7e08a]">
                    {indice + 1} de {resumo.total}
                  </span>
                  <span>· v{item.versao}</span>
                  <span className="hidden sm:inline">· {progresso}</span>
                  {item.conectorOmitido && <span>· conector omitido</span>}
                </p>
              </div>

              <Button
                type="button"
                variant={null}
                size={null}
                onClick={() => setRecolhido(true)}
                aria-label="Recolher controles da revisão"
                title="Recolher para ver a cena inteira"
                className={REDONDO}
              >
                <CaretDown size={18} />
              </Button>
            </div>

            {/* Decisão sobre a edição */}
            <div
              data-cluster-revisao="decisao"
              className={cn(
                CRISTAL,
                "pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-1.5 rounded-2xl p-1.5 [@media(max-height:560px)]:gap-1",
              )}
            >
              {item.estado === "rascunho" && (
                <>
                  <Button
                    type="button"
                    variant={null}
                    size={null}
                    onClick={onAprovar}
                    disabled={pendente}
                    className={PRIMARIO}
                  >
                    <Check size={16} weight="bold" />
                    Aprovar
                    <Tecla>A</Tecla>
                  </Button>
                  <Button
                    type="button"
                    variant={null}
                    size={null}
                    onClick={() => alternarPainel("motivo")}
                    disabled={pendente}
                    aria-expanded={motivoAberto}
                    aria-label="Rejeitar"
                    className={cn(PILULA, "px-3 sm:px-4")}
                  >
                    <X size={16} />
                    <span className="hidden sm:inline">Rejeitar</span>
                    <Tecla>R</Tecla>
                  </Button>
                  <Button
                    type="button"
                    variant={null}
                    size={null}
                    onClick={() => alternarPainel("omitir")}
                    disabled={pendente || conectores.length === 0}
                    aria-expanded={omitirAberto}
                    aria-label="Omitir conector"
                    className={cn(PILULA, "px-3 sm:px-4")}
                  >
                    <Scissors size={16} />
                    <span className="hidden sm:inline">Omitir</span>
                    <Tecla>O</Tecla>
                  </Button>
                  <Button
                    type="button"
                    variant={null}
                    size={null}
                    onClick={onRegenerar}
                    disabled={pendente}
                    aria-label="Regenerar"
                    className={cn(PILULA, "px-3 sm:px-4")}
                  >
                    <ArrowCounterClockwise size={16} />
                    <span className="hidden sm:inline">Regenerar</span>
                    <Tecla>G</Tecla>
                  </Button>
                </>
              )}

              {item.estado === "revisada" && (
                <>
                  <Button
                    type="button"
                    variant={null}
                    size={null}
                    onClick={onPublicar}
                    disabled={pendente}
                    className={PRIMARIO}
                  >
                    <PaperPlaneTilt size={16} weight="bold" />
                    Publicar
                    <Tecla>P</Tecla>
                  </Button>
                  <Button
                    type="button"
                    variant={null}
                    size={null}
                    onClick={() => alternarPainel("motivo")}
                    disabled={pendente}
                    aria-expanded={motivoAberto}
                    aria-label="Rejeitar"
                    className={cn(PILULA, "px-3 sm:px-4")}
                  >
                    <X size={16} />
                    <span className="hidden sm:inline">Rejeitar</span>
                    <Tecla>R</Tecla>
                  </Button>
                </>
              )}

              {(item.estado === "publicada" || item.estado === "rejeitada") && (
                <>
                  <span className="max-w-[28ch] truncate px-2 text-xs font-medium text-white/85 sm:max-w-[40ch] sm:text-sm">
                    {item.estado === "publicada"
                      ? "Edição publicada (versão imutável)."
                      : `Rejeitada${item.motivo_rejeicao ? `: ${item.motivo_rejeicao}` : "."}`}
                  </span>
                  {temProximaPendente && (
                    <Button
                      type="button"
                      variant={null}
                      size={null}
                      onClick={onProximaPendente}
                      className={PRIMARIO}
                    >
                      Próxima pendente
                      <ArrowRight size={15} />
                    </Button>
                  )}
                </>
              )}
            </div>

            {((alertas.length > 0 || diff) || temProximaPendente) && (
              <div
                data-cluster-revisao="utilidades"
                className={cn(
                  CRISTAL,
                  "pointer-events-auto flex max-w-full items-center gap-1.5 rounded-2xl p-1.5",
                )}
              >
                {(alertas.length > 0 || diff) && (
                  <Button
                    type="button"
                    variant={null}
                    size={null}
                    onClick={() => alternarPainel("alertas")}
                    aria-expanded={alertasAberto}
                    aria-label={
                      alertas.length > 0
                        ? `${alertas.length} alerta(s) automático(s)`
                        : "Diferenças com a publicada"
                    }
                    className={cn(
                      PILULA,
                      "px-3 text-xs",
                      alertas.length > 0 && "border-amber-400/45 text-amber-200",
                    )}
                  >
                    <WarningOctagon size={16} />
                    <span className="hidden sm:inline">
                      {alertas.length > 0 ? alertas.length : "Diff"}
                    </span>
                  </Button>
                )}
                {temProximaPendente && (
                  <Button
                    type="button"
                    variant={null}
                    size={null}
                    onClick={onProximaPendente}
                    disabled={pendente}
                    aria-label="Próxima pendente"
                    title="Pular para a próxima pendente (Shift+N)"
                    className={REDONDO}
                  >
                    <FastForward size={17} />
                  </Button>
                )}
              </div>
            )}

            {/* Atalhos de troca de edição: swipe horizontal no palco; estes
                ficam sr-only até o foco de teclado, sem poluir o dock. */}
            <nav
              aria-label="Trocar de retrospectiva"
              className="pointer-events-auto flex items-center gap-1"
            >
              <Button
                type="button"
                variant={null}
                size={null}
                onClick={onAnterior}
                disabled={!temAnterior || pendente}
                aria-label="Retrospectiva anterior"
                title="Retrospectiva anterior ([ ou Shift+←)"
                className={SR_BOTAO}
              >
                <ArrowLeft size={18} />
              </Button>
              <Button
                type="button"
                variant={null}
                size={null}
                onClick={onProxima}
                disabled={!temProxima || pendente}
                aria-label="Próxima retrospectiva"
                title="Próxima retrospectiva (] ou Shift+→)"
                className={SR_BOTAO}
              >
                <ArrowRight size={18} />
              </Button>
            </nav>
          </div>
        )}
      </div>
    </dialog>
  );
}

// Painel de apoio (alertas/motivo/omitir) e clusters separados do dock. O
// antigo vidro único ao redor de todos os controles saiu: cada cluster tem
// seu próprio contraste e o palco fica livre entre eles.
const VIDRO =
  "border border-white/12 bg-[rgba(14,22,22,0.82)] text-[#f7f4e8] shadow-[0_18px_44px_-12px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.08)] backdrop-blur-[16px]";
const CRISTAL =
  "border border-white/14 bg-[rgba(14,22,22,0.78)] text-[#f7f4e8] shadow-[0_10px_26px_-10px_rgba(0,0,0,0.5)] backdrop-blur-[14px]";
const BASE_BOTAO =
  "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full text-sm font-medium transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.96] disabled:pointer-events-none disabled:opacity-40 motion-reduce:transition-none motion-reduce:active:scale-100";
const PILULA = cn(
  BASE_BOTAO,
  "border border-white/12 bg-white/8 text-[#f7f4e8] hover:bg-white/14 aria-expanded:border-[rgba(159,199,67,0.45)] aria-expanded:bg-[rgba(159,199,67,0.2)] aria-expanded:text-[#dcf5b5]",
);
const REDONDO = cn(PILULA, "size-11 min-w-11 px-0");
const SR_BOTAO = cn(
  PILULA,
  "sr-only focus-visible:not-sr-only focus-visible:relative focus-visible:inline-flex focus-visible:size-11 focus-visible:min-w-11 focus-visible:px-0 focus-visible:border-white/40 focus-visible:bg-[#101614] focus-visible:ring-2 focus-visible:ring-[#c7e08a]",
);
const PRIMARIO = cn(
  BASE_BOTAO,
  "bg-[#a0c644] px-4 font-semibold text-[#141910] hover:bg-[#b1d458]",
);

function Tecla({ children }: { children: string }) {
  return (
    <kbd className="hidden rounded-md bg-black/20 px-1.5 py-0.5 font-mono text-[10px] lg:inline">
      {children}
    </kbd>
  );
}

function SeloPapel({ papel }: { papel: string }) {
  return (
    <span className="inline-flex shrink-0 items-center rounded-full border border-[#a0c644]/35 bg-[#a0c644]/18 px-2 py-0.5 text-[11px] font-semibold text-[#dcf5b5]">
      {papel}
    </span>
  );
}

function SeloEstado({
  estado,
  rotulo,
}: {
  estado: ItemFilaRevisao["estado"];
  rotulo: string;
}) {
  if (estado === "rascunho") return null;
  return (
    <span
      data-estado-imersivo={estado}
      className={cn(
        "inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[11px] font-medium",
        estado === "revisada" && "bg-[#a0c644]/22 text-[#d8ec9e]",
        estado === "publicada" && "bg-emerald-400/20 text-emerald-200",
        estado === "rejeitada" && "bg-rose-400/20 text-rose-200",
      )}
    >
      {rotulo}
    </span>
  );
}
