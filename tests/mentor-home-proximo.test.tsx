import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { InstrumentoEsperando } from "@/components/ficha-agora";
import { MentorHome } from "@/components/mentor-home";
import type { InstrumentoDupla } from "@/lib/forms/queries";
import type { Encontro, Material } from "@/lib/types";
import {
  CICLO_16,
  encAgendado,
  encRealizado,
  mkCronograma,
  mkDupla,
  mkProfile,
} from "./helpers";

vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  useRouter: () => ({ refresh: () => {}, push: () => {}, replace: () => {} }),
  usePathname: () => "/",
}));

vi.mock("@/lib/queries", () => ({ getRoteirosPlanos: async () => [] }));

const AGORA = new Date("2026-02-01T19:00:00Z");
const daqui = (minutos: number) =>
  new Date(AGORA.getTime() + minutos * 60_000).toISOString();

beforeEach(() => vi.useFakeTimers({ now: AGORA, toFake: ["Date"] }));
afterEach(() => vi.useRealTimers());

const antigo = () => ({
  ...encRealizado(2, "2026-01-10"),
  registro: null,
});
const quarto = (minutos: number): Encontro => ({
  ...encAgendado(4, "2026-02-01"),
  data_hora: daqui(minutos),
  duracao_min: 60,
  link: "https://meet.example/sala",
});

async function home(encontros: Encontro[], materiais: Material[] = []) {
  const dupla = mkDupla({ iniciada_em: "2025-10-01", encontros });
  const element = await MentorHome({
    duplas: [dupla],
    eventos: CICLO_16,
    cronogramas: [mkCronograma()],
    materiais,
    me: mkProfile(),
  });
  return { dupla, html: renderToStaticMarkup(element) };
}

describe("Início do mentor — o próximo encontro nunca some", () => {
  it("registro pendente e encontro futuro aparecem juntos", async () => {
    const velho = antigo();
    const { dupla, html } = await home([velho, quarto(48 * 60)]);
    expect(html).toContain(`/duplas/${dupla.id}/registrar/${velho.id}`);
    expect(html).toContain("Próximo marcado:");
    expect(html).not.toContain("Entrar na chamada");
  });

  it("duas pendências viram um número só, e o botão abre a mais antiga", async () => {
    const segundo = antigo();
    const terceiro = { ...encRealizado(3, "2026-01-17"), registro: null };
    const { dupla, html } = await home([terceiro, segundo]);
    expect(html).toContain("Falta registrar 2 encontros");
    expect(html).toContain(`/duplas/${dupla.id}/registrar/${segundo.id}`);
    expect(html).not.toContain(`/duplas/${dupla.id}/registrar/${terceiro.id}`);
  });

  it("chamada no ar: entrar, registrar o de agora e o antigo à parte", async () => {
    const velho = antigo();
    const atual = quarto(-10);
    const { dupla, html } = await home([velho, atual]);
    expect(html).toContain("Entrar na chamada");
    expect(html).toContain("Já terminou? Registrar");
    expect(html).toContain(`/duplas/${dupla.id}/registrar/${atual.id}`);
    expect(html).toContain("Também falta o registro do 2º encontro.");
    expect(html.indexOf("Entrar na chamada")).toBeLessThan(
      html.indexOf("Também falta o registro")
    );
  });

  it("sem plano mostra os materiais, e o documento sabe voltar", async () => {
    const material = {
      id: "m1",
      titulo: "Guia do encontro",
      path: "doc:guia",
      url: null,
      audiencias: ["mentor_dpp"],
      audiencia: "mentor_dpp",
      encontro_numero: 4,
      encontros: [4],
    } as unknown as Material;
    const { dupla, html } = await home([quarto(48 * 60)], [material]);
    expect(html).toContain("Roteiro e materiais do 4º encontro");
    expect(html).toContain(`?dupla=${dupla.id}`);
  });
});

describe("InstrumentoEsperando", () => {
  const instrumento = (
    titulo: string,
    destino: "mentor" | "mentorado",
    status: "pendente" | "respondido" = "pendente"
  ) =>
    ({ titulo, entregas: [{ destino, status }] }) as unknown as InstrumentoDupla;
  const linha = (instrumentos: InstrumentoDupla[]) =>
    renderToStaticMarkup(
      <InstrumentoEsperando
        duplaId="d1"
        instrumentos={instrumentos}
        mentor="Carlos"
        mentorado="Bia"
        souMentor
      />
    );

  it("some quando ninguém deve resposta", () => {
    expect(linha([instrumento("Roda da vida", "mentor", "respondido")])).toBe("");
  });

  it("diz quem precisa responder, ou quantos esperam", () => {
    expect(linha([instrumento("Roda da vida", "mentor")])).toContain(
      "Falta você responder: Roda da vida."
    );
    expect(linha([instrumento("Roda da vida", "mentorado")])).toContain(
      "Falta Bia responder: Roda da vida."
    );
    expect(
      linha([instrumento("A", "mentor"), instrumento("B", "mentorado")])
    ).toContain("2 instrumentos esperando resposta.");
  });
});
