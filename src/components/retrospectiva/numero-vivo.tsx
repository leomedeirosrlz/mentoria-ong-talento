"use client";

import { useContext, useEffect, useRef } from "react";
import { TempoDaCena } from "./use-batida";
import { passoDaContagem, seguirContagem } from "./contagem-curva";
import styles from "./numero-vivo.module.css";

export { passoDaContagem };

export function NumeroVivo({
  valor,
  parado,
  casas = 0,
  duracao = 2100,
}: {
  valor: number;
  parado: boolean;
  casas?: number;
  duracao?: number;
}) {
  const tempo = useContext(TempoDaCena);
  const caixa = useRef<HTMLSpanElement>(null);
  const fim = valor.toFixed(casas).replace(".", ",");
  const alvo = Math.round(valor * 10 ** casas);
  const animar = !!tempo && !parado && alvo > 0;
  useEffect(() => {
    const raiz = caixa.current;
    if (!raiz || !tempo || !animar) return;
    const rolos = Array.from(raiz.querySelectorAll<HTMLElement>("[data-rolo]"));
    // Larguras em em, para centralizar mesmo se a fonte mudar de tamanho.
    const corpo = parseFloat(getComputedStyle(raiz).fontSize) || 1;
    const larguras = rolos.map(
      (r) => (r.parentElement?.getBoundingClientRect().width ?? 0) / corpo,
    );
    let ultimo = -1;
    const formatar = (n: number) =>
      (n / 10 ** casas)
        .toFixed(casas)
        .replace(".", ",")
        .padStart(fim.length, " ");
    function desenhar(ms: number) {
      const { atual, giro } = passoDaContagem(ms, alvo, duracao);
      const a = formatar(atual),
        b = formatar(Math.min(atual + 1, alvo));
      if (atual !== ultimo) {
        raiz!.dataset.exibindo = a.trim();
        ultimo = atual;
      }
      const vazias = fim.length - a.trim().length;
      const entrada = b.trim().length - a.trim().length;
      const somaVazias = larguras
        .slice(0, vazias)
        .reduce((t, l) => t + l + 0.058, 0);
      const abrindo = entrada * giro * ((larguras[vazias - 1] ?? 0) + 0.058);
      // Centraliza o 9 antes de abrir espaço para o 10.
      raiz!.style.transform =
        "translateX(" + -(somaVazias - abrindo) / 2 + "em)";
      rolos.forEach((rolo, i) => {
        const frente = rolo.children[0],
          proximo = rolo.children[1];
        if (frente.textContent !== a[i]) frente.textContent = a[i];
        if (proximo.textContent !== b[i]) proximo.textContent = b[i];
        rolo.style.transform =
          "translate3d(0," + (a[i] === b[i] ? 0 : -100 * giro) + "%,0)";
        // A tinta do próximo algarismo passa da caixa da linha: sem o
        // fade, a ponta dele aparece como um traço solto sob o atual.
        (proximo as HTMLElement).style.opacity = String(Math.min(1, giro * 4));
      });
    }
    return seguirContagem(tempo, duracao, desenhar);
  }, [tempo, animar, alvo, casas, fim, duracao]);
  return (
    <>
      <span className="sr-only">{fim}</span>
      <span ref={caixa} className={styles.numero} data-numero={fim} aria-hidden>
        {animar
          ? Array.from(fim, (c, i) => (
              <span
                key={i}
                className={styles.janela}
                data-decimal={c === "," || undefined}
                data-digito={c}
              >
                <span data-rolo="" className={styles.rolo}>
                  <span>{i === fim.length - 1 ? "0" : " "}</span>
                  <span />
                </span>
              </span>
            ))
          : fim}
      </span>
    </>
  );
}
