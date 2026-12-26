"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { ArrowUpRight } from "@phosphor-icons/react";
import { LizaBlob } from "@/components/liza/liza-blob";
import { useTransicaoRetrospectiva } from "@/components/retrospectiva/transicao-retrospectiva";
import { useMovimentoReduzido } from "@/components/retrospectiva/use-movimento-reduzido";
import { CONVITE_RETROSPECTIVA } from "@/lib/destaques";
import { prepararPrisma } from "./prisma-retrospectiva";
import { prepararVidro } from "./vidro-retrospectiva";
import styles from "./banner-retrospectiva.module.css";

function useArtesDoBanner(ativo: boolean) {
  const vidro = useRef<HTMLDivElement>(null);
  const borda = useRef<HTMLSpanElement>(null);
  const reduzir = useMovimentoReduzido();
  useEffect(() => {
    const janela = vidro.current;
    const moldura = borda.current;
    const card = janela?.closest("article");
    const conexao = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (!janela || !moldura || !card || !ativo || reduzir || conexao?.saveData || typeof IntersectionObserver === "undefined") {
      return;
    }

    const canvas = document.createElement("canvas");
    const telaPrisma = document.createElement("canvas");
    const mapa = new Image();
    let motor: ReturnType<typeof prepararVidro> = null;
    let prisma: ReturnType<typeof prepararPrisma> = null;
    let tentouPrisma = false;
    let prismaPintado = false;
    let tempoPrisma = 0;
    let iniciou = false;
    let desmontado = false;
    let visivel = false;
    let frame = 0;
    let ultimo = 0;
    let tempo = 0;
    let perto = 0;
    let alvo = 0;
    let lado = 0;
    let repintar = true;

    const pintar = (agora: number) => {
      frame = 0;
      if ((!motor && !prisma) || !visivel || document.hidden || !lado) return;
      const decorrido = ultimo ? agora - ultimo : 1000 / 30;
      if (decorrido >= 1000 / 30 - .4 || repintar) {
        const dt = Math.min(decorrido / 1000, .15);
        ultimo = agora;
        if (motor && (tempo < 1 || perto !== alvo || repintar)) {
          tempo = Math.min(1, tempo + dt / 3.15);
          perto += (alvo - perto) * (1 - Math.exp(-dt * 5));
          if (Math.abs(alvo - perto) < .002) perto = alvo;
          motor.pintar(lado, tempo * tempo * (3 - 2 * tempo), perto);
          if (!canvas.hasAttribute("data-pintado")) canvas.dataset.pintado = "true";
        }
        if (prisma) {
          prisma.pintar(tempoPrisma);
          tempoPrisma += dt;
          if (!prismaPintado) {
            moldura.dataset.prisma = "vivo";
            prismaPintado = true;
          }
        }
        repintar = false;
      }
      if (prisma || (motor && (tempo < 1 || perto !== alvo))) frame = requestAnimationFrame(pintar);
      else ultimo = 0;
    };

    const dimensionarPrisma = () => prisma?.dimensionar(
      moldura.clientWidth, moldura.clientHeight,
      (moldura.clientWidth - card.clientWidth) / 2,
      parseFloat(getComputedStyle(card).borderTopLeftRadius),
    );

    const acordar = () => {
      const podeAnimar = visivel && !document.hidden && !desmontado;
      card.toggleAttribute("data-borda-animada", podeAnimar);
      if (!podeAnimar) {
        cancelAnimationFrame(frame);
        frame = 0;
        ultimo = 0;
        return;
      }
      if (!iniciou) {
        iniciou = true;
        mapa.src = "/banners/retrospectiva-espectro.png";
        try {
          motor = prepararVidro(canvas);
        } catch {
          motor = null;
        }
        if (motor) janela.appendChild(canvas);
      }
      if (!tentouPrisma && mapa.complete && mapa.naturalWidth) {
        tentouPrisma = true;
        try {
          prisma = prepararPrisma(telaPrisma, mapa);
        } catch {
          prisma = null;
        }
        if (prisma) {
          moldura.appendChild(telaPrisma);
          dimensionarPrisma();
        } else {
          moldura.dataset.prisma = "impresso";
        }
      }
      if ((motor || prisma) && !frame) frame = requestAnimationFrame(pintar);
    };

    const medir = () => {
      lado = Math.min(560, Math.max(1, Math.round(janela.clientWidth * Math.min(window.devicePixelRatio || 1, 1.5))));
      dimensionarPrisma();
      repintar = true;
      acordar();
    };
    const aproximar = () => {
      alvo = Number(card.matches(":focus-within") || (window.matchMedia("(hover: hover)").matches && card.matches(":hover")));
      acordar();
    };
    const sairDoFoco = () => queueMicrotask(aproximar);
    const perderContexto = () => {
      canvas.remove();
      motor = null;
    };
    const perderPrisma = (evento: Event) => {
      evento.preventDefault();
      prisma = null;
      prismaPintado = false;
      moldura.dataset.prisma = "impresso";
    };
    const restaurarPrisma = () => {
      tentouPrisma = false;
      acordar();
    };
    mapa.onload = acordar;
    mapa.onerror = () => { moldura.dataset.prisma = "impresso"; };
    const observador = new IntersectionObserver(([entrada]) => {
      visivel = entrada.isIntersecting && entrada.intersectionRatio >= .35;
      acordar();
    }, { threshold: .35 });
    observador.observe(card);
    const medida = typeof ResizeObserver !== "undefined" ? new ResizeObserver(medir) : null;
    medida?.observe(janela);
    medida?.observe(moldura);
    medir();
    aproximar();
    canvas.addEventListener("webglcontextlost", perderContexto);
    telaPrisma.addEventListener("webglcontextlost", perderPrisma);
    telaPrisma.addEventListener("webglcontextrestored", restaurarPrisma);
    card.addEventListener("pointerenter", aproximar);
    card.addEventListener("pointerleave", aproximar);
    card.addEventListener("focusin", aproximar);
    card.addEventListener("focusout", sairDoFoco);
    document.addEventListener("visibilitychange", acordar);
    return () => {
      desmontado = true;
      card.removeAttribute("data-borda-animada");
      delete moldura.dataset.prisma;
      mapa.onload = mapa.onerror = null;
      cancelAnimationFrame(frame);
      observador.disconnect();
      medida?.disconnect();
      canvas.removeEventListener("webglcontextlost", perderContexto);
      telaPrisma.removeEventListener("webglcontextlost", perderPrisma);
      telaPrisma.removeEventListener("webglcontextrestored", restaurarPrisma);
      card.removeEventListener("pointerenter", aproximar);
      card.removeEventListener("pointerleave", aproximar);
      card.removeEventListener("focusin", aproximar);
      card.removeEventListener("focusout", sairDoFoco);
      document.removeEventListener("visibilitychange", acordar);
      canvas.remove();
      telaPrisma.remove();
      prisma?.encerrar();
      motor?.encerrar();
    };
  }, [ativo, reduzir]);
  return { vidro, borda };
}

