import Link from "next/link";
import { Collapsible } from "@base-ui/react/collapsible";
import { CaretDown } from "@phosphor-icons/react/dist/ssr";
import { EnviarInstrumentoLote } from "@/components/enviar-instrumento-lote";
import {
  InstrumentoEmblema,
  type InstrumentoChave,
} from "@/components/instrumento-icone";
import { Mais } from "@/components/ui/mais";
import { buttonVariants } from "@/components/ui/button";
import type { FormularioSistema } from "@/lib/forms/schema";
import type { InstrumentoDupla } from "@/lib/forms/queries";
import {
  agrupaPorTurma,
  elegiveisLote,
  entregasDoMomento,
  ESTACOES,
  estadoDeEntregas,
  liberaCopia,
  resolveLinhasPainel,
  SISTEMA_DA_ESTACAO,
  type EstacaoChave,
  type LinhaResolvida,
  type PainelJornadaLinha,
} from "@/lib/jornada";
import type { Interacao } from "@/lib/interacoes";
import { turmaCurta } from "@/lib/turma";
import type { CicloEvento } from "@/lib/types";
import { cn } from "@/lib/utils";
import { estado360 } from "./estado-360";
import { LembrarJovem, nomesPendentes } from "./lembrar-jovem";

// Aba "Instrumentos" de /materiais. Staff: quem não respondeu, instrumento
// por instrumento, com o lembrete na própria linha. Mentor: o estado de cada
// jovem dele. O que ainda não abriu fica recolhido numa linha só.

type Papel = "coordenacao" | "supervisor" | "mentor";

export type CardSpec = {
  chave: InstrumentoChave;
  titulo: string;
  descricao: string;
  /** chips do momento do guia (ex.: "1º encontro"). */
  chips: string[];
  /** estação da régua quando o card é um dos 7 — ativa estado/lote. */
  estacao?: EstacaoChave;
  /** formulario.sistema pra "Ver respostas" — avaliacao_encontro e
   *  terceiros não têm página de respostas (o detalhe é por dupla). */
  sistemaForm?: FormularioSistema;
};

/** Os 8 cards da régua — a mesma lista ancora a página por instrumento
 *  /materiais/instrumentos/[chave] (REALIZA-331): o seletor do topo usa
 *  esta ordem e a chave vira o segmento da rota. */
export const CARDS: CardSpec[] = [
  {
    chave: "roda_inicial",
    titulo: ESTACOES.roda_inicial.titulo,
    descricao:
      "Satisfação 1–10 nas 16 áreas da vida: o ponto de partida que a aplicação formal compara.",
    chips: ["1º encontro"],
    estacao: "roda_inicial",
    sistemaForm: "roda_vida",
  },
  {
    chave: "visao",
    titulo: ESTACOES.visao.titulo,
    descricao:
      "5 perguntas pra imaginar o futuro. Vira a Declaração de Visão no topo do PDM.",
    chips: ["Do 1º ao 4º encontro"],
    estacao: "visao",
    sistemaForm: "visao",
  },
  {
    chave: "metas",
    titulo: ESTACOES.metas.titulo,
    descricao:
      "3–5 metas com o porquê de cada uma; a dupla revisa com o modelo SMART.",
    chips: ["2º e 3º encontro"],
    estacao: "metas",
    sistemaForm: "metas",
  },
  {
    chave: "pdm",
    titulo: ESTACOES.pdm.titulo,
    descricao:
      "Documento vivo: Visão no topo e de 3 a 8 metas, cada uma com indicador, prazo e desdobramento sob ela.",
    chips: ["Construir do 1º ao 4º", "Revisar no 9º"],
    estacao: "pdm",
    sistemaForm: "pdm",
  },
  {
    chave: "avaliacao_encontro",
    titulo: ESTACOES.avaliacao_encontro.titulo,
    descricao:
      "Nota de 1 a 5 + comentário depois de cada encontro. O link é criado sozinho quando o encontro é marcado como realizado.",
    chips: ["Todo encontro"],
    estacao: "avaliacao_encontro",
  },
  {
    chave: "roda_formal",
    titulo: ESTACOES.roda_formal.titulo,
    descricao:
      "O jovem refaz as 16 notas e a dupla vê o antes e o depois sobre a leitura inicial.",
    chips: ["Do 12º ao 14º encontro"],
    estacao: "roda_formal",
    sistemaForm: "roda_vida",
  },
  {
    chave: "avaliacao_final_mentorado",
    titulo: "Avaliação Geral - 360º · mentorado(a)",
    descricao:
      "O jovem fecha o ciclo contando como foi a mentoria. A resposta conta como item feito no encerramento da dupla.",
    chips: ["16º encontro"],
    estacao: "avaliacao_360",
    sistemaForm: "avaliacao_final_mentorado",
  },
  {
    chave: "avaliacao_final_mentor",
    titulo: "Avaliação Geral - 360º · mentor(a)",
    descricao:
      "O mentor avalia o programa e a própria experiência, e registra a disponibilidade pro próximo ciclo. Também conta como item feito no encerramento da dupla.",
    chips: ["16º encontro"],
    estacao: "avaliacao_360",
    sistemaForm: "avaliacao_final_mentor",
  },
];

