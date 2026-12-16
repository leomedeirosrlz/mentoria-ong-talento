"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { motion } from "motion/react";
import { LizaBlob } from "@/components/liza/liza-blob";
import { NumeroVivo } from "./numero-vivo";
import { ArrowRight } from "@phosphor-icons/react";
import {
  momentoRodaParaAreas,
  recadoDasMetas,
  type TelaAgregada,
} from "@/lib/retrospectiva-agregada-telas";
import type { CombinadoStory } from "@/lib/retrospectiva-stories";
import { CenaCombinados } from "./cena-combinados";
import { CenaRodaVida } from "./cena-roda-vida";
import { LinhaRevelada } from "./texto-em-cena";
import { CenaPrimeiroDia } from "./cena-primeira-conversa";
import styles from "./cenas-agregadas.module.css";
import pessoaisStyles from "./pessoais.module.css";

const CURVA_ENTRADA = [0.22, 1, 0.36, 1] as const;

export function CenaCapaCapitulo({
  tela,
  parado,
}: {
  tela: Extract<TelaAgregada, { tipo: "capa_capitulo" }>;
  parado: boolean;
}) {
  const especialista = tela.trilha === "especialista";
  const mentor = tela.papel === "mentor";
  // Uma afirmação do roteiro vira manchete; uma pergunta do roteiro fica como
  // convite abaixo do tema real do primeiro encontro.
  const fala = tela.conector?.texto.trim() ?? "";
  const afirmacao = fala && !fala.endsWith("?") ? fala : null;
  const convite = fala && !afirmacao ? fala : null;
  const tema = tela.primeiroTema?.trim() || null;
  if (tela.primeiraData) {
    // A pergunta foi pelo primeiro dia: a animação é a resposta. O que a
    // pessoa trouxe naquele dia entra depois; o tema já apareceu nela, então
    // só a afirmação do roteiro (ou o convite, sem tema) completa a lembrança.
    const lembranca = afirmacao ?? (tema ? null : convite);
    return (
      <CenaPrimeiroDia
        className={styles.cena}
        inicioTurma={tela.inicioTurma}
        primeiro={{ dataIso: tela.primeiraData, tema, ausente: "" }}
        sessao={especialista}
        rodape={lembranca}
        parado={parado}
      />
    );
  }
  const titulo =
    afirmacao ??
    (tema
      ? `“${tema}”`
      : especialista
        ? mentor
          ? "Sua profissão por dentro."
          : "A profissão por dentro."
        : mentor
          ? "Seu tempo."
          : "Sua história.");
  // O rótulo só ancora no primeiro encontro quando o título fala dele: o
  // tema daquele dia ou a afirmação de estreia do roteiro.
  const motivo = tela.conector?.bibliotecaId.match(/:roteiro-([a-z]+):/)?.[1];
  const inicio = especialista
    ? "Na primeira sessão"
    : mentor
      ? "No primeiro encontro"
      : "Na primeira conversa";
  const rotulo = afirmacao
    ? motivo === "estreia"
      ? inicio
      : motivo === "registro"
        ? "Seus registros"
        : null
    : tema
      ? inicio
      : null;
  return (
    <section aria-label={tela.tituloAcessivel} className={styles.cena}>
      <div className={styles.miolo}>
        {rotulo && (
          <p className={styles.rotulo}>
            <LinhaRevelada parado={parado}>{rotulo}</LinhaRevelada>
          </p>
        )}
        <h2 className={styles.afirmacao} data-tema={!afirmacao || undefined}>
          <LinhaRevelada atraso={0.18} parado={parado}>
            {titulo}
          </LinhaRevelada>
        </h2>
        {convite && (
          <p className={styles.lembrete}>
            <LinhaRevelada atraso={0.9} parado={parado}>
              {convite}
            </LinhaRevelada>
          </p>
        )}
      </div>
    </section>
  );
}

export function CenaConectorLiza({
  tela,
  parado,
}: {
  tela: Extract<TelaAgregada, { tipo: "conector_liza" }>;
  parado: boolean;
}) {
  const { conectores, nomeLeitor } = tela;
  const principal = conectores[0];
  const complemento = conectores.slice(1);
  if (!principal) return null;

  return (
    <section aria-label={tela.tituloAcessivel} className={pessoaisStyles.cena}>
      <article className={pessoaisStyles.carta}>
        <header className={pessoaisStyles.remetente}>
          <div className={pessoaisStyles.retrato} aria-hidden>
            <LizaBlob
              responsivo
              estado="aberto"
              tamanho={72}
              className="size-full min-w-0 min-h-0"
              sorrindo
              seguirCursor={false}
              estatico={parado}
            />
          </div>
          <div>
            <strong>Da Liza</strong>
            <span>{nomeLeitor ? `para ${nomeLeitor}` : "para você"}</span>
          </div>
        </header>
        <div className={pessoaisStyles.bilhete}>
          <div className={`${pessoaisStyles.mensagem} ${styles.recado}`}>
            <h2>
              <LinhaRevelada parado={parado}>{principal.texto}</LinhaRevelada>
            </h2>
            {complemento.map((c) => (
              <p key={c.chave}>
                <LinhaRevelada atraso={0.72} parado={parado}>
                  {c.texto}
                </LinhaRevelada>
              </p>
            ))}
          </div>
        </div>
      </article>
    </section>
  );
}