export function BannerRetrospectiva({
  href = CONVITE_RETROSPECTIVA.acaoPrincipal.href, ativo = true, onFocar,
}: {
  href?: string;
  ativo?: boolean;
  onFocar?: () => void;
}) {
  const cta = CONVITE_RETROSPECTIVA.acaoPrincipal.rotulo;
  const { vidro, borda } = useArtesDoBanner(ativo);
  const transicao = useTransicaoRetrospectiva();
  const cardRef = useRef<HTMLElement>(null);
  return (
    <article ref={cardRef} data-destaque-card="retrospectiva" data-destaque-ativo={ativo} className={styles.capa}>
      <span className={styles.borda} ref={borda} aria-hidden />
      <div className={styles.papel}>
        <div className={styles.vidro} ref={vidro} aria-hidden />
        <div className={styles.conteudo}>
          <h3 className={styles.titulo}>Tenho uma coisa <em>pra você</em></h3>
          <div className={styles.acao}>
            <span aria-hidden className={styles.cta}>{cta}<ArrowUpRight size={16} weight="bold" /></span>
            <p className={styles.remetente}>
              <span aria-hidden><LizaBlob estatico estado="aberto" tamanho={22} seguirCursor={false} /></span>
              Da Liza
            </p>
          </div>
        </div>
        <Link href={href} prefetch={false} className={styles.alvo}
          aria-label={ativo ? cta : `Ver destaque: ${CONVITE_RETROSPECTIVA.titulo}`}
          onClick={evento => {
            if (evento.metaKey || evento.ctrlKey || evento.shiftKey || evento.altKey || evento.button !== 0) return;
            if (!ativo && onFocar) {
              evento.preventDefault();
              onFocar();
              return;
            }
            if (transicao && cardRef.current) {
              evento.preventDefault();
              transicao.abrirRetrospectiva({ elemento: cardRef.current, href });
            }
          }} />
      </div>
    </article>
  );
}
