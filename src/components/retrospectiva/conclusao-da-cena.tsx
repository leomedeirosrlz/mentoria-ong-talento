"use client";

import { LinhaRevelada } from "./texto-em-cena";
import styles from "./cenas-agregadas.module.css";

/** A linha que fecha o story depois do dado: a pergunta abriu, o número
 *  respondeu e esta frase comenta. Chega por último. */
export function ConclusaoDaCena({
  texto,
  atraso = 1.9,
  parado,
}: {
  texto: string | null | undefined;
  atraso?: number;
  parado: boolean;
}) {
  if (!texto) return null;
  return (
    <p className={styles.conclusao}>
      <LinhaRevelada atraso={atraso} parado={parado}>
        {texto}
      </LinhaRevelada>
    </p>
  );
}
