"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowCounterClockwise,
  ArrowLeft,
  ArrowRight,
  CaretLeft,
  CaretRight,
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
  const papelTexto =
    item.papel_leitura === "jovem" ? "edição da jovem" : "edição do mentor";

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
      className="fixed inset-0 m-0 flex h-dvh max-h-none w-screen max-w-none flex-col overflow-hidden border-0 bg-[#1b1e18] p-0 text-[#FAF8F0]"
    >
      {/* Barra superior da revisão: saída clara, posição na sessão e troca de item */}
      <header
        data-no-story-tap="true"
        className="shrink-0 border-b border-white/12 bg-[#1b1e18] px-3 py-2 sm:px-5"
      >
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={onFechar}
              aria-label="Voltar à fila"
              className="min-h-11 shrink-0 border-white/20 bg-white/6 px-3 text-[#FAF8F0] hover:bg-white/12 hover:text-[#FAF8F0]"
            >
              <ArrowLeft size={16} className="sm:mr-1.5" />
              <span className="hidden sm:inline">Voltar à fila</span>
              <span className="sm:hidden">Fila</span>
            </Button>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs sm:text-sm">
                <span className="font-mono font-semibold tabular-nums text-[#c7e08a]">
                  {indice + 1} de {resumo.total}
                </span>
                <span className="truncate font-medium text-[#FAF8F0]">
                  {item.leitor_nome ?? "Leitor"}
                </span>
                <span className="hidden text-white/65 md:inline">
                  · {papelTexto} · v{item.versao}
                </span>
                <span
                  data-estado-imersivo={item.estado}
                  className={cn(
                    "inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium",
                    item.estado === "rascunho" &&
                      "bg-amber-400/18 text-amber-200",
                    item.estado === "revisada" &&
                      "bg-[#a0c644]/22 text-[#d8ec9e]",
                    item.estado === "publicada" &&
                      "bg-emerald-400/20 text-emerald-200",
                    item.estado === "rejeitada" &&
                      "bg-rose-400/20 text-rose-200",
                  )}
                >
                  {status.rotulo}
                </span>
                {item.conectorOmitido && (
                  <span className="inline-flex items-center rounded-full bg-white/10 px-2 py-0.5 text-[11px] text-white/80">
                    Conector omitido
                  </span>
                )}
              </div>
              <p className="text-[11px] tabular-nums text-white/65 sm:text-xs">
                {resumo.pendentes === 0
                  ? `Tudo revisado (${resumo.decididas}/${resumo.total})`
                  : `${resumo.pendentes} pendente${resumo.pendentes === 1 ? "" : "s"} · ${resumo.decididas} decidida${resumo.decididas === 1 ? "" : "s"}`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {(alertas.length > 0 || diff) && (
              <Button
                type="button"
                variant="outline"
                onClick={() => alternarPainel("alertas")}
                aria-expanded={alertasAberto}
                className={cn(
                  "min-h-11 px-2.5 text-xs border-white/18 bg-white/6 text-[#FAF8F0] hover:bg-white/12 hover:text-[#FAF8F0]",
                  alertas.length > 0 && "border-amber-400/45 text-amber-200",
                )}
              >
                <WarningOctagon size={15} className="mr-1" />
                {alertas.length > 0 ? `${alertas.length} alerta(s)` : "Diff"}
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              onClick={onAnterior}
              disabled={!temAnterior || pendente}
              aria-label="Retrospectiva anterior"
              title="Retrospectiva anterior ([ ou Shift+←)"
              className="min-h-11 min-w-11 border-white/20 bg-white/6 px-0 text-[#FAF8F0] hover:bg-white/12 hover:text-[#FAF8F0] disabled:opacity-40"
            >
              <CaretLeft size={18} />
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={onProxima}
              disabled={!temProxima || pendente}
              aria-label="Próxima retrospectiva"
              title="Próxima retrospectiva (] ou Shift+→)"
              className="min-h-11 min-w-11 border-white/20 bg-white/6 px-0 text-[#FAF8F0] hover:bg-white/12 hover:text-[#FAF8F0] disabled:opacity-40"
            >
              <CaretRight size={18} />
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={onProximaPendente}
              disabled={!temProximaPendente || pendente}
              aria-label="Próxima pendente"
              title="Pular para a próxima pendente (Shift+N)"
              className="min-h-11 min-w-11 border-white/20 bg-white/6 px-2.5 text-xs text-[#FAF8F0] hover:bg-white/12 hover:text-[#FAF8F0] disabled:opacity-40"
            >
              <FastForward size={15} className="sm:mr-1.5" />
              <span className="hidden sm:inline">Próx. pendente</span>
            </Button>
          </div>
        </div>
      </header>

      {/* Palco real do StoriesPlayerAgregado */}
      <div className="relative min-h-0 flex-1 overflow-hidden">
        <StoriesPlayerAgregado
          key={item.id}
          cenas={montagem.sequencia}
          sairPara="/retrospectivas"
          seed={`revisao-${item.id}`}
          ocultarFechar
          onFechar={onFechar}
          className="h-full!"
        />
      </div>

      {/* Painel expansível opcional acima da barra de ações (motivo / conectores / alertas) */}
      {(erro || alertasAberto || motivoAberto || omitirAberto) && (
        <div
          data-no-story-tap="true"
          className="max-h-[42dvh] shrink-0 overflow-y-auto border-t border-white/12 bg-[#21251d] px-3 py-3 sm:px-5"
        >
          <div className="mx-auto max-w-3xl space-y-3">
            {erro && (
              <p className="rounded-lg border border-rose-400/45 bg-rose-950/60 px-3 py-2 text-sm text-rose-100">
                {erro}
              </p>
            )}

            {alertasAberto && (
              <div className="space-y-2 text-xs sm:text-sm">
                {alertas.length > 0 && (
                  <div className="rounded-lg border border-amber-400/35 bg-amber-950/40 p-3">
                    <p className="mb-1 font-semibold uppercase tracking-wide text-amber-300">
                      Alertas automáticos
                    </p>
                    <ul className="space-y-1 text-amber-100">
                      {alertas.map((alerta) => (
                        <li key={alerta.id}>
                          <strong>
                            {rotulosChecklist[alerta.id] ?? alerta.id}
                          </strong>
                          {alerta.detalhe ? ` — ${alerta.detalhe}` : ""}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {diff && item.publicadaAnterior && (
                  <p className="rounded-lg border border-white/12 bg-white/5 px-3 py-2 text-white/85">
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
                    className="border-white/20 bg-[#161913] text-base text-[#FAF8F0] placeholder:text-white/45 sm:text-sm"
                  />
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="submit"
                      variant="destructive"
                      disabled={pendente || motivo.trim().length < 3}
                      className="min-h-11"
                    >
                      Confirmar rejeição
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={fecharPainel}
                      className="min-h-11 border-white/20 bg-white/6 text-[#FAF8F0] hover:bg-white/12 hover:text-[#FAF8F0]"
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
                    variant="ghost"
                    onClick={fecharPainel}
                    className="min-h-11 px-2 text-xs text-white/75 hover:bg-white/10 hover:text-[#FAF8F0]"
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
                        variant="outline"
                        disabled={pendente}
                        onClick={() => onOmitirConector(cena.chave)}
                        className="min-h-11 h-auto flex-col items-start gap-0.5 border-white/18 bg-white/5 px-3 py-2 text-left text-xs font-normal whitespace-normal text-[#FAF8F0] hover:bg-white/12 hover:text-[#FAF8F0]"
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

      {/* Rodapé de ações da revisão preservadas dentro do modo imersivo */}
      <footer
        data-no-story-tap="true"
        className="shrink-0 border-t border-white/12 bg-[#1b1e18] px-3 py-2 sm:px-5"
      >
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {item.estado === "rascunho" && (
              <>
                <Button
                  type="button"
                  onClick={onAprovar}
                  disabled={pendente}
                  className="min-h-11 bg-[#a0c644] px-4 font-semibold text-[#141910] hover:bg-[#b1d458]"
                >
                  <Check size={16} className="mr-1.5" weight="bold" />
                  Aprovar
                  <kbd className="ml-1.5 hidden rounded bg-black/15 px-1.5 py-0.5 font-mono text-[10px] sm:inline">
                    A
                  </kbd>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => alternarPainel("motivo")}
                  disabled={pendente}
                  className="min-h-11 border-white/22 bg-white/6 text-[#FAF8F0] hover:bg-white/12 hover:text-[#FAF8F0]"
                >
                  <X size={16} className="mr-1.5" />
                  Rejeitar
                  <kbd className="ml-1.5 hidden rounded bg-white/12 px-1.5 py-0.5 font-mono text-[10px] sm:inline">
                    R
                  </kbd>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => alternarPainel("omitir")}
                  disabled={pendente || conectores.length === 0}
                  className="min-h-11 border-white/22 bg-white/6 text-[#FAF8F0] hover:bg-white/12 hover:text-[#FAF8F0]"
                >
                  <Scissors size={16} className="mr-1.5" />
                  Omitir
                  <kbd className="ml-1.5 hidden rounded bg-white/12 px-1.5 py-0.5 font-mono text-[10px] sm:inline">
                    O
                  </kbd>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={onRegenerar}
                  disabled={pendente}
                  className="min-h-11 border-white/22 bg-white/6 text-[#FAF8F0] hover:bg-white/12 hover:text-[#FAF8F0]"
                >
                  <ArrowCounterClockwise size={16} className="mr-1.5" />
                  Regenerar
                  <kbd className="ml-1.5 hidden rounded bg-white/12 px-1.5 py-0.5 font-mono text-[10px] sm:inline">
                    G
                  </kbd>
                </Button>
              </>
            )}

            {item.estado === "revisada" && (
              <>
                <Button
                  type="button"
                  onClick={onPublicar}
                  disabled={pendente}
                  className="min-h-11 bg-[#a0c644] px-4 font-semibold text-[#141910] hover:bg-[#b1d458]"
                >
                  <PaperPlaneTilt size={16} className="mr-1.5" weight="bold" />
                  Publicar
                  <kbd className="ml-1.5 hidden rounded bg-black/15 px-1.5 py-0.5 font-mono text-[10px] sm:inline">
                    P
                  </kbd>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => alternarPainel("motivo")}
                  disabled={pendente}
                  className="min-h-11 border-white/22 bg-white/6 text-[#FAF8F0] hover:bg-white/12 hover:text-[#FAF8F0]"
                >
                  <X size={16} className="mr-1.5" />
                  Rejeitar
                  <kbd className="ml-1.5 hidden rounded bg-white/12 px-1.5 py-0.5 font-mono text-[10px] sm:inline">
                    R
                  </kbd>
                </Button>
              </>
            )}

            {(item.estado === "publicada" || item.estado === "rejeitada") && (
              <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm">
                <span className="font-medium text-white/85">
                  {item.estado === "publicada"
                    ? "Edição publicada (versão imutável)."
                    : `Rejeitada${item.motivo_rejeicao ? `: ${item.motivo_rejeicao}` : "."}`}
                </span>
                {temProximaPendente && (
                  <Button
                    type="button"
                    onClick={onProximaPendente}
                    className="min-h-11 bg-[#a0c644] px-3.5 font-semibold text-[#141910] hover:bg-[#b1d458]"
                  >
                    Ir para próxima pendente
                    <ArrowRight size={15} className="ml-1.5" />
                  </Button>
                )}
              </div>
            )}
          </div>

          <p className="hidden font-mono text-[11px] text-white/55 lg:block">
            ←/→ cenas · [/] fila · Shift+N pendente · Esc sair
          </p>
        </div>
      </footer>
    </dialog>
  );
}
