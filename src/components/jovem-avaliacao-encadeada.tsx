"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AvaliacaoPendenteDialog,
  type AvaliacaoPendente,
} from "@/components/jovem-avaliacoes";

const EVENTO = "realiza:avaliacao-retroativo";

type Item = {
  pendente: AvaliacaoPendente;
  temMedia?: boolean;
};

type Carga = Item & {
  primeiroNome?: string | null;
  /** Avaliação em sequência: as que abrem depois desta, na ordem. */
  proximas?: Item[];
};

/** Abre a avaliação num boundary estável do shell — a lista/pendência que
 *  originou o gesto pode sair da árvore na revalidação da action. */
export function abrirAvaliacaoEncadeada(carga: Carga) {
  window.dispatchEvent(new CustomEvent<Carga>(EVENTO, { detail: carga }));
}

/** Host único da avaliação aberta por outro gesto (retroativo, "Já
 *  aconteceu", sequência). Vive no layout do /jovem, acima das condicionais
 *  de página que a mutation invalida. */
export function JovemAvaliacaoEncadeada() {
  const [estado, setEstado] = useState<{ carga: Carga; indice: number } | null>(
    null
  );
  const router = useRouter();

  useEffect(() => {
    function ouvir(event: Event) {
      setEstado({ carga: (event as CustomEvent<Carga>).detail, indice: 0 });
    }
    window.addEventListener(EVENTO, ouvir);
    return () => window.removeEventListener(EVENTO, ouvir);
  }, []);

  if (!estado) return null;
  const { carga, indice } = estado;
  const itens: Item[] = [carga, ...(carga.proximas ?? [])];
  const atual = itens[indice];
  const total = itens.length;
  return (
    <AvaliacaoPendenteDialog
      pendente={atual.pendente}
      primeiroNome={carga.primeiroNome ?? null}
      temMedia={atual.temMedia ?? false}
      erroSemConexao={
        carga.proximas
          ? undefined
          : "O encontro foi registrado, mas a avaliação não foi enviada. Confira a internet e tente de novo."
      }
      posicao={total > 1 ? { atual: indice + 1, total } : undefined}
      onProxima={
        indice + 1 < total
          ? () => setEstado({ carga, indice: indice + 1 })
          : undefined
      }
      open
      onOpenChange={(aberto) => {
        if (!aberto) {
          setEstado(null);
          router.refresh();
        }
      }}
    />
  );
}