export function CenaRegistrosEditorial({
  tela,
}: {
  tela: Extract<TelaAgregada, { tipo: "registros" }>;
  parado: boolean;
}) {
  const notas = tela.registros.encontros.flatMap((e) => e.trechos);
  const [indice, selecionar] = useState(0);
  if (!notas.length) return null;
  const nota = notas[indice % notas.length];
  const recorte = (
    <span
      className={styles.recorte}
      key={indice}
      data-longo={nota.texto.length > 115 || undefined}
    >
      “{nota.texto}”
    </span>
  );
  return (
    <section aria-label={tela.tituloAcessivel} className={styles.cena}>
      <div className={styles.miolo}>
        {notas.length > 1 ? (
          <Button
            variant={null}
            size={null}
            className={styles.pilha}
            data-no-story-tap="true"
            type="button"
            onClick={() => selecionar((i) => i + 1)}
            aria-live="polite"
          >
            {recorte}
            <span className={styles.dica}>
              <ArrowRight aria-hidden size={28} />
              <span className="sr-only">Próxima anotação</span>
            </span>
          </Button>
        ) : (
          recorte
        )}
      </div>
    </section>
  );
}

// A carta pede um toque; se ninguém tocar, ela se abre sozinha.

export function CenaCompetencias({
  tela,
  parado,
}: {
  tela: Extract<TelaAgregada, { tipo: "competencias" }>;
  parado: boolean;
}) {
  const { jaFacoBemInicio, jaFacoBemFim, total } = tela.competencias;
  const ini = jaFacoBemInicio;
  const fim = jaFacoBemFim;
  const delta = ini != null && fim != null ? fim - ini : null;
  const pctIni =
    ini != null && total > 0 ? Math.min(100, (ini / total) * 100) : 0;
  const pctFim =
    fim != null && total > 0 ? Math.min(100, (fim / total) * 100) : 0;

  return (
    <section
      aria-label={tela.tituloAcessivel}
      className={styles.cena}
      data-competencias="true"
    >
      <div className={styles.miolo}>
        <h2 className={styles.tituloMedio}>
          <LinhaRevelada parado={parado}>O que você já faz bem</LinhaRevelada>
          <em>
            <LinhaRevelada atraso={0.2} parado={parado}>
              na hora de orientar
            </LinhaRevelada>
          </em>
        </h2>

        <div className={styles.barrasComp}>
          {ini != null && (
            <div className={styles.linhaComp}>
              <div className={styles.cabecaComp}>
                <span>No começo</span>
                <span className={styles.valorComp}>
                  {ini} / {total}
                </span>
              </div>
              <div className={styles.trilhoComp}>
                <motion.div
                  className={`${styles.preenchimentoComp} ${styles.preenchimentoInicio}`}
                  initial={{ scaleX: parado ? pctIni / 100 : 0 }}
                  animate={{ scaleX: pctIni / 100 }}
                  transition={{
                    duration: parado ? 0 : 0.65,
                    ease: CURVA_ENTRADA,
                  }}
                />
              </div>
            </div>
          )}
          {fim != null && (
            <div className={styles.linhaComp}>
              <div className={styles.cabecaComp}>
                <span>Agora</span>
                <span className={styles.valorComp}>
                  {fim} / {total}
                </span>
              </div>
              <div className={styles.trilhoComp}>
                <motion.div
                  className={styles.preenchimentoComp}
                  initial={{ scaleX: parado ? pctFim / 100 : 0 }}
                  animate={{ scaleX: pctFim / 100 }}
                  transition={{
                    duration: parado ? 0 : 0.75,
                    delay: parado ? 0 : 0.14,
                    ease: CURVA_ENTRADA,
                  }}
                />
              </div>
            </div>
          )}
        </div>

        {delta != null && (
          <p className={styles.deltaDestaque}>
            {delta > 0
              ? `+${delta} ${delta === 1 ? "competência" : "competências"}`
              : delta === 0
                ? "A mesma quantidade nas duas avaliações"
                : `${delta} em relação ao início`}
          </p>
        )}
      </div>
    </section>
  );
}

