"use client";

import { motion } from "motion/react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import type {
  ConversasRetro,
  PersonaRetro,
} from "@/lib/retrospectiva-conversas";
import { tracoDoPerfil } from "./emblemas";
import styles from "./narrativa.module.css";
import {
  CURVA_LEITURA,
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
  const [fase, revelar] = useBatida(RESPIRO, parado);
  return (
    <TrocaDeBatida passo={fase} parado={parado}>
      {fase === 0 ? (
        <div className={styles.centro}>
          <Button
            variant={null}
            size={null}
            data-no-story-tap="true"
            onClick={revelar}
            className={`${styles.respiro} whitespace-normal`}
          >
            <LinhaRevelada atraso={0.1} parado={parado}>
              {inicio}
            </LinhaRevelada>
            <em>
              <LinhaRevelada atraso={0.64} parado={parado}>
                {fecho}
              </LinhaRevelada>
            </em>
          </Button>
        </div>
      ) : (
        <div className={styles.entradaDados}>{children}</div>
      )}
    </TrocaDeBatida>
  );
}

export function CenaIntervalo({ parado }: { parado: boolean }) {
  const [batida] = useBatida(ENTRE_FRASES, parado);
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
  parado,
}: {
  conversas: ConversasRetro;
  parado: boolean;
}) {
  const [fase, revelar] = useBatida(ASSUNTOS, parado);
  const n = conversas.assuntos.length;
  const quantidade = (grande: boolean) => (
    <motion.span
      layoutId={parado ? undefined : "quantidade-de-temas"}
      className={grande ? styles.numero : "inline-block"}
      transition={{ layout: { duration: 0.68, ease: CURVA_LEITURA } }}
    >
      {n}
    </motion.span>
  );
  return (
    <section aria-label="Os assuntos da dupla" className={styles.centro}>
      <TrocaDeBatida passo={fase} parado={parado}>
        {fase < 2 ? (
          <Button
            variant={null}
            size={null}
            data-no-story-tap="true"
            onClick={revelar}
            className={`${styles.respiro} whitespace-normal`}
          >
            {fase === 0 ? (
              <>
                <LinhaRevelada atraso={0.12} parado={parado}>
                  O que rendeu
                </LinhaRevelada>
                <em>
                  <LinhaRevelada atraso={0.39} parado={parado}>
                    conversa?
                  </LinhaRevelada>
                </em>
              </>
            ) : (
              <>
                {quantidade(true)}
                <em>
                  <LinhaRevelada atraso={0.14} parado={parado}>
                    {n === 1 ? "tema apareceu." : "temas apareceram."}
                  </LinhaRevelada>
                </em>
              </>
            )}
          </Button>
        ) : (
          <div className={styles.coluna}>
            <h2 className={styles.legenda}>
              {n === 1 ? (
                "O assunto de vocês"
              ) : (
                <>Dos {quantidade(false)} temas, os mais presentes foram</>
              )}
            </h2>
            <ol className={styles.lista}>
              {conversas.assuntos.slice(0, 3).map((item, i) => (
                <li
                  key={item.id}
                  className={styles.linha}
                  style={{
                    animationDelay: `${0.28 + i * 0.27}s`,
                    animationName: parado ? "none" : undefined,
                  }}
                >
                  <strong>{item.tema}</strong>
                  <small>
                    {item.encontros}{" "}
                    {item.encontros === 1 ? "encontro" : "encontros"}
                  </small>
                </li>
              ))}
            </ol>
          </div>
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
  const [fase, revelar] = useBatida(PERFIL, parado);
  return (
    <section aria-label="O perfil da dupla" className={styles.centro}>
      <TrocaDeBatida passo={Math.min(fase, 1)} parado={parado}>
        {fase === 0 ? (
          <Button
            variant={null}
            size={null}
            data-no-story-tap="true"
            onClick={revelar}
            className={`${styles.respiro} whitespace-normal`}
          >
            <LinhaRevelada atraso={0.12} parado={parado}>
              Se essa dupla tivesse
            </LinhaRevelada>
            <em>
              <LinhaRevelada atraso={0.45} parado={parado}>
                um apelido…
              </LinhaRevelada>
            </em>
          </Button>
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
            <p className={styles.legenda}>O perfil da sua dupla</p>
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
