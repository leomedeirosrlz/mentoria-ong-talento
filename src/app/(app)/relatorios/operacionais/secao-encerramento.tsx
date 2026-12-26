import Link from "next/link";
import { CaretDown } from "@phosphor-icons/react/dist/ssr";
import { Collapsible } from "@base-ui/react/collapsible";
import {
  eventosDoCronograma,
  formatDiaMes,
  passosRealizadosDe,
  totalDaTrilha,
} from "@/lib/ciclo";
import { situacaoDaDupla, SITUACAO_DUPLA_LABEL } from "@/lib/dupla-desfecho";
import {
  encerramentoDecidido,
} from "@/lib/encerramento";
import { turmaDaDupla, turmaLonga } from "@/lib/turma";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { CicloEvento, Cronograma } from "@/lib/types";
import {
  CHECKLIST_CURTO,
  fichaRitoHref,
  type ItemEncerramento,
  type ResumoEncerramento,
} from "@/lib/relatorios/operacional";
import { ENCERRAMENTO_TIPO_LABEL } from "@/lib/relatorios/dados";
import type { LinhaEncerramento } from "@/lib/relatorios/csv";
import { Placar } from "@/components/ui/placar";
import { Barras } from "./barras";
import { DuplaLinha, type TomSituacao } from "@/components/dupla-linha";
import { DuplaLinhaMenu } from "@/components/dupla-linha-menu";
import { RelatorioSecaoTopo, RelatorioTabela } from "./relatorio-secao";

// Seção "Encerramentos" (REALIZA-389): o resumo responde "quantos ritos
// esperam decisão da coordenação e o que falta neles"; a fila leva direto
// ao passo do rito na ficha. A tabela do export fica embaixo, colapsada —
// as mesmas linhas que o CSV baixa.

const COLAPSIVEL_PANEL =
  "h-[var(--collapsible-panel-height)] overflow-hidden transition-[height] duration-150 data-ending-style:h-0 data-starting-style:h-0 [&[hidden]:not([hidden='until-found'])]:hidden";

