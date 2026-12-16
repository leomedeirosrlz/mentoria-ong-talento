"use client";

import { useId, useMemo, type ReactNode } from "react";
import type {
  ConversasRetro,
  PersonaRetro,
} from "@/lib/retrospectiva-conversas";
import type { EncontroStory } from "@/lib/retrospectiva-stories";
import { assuntoParaExplorar, encontroParaExplorar, ExplorarAssuntos } from "./explorar-assuntos";
import { camadasDoEmblema } from "./emblemas";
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
  espera,
  fecho,
  parado,
  children,
}: {
  inicio: string;
  espera?: number;
  fecho: string;
  parado: boolean;
  children: ReactNode;
}) {
  const pausas = useMemo(() => espera ? [espera] : RESPIRO, [espera]);
  const fase = useBatida(pausas, parado);
  if (parado) {
    return (
      <div className={styles.entradaDados} data-resposta="true" data-parado="true">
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
        <div className={styles.entradaDados} data-resposta="true">{children}</div>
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
  const assuntosGenericos = useMemo(() => conversas.assuntos.map(assuntoParaExplorar), [conversas.assuntos]);
  const encontrosGenericos = useMemo(() => encontros.map(encontroParaExplorar), [encontros]);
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
          <ExplorarAssuntos assuntos={assuntosGenericos} encontros={encontrosGenericos} parado={parado} />
        )}
      </TrocaDeBatida>
    </section>
  );
}

export function ApelidoDaDupla({
  persona,
  fraseVisivel,
  parado,
}: {
  persona: Pick<PersonaRetro, "id" | "nome" | "frase">;
  fraseVisivel: boolean;
  parado: boolean;
}) {
  return (
    <div className={styles.coluna}>
      <EmblemaDoApelido id={persona.id} parado={parado} />
      <p className={styles.legenda}>O apelido de vocês</p>
      <h2 className={styles.titulo}>
        <em>
          <LinhaRevelada atraso={0.48} parado={parado}>
            {persona.nome}
          </LinhaRevelada>
        </em>
      </h2>
      <p className={styles.descricao}>
        <LinhaRevelada visivel={fraseVisivel} parado={parado}>
          {persona.frase}
        </LinhaRevelada>
      </p>
    </div>
  );
}

/** O emblema em papel recortado; o grão é o mesmo das artes dos encontros. */
export function EmblemaDoApelido({ id, parado }: { id: string; parado: boolean }) {
  const grao = useId();
  return (
    <svg
      aria-hidden
      data-emblema={id}
      className={`${styles.emblema} ${parado ? "" : styles.selo}`}
      viewBox="0 0 96 96"
      fill="none"
    >
      <defs>
        <pattern id={grao} width="96" height="96" patternUnits="userSpaceOnUse">
          <image href="/demo/retrospectiva-grao.png" width="96" height="96" />
        </pattern>
      </defs>
      {camadasDoEmblema(id).map((camada, i) =>
        camada.traco ? (
          <path
            key={i}
            d={camada.d}
            stroke={camada.cor}
            strokeWidth={camada.traco}
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity={camada.opacidade}
          />
        ) : (
          <g key={i} opacity={camada.opacidade}>
            <path d={camada.d} fill={camada.cor} />
            {camada.grao && (
              <path d={camada.d} fill={`url(#${grao})`} className={styles.graoEmblema} />
            )}
          </g>
        ),
      )}
    </svg>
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
          <ApelidoDaDupla persona={persona} fraseVisivel={fase >= 2} parado={parado} />
        )}
      </TrocaDeBatida>
    </section>
  );
}
