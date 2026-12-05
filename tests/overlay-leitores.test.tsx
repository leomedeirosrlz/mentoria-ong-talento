import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { AgendaEspecialista } from "@/components/agenda-especialista";
import { lembreteDaDupla } from "@/components/agenda-partes";
import { encontroPendente } from "@/lib/acao-lembrete";
import { contextoDuplaAux, itensConsolidados } from "@/lib/agenda-auxiliar";
import {
  numerosDaSemana,
  paraAcompanhar,
  resumosPorCronograma,
} from "@/lib/agenda-coordenacao";
import { montarResumoDupla } from "@/lib/dupla-resumo";
import {
  CICLO_16,
  ESP_5,
  dt,
  encAgendado,
  encRealizado,
  mkCronograma,
  mkDupla,
} from "./helpers";

vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  useRouter: () => ({ refresh: () => {}, push: () => {}, replace: () => {} }),
  usePathname: () => "/agenda",
}));

const HOJE = dt("2025-10-22");
const reg = (numeros: number[], anulada_em: string | null = null) => ({
  numeros,
  anulada_em,
});

describe("overlay de regularização — leitores operacionais", () => {
  it("encontroPendente não cobra limbo regularizado, mas volta a cobrar com anulação", () => {
    const base = {
      encontros: [encAgendado(2, "2025-10-14")],
    };
    expect(
      encontroPendente(mkDupla({ ...base, regularizacao: reg([2]) }), HOJE)
    ).toBeUndefined();
    expect(
      encontroPendente(mkDupla(base), HOJE)?.numero
    ).toBe(2);
    expect(
      encontroPendente(
        mkDupla({ ...base, regularizacao: reg([2], "2025-10-20T10:00:00-03:00") }),
        HOJE
      )?.numero
    ).toBe(2);
  });

  it("encontroPendente mantém realizado regularizado como fato pendente de registro", () => {
    const dupla = mkDupla({
      regularizacao: reg([2]),
      encontros: [encRealizado(2, "2025-10-14", null)],
    });
    expect(encontroPendente(dupla, HOJE)?.numero).toBe(2);
  });

  it("lembreteDaDupla não aponta href de registro para limbo regularizado", () => {
    const base = {
      encontros: [encAgendado(2, "2025-10-14")],
    };
    const vivo = lembreteDaDupla(
      mkDupla({ ...base, regularizacao: reg([2]) }),
      "limbo",
      CICLO_16,
      "Equipe",
      HOJE
    );
    expect(vivo.href).toBeUndefined();
    const anulado = lembreteDaDupla(
      mkDupla({
        ...base,
        regularizacao: reg([2], "2025-10-20T10:00:00-03:00"),
      }),
      "limbo",
      CICLO_16,
      "Equipe",
      HOJE
    );
    expect(anulado.href).toContain("#registrar-e-2");
  });

  it("AgendaEspecialista segue a régua central: overlay não cobre tentativa de trilha especialista", () => {
    const base = mkDupla({
      trilha: "especialista",
      cronograma_id: null,
      regularizacao: reg([1]),
      encontros: [encAgendado(1, "2025-10-14")],
    });
    const html = renderToStaticMarkup(
      <AgendaEspecialista
        duplas={[base]}
        espEventos={ESP_5}
        grade={[]}
        excecoes={[]}
        hojeIso="2025-10-22"
        agoraMs={HOJE.getTime()}
      />
    );
    expect(html).toContain("ficou sem confirmação");
  });

  it("agenda auxiliar não recria CTA nem cobra vigente regularizado", () => {
    const base = mkDupla({
      iniciada_em: "2025-10-01",
      regularizacao: reg([1, 2, 3]),
      encontros: [],
    });
    expect(
      itensConsolidados([base], CICLO_16, HOJE).filter((i) => i.tipo === "a_agendar")
    ).toEqual([]);
    const contexto = contextoDuplaAux(base, CICLO_16, HOJE);
    expect(contexto.texto).not.toContain("Sem encontro agendado");

    const anulada = {
      ...base,
      regularizacao: reg([1, 2, 3], "2025-10-20T10:00:00-03:00"),
    };
    expect(
      itensConsolidados([anulada], CICLO_16, HOJE).filter((i) => i.tipo === "a_agendar")
    ).not.toEqual([]);
  });

  it("agenda da coordenação tira passo regularizado da fila e conta balde próprio", () => {
    const dupla = mkDupla({
      iniciada_em: "2025-10-01",
      regularizacao: reg([1, 2, 3]),
      encontros: [],
    });
    expect(paraAcompanhar([dupla], CICLO_16, {}, HOJE)).toEqual([]);
    const [card] = resumosPorCronograma(
      [dupla],
      [mkCronograma()],
      CICLO_16,
      HOJE
    );
    expect(card).toMatchObject({
      realizaram: 0,
      agendadas: 0,
      regularizados: 1,
      semAgendamento: 0,
    });

    const anulada = {
      ...dupla,
      regularizacao: reg([1, 2, 3], "2025-10-20T10:00:00-03:00"),
    };
    expect(paraAcompanhar([anulada], CICLO_16, {}, HOJE)).not.toEqual([]);
    const [cardAnulado] = resumosPorCronograma(
      [anulada],
      [mkCronograma()],
      CICLO_16,
      HOJE
    );
    expect(cardAnulado.regularizados).toBe(0);
    expect(cardAnulado.semAgendamento).toBe(1);
  });

  it("cobertura da semana não conta limbo regularizado como aguardando registro", () => {
    const base = {
      iniciada_em: "2025-10-01",
      encontros: [encAgendado(3, "2025-10-21")],
    };
    const dupla = mkDupla({ ...base, regularizacao: reg([3]) });
    const { agregados } = numerosDaSemana(
      [dupla],
      [],
      [mkCronograma()],
      CICLO_16,
      HOJE,
      HOJE.getTime()
    );
    expect(agregados.todas.coberturas[0]).toMatchObject({
      aguardandoRegistro: 0,
      agendadas: 0,
      regularizados: 1,
      semAgendamento: 0,
    });

    const anulada = mkDupla({
      ...base,
      regularizacao: reg([3], "2025-10-20T10:00:00-03:00"),
    });
    const anulado = numerosDaSemana(
      [anulada],
      [],
      [mkCronograma()],
      CICLO_16,
      HOJE,
      HOJE.getTime()
    ).agregados.todas.coberturas[0];
    expect(anulado.aguardandoRegistro).toBe(1);
    expect(anulado.regularizados).toBe(0);
  });

  it("cobertura preserva fatos: realizado regularizado cobra registro e agendado futuro segue agendado", () => {
    const realizado = mkDupla({
      iniciada_em: "2025-10-01",
      regularizacao: reg([3]),
      encontros: [encRealizado(3, "2025-10-21", null)],
    });
    const coberturaRealizado = numerosDaSemana(
      [realizado],
      [],
      [mkCronograma()],
      CICLO_16,
      HOJE,
      HOJE.getTime()
    ).agregados.todas.coberturas[0];
    expect(coberturaRealizado).toMatchObject({
      aguardandoRegistro: 1,
      regularizados: 0,
    });

    const futura = mkDupla({
      iniciada_em: "2025-10-01",
      regularizacao: reg([3]),
      encontros: [encAgendado(3, "2025-10-24")],
    });
    const coberturaFutura = numerosDaSemana(
      [futura],
      [],
      [mkCronograma()],
      CICLO_16,
      HOJE,
      HOJE.getTime()
    ).agregados.todas.coberturas[0];
    expect(coberturaFutura).toMatchObject({
      agendadas: 1,
      regularizados: 0,
      semAgendamento: 0,
    });
  });

  it("dupla-resumo não marca adiantado por passo regularizado sem row", () => {
    const { resumo } = montarResumoDupla(
      mkDupla({
        iniciada_em: "2025-10-01",
        regularizacao: reg([2]),
        encontros: [
          encRealizado(1, "2025-10-07"),
          encAgendado(3, "2025-10-24"),
        ],
      }),
      CICLO_16,
      HOJE
    );

    expect(resumo.encontros.proximos[0]).toMatchObject({
      numero: 3,
      adiantado: false,
    });
  });

  it("dupla-resumo não transforma regularizado em realizado e preserva fato realizado pendente", () => {
    const limbo = montarResumoDupla(
      mkDupla({
        regularizacao: reg([2]),
        encontros: [encAgendado(2, "2025-10-14")],
      }),
      CICLO_16,
      HOJE
    ).resumo;
    expect(limbo.encontros.feitos).toBe(0);
    expect(limbo.encontros.pendentes_registro).toEqual([]);

    const realizado = montarResumoDupla(
      mkDupla({
        regularizacao: reg([2]),
        encontros: [encRealizado(2, "2025-10-14", null)],
      }),
      CICLO_16,
      HOJE
    ).resumo;
    expect(realizado.encontros.feitos).toBe(1);
    expect(realizado.encontros.pendentes_registro).toEqual([2]);
  });
});
