import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { EncontroRow } from "@/app/(app)/duplas/[id]/encontro-row";
import type { PassoGuia } from "@/lib/ciclo";
import { dt, encAgendado, encRealizado, mkEncontro } from "./helpers";

vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  useRouter: () => ({ refresh: () => {}, push: () => {}, replace: () => {} }),
  usePathname: () => "/duplas/d-1",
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

const AGORA_MS = dt("2025-10-22").getTime();

function renderRow(props: {
  encontro: ReturnType<typeof mkEncontro> | null;
  regularizado?: boolean;
}) {
  return renderToStaticMarkup(
    <EncontroRow
      passo={PASSO_2}
      encontro={props.encontro}
      regularizado={props.regularizado}
      agoraMs={AGORA_MS}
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
}

describe("EncontroRow — estados regularizado por resumo", () => {
  it("passo sem row regularizado exibe badge neutro e suprime Agendar/pendência", () => {
    const html = renderRow({ encontro: null, regularizado: true });

    expect(html).toContain("Regularizado por resumo");
    expect(html).not.toContain("Agendar");
    expect(html).not.toContain("registro pendente");
    expect(html).not.toContain("--brand-lime");
    expect(html).not.toContain("--ok");
    expect(html).not.toContain("—");
  });

  it("limbo regularizado exibe badge neutro, mantém data histórica e suprime Remarcar/Registrar/Não aconteceu", () => {
    const html = renderRow({
      encontro: { ...encAgendado(2, "2025-10-14"), regularizado: true },
    });

    expect(html).toContain("Regularizado por resumo");
    expect(html).toContain("Estava marcado para 14 de out.");
    expect(html).not.toContain("Remarcar");
    expect(html).not.toContain("Não aconteceu");
    expect(html).not.toContain("Registrar");
    expect(html).not.toContain("registro pendente");
    expect(html).not.toContain("--brand-lime");
  });

  it("realizado sem registro mas regularizado usa disco neutro (nunca lime) e suprime registro pendente", () => {
    const html = renderRow({
      encontro: { ...encRealizado(2, "2025-10-14", null), regularizado: true },
    });

    expect(html).toContain("Regularizado por resumo");
    expect(html).toContain("Realizado em 14 de out.");
    expect(html).not.toContain("registro pendente");
    expect(html).not.toContain("border-[var(--warn)]");
    expect(html).not.toContain("bg-[var(--brand-lime)]");
  });

  it("não aconteceu regularizado mantém histórico sem Desfazer nem Remarcar", () => {
    const html = renderRow({
      encontro: {
        ...mkEncontro(2, {
          status: "nao_aconteceu",
          data_hora: dt("2025-10-14").toISOString(),
        }),
        regularizado: true,
      },
    });

    expect(html).toContain("Regularizado por resumo");
    expect(html).toContain("Não aconteceu");
    expect(html).not.toContain("Remarcar");
    expect(html).not.toContain("Desfazer");
  });

  it("agendado futuro mesmo com número regularizado permanece agendado", () => {
    const html = renderRow({
      encontro: { ...encAgendado(2, "2025-10-28"), regularizado: true },
    });

    expect(html).not.toContain("Regularizado por resumo");
    expect(html).toContain("Agendado para 28 de out.");
    expect(html).toContain("Remarcar");
  });

  it("fato real vence: realizado com registro mesmo marcado regularizado continua realizado/registrado", () => {
    const html = renderRow({
      encontro: { ...encRealizado(2, "2025-10-14"), regularizado: true },
    });

    expect(html).not.toContain("Regularizado por resumo");
    expect(html).toContain("bg-[var(--brand-lime)]");
    expect(html).toContain("Registro");
  });
});
