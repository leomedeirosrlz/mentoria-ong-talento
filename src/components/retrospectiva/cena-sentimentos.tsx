"use client";

import { useContext, useEffect, useRef } from "react";
import {
  conclusaoDaTela,
  type TelaAgregada,
} from "@/lib/retrospectiva-agregada-telas";
import { rotuloTemaAvaliacao } from "@/lib/ciclo";
import { NumeroVivo, passoDaContagem } from "./numero-vivo";
import { LinhaRevelada } from "./texto-em-cena";
import { TempoDaCena } from "./use-batida";
import styles from "./cenas-agregadas.module.css";
import { ConclusaoDaCena } from "./conclusao-da-cena";
import { EstrelasDaNota } from "./estrela-de-papel";

import marcasStyles from "./cena-sentimentos.module.css";

const DURACAO_CONTAGEM = 2100;
const LIMITE_MARCAS_LARGAS = 12;
const LIMITE_BARRA_SEGMENTADA = 60;

/** Uma marca por encontro avaliado; as `sim` primeiras enchem em onda, lidas
 *  da mesma régua do número, para os dois andarem juntos. */
function MarcasDeAvanco({
  sim,
  de,
  parado,
}: {
  sim: number;
  de: number;
  parado: boolean;
}) {
  const tempo = useContext(TempoDaCena);
  const raiz = useRef<HTMLDivElement>(null);
  const animar = !!tempo && !parado && sim > 0;
  useEffect(() => {
    const caixa = raiz.current;
    if (!caixa || !tempo || !animar) return;
    const preenches = Array.from(
      caixa.querySelectorAll<HTMLElement>("[data-preenche]"),
    );
    const inicio = tempo.get();
    let anterior = inicio,
      ms = 0;
    function desenhar() {
      const { posicao } = passoDaContagem(ms, sim, DURACAO_CONTAGEM);
      preenches.forEach((el, i) => {
        const parte = Math.max(0, Math.min(1, posicao - i));
        el.style.transform = "scaleY(" + parte.toFixed(4) + ")";
      });
    }
    desenhar();
    const cancelar = tempo.on("change", (agora) => {
      // Mesmo relógio do NumeroVivo, para número e marcas não se separarem.
      ms = Math.max(
        agora - inicio - 500,
        ms + Math.min(80, Math.max(0, agora - anterior)),
      );
      anterior = agora;
      desenhar();
      if (ms >= 600 + DURACAO_CONTAGEM) cancelar();
    });
    return cancelar;
  }, [tempo, animar, sim]);
  return (
    <div
      ref={raiz}
      aria-hidden
      className={marcasStyles.marcas}
      data-marcas=""
      data-denso={de > LIMITE_MARCAS_LARGAS || undefined}
      data-continuo={de > LIMITE_BARRA_SEGMENTADA || undefined}
    >
      {Array.from({ length: de }, (_, i) => (
        <span
          key={i}
          className={marcasStyles.marca}
          data-cheia={!animar && i < sim ? "" : undefined}
        >
          <span
            data-preenche=""
            className={marcasStyles.preenche}
            style={animar ? { transform: "scaleY(0)" } : undefined}
          />
        </span>
      ))}
    </div>
  );
}

const SENTIMENTO_ROTULO: Record<string, string> = {
  animado: "Animado",
  confiante: "Confiante",
  claro: "Com clareza",
  tranquilo: "Tranquilo",
  motivado: "Motivado",
  reflexivo: "Reflexivo",
  desafiado: "Desafiado",
  cansado: "Cansado",
  confuso: "Em busca de clareza",
};

export function CenaSentimentosTemas({
  tela,
  parado,
}: {
  tela: Extract<TelaAgregada, { tipo: "sentimentos" }>;
  parado: boolean;
}) {
  const { sentimentos, papel } = tela;
  const pct = papel === "jovem" ? sentimentos?.pctAvanceiSim : null;
  // "6 de 7" diz mais que "86%": é a contagem das avaliações que responderam
  // a pergunta de avanço. Edições salvas antes não têm a contagem crua.
  const avancei = papel === "jovem" ? sentimentos?.avancei : null;
  const palavra = papel === "jovem" && sentimentos?.sentimentoTop;
  const nota = sentimentos?.media;
  const conclusao = conclusaoDaTela(tela);
  return (
    <section aria-label={tela.tituloAcessivel} className={styles.cena}>
      <div className={styles.miolo}>
        {tela.totalAvaliacoes != null ? (
          <>
            <h2 className={styles.valor}>
              <NumeroVivo valor={tela.totalAvaliacoes} parado={parado} />
            </h2>
            <p className={styles.lembrete}>
              {tela.totalAvaliacoes === 1 ? "avaliação" : "avaliações"}
            </p>
          </>
        ) : avancei && avancei.sim > 0 ? (
          <>
            <h2 className={styles.valor}>
              <span className="sr-only">
                {avancei.sim} de {avancei.de}
              </span>
              <span aria-hidden className={styles.fracao}>
                <NumeroVivo valor={avancei.sim} parado={parado} />
                <small>de {avancei.de}</small>
              </span>
            </h2>
            <MarcasDeAvanco sim={avancei.sim} de={avancei.de} parado={parado} />
            <p className={styles.lembrete}>
              <LinhaRevelada atraso={0.52} parado={parado}>
                {avancei.de === 1
                  ? "encontro avaliado terminou com você sentindo que avançou."
                  : avancei.sim === 1
                    ? "encontros avaliados terminou com você sentindo que avançou."
                    : "encontros avaliados terminaram com você sentindo que avançou."}
              </LinhaRevelada>
            </p>
            <ConclusaoDaCena
              texto={conclusao}
              atraso={2.6}
              parado={parado}
            />
          </>
        ) : pct != null ? (
          <>
            <h2 className={styles.valor}>
              <NumeroVivo valor={pct} parado={parado} />%
            </h2>
            <p className={styles.lembrete}>
              <LinhaRevelada atraso={0.52} parado={parado}>
                das vezes, você sentiu que avançou.
              </LinhaRevelada>
            </p>
            <ConclusaoDaCena
              texto={conclusao}
              atraso={2.6}
              parado={parado}
            />
          </>
        ) : palavra ? (
          <h2 className={styles.abre}>
            <LinhaRevelada parado={parado}>
              {SENTIMENTO_ROTULO[palavra] ?? palavra}
            </LinhaRevelada>
          </h2>
        ) : nota != null ? (
          <>
            <h2 className={styles.valor}>
              <span className="sr-only">{nota.toFixed(1).replace(".", ",")} de 5</span>
              <span aria-hidden>
                <NumeroVivo valor={nota} casas={1} parado={parado} />
              </span>
            </h2>
            <EstrelasDaNota media={nota} parado={parado} />
            <p className={styles.lembrete}>
              <LinhaRevelada atraso={0.5} parado={parado}>
                de 5, em média, nas avaliações que você{" "}
                {papel === "mentor" ? "recebeu" : "fez"}.
              </LinhaRevelada>
            </p>
            <ConclusaoDaCena
              texto={conclusao}
              atraso={2.4}
              parado={parado}
            />
          </>
        ) : sentimentos?.temasTop.length ? (
          <h2 className={styles.abre}>
            {rotuloTemaAvaliacao(sentimentos.temasTop[0])}
          </h2>
        ) : (
          tela.copies.map((c) => (
            <p key={c.chave} className={styles.lembrete}>
              {c.texto}
            </p>
          ))
        )}
      </div>
    </section>
  );
}
