"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { motion } from "motion/react";
import { ArrowLeft, ArrowUpRight } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import type { AssuntoRetro } from "@/lib/retrospectiva-conversas";
import type { EncontroStory } from "@/lib/retrospectiva-stories";
import { CURVA_LEITURA, TrocaDeBatida } from "./texto-em-cena";
import { useBatida } from "./use-batida";
import styles from "./assuntos.module.css";

/** Formato neutro: a história individual numera os encontros; a agregada junta duplas e usa chaves "capítulo:número". */
export type AssuntoExplorar = { id: string; tema: string; encontros: number; chaves: string[] };
/** `data` (AAAA-MM-DD) só vem quando a tela sabe o dia de cada encontro: com ela o mapa mostra o período. */
export type EncontroExplorar = { chave: string; rotulo: string; tema: string | null; data?: string | null };

export function assuntoParaExplorar(a: AssuntoRetro): AssuntoExplorar {
  return { id: a.id, tema: a.tema, encontros: a.encontros, chaves: a.numeros.map(String) };
}

export function encontroParaExplorar(e: EncontroStory): EncontroExplorar {
  return {
    chave: String(e.numero),
    rotulo: `${e.dataCurta ? `${e.dataCurta} · ` : ""}Encontro ${e.numero}`,
    tema: e.tema || null,
  };
}

// Cada assunto ganha uma cor da casa, na ordem da lista (o que mais apareceu primeiro).
// Vizinhos alternam quente e frio, para dois assuntos seguidos não se
// confundirem pela cor.
const CORES = ["#FFD531", "#4CA9C2", "#A0C644", "#F3AD42", "#6DC6C6", "#91C868"] as const;
export function corDoAssunto(indice: number) {
  return CORES[Math.max(0, indice) % CORES.length];
}

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
function mesCurto(data: string) {
  const [ano, mes] = data.slice(0, 7).split("-").map(Number);
  return Number.isFinite(ano) && mes >= 1 && mes <= 12 ? { ano, mes: MESES[mes - 1] } : null;
}

/** "mar a jul de 2026", "nov de 2026 a fev de 2027" ou "mar de 2026". */
export function periodoDosEncontros(datas: string[]): string | null {
  const validas = datas.filter(Boolean).sort();
  if (!validas.length) return null;
  const a = mesCurto(validas[0]);
  const b = mesCurto(validas.at(-1)!);
  if (!a || !b) return null;
  if (a.ano === b.ano && a.mes === b.mes) return `${a.mes} de ${a.ano}`;
  if (a.ano === b.ano) return `${a.mes} a ${b.mes} de ${b.ano}`;
  return `${a.mes} de ${a.ano} a ${b.mes} de ${b.ano}`;
}

type Coluna = { chave: string; assuntos: number[] };
export type GrupoDoMapa = { prefixo: string; colunas: Coluna[]; periodo: string | null };

/** O mapa: um encontro por coluna, na ordem em que aconteceu, com uma pastilha
 *  para cada assunto que ele tocou. Na história agregada cada dupla fica num
 *  bloco, com o seu período quando todas as datas são conhecidas. */
export function montarMapa(assuntos: AssuntoExplorar[], encontros: EncontroExplorar[]): GrupoDoMapa[] {
  const deQuem = new Map<string, number[]>();
  assuntos.forEach((a, i) => {
    for (const c of new Set(a.chaves)) deQuem.set(c, [...(deQuem.get(c) ?? []), i]);
  });
  const grupos: GrupoDoMapa[] = [];
  const datas = new Map<string, string[]>();
  for (const e of encontros) {
    const prefixo = e.chave.includes(":") ? e.chave.split(":")[0] : "";
    let grupo = grupos.find((g) => g.prefixo === prefixo);
    if (!grupo) {
      grupo = { prefixo, colunas: [], periodo: null };
      grupos.push(grupo);
    }
    grupo.colunas.push({ chave: e.chave, assuntos: deQuem.get(e.chave) ?? [] });
    if (e.data) datas.set(prefixo, [...(datas.get(prefixo) ?? []), e.data]);
  }
  for (const g of grupos) {
    const doGrupo = datas.get(g.prefixo) ?? [];
    g.periodo = doGrupo.length === g.colunas.length ? periodoDosEncontros(doGrupo) : null;
  }
  return grupos;
}

