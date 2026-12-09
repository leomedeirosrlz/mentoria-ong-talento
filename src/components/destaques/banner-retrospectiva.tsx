"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { ArrowUpRight } from "@phosphor-icons/react";
import { LizaBlob } from "@/components/liza/liza-blob";
import { useMovimentoReduzido } from "@/components/retrospectiva/use-movimento-reduzido";
import { CONVITE_RETROSPECTIVA } from "@/lib/destaques";
import { prepararVidro } from "./vidro-retrospectiva";
import styles from "./banner-retrospectiva.module.css";

function Vidro({ ativo }: { ativo: boolean }) {
  const raiz = useRef<HTMLDivElement>(null);
  const reduzir = useMovimentoReduzido();
  useEffect(() => {
    const suporte = raiz.current;
    const card = suporte?.closest("article");
    const conexao = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (!suporte || !card || !ativo || reduzir || conexao?.saveData || typeof IntersectionObserver === "undefined") {
      return;
    }

    const canvas = document.createElement("canvas");
    const janela = suporte;
    let motor: ReturnType<typeof prepararVidro> = null;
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

    function pintar(agora: number) {
      frame = 0;
      if (!motor || !visivel || document.hidden || !lado) return;
      const decorrido = ultimo ? agora - ultimo : 1000 / 30;
      if (decorrido >= 1000 / 30 || repintar) {
        const dt = decorrido / 1000;
        ultimo = agora;
        tempo = Math.min(1, tempo + dt / 3.15);
        perto += (alvo - perto) * (1 - Math.exp(-dt * 5));
        if (Math.abs(alvo - perto) < .002) perto = alvo;
        motor.pintar(lado, tempo * tempo * (3 - 2 * tempo), perto);
        canvas.dataset.pintado = "true";
        repintar = false;
      }
      if (tempo < 1 || perto !== alvo) frame = requestAnimationFrame(pintar);
      else ultimo = 0;
    }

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
        try {
          motor = prepararVidro(canvas);
        } catch {
          // Alguns navegadores bloqueiam o contexto. A mesma arte já está no papel.
          return;
        }
        if (motor) janela.appendChild(canvas);
      }
      if (motor && !frame) frame = requestAnimationFrame(pintar);
    };

    const medir = () => {
      lado = Math.min(560, Math.max(1, Math.round(janela.clientWidth * Math.min(window.devicePixelRatio || 1, 1.5))));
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
      cancelAnimationFrame(frame);
      frame = 0;
      motor = null;
    };
    const observador = new IntersectionObserver(([entrada]) => {
      visivel = entrada.isIntersecting && entrada.intersectionRatio >= .35;
      acordar();
    }, { threshold: .35 });
    observador.observe(card);
    const medida = typeof ResizeObserver !== "undefined" ? new ResizeObserver(medir) : null;
    medida?.observe(janela);
    medir();
    aproximar();
    canvas.addEventListener("webglcontextlost", perderContexto);
    card.addEventListener("pointerenter", aproximar);
    card.addEventListener("pointerleave", aproximar);
    card.addEventListener("focusin", aproximar);
    card.addEventListener("focusout", sairDoFoco);
    document.addEventListener("visibilitychange", acordar);
    return () => {
      desmontado = true;
      card.removeAttribute("data-borda-animada");
      cancelAnimationFrame(frame);
      observador.disconnect();
      medida?.disconnect();
      canvas.removeEventListener("webglcontextlost", perderContexto);
      card.removeEventListener("pointerenter", aproximar);
      card.removeEventListener("pointerleave", aproximar);
      card.removeEventListener("focusin", aproximar);
      card.removeEventListener("focusout", sairDoFoco);
      document.removeEventListener("visibilitychange", acordar);
      canvas.remove();
      motor?.encerrar();
    };
  }, [ativo, reduzir]);
  return <div ref={raiz} className={styles.vidro} aria-hidden />;
}

export function BannerRetrospectiva({
  href = CONVITE_RETROSPECTIVA.acaoPrincipal.href, ativo = true, onFocar,
}: {
  href?: string;
  ativo?: boolean;
  onFocar?: () => void;
}) {
  const cta = CONVITE_RETROSPECTIVA.acaoPrincipal.rotulo;
  return (
    <article data-destaque-card="retrospectiva" data-destaque-ativo={ativo} className={styles.capa}>
      <span className={styles.borda} aria-hidden />
      <div className={styles.papel}>
        <Vidro ativo={ativo} />
        <div className={styles.conteudo}>
          <p className={styles.remetente}>
            <span aria-hidden><LizaBlob estatico estado="aberto" tamanho={22} seguirCursor={false} /></span>
            Da Liza
          </p>
          <h3 className={styles.titulo}>Guardei <span>uma coisa</span> <em>pra você.</em></h3>
          <span aria-hidden className={styles.cta}>{cta}<ArrowUpRight size={17} weight="bold" /></span>
        </div>
        <Link href={href} prefetch={false} className={styles.alvo}
          aria-label={ativo ? cta : `Ver destaque: ${CONVITE_RETROSPECTIVA.titulo}`}
          onClick={evento => {
            if (ativo || !onFocar || evento.metaKey || evento.ctrlKey || evento.shiftKey || evento.altKey) return;
            evento.preventDefault();
            onFocar();
          }} />
      </div>
    </article>
  );
}