/** Cada jovem do mentor com o que ele já respondeu. */
export type JovemDoMentor = {
  duplaId: string;
  nome: string;
  pausada: boolean;
  /** encontro que o jovem vai viver agora */
  encontro: number;
  instrumentos: InstrumentoDupla[];
  avaliacoes: { feitas: number; realizados: number };
  terceiros: { respondidos: number; total: number };
};

type DuplaInfoInstrumentos = {
  status: string;
  jovemWhatsapp: string | null;
  jovemTemEmail: boolean;
  mentorTemEmail: boolean;
};

const BOTAO = cn(
  buttonVariants({ variant: "outline", size: "sm" }),
  "min-h-11 md:pointer-fine:min-h-9"
);

const fichaDe = (duplaId: string) =>
  `/duplas/${duplaId}?aba=instrumentos#instrumentos`;

const ladoMentor = (c: CardSpec) => c.chave === "avaliacao_final_mentor";

function estadoNaDupla(card: CardSpec, r: LinhaResolvida) {
  return ladoMentor(card)
    ? estado360(r.linha, "mentor", r.encCorrDupla)
    : r.estados[card.estacao!];
}

/** Quem, num instrumento, está atrasado, quem ainda está no prazo e quantos
 *  já responderam. O prazo do guia só vale para o que é do jovem. */
function situacao(card: CardSpec, resolvidas: LinhaResolvida[]) {
  const atrasados: LinhaResolvida[] = [];
  const aguardando: LinhaResolvida[] = [];
  let responderam = 0;
  for (const r of resolvidas) {
    const e = estadoNaDupla(card, r);
    if (e === "trancada") continue;
    if (!ladoMentor(card) && r.atrasadas.has(card.estacao!)) atrasados.push(r);
    else if (e === "respondido") responderam++;
    else aguardando.push(r);
  }
  atrasados.sort((a, b) =>
    a.linha.jovem_nome.localeCompare(b.linha.jovem_nome, "pt-BR")
  );
  return { atrasados, aguardando, responderam };
}

function Gatilho({
  card,
  estado,
}: {
  card: CardSpec;
  estado: React.ReactNode;
}) {
  return (
    <h3>
      <Collapsible.Trigger className="group flex min-h-13 w-full cursor-pointer items-center gap-2.5 rounded-lg py-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <InstrumentoEmblema instrumento={card.chave} />
        <span className="min-w-0 flex-1 text-sm leading-snug">{card.titulo}</span>
        {estado}
        <CaretDown
          size={14}
          aria-hidden
          className="shrink-0 text-muted-foreground transition-transform group-data-[panel-open]:rotate-180"
        />
      </Collapsible.Trigger>
    </h3>
  );
}

const PAINEL = "collapsible-motion [&[hidden]:not([hidden='until-found'])]:hidden";