function MapaDosEncontros({ grupos, realce, parado, resumo }: {
  grupos: GrupoDoMapa[];
  realce: number | null;
  parado: boolean;
  resumo: string;
}) {
  let ordem = 0;
  // Muitos encontros (várias duplas longas) encolhem as pastilhas para o mapa caber.
  const total = grupos.reduce((n, g) => n + g.colunas.length, 0);
  return (
    <div className={styles.mapa} role="img" aria-label={resumo} data-mapa=""
      data-realce={realce != null || undefined} data-denso={total > 24 || undefined}>
      {grupos.map((g) => (
        <div key={g.prefixo} className={styles.grupo}>
          <div className={styles.colunas}>
            {g.colunas.map((c) => {
              const atraso = parado ? undefined : `${Math.min(ordem++, 24) * 38}ms`;
              return (
                <span key={c.chave} className={styles.coluna}>
                  {c.assuntos.length ? (
                    c.assuntos.map((i) => (
                      <i key={i} className={styles.pastilha}
                        data-acesa={realce == null || realce === i ? "true" : undefined}
                        style={{ "--cor": corDoAssunto(i), animationDelay: atraso } as CSSProperties} />
                    ))
                  ) : (
                    <i className={styles.pastilha} data-sem-assunto="true" style={{ animationDelay: atraso }} />
                  )}
                </span>
              );
            })}
          </div>
          {g.periodo && <small className={styles.periodo}>{g.periodo}</small>}
        </div>
      ))}
    </div>
  );
}

function ListaDeEncontros({ assunto, encontros, cor }: {
  assunto: AssuntoExplorar;
  encontros: EncontroExplorar[];
  cor?: string;
}) {
  const chaves = new Set(assunto.chaves);
  return (
    <ol className={styles.encontros} aria-label={`Encontros sobre ${assunto.tema}`}
      style={cor ? ({ "--cor": cor } as CSSProperties) : undefined}>
      {encontros.filter(e => chaves.has(e.chave)).map((e, i) => (
        <li key={e.chave} style={{ animationDelay: `${Math.min(i, 4) * 42}ms` }}>
          <span>{e.rotulo}</span>
          {e.tema && <strong>{e.tema}</strong>}
        </li>
      ))}
    </ol>
  );
}

export function EncontrosDoAssunto({ assunto, encontros }: {
  assunto: AssuntoRetro;
  encontros: EncontroStory[];
}) {
  return (
    <ListaDeEncontros assunto={assuntoParaExplorar(assunto)} encontros={encontros.map(encontroParaExplorar)} />
  );
}

/** "Carreira esteve em 11 dos 14 encontros." O número vem das chaves, sem repetir encontro. */
export function frasesDoMaior(assuntos: AssuntoExplorar[], total: number) {
  const maior = assuntos[0];
  if (!maior || total < 2) return null;
  const vezes = new Set(maior.chaves).size;
  if (vezes < 2) return null;
  return {
    tema: maior.tema,
    resto: vezes >= total ? `esteve em todos os ${total} encontros.` : `esteve em ${vezes} dos ${total} encontros.`,
  };
}

// Depois que as pastilhas chegam, o mapa acende os três assuntos que mais
// apareceram, um de cada vez. O cursor ou o foco numa linha assume dali.
/** Só uma área que de fato transborda fica com a rolagem vertical do dedo.
 *  Sem transbordar, o deslize é do story (o palco usa touch-action: none). */
function useTransborda() {
  const [transborda, marcar] = useState(false);
  const observador = useRef<ResizeObserver | null>(null);
  const ref = useCallback((el: HTMLElement | null) => {
    observador.current?.disconnect();
    observador.current = null;
    if (!el) return;
    const medir = () => marcar(el.scrollHeight > el.clientHeight + 1);
    medir();
    if (typeof ResizeObserver === "undefined") return;
    const obs = new ResizeObserver(medir);
    obs.observe(el);
    Array.from(el.children).forEach((filho) => obs.observe(filho));
    observador.current = obs;
  }, []);
  useEffect(() => () => observador.current?.disconnect(), []);
  return [ref, transborda] as const;
}

const rolagemDoDedo = (transborda: boolean): CSSProperties => ({ touchAction: transborda ? "pan-y pinch-zoom" : "none" });

const CHEGADA = 1500;
const PASSEIO = 1700;