export function CenaRodaAgregada({
  tela,
  parado,
}: {
  tela: Extract<TelaAgregada, { tipo: "roda" }>;
  parado: boolean;
}) {
  const areas = useMemo(() => momentoRodaParaAreas(tela.roda), [tela.roda]);

  if (areas.length >= 3) {
    return (
      <CenaRodaVida
        parado={parado}
        roda={{
          dataInicial: "Início",
          dataFormal: "Atual",
          areas,
        }}
      />
    );
  }

  return (
    <section aria-label="Roda da Vida" className={styles.cena}>
      <div className={styles.miolo}>
        <h2 className={styles.tituloMedio}>
          <LinhaRevelada parado={parado}>Roda da Vida</LinhaRevelada>
        </h2>
        {tela.roda.deltas.length > 0 && (
          <ul className={styles.deltasLista}>
            {tela.roda.deltas.map((delta) => (
              <li key={delta.id} className={styles.deltaLinha}>
                <span>{delta.label}</span>
                <span className={styles.deltaNota}>
                  {delta.de} → {delta.para}
                </span>
              </li>
            ))}
          </ul>
        )}
        {tela.copies.map((copy) => (
          <p key={copy.chave} className={styles.fala}>
            {copy.texto}
          </p>
        ))}
      </div>
    </section>
  );
}

function EstrelaDePapel({ acesa }: { acesa: boolean }) {
  return (
    <svg viewBox="0 0 100 100" aria-hidden>
      <path
        fill={acesa ? "#eea728" : "#deb650"}
        stroke={acesa ? "#eea728" : "currentColor"}
        strokeWidth="3"
        strokeLinejoin="round"
        d="M50 5 64 33 96 38 73 61 78 94 50 78 21 94 27 61 4 38 36 33Z"
      />
      {acesa && (
        <g fill="#ffe16e">
          <path d="M50 5 50 52 36 33Z M96 38 50 52 64 33Z M78 94 50 52 73 61Z M21 94 50 52 50 78Z M4 38 50 52 27 61Z" />
          <path
            fill="#fff6c4"
            d="M36 33 50 5 47 19 39 37 4 38Z M50 52 64 33 96 38 66 36Z"
          />
        </g>
      )}
    </svg>
  );
}

export function CenaPlanoMetas({
  tela,
  parado,
}: {
  tela: Extract<TelaAgregada, { tipo: "plano" }>;
  parado: boolean;
}) {
  const { plano, papel } = tela;
  const [indice, escolher] = useState(0);
  // Uma estrela por meta do plano; acesa = alcançada. A seleção só aponta
  // qual título ler, nunca acende ou apaga estrela.
  const estrelas = useMemo(
    () =>
      plano.total > 0 && plano.total <= 8
        ? Array.from({ length: plano.total }, (_, i) => {
            const alcancada = i < plano.atingidas;
            return {
              alcancada,
              titulo: alcancada
                ? (plano.lista[i]?.titulo ?? "Meta alcançada")
                : "Meta em andamento",
            };
          })
        : [],
    [plano.atingidas, plano.lista, plano.total],
  );
  const meta = estrelas[indice]?.titulo ?? plano.lista[0]?.titulo;
  const recado = recadoDasMetas({
    atingidas: plano.atingidas,
    total: plano.total,
    papel,
    emAndamento: tela.emAndamento,
  });
  return (
    <section aria-label={tela.tituloAcessivel} className={styles.cena}>
      <div className={styles.miolo}>
        <h2 className={styles.valor}>
          <span className="sr-only">
            {plano.atingidas} de {plano.total}
          </span>
          <span aria-hidden className={styles.fracao}>
            <NumeroVivo valor={plano.atingidas} parado={parado} />
            <small>de {plano.total}</small>
          </span>
        </h2>
        <p className={styles.lembrete}>
          <LinhaRevelada parado={parado} atraso={0.45}>
            {(plano.total === 1 ? "meta" : "metas") +
              (papel === "mentor"
                ? " do plano alcançadas."
                : " do seu plano alcançadas.")}
          </LinhaRevelada>
        </p>
        {recado && (
          <p className={styles.recadoMetas}>
            <LinhaRevelada parado={parado} atraso={2.4}>
              {recado}
            </LinhaRevelada>
          </p>
        )}
        {meta && estrelas.length > 0 && (
          <>
            <div className={styles.estrelas}>
              {estrelas.map((m, i) => (
                <Button
                  key={i}
                  variant={null}
                  size={null}
                  type="button"
                  data-no-story-tap="true"
                  data-alcancada={m.alcancada || undefined}
                  aria-label={(m.alcancada ? "Alcançada: " : "") + m.titulo}
                  aria-pressed={i === indice}
                  onClick={() => escolher(i)}
                >
                  <EstrelaDePapel acesa={m.alcancada} />
                </Button>
              ))}
            </div>
            <p className={styles.metaEscolhida} aria-live="polite">
              <LinhaRevelada key={indice} parado={parado}>
                {meta}
              </LinhaRevelada>
            </p>
          </>
        )}
      </div>
    </section>
  );
}