function PainelStaff({
  cards,
  resolvidas,
  duplasInfo,
  ehCoord,
  envioLiberado,
  nudges,
  meuNome,
}: {
  cards: CardSpec[];
  resolvidas: LinhaResolvida[];
  duplasInfo: Map<string, DuplaInfoInstrumentos>;
  ehCoord: boolean;
  envioLiberado: boolean;
  nudges: Record<string, Interacao>;
  meuNome: string;
}) {
  const linhas = cards
    .map((card) => ({ card, ...situacao(card, resolvidas) }))
    .sort((a, b) => b.atrasados.length - a.atrasados.length);
  const comAtraso = resolvidas.filter((r) => r.atrasadas.size > 0).length;

  return (
    <>
      {comAtraso > 0 ? (
        <p className="flex items-baseline gap-2">
          <span className="text-[1.75rem] leading-none font-semibold tracking-tight tabular-nums text-[var(--warn-text)] sm:text-[2rem]">
            {comAtraso}
          </span>
          <span className="text-sm">
            {comAtraso === 1 ? "jovem com atraso" : "jovens com atraso"}
          </span>
        </p>
      ) : (
        <p className="text-sm text-muted-foreground">Ninguém atrasado.</p>
      )}
      <div className="divide-y divide-border/60 border-t border-border/60">
        {linhas.map(({ card, atrasados, aguardando, responderam }, i) => {
          const sistema = SISTEMA_DA_ESTACAO[card.estacao!];
          const elegiveis =
            ehCoord && sistema && !ladoMentor(card)
              ? elegiveisLote(resolvidas, card.estacao!, duplasInfo).map((d) =>
                  duplasInfo.get(d.duplaId)?.status === "pausada"
                    ? { ...d, detalhe: "pausada" }
                    : d
                )
              : [];
          const recorrente = card.estacao === "avaliacao_encontro";
          return (
            <Collapsible.Root
              key={card.chave}
              render={<article />}
              defaultOpen={i === 0 && atrasados.length > 0}
            >
              <Gatilho
                card={card}
                estado={
                  atrasados.length > 0 ? (
                    <span className="shrink-0 text-base font-semibold tabular-nums text-[var(--warn-text)]">
                      {atrasados.length}{" "}
                      {atrasados.length === 1 ? "atrasado" : "atrasados"}
                    </span>
                  ) : (
                    <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                      {aguardando.length > 0
                        ? `${aguardando.length} aguardando`
                        : "em dia"}
                    </span>
                  )
                }
              />
              <Collapsible.Panel keepMounted className={PAINEL}>
                <div className="space-y-3 px-1 pb-4 sm:pl-10">
                  {atrasados.length > 0 && (
                    <ul className="divide-y divide-border/60">
                      {atrasados.map((r) => (
                        <LinhaAtrasado
                          key={r.linha.dupla_id}
                          r={r}
                          info={duplasInfo.get(r.linha.dupla_id)}
                          nudge={nudges[r.linha.dupla_id]}
                          meuNome={meuNome}
                        />
                      ))}
                    </ul>
                  )}
                  {aguardando.length > 0 && (
                    <p className="text-xs text-muted-foreground">
                      {card.estacao === "avaliacao_360" ? "Aguardando" : "No prazo"}:{" "}
                      {aguardando
                        .map((r) =>
                          ladoMentor(card)
                            ? r.linha.mentor_nome
                            : r.linha.jovem_nome
                        )
                        .join(", ")}
                    </p>
                  )}
                  <p className="text-xs text-muted-foreground">
                    {recorrente
                      ? `${resolvidas.reduce((n, r) => n + r.linha.avaliacoes_encontro.feitas, 0)} de ${resolvidas.reduce((n, r) => n + r.linha.avaliacoes_encontro.realizados, 0)} avaliados`
                      : `${responderam} ${responderam === 1 ? "respondeu" : "responderam"}`}
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    {elegiveis.length > 0 && sistema && (
                      <EnviarInstrumentoLote
                        sistema={sistema}
                        estacaoTitulo={card.titulo}
                        linhas={elegiveis}
                        envioLiberado={envioLiberado}
                        contador={elegiveis.length}
                      />
                    )}
                    <Link
                      href={`/materiais/instrumentos/${card.chave}`}
                      prefetch={false}
                      aria-label={`Abrir ${card.titulo}`}
                      className={BOTAO}
                    >
                      Ver todas as duplas
                    </Link>
                  </div>
                </div>
              </Collapsible.Panel>
            </Collapsible.Root>
          );
        })}
      </div>
    </>
  );
}

