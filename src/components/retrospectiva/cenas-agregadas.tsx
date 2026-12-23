"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { LizaBlob } from "@/components/liza/liza-blob";
import { NumeroVivo } from "./numero-vivo";
import { ArrowRight } from "@phosphor-icons/react";
import {
  momentoRodaParaAreas,
  conclusaoDaTela,
  recadoDasMetas,
  rodapeDoPrimeiroDia,
  type TelaAgregada,
} from "@/lib/retrospectiva-agregada-telas";
import type { CombinadoStory } from "@/lib/retrospectiva-stories";
import { CenaCombinados } from "./cena-combinados";
import { CenaRodaVida } from "./cena-roda-vida";
export { CenaCompetencias } from "./cena-competencias";
import { LinhaRevelada } from "./texto-em-cena";
import { CenaPrimeiroDia } from "./cena-primeira-conversa";
import { EstrelaDePapel } from "./estrela-de-papel";
import { ConclusaoDaCena } from "./conclusao-da-cena";
import styles from "./cenas-agregadas.module.css";
import pessoaisStyles from "./pessoais.module.css";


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
    // A pergunta foi pelo primeiro dia: a animação é a resposta.
    const lembranca = rodapeDoPrimeiroDia(tela);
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
  // Resumo de notas e resumo com documento de anexo saem sem aspas:
  // foram escritos pelo modelo no lote, não são fala literal do mentor.
  const resumo =
    tela.registros.origem === "resumo-notas" ||
    tela.registros.origem === "resumo-anexos";
  const notas = tela.registros.encontros.flatMap((e) =>
    e.trechos.map((trecho) => ({ ...trecho, numero: e.numero })),
  );
  const [indice, selecionar] = useState(0);
  if (!notas.length) return null;
  const nota = notas[indice % notas.length];
  // O resumo foi escrito a partir das notas, não copiado delas: sai sem
  // aspas, com o título e o encontro de onde veio.
  const recorte = resumo ? (
    <span
      className={styles.recorte}
      key={indice}
      data-longo={nota.texto.length > 115 || undefined}
    >
      <span className={styles.recorteRotulo}>
        {tela.registros.sessao ? "Sessão" : "Encontro"} {nota.numero}
      </span>
      <span className={styles.recorteTitulo}>{nota.rotulo}</span>
      {nota.texto}
    </span>
  ) : (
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
              <span className="sr-only">
                {resumo ? "Próximo momento" : "Próxima anotação"}
              </span>
            </span>
          </Button>
        ) : (
          recorte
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

export function CenaPlanoMetas({
  tela,
  parado,
}: {
  tela: Extract<TelaAgregada, { tipo: "plano" }>;
  parado: boolean;
}) {
  const { plano, papel } = tela;
  const [indice, escolher] = useState(0);
  // Uma estrela por meta do plano; acesa = alcançada. Toda estrela com
  // título de verdade vira botão (alcançada ou em andamento); a sem título é
  // enfeite, e nunca aparece um "Meta em andamento" no lugar de um título.
  const estrelas = useMemo(
    () =>
      // Até 10, o teto de metas do PDM (PDM_MAX_METAS): todo plano cabe.
      plano.total > 0 && plano.total <= 10
        ? Array.from({ length: plano.total }, (_, i) => {
            const alcancada = i < plano.atingidas;
            const bruto = alcancada
              ? plano.lista[i]?.titulo
              : plano.andamento?.[i - plano.atingidas];
            return { alcancada, titulo: bruto?.trim() || null };
          })
        : [],
    [plano.atingidas, plano.lista, plano.andamento, plano.total],
  );
  const comTitulo = estrelas.some((m) => m.titulo);
  const escolhida = comTitulo
    ? (estrelas[indice]?.titulo ? estrelas[indice] : estrelas.find((m) => m.titulo))
    : null;
  const meta = escolhida
    ? escolhida.alcancada
      ? escolhida.titulo
      : `Em andamento: ${escolhida.titulo}`
    : plano.atingidas > 0
      ? (plano.lista[0]?.titulo?.trim() || null)
      : null;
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
        {estrelas.length > 0 && (
          <div className={styles.estrelas}>
            {estrelas.map((m, i) =>
              m.titulo ? (
                <Button
                  key={i}
                  variant={null}
                  size={null}
                  type="button"
                  data-no-story-tap="true"
                  data-alcancada={m.alcancada || undefined}
                  aria-label={`${m.alcancada ? "Alcançada" : "Em andamento"}: ${m.titulo}`}
                  aria-pressed={escolhida === m}
                  onClick={() => escolher(i)}
                >
                  <EstrelaDePapel acesa={m.alcancada} />
                </Button>
              ) : (
                <span key={i} aria-hidden data-alcancada={m.alcancada || undefined}>
                  <EstrelaDePapel acesa={m.alcancada} />
                </span>
              ),
            )}
          </div>
        )}
        {meta && (
          <p className={styles.metaEscolhida} aria-live="polite">
            <LinhaRevelada key={meta} parado={parado}>
              {meta}
            </LinhaRevelada>
          </p>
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
        conclusao={conclusaoDaTela(tela)}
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
        <ConclusaoDaCena texto={conclusaoDaTela(tela)} atraso={1.4} parado={parado} />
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
