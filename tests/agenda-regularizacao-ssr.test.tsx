import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { AgendaCalendario } from "@/components/agenda-calendario";
import { AgendaPorMentorado } from "@/components/agenda-por-mentorado";
import { MentorHome } from "@/components/mentor-home";
import {
  CICLO_16,
  CRON_T1,
  dt,
  encAgendado,
  encRealizado,
  mkCronograma,
  mkDupla,
  mkProfile,
} from "./helpers";

vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  useRouter: () => ({ refresh: () => {}, push: () => {}, replace: () => {} }),
  usePathname: () => "/agenda",
}));

vi.mock("@/lib/queries", () => ({
  getRoteirosPlanos: async () => [],
}));

const numerosCiclo = CICLO_16.filter((e) => e.tipo === "encontro").map((e) => e.numero!);
const HOJE = "2026-02-01";
const duplaRegularizada = mkDupla({
  iniciada_em: "2025-10-01",
  regularizacao: { numeros: numerosCiclo, anulada_em: null },
  encontros: [],
});

describe("regularização total — copy dos consumidores", () => {
  it("AgendaPorMentorado não transforma supressão operacional em jornada completa", () => {
    const html = renderToStaticMarkup(
      <AgendaPorMentorado
        duplas={[duplaRegularizada]}
        trilhas={{}}
        solicitacoes={{}}
        especialistas={[]}
        eventos={CICLO_16}
        cronogramas={[mkCronograma()]}
        nudges={{}}
        encerramentosPendentes={[]}
        itensSemana={[]}
        meuNome="Mentora"
        hoje={HOJE}
        agora={dt(HOJE).getTime()}
      />
    );

    expect(html).not.toContain("Jornada completa");
    expect(html).toContain("Sem encontros a agendar agora");
    expect(html).toContain("regularizados por resumo");
  });

  it("MentorHome não conta passos regularizados como encontros concluídos", async () => {
    const element = await MentorHome({
      duplas: [duplaRegularizada],
      eventos: CICLO_16,
      espEventos: [],
      cronogramas: [mkCronograma()],
      materiais: [],
      me: mkProfile(),
      termo: null,
    });
    const html = renderToStaticMarkup(element);

    expect(html).not.toContain("16 encontros concluídos");
    expect(html).not.toContain("sessões concluídas");
    expect(html).not.toContain("º encontro ainda não agendado");
    expect(html).toContain("Sem encontros a agendar agora");
    expect(html).toContain(
      "fechado por resumo com a coordenação (sem contar como encontro realizado)"
    );
  });

  it("AgendaPorMentorado com regularização parcial exibe selo neutro sem contar como realizado", () => {
    const parcial = mkDupla({
      iniciada_em: "2025-10-01",
      regularizacao: { numeros: [2], anulada_em: null },
      encontros: [encRealizado(1, "2025-10-07")],
    });
    const html = renderToStaticMarkup(
      <AgendaPorMentorado
        duplas={[parcial]}
        trilhas={{}}
        solicitacoes={{}}
        especialistas={[]}
        eventos={CICLO_16}
        cronogramas={[mkCronograma()]}
        nudges={{}}
        encerramentosPendentes={[]}
        itensSemana={[]}
        meuNome="Mentora"
        hoje="2025-10-15"
        agora={dt("2025-10-15").getTime()}
      />
    );

    expect(html).toContain("1 de 16 encontros feitos");
    expect(html).toContain("Regularizado por resumo (1)");
    expect(html).toContain("não conta como encontro realizado");
  });

  it("AgendaCalendario exibe estado neutro regularizado por resumo sem cobrar registro ou inflar realizado", () => {
    const limboRegularizado = encAgendado(2, "2025-10-14");
    const dupla = mkDupla({
      iniciada_em: "2025-10-01",
      regularizacao: { numeros: [1, 2], anulada_em: null },
      encontros: [
        encRealizado(3, "2025-10-21"),
        limboRegularizado,
      ],
    });
    const html = renderToStaticMarkup(
      <AgendaCalendario
        eventos={CICLO_16}
        cronogramas={[mkCronograma({ id: CRON_T1 })]}
        hoje="2025-10-22"
        semanaId="ev-1"
        diaInicial="2025-10-14"
        janelaInicial="mes"
        duplas={[dupla]}
        role="mentor_dpp"
      />
    );

    expect(html).toContain("regularizado por resumo");
    expect(html).not.toContain("1º encontro previsto para esta semana, pendente");
    expect(html).toContain("1º encontro previsto para esta semana, regularizado por resumo");
    expect(html).not.toContain("2º encontro · agendado, 14/10 às 12:00");
    expect(html).toContain("2º encontro · regularizado por resumo");
    expect(html).not.toContain("Remarcar encontro");
  });
});
