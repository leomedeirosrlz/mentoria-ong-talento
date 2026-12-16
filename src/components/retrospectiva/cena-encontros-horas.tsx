"use client";

import { useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { motion } from "motion/react";
import {
  CURVA_LEITURA,
  LegendaMovel,
  LinhaRevelada,
  TrocaDeBatida,
} from "./texto-em-cena";
import { MARCA } from "./arte-edicao";
import { ContadorFlip } from "./contador-flip";
import {
  HORAS_DOS_MARCOS,
  marcosDoTempo,
  medidaDeTempo,
  type DadosStories,
} from "@/lib/retrospectiva-stories";
import { useBatida } from "./use-batida";
import {
  FRASES_DOS_MARCOS,
  conclusaoDasHoras,
  detalheDasConversas,
  type EscopoDasHoras,
} from "@/lib/retrospectiva-conclusoes";
import styles from "./narrativa.module.css";

const ASSENTAR = [2850] as const;
// `cor` pinta as placas do mostrador (sempre escuro); `corClara` pinta o recado
// quando a página é clara, onde as cores de placa não teriam contraste.
// As horas vêm da lib, que também mede a duração da tela pelos marcos.
const MARCOS = HORAS_DOS_MARCOS.map((horas, i) => ({
  horas,
  texto: FRASES_DOS_MARCOS[horas] ?? "",
  ...[
    { cor: "#e6edcf", corClara: "#4b5f22" },
    { cor: "#b9dc79", corClara: "#38501a" },
    { cor: "#ffe598", corClara: "#6a4e00" },
    { cor: "#d4eb88", corClara: "#38501a" },
  ][i],
}));
const TEXTO_FINAL_CLARO = "#38501a";
const TEXTO_BASE_CLARO = "#323232";

/** "horas e 20 minutos" / "1 hora" / "minutos": a unidade do contador, no singular certo. */
export function unidadeDeTempo(minutos: number, sufixo: string) {
  const horas = Math.floor(minutos / 60);
  const sobra = minutos % 60;
  const un = horas
    ? horas === 1 ? "hora" : "horas"
    : minutos === 1 ? "minuto" : "minutos";
  const resto = horas && sobra ? ` e ${sobra} ${sobra === 1 ? "minuto" : "minutos"}` : "";
  return `${un}${resto} ${sufixo}`;
}

export { marcosDoTempo };

function useContagemDeHoras(minutos: number, parado: boolean, claro: boolean) {
  const tempo = medidaDeTempo(minutos);
  const total = tempo?.valor ?? 0;
  const horas = tempo?.horas ?? 0;
  const marcos = useMemo(() => marcosDoTempo(horas), [horas]);
  const [contagem, setContagem] = useState({ atingido: parado ? total : 0, pronta: parado });
  const final = contagem.atingido === total;
  const marco = MARCOS.find((m) => m.horas === contagem.atingido);
  const cor = final ? MARCA.amarelo : (marco?.cor ?? MARCA.papel);
  const corTexto = !claro
    ? cor
    : final ? TEXTO_FINAL_CLARO : (marco?.corClara ?? TEXTO_BASE_CLARO);
  return { tempo, total, horas, marcos, contagem, setContagem, final, marco, cor, corTexto };
}

type Contagem = ReturnType<typeof useContagemDeHoras>;

function ColunaDeHoras({
  estado,
  unidade,
  cabecalho,
  parado,
  sufixo,
  fecho,
  detalhe = null,
}: {
  estado: Contagem;
  unidade: string;
  cabecalho: ReactNode;
  parado: boolean;
  /** Enquanto conta, a legenda é "<medida> <sufixo>". */
  sufixo: string;
  /** O que o relógio diz quando a contagem termina. */
  fecho: string;
  /** Linha que chega com o fecho: de quantas conversas é a soma, quando a
   *  sessão combinada faz o número diferir dos encontros. */
  detalhe?: string | null;
}) {
  const { tempo, total, horas, marcos, contagem, setContagem, final, marco, corTexto } = estado;
  if (!tempo) return null;
  return (
    <div className={styles.coluna}>
      {cabecalho}
      <ContadorFlip
        valor={total}
        casas={Math.max(2, String(total).length)}
        unidade={unidade}
        medida={horas ? "hora" : "minuto"}
        sufixoContando={sufixo}
        ativo
        marcos={marcos}
        duracaoMs={1350}
        parado={parado}
        onMarco={atingido => setContagem(antes => ({ ...antes, atingido }))}
        onConcluir={() => setContagem({ atingido: total, pronta: true })}
      />
      <p aria-live="polite" className={styles.marco} style={{ color: corTexto }}>
        <LegendaMovel
          texto={final ? fecho : (marco?.texto ?? "Vamos somar…")}
          parado={parado}
        />
      </p>
      {detalhe && (
        <p
          aria-hidden={!final}
          className="mt-2 max-w-xs text-[clamp(1rem,3.7vw,1.12rem)] font-medium leading-snug text-balance"
          style={{ visibility: final ? "visible" : "hidden" }}
        >
          {detalhe}
        </p>
      )}
      {marcos.length > 0 && (
        <p className="mt-1 text-sm font-medium opacity-90" style={{ visibility: contagem.pronta ? "visible" : "hidden" }}>
          Toque no relógio pra rever a contagem.
        </p>
      )}
    </div>
  );
}

/** Relógio e contador de virar sem a pergunta: quem chama já a fez antes.
 *  `unidade` diz de que conversas é a soma. */
export function CenaTempoDeConversa({
  minutos,
  sufixo,
  rotulo,
  escopo,
  detalhe = null,
  parado,
}: {
  minutos: number;
  /** De que conversas é a soma ("de conversa no programa"). */
  sufixo: string;
  rotulo: string;
  /** Dá a palavra do fecho: "meio dia de mentoria", "de conversa". */
  escopo?: EscopoDasHoras;
  /** De quantas conversas é a soma, quando difere dos encontros. */
  detalhe?: string | null;
  parado: boolean;
}) {
  const estado = useContagemDeHoras(minutos, parado, true);
  return (
    <section
      aria-label={rotulo}
      className={styles.centro}
      style={{ "--cor-placa": estado.cor } as CSSProperties}
    >
      <ColunaDeHoras
        estado={estado}
        unidade={unidadeDeTempo(minutos, sufixo)}
        cabecalho={null}
        parado={parado}
        sufixo={sufixo}
        fecho={conclusaoDasHoras(minutos, escopo)}
        detalhe={detalhe}
      />
    </section>
  );
}

export function CenaEncontrosHoras({
  dados,
  parado,
}: {
  dados: DadosStories;
  parado: boolean;
}) {
  const estado = useContagemDeHoras(dados.minutosEmDupla ?? 0, parado, false);
  const { tempo, cor } = estado;
  const fase = useBatida(ASSENTAR, parado);
  const encontro = dados.encontrosRealizados === 1 ? "encontro" : "encontros";
  const numeroEncontros = (grande: boolean) => (
    <motion.strong
      layoutId={parado ? undefined : "total-de-encontros"}
      className={grande ? styles.numero : "inline-block"}
      transition={{ layout: { duration: 0.74, ease: CURVA_LEITURA } }}
    >
      {dados.encontrosRealizados}
    </motion.strong>
  );
  if (!tempo) return <section aria-label="Encontros realizados" className={styles.centro}><h2 className={styles.respiro}>{numeroEncontros(true)}<em>{encontro} em dupla.</em></h2></section>;
  return (
    <section
      aria-label="Encontros e horas em dupla"
      className={styles.centro}
      style={{ "--cor-placa": cor } as CSSProperties}
    >
      <TrocaDeBatida passo={fase} parado={parado}>
        {fase === 0 ? (
          <h2 className={styles.respiro}
          >
            {numeroEncontros(true)}
            <em>
              <LinhaRevelada atraso={0.35} parado={parado}>
                {encontro}.
              </LinhaRevelada>
            </em>
          </h2>
        ) : (
          <ColunaDeHoras
            estado={estado}
            unidade={tempo.legenda}
            parado={parado}
            sufixo="em dupla"
            fecho={conclusaoDasHoras(dados.minutosEmDupla ?? 0, "mentoria")}
            detalhe={detalheDasConversas({
              conversas: dados.conversasEmDupla,
              encontros: dados.encontrosRealizados,
            })}
            cabecalho={
              <p className={styles.legenda}>
                {numeroEncontros(false)} {encontro}. E quanto tempo deu?
              </p>
            }
          />
        )}
      </TrocaDeBatida>
    </section>
  );
}
