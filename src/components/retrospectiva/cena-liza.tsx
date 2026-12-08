"use client";

import { LizaBlob } from "@/components/liza/liza-blob";
import type { AtividadeRetro } from "@/lib/retrospectiva-atividade";
import { LinhaRevelada, TrocaDeBatida } from "./texto-em-cena";
import { useBatida } from "./use-batida";
import styles from "./pessoais.module.css";

const DUAS_LEMBRANCAS = [5900, 2000] as const;
const BILHETE = [2000] as const;

export function CenaLiza({
  atividade,
  parado,
}: {
  atividade: AtividadeRetro;
  parado: boolean;
}) {
  const { destaque, liza } = atividade;
  const duas = Boolean(destaque && liza);
  const [etapa] = useBatida(duas ? DUAS_LEMBRANCAS : BILHETE, parado);
  const noDestaque = destaque && (!liza || etapa === 0);
  const acolheu = parado || etapa >= (duas ? 2 : 1);
  const estado = noDestaque
    ? "atento"
    : liza?.expressao === "feliz"
      ? "pronto"
      : liza?.expressao === "timida" && !acolheu
        ? "erro"
        : "aberto";
  return (
    <section aria-label="Um recado da Liza" className={styles.cena}>
      <div className={styles.correspondencia}>
        <div className={styles.remetente}>
          <LizaBlob
            estado={estado}
            tamanho={88}
            sorrindo={!noDestaque && liza?.expressao === "feliz"}
            seguirCursor={!parado}
            estatico={parado}
          />
          <span>Liza</span>
        </div>
        <div className={styles.bilhete}>
          <TrocaDeBatida passo={noDestaque ? 0 : 1} parado={parado}>
            <div className={styles.mensagem}>
              <h2 className={styles.chamada}>
                <LinhaRevelada parado={parado}>
                  {noDestaque ? destaque.destaque : liza?.chamada}
                </LinhaRevelada>
              </h2>
              <p>
                <LinhaRevelada
                  visivel={Boolean(noDestaque) || acolheu}
                  atraso={noDestaque ? 0.62 : 0}
                  parado={parado}
                >
                  {noDestaque ? destaque.contexto : liza?.fala}
                </LinhaRevelada>
              </p>
              {parado && duas && destaque && (
                <p className={styles.fatoQuieto}>
                  {destaque.destaque} {destaque.contexto}
                </p>
              )}
            </div>
          </TrocaDeBatida>
        </div>
      </div>
    </section>
  );
}
