import { describe, expect, it } from "vitest";
import { acaoDoCabecalho, momentoDoMentor } from "@/lib/mentor-proximo";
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

describe("acaoDoCabecalho", () => {
  const LINK = "https://meet.google.com/abc-defg-hij";
  const pendente = encontro(3, { status: "realizado", data_hora: daqui(-10_000) });
  const acao = (
    encontros: Encontro[],
    extra: Partial<Parameters<typeof acaoDoCabecalho>[0]> = {}
  ) => {
    const semRegistro = extra.semRegistro ?? null;
    return acaoDoCabecalho({
      doMentor: true,
      momento: momentoDoMentor(encontros, semRegistro, AGORA),
      semRegistro,
      vaiAgendar: false,
      chamadaHoje: null,
      ...extra,
    });
  };

  it("chamada na hora toma o cabeçalho e deixa o registro antigo para a aba", () => {
    const agora = encontro(4, { data_hora: daqui(-10), link: LINK });
    expect(acao([pendente, agora], { semRegistro: pendente })).toEqual({
      chamadaDe: "e4",
      registroDe: null,
    });
  });

  it("quem não é o mentor nunca tem a chamada no cabeçalho", () => {
    const agora = encontro(4, { data_hora: daqui(-10), link: LINK });
    expect(acao([agora], { doMentor: false, chamadaHoje: agora })).toEqual({
      chamadaDe: null,
      registroDe: null,
    });
  });

  it("encontro que começou sem link: o registro é dele e não se repete", () => {
    const comecou = encontro(4, { data_hora: daqui(-10), link: null });
    expect(acao([comecou], { semRegistro: comecou }).registroDe).toBe("e4");
  });

  it("a chamada de hoje só vale quando não há nada antes dela", () => {
    const hoje = encontro(4, { data_hora: daqui(180), link: LINK });
    expect(acao([hoje], { chamadaHoje: hoje }).chamadaDe).toBe("e4");
    expect(acao([hoje], { chamadaHoje: hoje, vaiAgendar: true }).chamadaDe).toBeNull();
    expect(
      acao([hoje], { chamadaHoje: hoje, semRegistro: pendente })
    ).toEqual({ chamadaDe: null, registroDe: "e3" });
  });
});
