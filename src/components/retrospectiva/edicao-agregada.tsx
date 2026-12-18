"use client";

import { useEffect, useRef } from "react";
import type { RetroBackend } from "@/lib/retrospectiva-shader/cena";
import type { CenaSpec } from "@/lib/retrospectiva-edicao-cenas";
import { ModoLinearAgregado } from "./modo-linear-agregado";
import { StoriesPlayerAgregado } from "./stories-player-agregado";

// Superfície da edição agregada (Fase 2):
// - Quando embutida na fila de revisão (`ocultarFechar`), usa `ModoLinearAgregado`
//   para leitura rápida de revisão sem sequestrar atalhos `←/→/A/P/R/O/G` nem abrir
//   contextos WebGL paralelos.
// - Nas rotas privadas do leitor (jovem e mentor) ou em tela cheia, monta o
//   `StoriesPlayerAgregado` completo herdando shaders, animações, cenas ricas e
//   cartaz PNG/WebShare S1-safe.

export function EdicaoAgregada({
  cenas,
  sairPara,
  ocultarFechar = false,
  forcarBackend = "auto",
  telaInicial,
  seed,
}: {
  cenas: CenaSpec[];
  sairPara: string;
  /** Na prévia da fila de revisão a edição aparece embutida numa página
   *  maior — renderiza no modo linear sem botão de fechar e sem keydown global. */
  ocultarFechar?: boolean;
  forcarBackend?: RetroBackend | "auto";
  telaInicial?: string;
  seed?: string;
}) {
  if (ocultarFechar) {
    return (
      <ModoLinearAgregado
        cenas={cenas}
        sairPara={sairPara}
        ocultarFechar
      />
    );
  }
  return (
    <StoriesPlayerAgregado
      cenas={cenas}
      sairPara={sairPara}
      forcarBackend={forcarBackend}
      telaInicial={telaInicial}
      seed={seed}
    />
  );
}

export function EdicaoAgregadaPrivada({
  cenas,
  sairPara = "/jovem/materiais#retrospectiva",
  forcarBackend = "auto",
  telaInicial,
  seed,
}: {
  cenas: CenaSpec[];
  sairPara?: string;
  forcarBackend?: RetroBackend | "auto";
  telaInicial?: string;
  seed?: string;
}) {
  const tela = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialogo = tela.current;
    dialogo?.showModal();
    return () => dialogo?.close();
  }, []);
  return (
    <dialog
      ref={tela}
      aria-label="Sua retrospectiva"
      onCancel={(e) => e.preventDefault()}
      className="fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none overflow-hidden border-0 bg-[#22251e] p-0"
    >
      <StoriesPlayerAgregado
        cenas={cenas}
        sairPara={sairPara}
        forcarBackend={forcarBackend}
        telaInicial={telaInicial}
        seed={seed}
      />
    </dialog>
  );
}
