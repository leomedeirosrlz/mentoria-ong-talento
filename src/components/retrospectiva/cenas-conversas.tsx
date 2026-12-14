"use client";

import type { ReactNode } from "react";
import type {
  ConversasRetro,
  PersonaRetro,
} from "@/lib/retrospectiva-conversas";
import type { EncontroStory } from "@/lib/retrospectiva-stories";
import { ExplorarAssuntos } from "./explorar-assuntos";
import { tracoDoPerfil } from "./emblemas";
import styles from "./narrativa.module.css";
import {
  LinhaRevelada,
  PalavraEmComum,
  TrocaDeBatida,
} from "./texto-em-cena";
import { useBatida } from "./use-batida";

const RESPIRO = [3150] as const;
const ENTRE_FRASES = [1650] as const;
const ASSUNTOS = [2650, 2550] as const;
const PERFIL = [2800, 1850] as const;

export function Preludio({
  inicio,
  fecho,
  parado,
  children,
}: {
  inicio: string;
  fecho: string;
  parado: boolean;
  children: ReactNode;
}) {
  const fase = useBatida(RESPIRO, parado);
  if (parado) {
    return (
      <div className={styles.entradaDados} data-parado="true">
        {children}
      </div>
    );
  }
  return (
    <TrocaDeBatida passo={fase} parado={parado}>
      {fase === 0 ? (
        <div className={styles.centro} data-preludio="true">
          <h2 className={`${styles.respiro} whitespace-normal`}
          >
            <LinhaRevelada atraso={0.1} parado={parado}>
              {inicio}
            </LinhaRevelada>
            <em>
              <LinhaRevelada atraso={0.64} parado={parado}>
                {fecho}
              </LinhaRevelada>
            </em>
          </h2>
        </div>
      ) : (
        <div className={styles.entradaDados}>{children}</div>
      )}
    </TrocaDeBatida>
  );
}

export function CenaIntervalo({ parado }: { parado: boolean }) {
  const batida = useBatida(ENTRE_FRASES, parado);
  return (
    <section className={styles.centro} aria-label="Uma conversa puxou a outra">
      <div className={styles.intervalo}>
        <h2 className={styles.titulo}>
          <span>
            Uma{" "}
            <PalavraEmComum
              grupo="encontro"
              palavra="conversa"
              parado={parado}
            />
          </span>
          <em>
            <LinhaRevelada visivel={batida > 0} parado={parado}>
              puxou a outra.
            </LinhaRevelada>
          </em>
        </h2>
      </div>
    </section>
  );
}

export function CenaAssuntos({
  conversas,
  encontros,
  parado,
}: {
  conversas: ConversasRetro;
  encontros: EncontroStory[];
  parado: boolean;
}) {
  const fase = useBatida(ASSUNTOS, parado);
  const n = conversas.assuntos.length;
  return (
    <section aria-label="Os assuntos da dupla" className={styles.centro}>
      <TrocaDeBatida passo={fase} parado={parado}>
        {fase < 2 ? (
          <h2 className={`${styles.respiro} whitespace-normal`} data-preludio="true"
          >
            {fase === 0 ? (
              <>
                <LinhaRevelada atraso={0.12} parado={parado}>
                  Do que vocês
                </LinhaRevelada>
                <em>
                  <LinhaRevelada atraso={0.39} parado={parado}>
                    mais falaram?
                  </LinhaRevelada>
                </em>
              </>
            ) : (
              <>
                <strong className={styles.numero}>{n}</strong>
                <em>
                  <LinhaRevelada atraso={0.14} parado={parado}>
                    {n === 1 ? "assunto que apareceu nas conversas." : "assuntos que apareceram nas conversas."}
                  </LinhaRevelada>
                </em>
              </>
            )}
          </h2>
        ) : (
          <ExplorarAssuntos assuntos={conversas.assuntos} encontros={encontros} parado={parado} />
        )}
      </TrocaDeBatida>
    </section>
  );
}

export function CenaPerfil({
  persona,
  parado,
}: {
  persona: PersonaRetro;
  parado: boolean;
}) {
  const fase = useBatida(PERFIL, parado);
  return (
    <section aria-label="O perfil da dupla" className={styles.centro}>
      <TrocaDeBatida passo={Math.min(fase, 1)} parado={parado}>
        {fase === 0 ? (
          <h2 className={`${styles.respiro} whitespace-normal`} data-preludio="true"
          >
            <LinhaRevelada atraso={0.12} parado={parado}>
                Se a dupla de vocês tivesse
            </LinhaRevelada>
            <em>
              <LinhaRevelada atraso={0.45} parado={parado}>
                um apelido…
              </LinhaRevelada>
            </em>
          </h2>
        ) : (
          <div className={styles.coluna}>
            <svg
              aria-hidden
              className={`${styles.emblema} ${parado ? "" : styles.selo}`}
              viewBox="0 0 96 96"
              fill="none"
            >
              <path
                d={tracoDoPerfil(persona.id)}
                pathLength="1"
                stroke="currentColor"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <p className={styles.legenda}>O apelido de vocês</p>
            <h2 className={styles.titulo}>
              <em>
                <LinhaRevelada atraso={0.48} parado={parado}>
                  {persona.nome}
                </LinhaRevelada>
              </em>
            </h2>
            <p className={styles.descricao}>
              <LinhaRevelada visivel={fase >= 2} parado={parado}>
                {persona.frase}
              </LinhaRevelada>
            </p>
          </div>
        )}
      </TrocaDeBatida>
    </section>
  );
}
