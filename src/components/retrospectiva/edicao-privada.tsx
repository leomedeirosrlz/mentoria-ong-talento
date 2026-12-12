"use client";

import { useEffect, useRef } from "react";
import type { DadosStories } from "@/lib/retrospectiva-stories";
import { StoriesPlayer } from "./stories-player";

export function EdicaoPrivada({ dados }: { dados: DadosStories }) {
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
      <StoriesPlayer dados={dados} sairPara="/jovem/materiais#retrospectiva" />
    </dialog>
  );
}