function LinhaAtrasado({
  r,
  info,
  nudge,
  meuNome,
}: {
  r: LinhaResolvida;
  info: DuplaInfoInstrumentos | undefined;
  nudge: Interacao | undefined;
  meuNome: string;
}) {
  const { linha } = r;
  const turma = linha.turma ? turmaCurta(linha.turma) : null;
  return (
    <li className="flex items-center gap-2 py-2">
      <Link
        href={fichaDe(linha.dupla_id)}
        prefetch={false}
        className="flex min-h-11 min-w-0 flex-1 flex-col justify-center rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span className="text-sm">{linha.jovem_nome}</span>
        <span className="text-xs text-muted-foreground">
          {[turma, `mentor ${linha.mentor_nome}`, info?.status === "pausada" && "pausada"]
            .filter(Boolean)
            .join(" · ")}
        </span>
      </Link>
      {info?.status === "ativa" && (
        <LembrarJovem
          duplaId={linha.dupla_id}
          jovemNome={linha.jovem_nome}
          telefone={info.jovemWhatsapp}
          pendentes={nomesPendentes(r.atrasadas)}
          nudge={nudge}
          meuNome={meuNome}
        />
      )}
    </li>
  );
}

function estadoDoJovem(card: CardSpec, j: JovemDoMentor) {
  if (card.estacao === "avaliacao_encontro") {
    const { feitas, realizados } = j.avaliacoes;
    return {
      feito: feitas >= realizados,
      texto: `${j.nome}: ${feitas} de ${realizados} avaliados`,
    };
  }
  // o estado do 360º não chega ao mentor
  if (card.estacao === "avaliacao_360")
    return { feito: false, texto: `${j.nome}: estado na ficha` };
  const inst = j.instrumentos.find((i) => i.sistema === card.sistemaForm);
  let entregas = (inst?.entregas ?? []).filter((e) => e.destino === "mentorado");
  if (card.sistemaForm === "roda_vida") {
    entregas = entregasDoMomento(
      entregas,
      card.chave === "roda_inicial" ? "inicial" : "formal"
    );
  }
  const feito = estadoDeEntregas(entregas) === "respondido";
  return { feito, texto: `${j.nome} ${feito ? "respondeu" : "ainda não"}` };
}

