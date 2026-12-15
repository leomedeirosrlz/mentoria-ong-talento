"use client";

import { useMemo } from "react";
import { motion } from "motion/react";
import { LizaBlob } from "@/components/liza/liza-blob";
import { duracaoTexto } from "@/lib/retrospectiva-momentos";
import {
  momentoRodaParaAreas,
  type TelaAgregada,
} from "@/lib/retrospectiva-agregada-telas";
import type { CombinadoStory } from "@/lib/retrospectiva-stories";
import { CenaCombinados } from "./cena-combinados";
import { CenaRodaVida } from "./cena-roda-vida";
import { ContadorFlip } from "./contador-flip";
import { LinhaRevelada } from "./texto-em-cena";
import styles from "./cenas-agregadas.module.css";
import pessoaisStyles from "./pessoais.module.css";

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

function dataCurta(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const data = new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso);
  if (!Number.isFinite(data.getTime())) return null;
  return new Intl.DateTimeFormat("pt-BR", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(data);
}

function periodoTexto(
  inicio: string | null,
  fim: string | null,
): string | null {
  const a = dataCurta(inicio);
  const b = dataCurta(fim);
  if (a && b && a !== b) return `${a} a ${b}`;
  return a ?? b;
}

export function CenaCapaCapitulo({
  tela,
  parado,
}: {
  tela: Extract<TelaAgregada, { tipo: "capa_capitulo" }>;
  parado: boolean;
}) {
  const { capa, conector, copies, ehVirada, numeroCapitulo, totalCapitulos, papel } = tela;
  const periodo = periodoTexto(capa.inicio, capa.fim);
  const rotuloTrilha =
    capa.trilha === "especialista" ? "Trilha especialista" : "Mentoria";
  // S1: no mentor capa.jovem é sempre null — nunca nomear a jovem.
  const tituloPrincipal =
    papel === "mentor"
      ? totalCapitulos > 1
        ? `Capítulo ${numeroCapitulo}`
        : rotuloTrilha
      : capa.trilha === "especialista"
        ? "Trilha especialista"
        : ehVirada
          ? "Um novo capítulo"
          : "Minha jornada";
  const subtitulo =
    papel === "mentor"
      ? `${rotuloTrilha}${capa.emAndamento ? " em andamento" : ""}`
      : capa.mentor
        ? `com ${capa.mentor}`
        : capa.emAndamento
          ? "em andamento"
          : null;

  return (
    <section
      aria-label={tela.tituloAcessivel}
      className={styles.cena}
      data-virada={ehVirada ? "true" : undefined}
    >
      <div className={`${styles.miolo} ${styles.mioloEsquerda}`}>
        <p className={styles.meta}>
          {totalCapitulos > 1 && (
            <span>
              Capítulo {numeroCapitulo} de {totalCapitulos}
            </span>
          )}
          {periodo && <span>{periodo}</span>}
          {capa.emAndamento && <span>Em andamento</span>}
        </p>

        <h2 className={styles.tituloGrande}>
          <LinhaRevelada parado={parado}>{tituloPrincipal}</LinhaRevelada>
          {subtitulo && (
            <em>
              <LinhaRevelada atraso={0.22} parado={parado}>
                {subtitulo}
              </LinhaRevelada>
            </em>
          )}
        </h2>

        {conector && (
          <div className={styles.conectorInline}>
            <div className={styles.lizaMini} aria-hidden>
              <LizaBlob
                responsivo
                tamanho={48}
                className="size-full min-w-0 min-h-0"
                estado="aberto"
                estatico={parado}
                seguirCursor={false}
              />
            </div>
            <p className={styles.conectorTexto}>{conector.texto}</p>
          </div>
        )}

        {copies.map((copy) => (
          <p key={copy.chave} className={styles.fala}>
            {copy.texto}
          </p>
        ))}
      </div>
    </section>
  );
}

