"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { ArrowLeft, ArrowUpRight } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import type { AssuntoRetro } from "@/lib/retrospectiva-conversas";
import type { EncontroStory } from "@/lib/retrospectiva-stories";
import { CURVA_LEITURA, TrocaDeBatida } from "./texto-em-cena";
import styles from "./assuntos.module.css";

export function EncontrosDoAssunto({ assunto, encontros }: {
  assunto: AssuntoRetro;
  encontros: EncontroStory[];
}) {
  const numeros = new Set(assunto.numeros);
  return (
    <ol className={styles.encontros} aria-label={`Encontros sobre ${assunto.tema}`}>
      {encontros.filter(e => numeros.has(e.numero)).map((e, i) => (
        <li key={e.numero} style={{ animationDelay: `${Math.min(i, 4) * 42}ms` }}>
          <span>{e.dataCurta && <>{e.dataCurta} · </>}Encontro {e.numero}</span>
          {e.tema && <strong>{e.tema}</strong>}
        </li>
      ))}
    </ol>
  );
}

export function ExplorarAssuntos({ assuntos, encontros, parado }: {
  assuntos: AssuntoRetro[];
  encontros: EncontroStory[];
  parado: boolean;
}) {
  const [aberto, selecionar] = useState<AssuntoRetro | null>(null);
  const ultimaEscolha = useRef<string | null>(null);
  const painel = useRef<HTMLDivElement>(null);
  const voltar = useRef<HTMLButtonElement>(null);
  const id = useId();
  useLayoutEffect(() => {
    if (aberto) voltar.current?.focus({ preventScroll: true });
    else if (ultimaEscolha.current) {
      painel.current?.querySelector<HTMLButtonElement>(`[data-assunto="${ultimaEscolha.current}"]`)?.focus({ preventScroll: true });
    }
  }, [aberto]);
  useEffect(() => {
    if (!aberto) return;
    const escapar = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented || painel.current?.closest("[hidden], [inert]")) return;
      e.preventDefault();
      selecionar(null);
    };
    window.addEventListener("keydown", escapar);
    return () => window.removeEventListener("keydown", escapar);
  }, [aberto]);

  const titulo = (a: AssuntoRetro) => (
    <motion.span className={styles.nome} layoutId={parado ? undefined : `${id}-${a.id}`}
      transition={{ layout: { duration: .48, ease: CURVA_LEITURA } }}>
      {a.tema}
    </motion.span>
  );
  return (
    <div ref={painel} className={styles.explorar} data-tema-aberto={Boolean(aberto)} data-parado={parado || undefined}>
      <TrocaDeBatida passo={aberto ? 1 : 0} parado={parado}>
        {aberto ? (
          <div className={styles.painel} data-capture-drag="true">
            <Button ref={voltar} variant={null} size={null} className={styles.voltar}
              onClick={() => selecionar(null)}><ArrowLeft aria-hidden /> Voltar aos temas</Button>
            <h2 className={styles.titulo}>{titulo(aberto)}</h2>
            <p className={styles.contagem}>{aberto.encontros} {aberto.encontros === 1 ? "encontro" : "encontros"}</p>
            <div className={styles.rolagem} data-scroll-local tabIndex={0} role="region" aria-label="Lista de encontros">
              <EncontrosDoAssunto assunto={aberto} encontros={encontros} />
            </div>
          </div>
        ) : (
          <div className={styles.painel}>
            <h2 className={styles.chamada}>Os assuntos de vocês</h2>
            <p className={styles.dica}>Escolha um tema pra rever os encontros.</p>
            <ol className={styles.lista}>
              {assuntos.map((a, i) => (
                <li key={a.id} style={{ animationDelay: `${i * 55}ms` }}>
                  <Button variant={null} size={null} className={styles.linha} data-assunto={a.id}
                    onClick={() => { ultimaEscolha.current = a.id; selecionar(a); }}>
                    {titulo(a)}
                    <small>{a.encontros} {a.encontros === 1 ? "encontro" : "encontros"}</small>
                    <ArrowUpRight aria-hidden weight="bold" />
                  </Button>
                </li>
              ))}
            </ol>
          </div>
        )}
      </TrocaDeBatida>
    </div>
  );
}