function PainelMentor({
  cards,
  jovens,
}: {
  cards: CardSpec[];
  jovens: JovemDoMentor[];
}) {
  if (jovens.length === 0)
    return (
      <ul className="divide-y divide-border/60 border-t border-border/60">
        {cards.map((c) => (
          <li key={c.chave}>
            <LinhaLink card={c} />
          </li>
        ))}
      </ul>
    );
  return (
    <div className="divide-y divide-border/60 border-t border-border/60">
      {cards.map((card) => {
        const alcancados = jovens.filter(
          (j) =>
            card.estacao === "avaliacao_encontro" ||
            j.encontro >= ESTACOES[card.estacao!].encIni
        );
        return (
          <article key={card.chave} className="py-2">
            <h3>
              <Link
                href={`/materiais/instrumentos/${card.chave}`}
                prefetch={false}
                aria-label={`Abrir ${card.titulo}`}
                className="flex min-h-11 items-center gap-2.5 rounded-lg text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <InstrumentoEmblema instrumento={card.chave} />
                {card.titulo}
              </Link>
            </h3>
            <ul className="pl-10">
              {alcancados.map((j) => {
                const { feito, texto } = estadoDoJovem(card, j);
                const ver = feito && card.sistemaForm;
                return (
                  <li key={j.duplaId} className="flex items-center gap-2 py-1">
                    <span
                      className={cn(
                        "min-w-0 flex-1 text-sm",
                        feito && "text-muted-foreground"
                      )}
                    >
                      {texto}
                      {j.pausada && " · pausada"}
                    </span>
                    <Link
                      href={
                        ver
                          ? `/materiais/instrumentos/${card.chave}?dupla=${j.duplaId}`
                          : fichaDe(j.duplaId)
                      }
                      prefetch={false}
                      aria-label={
                        ver
                          ? `Ver a resposta de ${j.nome}`
                          : `Abrir a ficha de ${j.nome}`
                      }
                      className={BOTAO}
                    >
                      {ver ? "Ver" : "Ficha"}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </article>
        );
      })}
    </div>
  );
}

function LinhaLink({ card, apoio }: { card: CardSpec; apoio?: string }) {
  return (
    <Link
      href={`/materiais/instrumentos/${card.chave}`}
      prefetch={false}
      aria-label={`Abrir ${card.titulo}`}
      className="flex min-h-13 items-center gap-2.5 rounded-lg py-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <InstrumentoEmblema instrumento={card.chave} />
      <span className="min-w-0">
        <span className="block text-sm">{card.titulo}</span>
        {apoio && (
          <span className="block text-xs text-muted-foreground">{apoio}</span>
        )}
      </span>
    </Link>
  );
}

export function InstrumentosPrograma({
  papel,
  linhas,
  eventos,
  duplasInfo,
  envioLiberado,
  jovens = [],
  nudges = {},
  meuNome = "",
}: {
  papel: Papel;
  /** as linhas do painel — vazio para o mentor (o painel é da equipe) */
  linhas: PainelJornadaLinha[];
  eventos: CicloEvento[];
  duplasInfo: Map<string, DuplaInfoInstrumentos>;
  envioLiberado: boolean;
  jovens?: JovemDoMentor[];
  /** último lembrete por dupla — o limite de 48h */
  nudges?: Record<string, Interacao>;
  meuNome?: string;
}) {
  const ehCoord = papel === "coordenacao";
  const mentor = papel === "mentor";
  const resolvidas = resolveLinhasPainel(linhas, eventos);
  const grupos = agrupaPorTurma(resolvidas);

  // abre quando alguém do recorte já chegou no encontro do instrumento
  const abriu = (card: CardSpec) => {
    if (card.estacao === "avaliacao_encontro") return true;
    if (mentor)
      return (
        jovens.length === 0 ||
        jovens.some((j) => j.encontro >= ESTACOES[card.estacao!].encIni)
      );
    return (
      resolvidas.length === 0 ||
      resolvidas.some((r) => estadoNaDupla(card, r) !== "trancada")
    );
  };
  const comEstacao = CARDS.filter((c) => c.estacao);
  const abertos = comEstacao.filter(abriu);
  const depois = comEstacao.filter((c) => !abriu(c));
  const respostasDeTerceiros = jovens
    .filter((j) => j.terceiros.total > 0)
    .map((j) => `${j.nome}: ${j.terceiros.respondidos} de ${j.terceiros.total} respostas`);

  return (
    <section aria-labelledby="instrumentos-titulo" className="space-y-4">
      <h2 id="instrumentos-titulo" className="sr-only">
        Instrumentos do programa
      </h2>
      {mentor ? (
        <PainelMentor cards={abertos} jovens={jovens} />
      ) : resolvidas.length > 0 ? (
        <PainelStaff
          cards={abertos}
          resolvidas={resolvidas}
          duplasInfo={duplasInfo}
          ehCoord={ehCoord}
          envioLiberado={envioLiberado}
          nudges={nudges}
          meuNome={meuNome}
        />
      ) : (
        <p className="text-sm text-muted-foreground">
          Sem duplas no escopo ainda.
        </p>
      )}
      <div className="border-t border-border/60">
        {depois.length > 0 && (
          <Mais
            rotulo={`${depois.length} ${depois.length === 1 ? "abre" : "abrem"} mais para a frente`}
          >
            <ul className="divide-y divide-border/60">
              {depois.map((c) => (
                <li key={c.chave}>
                  <LinhaLink
                    card={c}
                    apoio={
                      mentor
                        ? c.chips.join(" · ")
                        : liberaCopia(c.estacao!, grupos, ehCoord ? "abre" : "libera")
                    }
                  />
                </li>
              ))}
            </ul>
          </Mais>
        )}
        <Mais rotulo="Avaliação por terceiros">
          <div className="space-y-2">
            <p className="max-w-prose text-sm leading-relaxed">
              O jovem indica pessoas que o conhecem bem e cada uma responde 2
              perguntas por um link (ou o mentor registra a resposta). Depois o
              jovem recebe um resumo sem nomes.
            </p>
            {respostasDeTerceiros.map((t) => (
              <p key={t} className="text-sm">{t}</p>
            ))}
            {mentor ? (
              jovens.map((j) => (
                <Link key={j.duplaId} href={fichaDe(j.duplaId)} className={cn(BOTAO, "mr-2")}>
                  Ficha de {j.nome}
                </Link>
              ))
            ) : (
              <Link href="/duplas" className={BOTAO}>
                Ver por dupla
              </Link>
            )}
          </div>
        </Mais>
      </div>
      {ehCoord && (
        <p className="text-xs text-muted-foreground">
          As inscrições de matching ficam em{" "}
          <Link href="/formularios" className="underline underline-offset-2 hover:text-foreground">
            Formulários
          </Link>
          .
        </p>
      )}
    </section>
  );
}
