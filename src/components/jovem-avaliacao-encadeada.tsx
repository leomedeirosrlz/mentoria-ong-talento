"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AvaliacaoPendenteDialog,
  type AvaliacaoPendente,
} from "@/components/jovem-avaliacoes";

const EVENTO = "realiza:avaliacao-retroativo";

type Carga = {
  pendente: AvaliacaoPendente;
  primeiroNome?: string | null;
  temMedia?: boolean;
};

/** Abre o passo 2 num boundary estável do shell — a lista/pendência que
 *  originou o retroativo pode sair da árvore na revalidação da action. */
export function abrirAvaliacaoEncadeada(carga: Carga) {
  window.dispatchEvent(new CustomEvent<Carga>(EVENTO, { detail: carga }));
}

/** Host único da avaliação encadeada do retroativo. Vive no layout do
 *  /jovem, acima das condicionais de página que a mutation invalida. */
export function JovemAvaliacaoEncadeada() {
  const [carga, setCarga] = useState<Carga | null>(null);
  const router = useRouter();

  useEffect(() => {
    function ouvir(event: Event) {
      setCarga((event as CustomEvent<Carga>).detail);
    }
    window.addEventListener(EVENTO, ouvir);
    return () => window.removeEventListener(EVENTO, ouvir);
  }, []);

  if (!carga) return null;
  return (
    <AvaliacaoPendenteDialog
      pendente={carga.pendente}
      primeiroNome={carga.primeiroNome ?? null}
      temMedia={carga.temMedia ?? false}
      erroSemConexao="O encontro foi registrado, mas a avaliação não foi enviada. Confira a internet e tente de novo."
      open
      onOpenChange={(aberto) => {
        if (!aberto) {
          setCarga(null);
          router.refresh();
        }
      }}
    />
  );
}