export function SecaoEncerramento({
  resumo,
  linhas,
  csvHref,
  eventos,
  crons,
}: {
  resumo: ResumoEncerramento;
  /** linhas do CSV já no recorte — a prévia colapsada lê daqui */
  linhas: LinhaEncerramento[];
  csvHref: string;
  eventos: CicloEvento[];
  crons: readonly Pick<Cronograma, "id" | "nome" | "turma">[];
}) {
  const decididos = resumo.concluidas + resumo.encerradas;

  return (
    <section className="space-y-4">
      <RelatorioSecaoTopo
        titulo="Encerramentos"
        descricao="O fechamento de cada dupla: o que já foi decidido, o que espera a coordenação e o que ainda falta fazer em cada uma."
        csvHref={csvHref}
      />

      {resumo.total === 0 ? (
        <p className="rounded-xl bg-card px-4 py-6 text-sm text-muted-foreground shadow-[var(--shadow-border)]">
          Nenhuma dupla em encerramento com esses filtros.
        </p>
      ) : (
        <>
          <div>
            <Placar
              rotulo="Ritos de encerramento"
              itens={[
                { id: "pendentes", n: resumo.pendentes.length, rotulo: "sem decisão", tom: "atencao", href: "#fila" },
                { id: "espera", n: resumo.maisAntigoDias ?? 0, rotulo: "dias o mais antigo" },
                { id: "decididos", n: decididos, rotulo: "decididos" },
              ]}
            />
            {decididos > 0 && (
              <p className="mt-2 text-sm text-muted-foreground">
                {resumo.concluidas} {resumo.concluidas === 1 ? "concluída" : "concluídas"} e{" "}
                {resumo.encerradas} {resumo.encerradas === 1 ? "encerrada" : "encerradas"}.
              </p>
            )}
          </div>

          {resumo.faltantes.length > 0 && (
            <Barras
              titulo={`O que mais falta: ${CHECKLIST_CURTO[[...resumo.faltantes].sort((a, b) => b.n - a.n)[0].key]}`}
              itens={resumo.faltantes.map((f) => ({ rotulo: CHECKLIST_CURTO[f.key], n: f.n }))}
            />
          )}

          {/* a fila: ritos sem decisão, mais antigos primeiro */}
          {resumo.pendentes.length > 0 && (
            <div id="fila" className="scroll-mt-4">
              <h2 className="mb-2 text-lg font-semibold tracking-tight">
                A concluir ({resumo.pendentes.length})
              </h2>
              <div className="@container">
                <ul
                  key={resumo.pendentes.map((i) => i.enc.id).join("|")}
                  className="space-y-3 @4xl:space-y-0 @4xl:divide-y @4xl:divide-border/60 @4xl:overflow-hidden @4xl:rounded-xl @4xl:bg-card @4xl:shadow-[var(--shadow-border)]"
                >
                  {resumo.pendentes.map((item, i) => (
                    <li key={item.enc.id}>
                      <LinhaRito
                        item={item}
                        eventos={eventos}
                        crons={crons}
                        i={i}
                      />
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {/* o histórico: decisões já registradas, colapsadas */}
          {resumo.decididos.length > 0 && (
            <Collapsible.Root>
              <Collapsible.Trigger className="group flex min-h-11 w-full cursor-pointer items-center gap-1.5 rounded-lg py-2 text-left text-sm font-semibold text-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                Decididos ({resumo.decididos.length})
                <CaretDown
                  size={14}
                  aria-hidden
                  className="text-muted-foreground transition-transform group-data-[panel-open]:rotate-180"
                />
              </Collapsible.Trigger>
              <Collapsible.Panel hiddenUntilFound className={COLAPSIVEL_PANEL}>
                <div className="@container">
                  <ul
                    key={resumo.decididos.map((i) => i.enc.id).join("|")}
                    className="space-y-3 @4xl:space-y-0 @4xl:divide-y @4xl:divide-border/60 @4xl:overflow-hidden @4xl:rounded-xl @4xl:bg-card @4xl:shadow-[var(--shadow-border)]"
                  >
                    {resumo.decididos.map((item, i) => (
                      <li key={item.enc.id}>
                        <LinhaRito
                          item={item}
                          eventos={eventos}
                          crons={crons}
                          i={i}
                        />
                      </li>
                    ))}
                  </ul>
                </div>
              </Collapsible.Panel>
            </Collapsible.Root>
          )}
        </>
      )}

      {/* a tabela do export, colapsada */}
      <Collapsible.Root>
        <Collapsible.Trigger className="group flex min-h-11 w-full cursor-pointer items-center gap-1.5 rounded-lg py-2 text-left text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          Prévia do export ({linhas.length}{" "}
          {linhas.length === 1 ? "linha" : "linhas"})
          <CaretDown
            size={14}
            aria-hidden
            className="transition-transform group-data-[panel-open]:rotate-180"
          />
        </Collapsible.Trigger>
        <Collapsible.Panel hiddenUntilFound className={COLAPSIVEL_PANEL}>
          <RelatorioTabela
            colunas={[
              "Mentor",
              "Mentorado",
              "Tipo",
              "Checklist",
              "Decidido por",
              "Resumo",
              "Criado em",
            ]}
            linhas={linhas.map((l) => [
              l.mentor,
              l.mentorado,
              l.tipo,
              l.checklist,
              l.decidido_por || "—",
              l.resumo_jornada,
              formatDiaMes(l.created_at),
            ])}
          />
        </Collapsible.Panel>
      </Collapsible.Root>
    </section>
  );
}

function LinhaRito({
  item,
  eventos,
  crons,
  i,
}: {
  item: ItemEncerramento;
  eventos: CicloEvento[];
  crons: readonly Pick<Cronograma, "id" | "nome" | "turma">[];
  i: number;
}) {
  const { enc, dupla: d, feitos, total, faltantes, diasAberto } = item;
  const decidido = encerramentoDecidido(enc);

  // sem a dupla carregada o rito vira linha de fato (o CSV a cobre) — sem
  // ficha não há linha canônica pra montar
  if (!d) return null;

  const situacao: { rotulo: string; tom: TomSituacao } = decidido
    ? {
        rotulo:
          (ENCERRAMENTO_TIPO_LABEL[enc.tipo] ?? enc.tipo).replace(
            /^./,
            (c) => c.toUpperCase()
          ),
        tom: "pausa",
      }
    : { rotulo: "Rito pendente", tom: "atencao" };
  const turma = turmaDaDupla(d, crons);
  const meta = [
    turma ? turmaLonga(turma) : null,
    `aberto em ${formatDiaMes(enc.created_at)}`,
  ]
    .filter(Boolean)
    .join(" · ");
  const decisorNome = enc.decidido?.nome_social ?? enc.decidido?.nome;
  const motivo = decidido
    ? [
        decisorNome ? `decidido por ${decisorNome}` : "sem decisor registrado",
        `checklist ${feitos} de ${total}`,
        enc.resumo_jornada ? "resumo gravado" : "sem resumo da jornada",
      ].join(" · ")
    : [
        `checklist ${feitos} de ${total}`,
        faltantes.length > 0
          ? `falta: ${faltantes.map((k) => CHECKLIST_CURTO[k]).join(", ")}`
          : "completo, falta decidir",
      ].join(" · ");

  return (
    <DuplaLinha
      i={i}
      mentor={d.mentor}
      mentorado={d.mentorado}
      situacao={situacao}
      meta={meta}
      motivo={motivo}
      progresso={{
        total: totalDaTrilha(
          d.trilha,
          eventosDoCronograma(eventos, d.cronograma_id)
        ),
        realizados: passosRealizadosDe(d),
        sessao: d.trilha === "especialista",
        esperado: null,
        legenda: SITUACAO_DUPLA_LABEL[situacaoDaDupla(d)].toLowerCase(),
      }}
      nota={
        decidido ? null : (
          <span
            className="whitespace-nowrap text-xs tabular-nums text-muted-foreground"
            title="Há quanto tempo o encerramento foi aberto"
          >
            {diasAberto === 0
              ? "aberto hoje"
              : diasAberto === 1
                ? "há 1 dia"
                : `há ${diasAberto} dias`}
          </span>
        )
      }
      acao={
        decidido ? null : (
          <Link
            href={fichaRitoHref(d, eventos)}
            className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
          >
            Concluir rito
          </Link>
        )
      }
      menu={<DuplaLinhaMenu dupla={d} editar formulario remanejar />}
      fichaHref={fichaRitoHref(d, eventos)}
      fichaNome={(d.mentorado.nome_social ?? d.mentorado.nome).split(" ")[0]}
    />
  );
}
