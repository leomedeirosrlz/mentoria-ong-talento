import { describe, expect, it } from "vitest";
import { momentoDoMentor } from "@/lib/mentor-proximo";
import type { Encontro } from "@/lib/types";

const AGORA = new Date("2026-03-10T19:00:00Z");
const daqui = (minutos: number) =>
  new Date(AGORA.getTime() + minutos * 60_000).toISOString();

const encontro = (numero: number, extra: Partial<Encontro>): Encontro =>
  ({
    id: `e${numero}`,
    numero,
    status: "agendado",
    data_hora: daqui(0),
    duracao_min: 60,
    link: "https://meet.example/sala",
    registro: null,
    ...extra,
  }) as Encontro;

const semRegistro = encontro(2, {
  status: "realizado",
  data_hora: daqui(-14 * 24 * 60),
});

describe("momentoDoMentor", () => {
  it("mostra o próximo mesmo com registro antigo pendente", () => {
    const quarto = encontro(4, { data_hora: daqui(2 * 24 * 60) });
    const m = momentoDoMentor([semRegistro, quarto], semRegistro, AGORA);
    expect(m.proximo?.id).toBe("e4");
    expect(m.registroAntigo?.id).toBe("e2");
    expect(m.chamada).toBeNull();
    expect(m.comecou).toBe(false);
  });

  it("chamada no ar: link disponível e o registro antigo continua à parte", () => {
    const quarto = encontro(4, { data_hora: daqui(-10) });
    const m = momentoDoMentor([semRegistro, quarto], semRegistro, AGORA);
    expect(m.chamada).toBe("https://meet.example/sala");
    expect(m.comecou).toBe(true);
    expect(m.registroAntigo?.id).toBe("e2");
  });

  it("na janela antes do início entra, mas ainda não começou", () => {
    const m = momentoDoMentor([encontro(4, { data_hora: daqui(20) })], null, AGORA);
    expect(m.chamada).not.toBeNull();
    expect(m.comecou).toBe(false);
  });

  it("sem link não há chamada, só o horário", () => {
    const m = momentoDoMentor(
      [encontro(4, { data_hora: daqui(-10), link: null })],
      null,
      AGORA
    );
    expect(m.proximo?.id).toBe("e4");
    expect(m.chamada).toBeNull();
    expect(m.comecou).toBe(true);
  });

  it("passou da duração: vira registro pendente, não próximo", () => {
    const quarto = encontro(4, { data_hora: daqui(-90) });
    const m = momentoDoMentor([quarto], quarto, AGORA);
    expect(m.proximo).toBeNull();
    expect(m.chamada).toBeNull();
    expect(m.registroAntigo?.id).toBe("e4");
  });

  it("não aconteceu nunca conta como marcado", () => {
    const m = momentoDoMentor(
      [encontro(4, { status: "nao_aconteceu", data_hora: daqui(-10) })],
      null,
      AGORA
    );
    expect(m.proximo).toBeNull();
  });

  it("especialista: a tentativa furada não esconde a próxima sessão", () => {
    const furada = encontro(1, { status: "nao_aconteceu", data_hora: daqui(-7 * 24 * 60) });
    const nova = encontro(2, { data_hora: daqui(24 * 60) });
    expect(momentoDoMentor([furada, nova], null, AGORA).proximo?.id).toBe("e2");
  });
});
