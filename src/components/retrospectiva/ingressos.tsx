"use client";

import { useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import styles from "./ingressos.module.css";

const desenhos = {
  alvo: (
    <>
      <circle cx="34" cy="38" r="28" fill="#ce4226" />
      <circle cx="34" cy="38" r="21" fill="#fffbe5" />
      <circle cx="34" cy="38" r="14" fill="#ce4226" />
      <circle cx="34" cy="38" r="7" fill="#fffbe5" />
      <path d="M35 38 58 13" stroke="#143532" strokeWidth="4" />
      <path d="M48 23 49 12 62 1 61 12 71 12 58 24Z" />
    </>
  ),
  tempo: (
    <g transform="rotate(12 36 36)">
      <path
        d="M15 8h42c0 20-16 19-16 28s16 8 16 28H15c0-20 16-19 16-28S15 28 15 8Z"
        fill="#fff9d9"
        stroke="#15473c"
        strokeWidth="3"
      />
      <path
        d="M23 20h26L36 32Zm-3 40 16-12 16 12ZM35 30h2v13h-2Z"
        fill="#ec6538"
      />
      <path d="M10 4h52v7H10zm0 57h52v7H10z" />
    </g>
  ),
  sol: (
    <>
      <path
        d="m34 0 8 16 16-9-4 19 18 3-15 11 12 14-20-2-2 19-12-15-14 14 1-19-21 1 14-15L0 24l20 1-3-20 13 11Z"
        fill="#ff6038"
      />
      <circle cx="36" cy="35" r="17" fill="#ffea77" />
      <path
        d="M28 34q-1-8 3-1m10 0q1-8 4 0M29 40q7 9 14-1"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.8"
        strokeLinecap="round"
      />
    </>
  ),
  livro: (
    <g transform="rotate(-10 36 36)">
      <path d="M4 16q18-6 32 4 12-11 32-5v45q-17-4-32 5Q20 56 4 61Z" />
      <path
        d="M8 12q14-6 28 3 13-10 27-5v43q-15-4-27 6-14-9-28-5Z"
        fill="#fffce5"
      />
      <path
        d="M36 15v43M14 22l15 2m-15 6 15 2m-15 6 11 2"
        stroke="#539683"
        strokeWidth="2.6"
      />
      <path d="M43 12 54 9v29l-6-7-5 7Z" fill="#ea513c" />
    </g>
  ),
  pasta: (
    <g transform="rotate(-9 36 36)">
      <path d="M4 12h24l5 7h33v41H4Z" />
      <path d="M14 6h44v45H14Z" fill="#fffbe7" />
      <path d="M22 14h28m-28 6h19" stroke="#538579" strokeWidth="3" />
      <path d="M2 26h68l-5 36H8Z" fill="#fa633a" />
      <path d="m39 30-9 15h7l-4 12 14-17h-9l6-10Z" fill="#fff391" />
    </g>
  ),
  microfone: (
    <g transform="rotate(26 36 36)">
      <rect x="22" y="2" width="28" height="41" rx="14" fill="#d94929" />
      <path d="M21 17h14m-14 7h14m-14 7h14" stroke="#ffdf88" strokeWidth="3" />
      <path
        d="M13 26a23 23 0 0 0 46 0M36 50v14M23 65h26"
        fill="none"
        stroke="currentColor"
        strokeWidth="5"
        strokeLinecap="round"
      />
    </g>
  ),
  tela: (
    <g transform="rotate(8 36 36)">
      <rect x="2" y="9" width="68" height="49" rx="5" />
      <path d="M13 16h48v35H13Z" fill="#fffde7" />
      <path
        d="m27 25-9 8 9 8m18-16 9 8-9 8m-5-21-9 26"
        stroke="#e24a31"
        strokeWidth="4"
        fill="none"
      />
      <path d="M22 61h28v5H22Z" />
    </g>
  ),
  busca: (
    <>
      <path
        d="M40 40 64 64"
        stroke="currentColor"
        strokeWidth="13"
        strokeLinecap="round"
      />
      <circle cx="29" cy="29" r="25" />
      <circle cx="29" cy="29" r="19" fill="#fff9de" />
      <path d="m30 11 4 13 12 4-12 4-4 14-4-14-13-4 13-4Z" fill="#eb5229" />
    </>
  ),
};
function Selo({ tema }: { tema: string }) {
  const forma = /entrevista|apresenta|ensaio/i.test(tema)
    ? desenhos.microfone
    : /código|interface|sql|tecnolog/i.test(tema)
      ? desenhos.tela
      : /portf[oó]lio|curr[ií]culo|projeto|trabalho/i.test(tema)
        ? desenhos.pasta
        : /rotina|tempo|semana|organiza/i.test(tema)
          ? desenhos.tempo
          : /estud|leitura|curso|carreira/i.test(tema)
            ? desenhos.livro
            : /busca|vaga|escolha|emprego|pesquisa/i.test(tema)
              ? desenhos.busca
              : /plano|meta|passo|objetivo|expectativa/i.test(tema)
                ? desenhos.alvo
                : desenhos.sol;
  return (
    <svg
      className={styles.selo}
      viewBox="0 0 72 72"
      fill="currentColor"
      aria-hidden
    >
      {forma}
    </svg>
  );
}

// Deixa espaço para os títulos longos sem reduzir a fonte ou cortar palavras.
export function paginasDeIngressos(temas: string[]) {
  const paginas: string[][] = [];
  let linhas = 0;
  for (const tema of temas) {
    const custo = Math.max(2, Math.ceil(tema.length / 19));
    const ultima = paginas.at(-1);
    if (!ultima || ultima.length >= 4 || linhas + custo > 9) {
      paginas.push([tema]);
      linhas = custo;
    } else {
      ultima.push(tema);
      linhas += custo;
    }
  }
  if (
    paginas.length > 1 &&
    paginas.at(-1)?.length === 1 &&
    paginas.at(-2)!.length > 2 &&
    linhas <= 4
  ) {
    paginas.at(-1)!.unshift(paginas.at(-2)!.pop()!);
  }
  return paginas;
}

export function Ingressos({
  temas,
  parado,
  sessao,
}: {
  temas: string[];
  parado: boolean;
  sessao: boolean;
}) {
  const paginas = useMemo(() => paginasDeIngressos(temas), [temas]);
  const [passo, virar] = useState(0);
  const inicio = useRef<{ x: number; y: number } | null>(null);
  const arrastou = useRef(false);
  if (!paginas.length) return null;
  const indice = ((passo % paginas.length) + paginas.length) % paginas.length;
  const varias = paginas.length > 1;
  const anteriores = paginas
    .slice(0, indice)
    .reduce((soma, pagina) => soma + pagina.length, 0);
  const lista = (
    <span
      className={styles.fichas}
      data-grupo={indice}
      key={passo}
      aria-live="polite"
    >
      {paginas[indice].map((tema, i) => {
        const numero = anteriores + i + 1;
        return (
          <span
            key={i}
            className={styles.ingresso}
            data-grande={tema.length > 36 || undefined}
          >
            <span className={styles.canhoto}>
              {sessao ? (
                // Sessões ganham canhoto numerado, sem ícone: assim nenhum
                // desenho se repete com a cena de assuntos.
                <span className={styles.numeroSessao} aria-hidden>
                  <small>Sessão</small>
                  <b>{numero}</b>
                </span>
              ) : (
                <Selo tema={tema} />
              )}
            </span>
            <span className={styles.titulo}>
              {sessao && <span className="sr-only">Sessão {numero}: </span>}
              {tema}
            </span>
          </span>
        );
      })}
    </span>
  );
  return (
    <div
      className={styles.album}
      data-estatico={parado || undefined}
      data-sessao={sessao || undefined}
      data-inicio={passo === 0 || undefined}
      data-gesto-horizontal={varias || undefined}
      onPointerDown={(e) => {
        arrastou.current = false;
        if (varias && e.isPrimary)
          inicio.current = { x: e.clientX, y: e.clientY };
      }}
      onClickCapture={(e) => {
        if (arrastou.current && e.detail > 0) e.stopPropagation();
      }}
      onPointerCancel={() => {
        inicio.current = null;
      }}
      onPointerUp={(e) => {
        const p = inicio.current;
        inicio.current = null;
        if (!p || !e.isPrimary) return;
        const dx = e.clientX - p.x,
          dy = e.clientY - p.y;
        if (Math.abs(dx) > 36 && Math.abs(dx) > Math.abs(dy) * 1.22) {
          arrastou.current = true;
          virar((n) => n + (dx < 0 ? 1 : -1));
        }
      }}
      onKeyDown={(e) => {
        if (!varias || !["ArrowRight", "ArrowLeft"].includes(e.key)) return;
        e.preventDefault();
        e.stopPropagation();
        virar((n) => n + (e.key === "ArrowRight" ? 1 : -1));
      }}
    >
      {varias ? (
        <Button
          className={styles.lote}
          size={null}
          variant={null}
          type="button"
          data-no-story-tap="true"
          onClick={() => virar((n) => n + 1)}
        >
          {lista}
          <span className="sr-only">Outros assuntos</span>
        </Button>
      ) : (
        lista
      )}
      {varias && (
        <div className={styles.navegacao} data-no-story-tap="true">
          <Button
            type="button"
            variant={null}
            size={null}
            aria-label="Assuntos anteriores"
            onClick={() => virar((n) => n - 1)}
          >
            <ArrowLeft size={23} weight="bold" />
          </Button>
          <span className="sr-only" aria-live="polite">
            Grupo {indice + 1} de {paginas.length}
          </span>
          {paginas.length <= 8 &&
            paginas.map((_, i) => (
              <i key={i} aria-hidden data-atual={i === indice || undefined} />
            ))}
          <Button
            type="button"
            variant={null}
            size={null}
            aria-label="Próximos assuntos"
            onClick={() => virar((n) => n + 1)}
          >
            <ArrowRight size={23} weight="bold" />
          </Button>
        </div>
      )}
    </div>
  );
}
