import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { DashboardCoordenacao } from "@/components/dashboard-coordenacao";
import { AgendaSuaSemana } from "@/components/agenda-sua-semana";
import { EncontroRow } from "@/app/(app)/duplas/[id]/encontro-row";
import ChamadosLoading from "@/app/(app)/chamados/loading";
import type { PassoGuia } from "@/lib/ciclo";
import { CICLO_16, dt, encRealizado, mkCronograma, mkRegistro } from "./helpers";

vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  useRouter: () => ({ refresh: () => {}, push: () => {}, replace: () => {} }),
  usePathname: () => "/",
}));

const PASSO_2: PassoGuia = {
  id: "ev-2",
  numero: 2,
  titulo: "Construindo metas",
  data: "2025-10-14",
  fase: "Fase 1",
  instrumentos: [],
  observacao: null,
};

describe("Onda 2 Staff — DashboardCoordenacao, AgendaSuaSemana, EncontroRow e Chamados", () => {
  it("DashboardCoordenacao renderiza {termo} no topo absoluto antes de <header>", () => {
    const html = renderToStaticMarkup(
      <DashboardCoordenacao
        duplas={[]}
        eventos={CICLO_16}
        cronogramas={[mkCronograma()]}
        agora="2025-10-15T12:00:00Z"
        interacoes={{}}
        meuNome="Marina"
        termo={<div data-testid="banner-topo">Banner topo</div>}
      />
    );

    const idxBanner = html.indexOf("Banner topo");
    const idxHeader = html.indexOf("Olá, Marina");
    expect(idxBanner).toBeGreaterThan(-1);
    expect(idxHeader).toBeGreaterThan(idxBanner);
    expect(html).toContain('data-mobile-flat="section"');
  });

  it("AgendaSuaSemana gera 7 células com aria-label completo e largura touch acessível", () => {
    const html = renderToStaticMarkup(
      <AgendaSuaSemana itens={[]} hoje="2025-10-15" />
    );

    expect(html).toContain("min-w-14");
    expect(html).toContain("segunda-feira");
    expect(html).toContain("domingo");
    expect(html).toContain("Abrir o dia no calendário");
  });

  it("EncontroRow exibe a copy atualizada de data divergente e registro posterior", () => {
    const enc = {
      ...encRealizado(
        2,
        "2025-10-14",
        mkRegistro({ created_at: "2025-10-22T12:00:00Z" })
      ),
      realizado_em: dt("2025-10-16").toISOString(),
    };

    const html = renderToStaticMarkup(
      <EncontroRow
        passo={PASSO_2}
        encontro={enc}
        agoraMs={dt("2025-10-22").getTime()}
        duplaId="d-1"
        souMentor={true}
        podeEditar={true}
        podeMarcar={true}
        ativa={true}
        souCoord={false}
        autorId="m-1"
        podeAnexar={true}
        podeRemoverAnexos={false}
        anexos={[]}
        materiais={[]}
        combinados={[]}
        combinadosPendentes={[]}
        nota={null}
        combinadosDoNumero={[]}
        combinadosAnteriores={[]}
        apoioDestinos={[]}
        linkAvaliacao={null}
        estrelaJovem={null}
        piso="2025-10-01"
        ehEsp={false}
        urlBase="http://localhost:3000"
        jovemNome="Jovem"
        jovemWhatsapp={null}
        jornadaViva={true}
      />
    );

    expect(html).toContain("aconteceu em");
    expect(html).toContain("registrado depois");
    expect(html).not.toContain("de fato em");
    expect(html).not.toContain("registro tardio");
  });

  it("chamados/loading.tsx renderiza skeleton fiel sem card fechado no mobile", () => {
    const html = renderToStaticMarkup(<ChamadosLoading />);
    expect(html).toContain('role="status"');
    expect(html).toContain("max-sm:divide-y");
  });
});
