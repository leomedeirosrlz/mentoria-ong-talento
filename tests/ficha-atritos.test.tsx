import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { DuplaMaisMenu } from "@/app/(app)/duplas/[id]/mais-menu";
import { hrefVoltarPraFicha } from "@/app/(app)/duplas/[id]/ficha-abas";
import { proximoNumeroLivre } from "@/lib/mentor-proximo";
import { CICLO_16, encAgendado, encRealizado, mkDupla } from "./helpers";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: () => {}, push: () => {} }),
  usePathname: () => "/duplas/d1",
  useSearchParams: () => new URLSearchParams(),
}));

describe("ficha — com um encontro marcado", () => {
  const menu = renderToStaticMarkup(
    <DuplaMaisMenu
      duplaId="d1"
      primarioPresente={false}
      remarcar={{ numero: 3, atual: encAgendado(3, "2026-02-10"), item: "Remarcar 3º encontro" }}
      agendar={{ numero: 4, atual: null, item: "Agendar outro encontro", semDestaque: true }}
    />
  );

  it("remarcar e agendar outro ficam no Mais, sem virar o botão", () => {
    expect(menu).toContain("Mais");
    expect(menu).not.toContain("Remarcar 3º encontro");
    expect(menu).not.toContain("Agendar outro encontro");
  });

  it("o outro é o primeiro número livre, sem pular buraco", () => {
    const dupla = mkDupla({
      encontros: [encRealizado(1, "2026-01-05"), encAgendado(3, "2026-02-10")],
    });
    expect(proximoNumeroLivre(dupla, CICLO_16, 16)).toBe(2);
  });
});

describe("voltar para a dupla", () => {
  it("com o encontro de origem, volta pra Encontros naquele ponto", () => {
    expect(hrefVoltarPraFicha("d1", "e-3")).toBe("/duplas/d1?aba=encontros#encontro-e-3");
  });

  it("sem origem, ou com lixo na URL, volta pra ficha", () => {
    expect(hrefVoltarPraFicha("d1")).toBe("/duplas/d1");
    expect(hrefVoltarPraFicha("d1", "x#y?z")).toBe("/duplas/d1");
  });
});
