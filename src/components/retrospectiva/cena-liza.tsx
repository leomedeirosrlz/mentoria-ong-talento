"use client";

import { LizaBlob } from "@/components/liza/liza-blob";
import type { LizaEstado } from "@/components/liza/tipos";
import type { AtividadeRetro } from "@/lib/retrospectiva-atividade";
import { LinhaRevelada, TrocaDeBatida } from "./texto-em-cena";
import { useBatida } from "./use-batida";
import styles from "./pessoais.module.css";

const CARTA_COM_FATO_E_BILHETE = [3200, 5200] as const;
const CARTA_CURTA = [3200] as const;

export function CenaLiza({
  atividade,
  nome,
  comecando,
  parado,
}: {
  atividade: AtividadeRetro;
  nome: string;
  comecando: boolean;
  parado: boolean;
}) {
  const { destaque, liza } = atividade;
  const duas = Boolean(destaque && liza);
  const etapa = useBatida(duas ? CARTA_COM_FATO_E_BILHETE : CARTA_CURTA, parado);
  let estado: LizaEstado = liza?.expressao === "timida" && !destaque ? "erro" : "atento";
  let sorrindo = false;
  let chamada = comecando ? "Depois do primeiro encontro…" : "Entre um encontro e outro…";
  let corpo = destaque ? "Tem uma coisa que eu queria te mostrar." : "Escrevi um bilhete pra você.";

  if (etapa === 1 && destaque) {
    chamada = destaque.destaque;
    corpo = destaque.contexto;
  } else if (etapa > 0 && liza) {
    sorrindo = liza.expressao === "feliz";
    estado = sorrindo ? "pronto" : "aberto";
    chamada = liza.chamada;
    corpo = liza.fala;
    if (sorrindo) {
      chamada = destaque ? "E teve o nosso papo também." : "Gostei da sua companhia.";
      corpo = `${liza.chamada} Adorei conversar com você.`;
    }
  }
  return (
    <section aria-label="Um recado da Liza" className={styles.cena}>
      <article className={styles.carta}>
        <header className={styles.remetente}>
          <div className={styles.retrato} aria-hidden>
            <LizaBlob
              responsivo
              estado={estado}
              tamanho={72}
              className="size-full min-w-0 min-h-0"
              sorrindo={sorrindo}
              seguirCursor={false}
              estatico={parado}
            />
          </div>
          <div>
            <strong>Da Liza</strong>
            <span>{nome ? `para ${nome}` : "para você"}</span>
          </div>
        </header>
        <div className={styles.bilhete}>
          <TrocaDeBatida passo={etapa} parado={parado}>
            <div className={styles.mensagem}>
              <h2>
                <LinhaRevelada parado={parado}>{chamada}</LinhaRevelada>
              </h2>
              <p>
                <LinhaRevelada atraso={0.45} parado={parado}>
                  {corpo}
                </LinhaRevelada>
              </p>
            </div>
          </TrocaDeBatida>
        </div>
        {parado && duas && destaque && (
          <p className={styles.fatoQuieto}>
            {destaque.destaque} {destaque.contexto}
          </p>
        )}
      </article>
    </section>
  );
}
