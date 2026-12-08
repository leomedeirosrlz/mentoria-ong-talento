"use client";

import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import type {
  ConversasRetro,
  PersonaRetro,
} from "@/lib/retrospectiva-conversas";
import { tracoDoPerfil } from "./emblemas";
import styles from "./narrativa.module.css";
import { useBatida } from "./use-batida";

const RESPIRO = [2100] as const;
const ASSUNTOS = [2300, 2300] as const;
const PERFIL = [2400, 1600] as const;

export function Preludio({
  frase,
  parado,
  children,
}: {
  frase: string;
  parado: boolean;
  children: ReactNode;
}) {
  const [fase, revelar] = useBatida(RESPIRO, parado);
  if (fase)
    return <div className={`h-full w-full ${styles.entrar}`}>{children}</div>;
  return (
    <div className={styles.centro}>
      <Button
        variant={null}
        size={null}
        data-no-story-tap="true"
        onClick={revelar}
        className={`${styles.respiro} whitespace-normal`}
      >
        {frase}
      </Button>
    </div>
  );
}

export function CenaIntervalo({ parado }: { parado: boolean }) {
  const [batida] = useBatida(RESPIRO, parado);
  return (
    <section className={styles.centro} aria-label="Uma conversa puxou a outra">
      <h2 className={styles.titulo}>
        Uma conversa
        <em style={{ opacity: batida ? 1 : 0, transition: "opacity .9s" }}>
          puxou a outra.
        </em>
      </h2>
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
  return (
    <section aria-label="Os assuntos da dupla" className={styles.centro}>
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
              O que rendeu <em>conversa?</em>
            </>
          ) : (
            <>
              <strong className={styles.numero}>{n}</strong>
              <em>{n === 1 ? "tema apareceu." : "temas apareceram."}</em>
            </>
          )}
        </Button>
      ) : (
        <div className={styles.coluna}>
          <h2 className={styles.legenda}>
            {n === 1
              ? "O assunto de vocês"
              : `Dos ${n} temas, os mais presentes foram`}
          </h2>
          <ol className={styles.lista}>
            {conversas.assuntos.slice(0, 3).map((item, i) => (
              <li
                key={item.id}
                className={styles.linha}
                style={{ animationDelay: parado ? "0s" : `${i * 0.31}s` }}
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
      {fase === 0 ? (
        <Button
          variant={null}
          size={null}
          data-no-story-tap="true"
          onClick={revelar}
          className={`${styles.respiro} whitespace-normal`}
        >
          Se essa dupla tivesse <em>um apelido…</em>
        </Button>
      ) : (
        <div className={`${styles.coluna} ${styles.entrar}`}>
          <svg
            aria-hidden
            className={styles.emblema}
            viewBox="0 0 96 96"
            fill="none"
          >
            <path
              d={tracoDoPerfil(persona.id)}
              stroke="currentColor"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <p className={styles.legenda}>O perfil da sua dupla</p>
          <h2 className={styles.titulo}>
            <em>{persona.nome}</em>
          </h2>
          <p
            className={styles.descricao}
            style={{ opacity: fase === 2 ? 1 : 0, transition: "opacity 1s" }}
          >
            {persona.frase}
          </p>
        </div>
      )}
    </section>
  );
}
