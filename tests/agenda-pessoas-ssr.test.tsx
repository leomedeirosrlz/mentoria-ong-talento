import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { AgendaCalendario } from "@/components/agenda-calendario";
import { PessoasListas } from "@/components/pessoas-listas";
import { getDemoData } from "@/lib/demo/data";

vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  useRouter: () => ({}),
  useSearchParams: () => new URLSearchParams("cat=especialistas&trilha=dpp&busca=Ana"),
}));

it("preserva o estado vazio do calendário sem inventar uma data", () => {
  const html = renderToStaticMarkup(
    <AgendaCalendario eventos={[]} hoje="2026-12-02" semanaId={null}
      diaInicial={null} duplas={[]} role="mentor_dpp" />
  );
  expect(html).toBe("");
});

it.each(["encontro", "remarcação"])("avisa quando a data do item é inválida: %s", (tipo) => {
  const demo = getDemoData();
  const dupla = demo.duplas.find((d) => d.status === "ativa" && d.encontros.length)!;
  const encontro = { ...dupla.encontros[0], status: "agendado" as const };
  encontro.data_hora = tipo === "encontro" ? "inválida" : "2026-12-02T12:00:00Z";
  encontro.remarcacoes = tipo === "remarcação" ? [{
    id: "rem", encontro_id: encontro.id, dupla_id: dupla.id, numero: encontro.numero,
    data_anterior: "inválida", data_nova: encontro.data_hora, motivo: null,
    created_by: null, created_at: "2026-12-01T12:00:00Z",
  }] : [];
  const html = renderToStaticMarkup(
    <AgendaCalendario eventos={[{ ...demo.cicloEventos[0], tipo: "etapa_preparacao",
      data: null, data_fim: null, titulo: "Etapa sem data" }]} hoje="2026-12-02"
      semanaId={null} diaInicial={null} duplas={[{ ...dupla, encontros: [encontro] }]}
      role="coordenacao" />
  );
  expect(html).toContain("Etapa sem data");
  expect(html).toContain("com data inválida");
});

it("entrega a busca do link já no HTML do diretório, antes da hidratação", () => {
  const html = renderToStaticMarkup(
    <PessoasListas pessoas={[]} mentorados={[]} comDupla={[]} comQualquerDupla={[]}
      duplaVivaPorMentorado={{}} mentorProfiles={{}} contagemPorMentor={{}}
      disponivelDesde={{}} assinaturas={{}} souCoord={false} />
  );
  expect(html).toContain('value="Ana"');
  expect(html).toMatch(/aria-pressed="true"[^>]*>Especialistas/);
});