export function CenaNumerosTrilha({
  tela,
  parado,
}: {
  tela: Extract<TelaAgregada, { tipo: "numeros_trilha" }>;
  parado: boolean;
}) {
  const { numeros, trilhaMomento, copies } = tela;
  const sessao = numeros?.sessao ?? trilhaMomento?.sessao ?? false;
  const realizados = numeros?.realizados ?? trilhaMomento?.encontros.length ?? 0;
  const unidade = sessao
    ? realizados === 1
      ? "sessão realizada"
      : "sessões realizadas"
    : realizados === 1
      ? "encontro realizado"
      : "encontros realizados";

  return (
    <section aria-label={tela.tituloAcessivel} className={styles.cena}>
      <div className={styles.miolo}>
        {numeros && (
          <div className="flex flex-col items-center gap-2">
            <ContadorFlip
              valor={numeros.realizados}
              casas={Math.max(2, String(numeros.realizados).length)}
              unidade={
                numeros.total > numeros.realizados
                  ? `${unidade} (de ${numeros.total})`
                  : unidade
              }
              simboloMostrador={sessao ? "ses" : "enc"}
              ariaLabel={`${numeros.realizados} ${unidade}`}
              duracaoMs={1250}
              parado={parado}
            />
            {numeros.duracao && (
              <p className={styles.meta}>
                <span>{duracaoTexto(numeros.duracao)} de caminhada</span>
              </p>
            )}
          </div>
        )}

        {copies.length > 0 && (
          <div className="space-y-2">
            {copies.map((copy) => (
              <p key={copy.chave} className={styles.fala}>
                {copy.texto}
              </p>
            ))}
          </div>
        )}

        {trilhaMomento && trilhaMomento.encontros.length > 0 && (
          <div className={styles.listaScroll} data-scroll-local="">
            <ol className={styles.trilhaLista}>
              {trilhaMomento.encontros.map((encontro) => (
                <li key={encontro.numero} className={styles.trilhaItem}>
                  <span className={styles.trilhaData}>
                    {dataCurta(encontro.data) ?? `#${encontro.numero}`}
                  </span>
                  <span className={styles.trilhaTema}>
                    {encontro.tema ??
                      `${trilhaMomento.sessao ? "Sessão" : "Encontro"} ${encontro.numero}`}
                  </span>
                </li>
              ))}
            </ol>
          </div>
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
          <div className={pessoaisStyles.mensagem}>
            <h2>
              <LinhaRevelada parado={parado}>{principal.texto}</LinhaRevelada>
            </h2>
            {complemento.map((c) => (
              <p key={c.chave}>
                <LinhaRevelada atraso={0.32} parado={parado}>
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

export function CenaSentimentosTemas({
  tela,
  parado,
}: {
  tela: Extract<TelaAgregada, { tipo: "sentimentos" }>;
  parado: boolean;
}) {
  const { sentimentos, copies, papel } = tela;
  const sentimentoRotulo = sentimentos?.sentimentoTop
    ? (SENTIMENTO_ROTULO[sentimentos.sentimentoTop] ?? sentimentos.sentimentoTop)
    : null;

  return (
    <section aria-label={tela.tituloAcessivel} className={styles.cena}>
      <div className={styles.miolo}>
        <h2 className={styles.tituloMedio}>
          <LinhaRevelada parado={parado}>
            {papel === "mentor"
              ? "Como os encontros foram sentidos"
              : "O que marcou as conversas"}
          </LinhaRevelada>
        </h2>

        {sentimentos && (
          <div className={styles.placarLinha}>
            {sentimentos.media != null && (
              <div className={styles.metricaBloco}>
                <span className={styles.metricaNumero}>
                  {sentimentos.media.toFixed(1).replace(".", ",")}
                </span>
                <span className={styles.metricaUnidade}>
                  de 5 em {sentimentos.n}{" "}
                  {sentimentos.n === 1 ? "avaliação" : "avaliações"}
                </span>
              </div>
            )}
            {papel === "jovem" && sentimentos.pctAvanceiSim != null && (
              <div className={styles.metricaBloco}>
                <span className={styles.metricaNumero}>
                  {sentimentos.pctAvanceiSim}%
                </span>
                <span className={styles.metricaUnidade}>sentindo avanço</span>
              </div>
            )}
          </div>
        )}

        {papel === "jovem" && (sentimentoRotulo || sentimentos?.trajetoria) && (
          <p className={styles.meta}>
            {sentimentoRotulo && (
              <span>Sentimento mais presente: {sentimentoRotulo}</span>
            )}
            {sentimentos?.trajetoria && (
              <span>
                Trajetória: {sentimentos.trajetoria.primeiro} →{" "}
                {sentimentos.trajetoria.ultimo}
              </span>
            )}
          </p>
        )}

        {papel === "jovem" && sentimentos && sentimentos.temasTop.length > 0 && (
          <ul aria-label="Temas mais presentes" className={styles.chips}>
            {sentimentos.temasTop.map((tema) => (
              <li key={tema} className={styles.chip}>
                {tema}
              </li>
            ))}
          </ul>
        )}

        {copies.map((copy) => (
          <p key={copy.chave} className={styles.fala}>
            {copy.texto}
          </p>
        ))}
      </div>
    </section>
  );
}

export function CenaRegistrosEditorial({
  tela,
  parado,
}: {
  tela: Extract<TelaAgregada, { tipo: "registros" }>;
  parado: boolean;
}) {
  const { registros } = tela;
  const itens = registros.encontros.flatMap((e) =>
    e.trechos.map((t, idx) => ({
      chave: `${e.numero}-${idx}`,
      numero: e.numero,
      rotulo: t.rotulo,
      texto: t.texto,
    })),
  );
  if (!itens.length) return null;

  return (
    <section aria-label={tela.tituloAcessivel} className={styles.cena}>
      <div className={`${styles.miolo} ${styles.mioloEsquerda}`}>
        <h2 className={styles.tituloMedio}>
          <LinhaRevelada parado={parado}>
            O que ficou registrado
          </LinhaRevelada>
        </h2>
        <div className={styles.listaScroll} data-scroll-local="">
          <div className={styles.registrosLista}>
            {itens.map((item) => (
              <article key={item.chave} className={styles.registroItem}>
                <p className={styles.registroMeta}>
                  {registros.sessao ? "Sessão" : "Encontro"} {item.numero}
                  {item.rotulo ? ` · ${item.rotulo}` : ""}
                </p>
                <p className={styles.registroTexto}>{item.texto}</p>
              </article>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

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
  const pctIni = ini != null && total > 0 ? Math.min(100, (ini / total) * 100) : 0;
  const pctFim = fim != null && total > 0 ? Math.min(100, (fim / total) * 100) : 0;

  return (
    <section
      aria-label={tela.tituloAcessivel}
      className={styles.cena}
      data-competencias="true"
    >
      <div className={styles.miolo}>
        <h2 className={styles.tituloMedio}>
          <LinhaRevelada parado={parado}>
            Competências consolidadas
          </LinhaRevelada>
          <em>
            <LinhaRevelada atraso={0.2} parado={parado}>
              do começo ao momento atual
            </LinhaRevelada>
          </em>
        </h2>

        <div className={styles.placarLinha}>
          {ini != null && (
            <div className={styles.metricaBloco}>
              <span className={styles.metricaNumero}>{ini}</span>
              <span className={styles.metricaUnidade}>
                no início (de {total})
              </span>
            </div>
          )}
          {fim != null && (
            <div className={styles.metricaBloco}>
              <span className={styles.metricaNumero}>{fim}</span>
              <span className={styles.metricaUnidade}>
                agora (de {total})
              </span>
            </div>
          )}
        </div>

        <div className={styles.barrasComp}>
          {ini != null && (
            <div className={styles.linhaComp}>
              <div className={styles.cabecaComp}>
                <span>Início do ciclo</span>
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
                    ease: [0.22, 1, 0.36, 1],
                  }}
                />
              </div>
            </div>
          )}
          {fim != null && (
            <div className={styles.linhaComp}>
              <div className={styles.cabecaComp}>
                <span>Leitura final</span>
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
                    ease: [0.22, 1, 0.36, 1],
                  }}
                />
              </div>
            </div>
          )}
        </div>

        {delta != null && (
          <p className={styles.deltaDestaque}>
            {delta > 0
              ? `+${delta} ${delta === 1 ? "competência" : "competências"} em "já faço bem"`
              : delta === 0
                ? 'Mesmo patamar em "já faço bem"'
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

export function CenaPlanoVisao({
  tela,
  parado,
}: {
  tela: Extract<TelaAgregada, { tipo: "plano" }>;
  parado: boolean;
}) {
  const { plano, papel } = tela;
  const pct =
    plano.total > 0 ? Math.min(100, (plano.atingidas / plano.total) * 100) : 0;

  return (
    <section aria-label={tela.tituloAcessivel} className={styles.cena}>
      <div className={styles.miolo}>
        <h2 className={styles.tituloMedio}>
          <LinhaRevelada parado={parado}>
            {papel === "jovem" && plano.visao
              ? "Visão e metas do plano"
              : "Metas do plano"}
          </LinhaRevelada>
        </h2>

        {plano.total > 0 && (
          <div className={styles.barrasComp}>
            <div className={styles.linhaComp}>
              <div className={styles.cabecaComp}>
                <span>Metas atingidas</span>
                <span className={styles.valorComp}>
                  {plano.atingidas} / {plano.total}
                </span>
              </div>
              <div className={styles.trilhoComp}>
                <motion.div
                  className={styles.preenchimentoComp}
                  initial={{ scaleX: parado ? pct / 100 : 0 }}
                  animate={{ scaleX: pct / 100 }}
                  transition={{
                    duration: parado ? 0 : 0.7,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                />
              </div>
            </div>
          </div>
        )}

        {papel === "jovem" && plano.visao && (
          <div className={styles.visaoBloco}>
            <p className={styles.visaoRotulo}>Declaração de Visão</p>
            <p className={styles.visaoTexto}>“{plano.visao}”</p>
          </div>
        )}

        {plano.lista.length > 0 && (
          <div className={styles.listaScroll} data-scroll-local="">
            <ul className={styles.metasLista}>
              {plano.lista.map((meta, idx) => (
                <li key={`${meta.titulo}-${idx}`} className={styles.metaItem}>
                  <span className={styles.metaPonto} aria-hidden />
                  <span>{meta.titulo}</span>
                </li>
              ))}
            </ul>
          </div>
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
    const restantes = Math.max(0, tela.combinados.total - tela.combinados.feitos);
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
  }, [tela.combinados.feitos, tela.combinados.lista, tela.combinados.total, tela.id]);

  if (itens.length > 0) {
    return (
      <CenaCombinados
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
          <span className={styles.metricaNumero}>{tela.combinados.feitos}</span>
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
  const notaFinal =
    finalMomento && (conector || copies.length > 0)
      ? finalMomento.emAndamento
        ? "Este capítulo segue aberto."
        : "Capítulo concluído."
      : null;

  return (
    <section aria-label={tela.tituloAcessivel} className={pessoaisStyles.cena}>
      <article className={pessoaisStyles.carta}>
        <header className={pessoaisStyles.remetente}>
          <div className={pessoaisStyles.retrato} aria-hidden>
            <LizaBlob
              responsivo
              estado="pronto"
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
          <div className={pessoaisStyles.mensagem}>
            <h2>
              <LinhaRevelada parado={parado}>{titulo}</LinhaRevelada>
            </h2>
            {secundarios.map((texto, i) => (
              <p key={i}>
                <LinhaRevelada atraso={0.3} parado={parado}>
                  {texto}
                </LinhaRevelada>
              </p>
            ))}
            {notaFinal && (
              <p className={pessoaisStyles.fatoQuieto}>{notaFinal}</p>
            )}
          </div>
        </div>
      </article>
    </section>
  );
}
