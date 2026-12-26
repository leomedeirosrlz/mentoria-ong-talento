import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { getCicloEventos, getCronogramas, getMe } from "@/lib/queries";
import { getVinculosCronogramas } from "@/lib/queries-cronogramas";
import { demoAtivo } from "@/lib/demo/mode";
import {
  eventoDaSemana,
  eventosDoCronograma,
  formatDiaMes,
  rotuloCronograma,
  toDateStr,
} from "@/lib/ciclo";
import { turmaLonga } from "@/lib/turma";
import { VoltarLink } from "@/components/voltar-link";
import { linhaDadosTurma } from "@/components/turma-card";
import { Mais } from "@/components/ui/mais";
import {
  CronogramaAcoes,
  CronogramaDuplas,
  CronogramaEventos,
} from "@/components/cronograma-editor";
import { StatusBadge } from "@/components/cronograma-status-badge";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const cronograma = (await getCronogramas()).find((c) => c.id === id);
  // "Turma 1 · Calendário oficial" — a forma narrativa (rotuloCronograma já
  // passa pela gramática canônica, nunca o cru "T1 · 2026/2027")
  return { title: cronograma ? rotuloCronograma(cronograma) : "Turma" };
}

export default async function TurmaPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const me = await getMe();
  if (me?.role !== "coordenacao") redirect("/");

  const [cronogramas, eventos, vinculos, demo] = await Promise.all([
    getCronogramas(),
    getCicloEventos(),
    getVinculosCronogramas(),
    demoAtivo(),
  ]);
  const cronograma = cronogramas.find((c) => c.id === id);
  if (!cronograma) notFound();

  // o recorte é sempre por cronograma_id — a agenda e o semáforo medem a
  // dupla contra o calendário DELA; a lista global nunca se mistura
  const evs = eventosDoCronograma(eventos, id);
  const vinc = vinculos.filter((v) => v.cronogramaId === id);
  const vivas = vinc.filter(
    (v) => v.status === "ativa" || v.status === "pausada"
  ).length;
  const encontros = evs.filter((e) => e.tipo === "encontro").length;
  // a semana já vem em destaque acima: sai da linha de dados
  const dados = linhaDadosTurma(cronograma, evs, new Date())
    .split(" · ")
    .filter((parte) => !parte.startsWith("Semana"))
    .join(" · ");
  const atual =
    cronograma.status === "ativo" ? eventoDaSemana(evs, new Date()) : null;
  const semana = atual?.numero ?? null;

  return (
    <div className="space-y-6">
      <VoltarLink fallback="/turmas" />

      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[1.75rem] leading-tight font-semibold tracking-tight sm:text-[2rem]">
            {turmaLonga(cronograma.turma)}
            <StatusBadge status={cronograma.status} />
          </h1>
          {semana != null && (
            <p className="mt-2 text-lg font-semibold tracking-tight">
              Semana do encontro {semana}
            </p>
          )}
          <p className="mt-1 text-sm text-muted-foreground">
            {dados}
          </p>
          <p className="text-sm text-muted-foreground">
            {cronograma.inicio_em
              ? `${formatDiaMes(cronograma.inicio_em).slice(0, 5)} a ${cronograma.fim_em ? formatDiaMes(cronograma.fim_em).slice(0, 5) : "definir"}`
              : "sem datas definidas"}
            {` · ${encontros} ${encontros === 1 ? "encontro oficial" : "encontros oficiais"}`}
            {vinc.length === 0 && " · nenhuma dupla"}
          </p>
        </div>
        <CronogramaAcoes
          cronograma={cronograma}
          vinculadas={vivas}
          totalVinculos={vinc.length}
          readOnly={demo}
        />
      </header>

      {demo && (
        <p className="rounded-lg bg-muted/60 px-4 py-2.5 text-sm text-muted-foreground">
          Modo demonstração: este cronograma é só leitura.
        </p>
      )}

      {vinc.length > 0 && (
        <Mais
          rotulo="Duplas deste calendário"
          resumo={vinc.length}
        >
          <CronogramaDuplas vinculos={vinc} />
        </Mais>
      )}
      <CronogramaEventos
        cronograma={cronograma}
        eventos={evs}
        vinculadas={vivas}
        readOnly={demo}
        hoje={cronograma.status === "ativo" ? toDateStr(new Date()) : undefined}
        atualId={atual?.id}
      />
    </div>
  );
}
