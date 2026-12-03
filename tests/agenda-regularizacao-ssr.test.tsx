import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { AgendaPorMentorado } from "@/components/agenda-por-mentorado";
import { MentorHome } from "@/components/mentor-home";
import { CICLO_16, dt, mkCronograma, mkDupla, mkProfile } from "./helpers";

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
    expect(html).toContain("regularizados por resumo, sem virar encontros realizados");
  });
});
