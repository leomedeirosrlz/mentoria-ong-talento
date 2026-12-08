"use client";

import { useRef, useState } from "react";
import { Check, X } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import type { CombinadoStory } from "@/lib/retrospectiva-stories";
import { LinhaRevelada, TrocaDeBatida } from "./texto-em-cena";
import { useBatida } from "./use-batida";
import styles from "./pessoais.module.css";

const COM_ABERTOS = [2800, 6200] as const;
const UM_GRUPO = [2800] as const;
type Grupo = "feito" | "em_aberto";

function titulo(quantos: number, feito: boolean) {
  if (feito)
    return quantos === 1
      ? "Um combinado saiu do papel."
      : `${quantos} combinados saíram do papel.`;
  return quantos === 1
    ? "Um combinado ficou em aberto."
    : `${quantos} combinados ficaram em aberto.`;
}

export function CenaCombinados({
  itens,
  parado,
  onExplorar,
}: {
  itens: CombinadoStory[];
  parado: boolean;
  onExplorar: () => void;
}) {
  const feitos = itens.filter((item) => item.status === "feito");
  const abertos = itens.filter((item) => item.status === "em_aberto");
  const temDois = feitos.length > 0 && abertos.length > 0;
  const [batida, , avancar] = useBatida(
    temDois ? COM_ABERTOS : UM_GRUPO,
    parado,
  );
  const [escolhido, setEscolhido] = useState<Grupo | null>(null);
  const lista = useRef<HTMLDialogElement>(null);
  const feito = escolhido
    ? escolhido === "feito"
    : feitos.length > 0 && (parado || !temDois || batida < 2);
  const grupo = feito ? feitos : abertos;
  const introducao = !parado && batida === 0 && !escolhido;
  if (!itens.length) return null;

  return (
    <section aria-label="Os combinados" className={styles.cena}>
      <TrocaDeBatida passo={introducao ? 0 : 1} parado={parado}>
        {introducao ? (
          <Button
            variant={null}
            size={null}
            data-no-story-tap="true"
            onClick={avancar}
            className={styles.introducao}
          >
            <LinhaRevelada parado={parado}>Lembra do que</LinhaRevelada>
            <em>
              <LinhaRevelada atraso={0.35} parado={parado}>
                vocês combinaram?
              </LinhaRevelada>
            </em>
          </Button>
        ) : (
          <div className={styles.pagina}>
            <div
              className={styles.abas}
              data-no-story-tap="true"
              role="group"
              aria-label="Situação dos combinados"
            >
              {temDois ? (
                (
                  [
                    ["feito", "Cumpridos", feitos.length],
                    ["em_aberto", "Em aberto", abertos.length],
                  ] as const
                ).map(([id, rotulo, quantidade]) => (
                  <Button
                    key={id}
                    variant={null}
                    size={null}
                    aria-pressed={(id === "feito") === feito}
                    onClick={() => {
                      setEscolhido(id);
                      onExplorar();
                    }}
                  >
                    {rotulo} <span>{quantidade}</span>
                  </Button>
                ))
              ) : (
                <span className={styles.grupoUnico}>
                  {feito ? "Combinados cumpridos" : "Combinados em aberto"}
                </span>
              )}
            </div>
            <div key={feito ? "feito" : "aberto"} aria-live="polite">
              <h2 className={styles.chamada}>
                <LinhaRevelada parado={parado}>
                  {titulo(grupo.length, feito)}
                </LinhaRevelada>
              </h2>
              <ul className={styles.pautas} data-parado={parado || undefined}>
                {grupo.slice(0, 3).map((item, i) => (
                  <li
                    key={item.id}
                    style={{ animationDelay: `${i * 0.24 + 0.15}s` }}
                  >
                    {feito ? (
                      <Check weight="bold" aria-hidden />
                    ) : (
                      <span aria-hidden className={styles.circulo} />
                    )}
                    <span>{item.titulo}</span>
                  </li>
                ))}
              </ul>
              {!feito && (
                <p className={styles.nota}>Dá para retomar no seu tempo.</p>
              )}
              {(grupo.length > 3 ||
                grupo.some((i) => i.titulo.length > 70)) && (
                <Button
                  variant={null}
                  size={null}
                  className={styles.verTodos}
                  onClick={() => {
                    setEscolhido(feito ? "feito" : "em_aberto");
                    onExplorar();
                    lista.current?.showModal();
                  }}
                >
                  Ver lista completa
                </Button>
              )}
            </div>
          </div>
        )}
      </TrocaDeBatida>
      <dialog
        ref={lista}
        className={styles.dialogo}
        aria-label="Lista dos combinados"
        data-scroll-local
        data-no-story-tap="true"
      >
        <header>
          <h3>{feito ? "Combinados cumpridos" : "Combinados em aberto"}</h3>
          <Button
            variant={null}
            size={null}
            aria-label="Fechar lista"
            onClick={() => lista.current?.close()}
          >
            <X size={20} />
          </Button>
        </header>
        <ul>
          {grupo.map((item) => (
            <li key={item.id}>{item.titulo}</li>
          ))}
        </ul>
      </dialog>
    </section>
  );
}