export function ExplorarAssuntos({ assuntos, encontros, parado, chamada = "Os assuntos de vocês" }: {
  assuntos: AssuntoExplorar[];
  encontros: EncontroExplorar[];
  parado: boolean;
  chamada?: string;
}) {
  const [aberto, selecionar] = useState<AssuntoExplorar | null>(null);
  const [apontado, apontar] = useState<number | null>(null);
  const [assumiu, assumir] = useState(false);
  const ultimaEscolha = useRef<string | null>(null);
  const painel = useRef<HTMLDivElement>(null);
  const voltar = useRef<HTMLButtonElement>(null);
  const id = useId();
  const [painelAberto, aberturaTransborda] = useTransborda();
  const [painelFechado, fechadoTransborda] = useTransborda();
  const [listaAberta, listaTransborda] = useTransborda();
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

  const grupos = useMemo(() => montarMapa(assuntos, encontros), [assuntos, encontros]);
  const total = grupos.reduce((n, g) => n + g.colunas.length, 0);
  const comMapa = total > 1;
  const passeio = comMapa && assuntos.length > 1 ? Math.min(3, assuntos.length) : 0;
  const pausas = useMemo(() => [CHEGADA, ...Array.from({ length: passeio }, () => PASSEIO)], [passeio]);
  const fase = useBatida(pausas, parado);
  const daVez = !assumiu && fase >= 1 && fase <= passeio ? fase - 1 : null;
  const realce = apontado ?? daVez;
  const indiceAberto = aberto ? Math.max(0, assuntos.findIndex((a) => a.id === aberto.id)) : 0;
  const manchete = frasesDoMaior(assuntos, total);
  const maximo = Math.max(1, ...assuntos.map((a) => a.encontros));
  const tocar = (i: number) => {
    assumir(true);
    apontar(i);
  };

  const titulo = (a: AssuntoExplorar) => (
    <motion.span className={styles.nome} layoutId={parado ? undefined : `${id}-${a.id}`}
      transition={{ layout: { duration: .48, ease: CURVA_LEITURA } }}>
      {a.tema}
    </motion.span>
  );
  return (
    <div ref={painel} className={styles.explorar} data-tema-aberto={Boolean(aberto)} data-parado={parado || undefined}>
      <TrocaDeBatida passo={aberto ? 1 : 0} parado={parado}>
        {aberto ? (
          <div ref={painelAberto} className={styles.painel} data-scroll-local
            style={{ "--cor": corDoAssunto(indiceAberto), ...rolagemDoDedo(aberturaTransborda) } as CSSProperties}>
            <Button ref={voltar} variant={null} size={null} className={styles.voltar}
              onClick={() => selecionar(null)}><ArrowLeft aria-hidden /> Voltar aos temas</Button>
            <h2 className={styles.titulo}>{titulo(aberto)}</h2>
            <p className={styles.contagem}>
              {aberto.encontros} {aberto.encontros === 1 ? "encontro" : "encontros"}
              {comMapa ? ` de ${total}` : ""}
            </p>
            {comMapa && (
              <MapaDosEncontros grupos={grupos} realce={indiceAberto} parado
                resumo={`${aberto.encontros} dos ${total} encontros foram sobre ${aberto.tema}.`} />
            )}
            <div ref={listaAberta} className={styles.rolagem} data-scroll-local tabIndex={0} role="region" aria-label="Lista de encontros"
              style={rolagemDoDedo(listaTransborda)}>
              <ListaDeEncontros assunto={aberto} encontros={encontros} cor={corDoAssunto(indiceAberto)} />
            </div>
          </div>
        ) : (
          <div ref={painelFechado} className={styles.painel} data-scroll-local style={rolagemDoDedo(fechadoTransborda)}>
            <h2 className={styles.chamada}>{chamada}</h2>
            {manchete && (
              <p className={styles.manchete}>
                <span className={styles.realce} style={{ "--cor": corDoAssunto(0) } as CSSProperties}>{manchete.tema}</span>
                {" "}{manchete.resto}
              </p>
            )}
            {comMapa && (
              <MapaDosEncontros grupos={grupos} realce={realce} parado={parado}
                resumo={`Os ${total} encontros em ordem, cada um com a cor dos assuntos que tocou.`} />
            )}
            <p className={styles.dica}>Escolha um tema pra rever os encontros.</p>
            <ol className={styles.lista} data-realce={realce != null || undefined}
              onPointerLeave={() => apontar(null)}>
              {assuntos.map((a, i) => (
                <li key={a.id} data-acesa={realce === i || undefined}
                  style={{ animationDelay: `${i * 55}ms`, "--cor": corDoAssunto(i) } as CSSProperties}>
                  <Button variant={null} size={null} className={styles.linha} data-assunto={a.id}
                    onPointerEnter={(e) => { if (e.pointerType === "mouse") tocar(i); }}
                    onFocus={() => tocar(i)}
                    onBlur={() => apontar(null)}
                    onClick={() => { ultimaEscolha.current = a.id; assumir(true); selecionar(a); }}>
                    <span className={styles.amostra} aria-hidden />
                    {titulo(a)}
                    <small>{a.encontros} {a.encontros === 1 ? "encontro" : "encontros"}</small>
                    <ArrowUpRight aria-hidden weight="bold" />
                    <span className={styles.trilho} aria-hidden>
                      <span className={styles.barra} style={{ "--fracao": a.encontros / maximo, animationDelay: parado ? undefined : `${240 + i * 70}ms` } as CSSProperties} />
                    </span>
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