export function CenaCombinadosAgregado({
  tela,
  parado,
  onContinuar,
}: {
  tela: Extract<TelaAgregada, { tipo: "combinados" }>;
  parado: boolean;
  onContinuar: () => void;
}) {
  const itens = useMemo<CombinadoStory[]>(() => {
    const feitos = tela.combinados.lista.map((titulo, i) => ({
      id: `${tela.id}-feito-${i}`,
      titulo,
      status: "feito" as const,
    }));
    const restantes = Math.max(
      0,
      tela.combinados.total - tela.combinados.feitos,
    );
    const emAberto: CombinadoStory[] =
      feitos.length > 0 && restantes > 0
        ? [
            {
              id: `${tela.id}-aberto`,
              titulo:
                restantes === 1
                  ? "1 combinado segue em andamento."
                  : `${restantes} combinados seguem em andamento.`,
              status: "em_aberto",
            },
          ]
        : [];
    return [...feitos, ...emAberto];
  }, [
    tela.combinados.feitos,
    tela.combinados.lista,
    tela.combinados.total,
    tela.id,
  ]);

  if (itens.length > 0) {
    return (
      <CenaCombinados
        individual={tela.combinados}
        itens={itens}
        parado={parado}
        onContinuar={onContinuar}
      />
    );
  }

  return (
    <section aria-label="Combinados" className={styles.cena}>
      <div className={styles.miolo}>
        <div className={styles.metricaBloco}>
          <span className={styles.metricaNumero}>
            <NumeroVivo valor={tela.combinados.feitos} parado={parado} />
          </span>
          <span className={styles.metricaUnidade}>
            de {tela.combinados.total}{" "}
            {tela.combinados.total === 1
              ? "combinado cumprido"
              : "combinados cumpridos"}
          </span>
        </div>
        {tela.copies.map((copy) => (
          <p key={copy.chave} className={styles.fala}>
            {copy.texto}
          </p>
        ))}
      </div>
    </section>
  );
}

export function CenaFechoCapitulo({
  tela,
  parado,
}: {
  tela: Extract<TelaAgregada, { tipo: "fecho_capitulo" }>;
  parado: boolean;
}) {
  const { conector, copies, finalMomento, nomeLeitor } = tela;
  const titulo =
    conector?.texto ??
    copies[0]?.texto ??
    (finalMomento?.emAndamento
      ? "Este capítulo continua."
      : "Este capítulo fechou por aqui.");
  const secundarios = conector
    ? copies.map((c) => c.texto)
    : copies.slice(1).map((c) => c.texto);
  // O que vem antes da pergunta final (tempo de conversa, o arco da história)
  // assenta primeiro, menor. A pergunta fica sozinha no centro. O texto segue
  // integral e na ordem de leitura, inclusive sem animação.
  const frases = titulo.trim().split(/(?<=[.!?])\s+/u);
  const pergunta = frases.length > 1 && titulo.trim().endsWith("?")
    ? frases.at(-1)!
    : titulo.trim();
  const contexto =
    pergunta === titulo.trim() ? "" : frases.slice(0, -1).join(" ");

  // Diferente do recado do meio da história (carta com remetente), o fecho
  // é a Liza de frente, sem moldura de papel: a conversa termina olho no olho.
  return (
    <section aria-label={tela.tituloAcessivel} className={styles.cena}>
      <div className={styles.fecho}>
        <div className={styles.fechoLiza} aria-hidden>
          <LizaBlob
            responsivo
            estado="pronto"
            tamanho={112}
            className="size-full min-w-0 min-h-0"
            sorrindo
            seguirCursor={false}
            estatico={parado}
          />
        </div>
        <p className={styles.fechoAssinatura}>
          {nomeLeitor ? `Liza, para ${nomeLeitor}` : "Liza, para você"}
        </p>
        {contexto && (
          <p className={styles.fechoContexto}>
            <LinhaRevelada atraso={0.2} parado={parado}>
              {contexto}
            </LinhaRevelada>
          </p>
        )}
        <h2 className={styles.fechoPergunta}>
          <LinhaRevelada atraso={contexto ? 1.6 : 0.2} parado={parado}>
            {pergunta}
          </LinhaRevelada>
        </h2>
        {secundarios.map((texto, i) => (
          <p key={i} className={styles.fechoContexto}>
            <LinhaRevelada atraso={contexto ? 2.2 : 0.8} parado={parado}>
              {texto}
            </LinhaRevelada>
          </p>
        ))}
      </div>
    </section>
  );
}
