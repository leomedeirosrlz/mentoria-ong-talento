import { describe, expect, it } from "vitest";
import {
  alvoAgendamento,
  devidosDaDupla,
  encontrosComRegularizacao,
  jornadaDaDupla,
  numerosRegularizadosDaDupla,
  passosCobertosCandidatos,
  passosDaTrilha,
  saudadeDaDupla,
} from "@/lib/ciclo";
import { deriveAgendaMinha, ehPendenciaRegistro, limboAberto } from "@/lib/agenda-minha";
import { montarPlanoEmDia } from "@/lib/plano-em-dia";
import { coberturaDaSessao, filaRegistrosPendentes } from "@/lib/registro-contexto";
import {
  CICLO_16,
  dt,
  encAgendado,
  encRealizado,
  mkCronograma,
  mkDupla,
  mkEncontro,
  mkEvento,
} from "./helpers";

const PASSOS = passosDaTrilha("dpp", CICLO_16);
const HOJE = dt("2025-10-15"); // encontros 1 e 2 vencidos
const reg = (numeros: number[], anulada_em: string | null = null) => ({
  numeros,
  anulada_em,
});

describe("overlay de regularização — jornada e semáforo", () => {
  it("sem regularização o comportamento permanece o de atraso/limbo atuais", () => {
    const dupla = mkDupla({
      iniciada_em: "2025-10-01",
      encontros: [encRealizado(1, "2025-10-07")],
    });
    const saude = saudadeDaDupla(dupla, CICLO_16, HOJE);
    expect(saude.esperado).toBe(2);
    expect(saude.feitos).toBe(1);
    expect(saude.semaforo).toBe("atencao");
    expect(jornadaDaDupla(dupla, PASSOS, HOJE).nos[1].estado).toBe("futuro");
    expect(devidosDaDupla(dupla, CICLO_16, HOJE).map((d) => d.numero)).toEqual([2]);
  });

  it("regularização viva tira passo sem realizado do atraso sem virar encontro feito", () => {
    const dupla = mkDupla({
      iniciada_em: "2025-10-01",
      regularizacao: reg([2]),
      encontros: [encRealizado(1, "2025-10-07")],
    });

    const saude = saudadeDaDupla(dupla, CICLO_16, HOJE);
    expect(saude.esperado).toBe(1);
    expect(saude.feitos).toBe(1);
    expect(saude.semaforo).toBe("ok");

    const jornada = jornadaDaDupla(dupla, PASSOS, HOJE);
    expect(jornada.nos[1].estado).toBe("regularizado_anistia");
    expect(jornada.feitos).toBe(1);
    expect(jornada.comRegistro).toBe(1);
    expect(jornada.pendentesRegistro).toBe(0);
    expect(jornada.proximoNumero).toBe(3);
    expect(jornada.completa).toBe(false);

    expect(devidosDaDupla(dupla, CICLO_16, HOJE)).toEqual([]);
  });

  it("passo regularizado sem row não marca agendado maior como adiantado", () => {
    const dupla = mkDupla({
      iniciada_em: "2025-10-01",
      regularizacao: reg([2]),
      encontros: [
        encRealizado(1, "2025-10-07"),
        encAgendado(3, "2025-10-21"),
      ],
    });

    const saude = saudadeDaDupla(dupla, CICLO_16, HOJE);
    expect(saude.proximo?.numero).toBe(3);
    expect(saude.proximo?.adiantado).toBe(false);

    const comFatoReal = mkDupla({
      iniciada_em: "2025-10-01",
      regularizacao: reg([2]),
      encontros: [
        encRealizado(1, "2025-10-07"),
        encRealizado(2, "2025-10-13", null),
        encAgendado(3, "2025-10-21"),
      ],
    });
    const saudeComFato = saudadeDaDupla(comFatoReal, CICLO_16, HOJE);
    expect(saudeComFato.proximo?.numero).toBe(3);
    expect(saudeComFato.proximo?.adiantado).toBe(false);
    expect(saudeComFato.feitos).toBe(2);
    expect(saudeComFato.registroPendente).toBe(true);
  });

  it("regularização viva tira agendado vencido do limbo sem apagar pendência de registro real", () => {
    const dupla = mkDupla({
      iniciada_em: "2025-10-01",
      regularizacao: reg([2]),
      encontros: [
        encRealizado(1, "2025-10-07"),
        encAgendado(2, "2025-10-14"),
      ],
    });

    const saude = saudadeDaDupla(dupla, CICLO_16, HOJE);
    expect(saude.registroPendente).toBe(false);
    expect(saude.esperado).toBe(1);
    const jornada = jornadaDaDupla(dupla, PASSOS, HOJE);
    expect(jornada.nos[1].estado).toBe("regularizado_anistia");
    expect(jornada.pendentesRegistro).toBe(0);

    // FR-014: se o passo aconteceu de verdade, o fato real vence o overlay.
    const realPendente = mkDupla({
      iniciada_em: "2025-10-01",
      regularizacao: reg([2]),
      encontros: [
        encRealizado(1, "2025-10-07"),
        encRealizado(2, "2025-10-13", null),
      ],
    });
    expect(saudadeDaDupla(realPendente, CICLO_16, HOJE).registroPendente).toBe(true);
    expect(jornadaDaDupla(realPendente, PASSOS, HOJE).nos[1].estado).toBe("pendente_registro");
    expect(devidosDaDupla(realPendente, CICLO_16, HOJE).map((d) => [d.numero, d.tipo])).toEqual([
      [2, "pendencia_registro"],
    ]);
  });

  it("passo criado depois do recorte continua devido quando não está nos números regularizados", () => {
    const dupla = mkDupla({
      iniciada_em: "2025-10-01",
      regularizacao: reg([2]),
      encontros: [encRealizado(1, "2025-10-07")],
    });
    // se o D0 fosse 15/10, o encontro 3 (21/10) nasce depois do snapshot e
    // não pode ser coberto por uma regularização que lista só o nº 2
    expect(
      devidosDaDupla(dupla, CICLO_16, dt("2025-10-22")).map((d) => d.numero)
    ).toEqual([3]);
  });

  it("regularização anulada desfaz o overlay inteiro", () => {
    const dupla = mkDupla({
      iniciada_em: "2025-10-01",
      regularizacao: reg([2], "2025-10-15T10:00:00-03:00"),
      encontros: [encRealizado(1, "2025-10-07")],
    });
    expect(saudadeDaDupla(dupla, CICLO_16, HOJE).esperado).toBe(2);
    expect(jornadaDaDupla(dupla, PASSOS, HOJE).nos[1].estado).toBe("futuro");
    expect(devidosDaDupla(dupla, CICLO_16, HOJE).map((d) => d.numero)).toEqual([2]);
  });

  it("não cria row, registro, clone nem conteúdo; só marca rows existentes", () => {
    const dupla = mkDupla({
      regularizacao: reg([2, 3]),
      encontros: [encAgendado(2, "2025-10-14")],
    });
    const enriquecidos = encontrosComRegularizacao(dupla);
    expect(enriquecidos).toHaveLength(1);
    expect(enriquecidos[0].regularizado).toBe(true);
    expect(enriquecidos[0].registro).toBeNull();
    expect(dupla.encontros[0].regularizado).toBeUndefined();
  });

  it("instrumentos do passo permanecem devidos e avaliação do jovem não é quitada", () => {
    const passosComInstrumento = PASSOS.map((p) =>
      p.numero === 2 ? { ...p, instrumentos: ["PDM"] } : p
    );
    const dupla = mkDupla({
      iniciada_em: "2025-10-01",
      regularizacao: reg([2]),
      encontros: [encRealizado(1, "2025-10-07")],
    });
    const jornada = jornadaDaDupla(dupla, passosComInstrumento, HOJE);
    expect(jornada.nos[1].estado).toBe("regularizado_anistia");
    expect(jornada.nos[1].evento.instrumentos).toEqual(["PDM"]);
    expect(saudadeDaDupla(dupla, CICLO_16, HOJE).avaliacaoJovemPendente).toBe(1);
  });
});

describe("overlay de regularização — ação, plano e registro", () => {
  it("alvoAgendamento avança para o próximo passo não resolvido e não lista o regularizado como faltante", () => {
    const dupla = mkDupla({
      iniciada_em: "2025-10-01",
      regularizacao: reg([2]),
      encontros: [encRealizado(1, "2025-10-07")],
    });
    const alvo = alvoAgendamento(dupla, CICLO_16, HOJE);
    expect(alvo.proximoNumero).toBe(3);
    expect(alvo.faltantes.map((f) => f.numero)).not.toContain(2);
  });

  it("montarPlanoEmDia remove o regularizado do escopo sem transformá-lo em realizado", () => {
    const dupla = mkDupla({
      iniciada_em: "2025-10-01",
      regularizacao: reg([2]),
      encontros: [encRealizado(1, "2025-10-07")],
    });
    const r = montarPlanoEmDia({
      dupla,
      eventos: CICLO_16,
      hoje: dt("2025-10-22"),
      ritmo: 2,
    });
    if (!r.aplicavel) throw new Error("plano não aplicável");
    expect(r.passos.filter((p) => !p.venceNoCaminho).map((p) => p.numero)).toEqual([3]);
    expect(r.passos.some((p) => p.numero === 2)).toBe(false);
    expect(jornadaDaDupla(dupla, PASSOS, dt("2025-10-22")).feitos).toBe(1);
  });

  it("passo regularizado não entra como cobertura de sessão, com ou sem row", () => {
    const dupla = mkDupla({
      iniciada_em: "2025-10-01",
      regularizacao: reg([2, 3]),
      encontros: [
        encRealizado(1, "2025-10-07", null),
        encAgendado(2, "2025-10-14"),
      ],
    });
    const cobertura = coberturaDaSessao({
      dupla,
      numero: 1,
      passos: PASSOS,
      agora: HOJE,
    });
    expect(cobertura?.map((p) => p.numero) ?? []).not.toContain(2);
    expect(cobertura?.map((p) => p.numero) ?? []).not.toContain(3);

    // guarda direta da régua compartilhada: row marcada também é recusada
    const direto = passosCobertosCandidatos(
      PASSOS,
      encontrosComRegularizacao(dupla),
      1,
      HOJE
    );
    expect(direto.map((p) => p.numero)).not.toContain(2);
  });

  it("fila de registro remove limbo regularizado, mas mantém realizado pendente", () => {
    const dupla = mkDupla({
      regularizacao: reg([2, 3]),
      encontros: [
        encAgendado(2, "2025-10-14"),
        encRealizado(3, "2025-10-14", null),
      ],
    });
    expect(
      filaRegistrosPendentes(dupla, { agora: HOJE }).map((e) => e.numero)
    ).toEqual([3]);
  });

  it("limboAberto/ehPendenciaRegistro leem a marca do Encontro sem mudar de assinatura", () => {
    const dupla = mkDupla({
      regularizacao: reg([2]),
      encontros: [encAgendado(2, "2025-10-14")],
    });
    const [enriquecido] = encontrosComRegularizacao(dupla);
    const agoraMs = dt("2025-10-22").getTime();
    expect(limboAberto(enriquecido, agoraMs)).toBe(false);
    expect(ehPendenciaRegistro(enriquecido, agoraMs)).toBe(false);
    expect(limboAberto(dupla.encontros[0], agoraMs)).toBe(true);
    expect(ehPendenciaRegistro(dupla.encontros[0], agoraMs)).toBe(true);
  });

  it("agenda não cobra limbo regularizado nem recria row falha regularizada como a agendar", () => {
    const limbo = encAgendado(2, "2025-10-14");
    const falha = mkEncontro(3, {
      status: "nao_aconteceu",
      data_hora: dt("2025-10-21").toISOString(),
    });
    const dupla = mkDupla({
      iniciada_em: "2025-10-01",
      regularizacao: reg([2, 3]),
      encontros: [encRealizado(1, "2025-10-07"), limbo, falha],
    });
    const agenda = deriveAgendaMinha({
      duplas: [dupla],
      trilhas: {},
      eventos: CICLO_16,
      cronogramas: [mkCronograma()],
      hoje: "2025-10-22",
      agora: dt("2025-10-22").getTime(),
    });
    expect(agenda.avisos.filter((a) => a.encontro?.numero === 2)).toEqual([]);
    const itens = agenda.secoes.flatMap((s) => s.grupos.flatMap((g) => g.itens));
    expect(itens.filter((i) => i.numero === 2 && i.tipo === "a_agendar")).toEqual([]);
    expect(itens.filter((i) => i.numero === 3 && i.tipo === "a_agendar")).toEqual([]);
  });
});

describe("overlay de regularização — separação factual/operacional", () => {
  it("regularização total suprime o CTA operacional sem concluir nem incrementar fatos", () => {
    const numeros = CICLO_16.filter((e) => e.tipo === "encontro").map((e) => e.numero!);
    const dupla = mkDupla({
      iniciada_em: "2025-10-01",
      regularizacao: reg(numeros),
      encontros: [],
    });
    const hoje = dt("2026-02-01");

    const alvo = alvoAgendamento(dupla, CICLO_16, hoje);
    expect(alvo.cicloCompleto).toBe(false);
    expect(alvo.operacaoRegularizadaSemCta).toBe(true);
    expect(alvo.suprimirCtaOperacional).toBe(true);
    expect(alvo.faltantes).toEqual([]);

    const jornada = jornadaDaDupla(dupla, PASSOS, hoje);
    expect(jornada.feitos).toBe(0);
    expect(jornada.comRegistro).toBe(0);
    expect(jornada.completa).toBe(false);
    expect(jornada.nos.every((n) => n.estado === "regularizado_anistia")).toBe(true);
    expect(saudadeDaDupla(dupla, CICLO_16, hoje).feitos).toBe(0);

    const agenda = deriveAgendaMinha({
      duplas: [dupla],
      trilhas: {},
      eventos: CICLO_16,
      cronogramas: [mkCronograma()],
      hoje: "2026-02-01",
      agora: hoje.getTime(),
    });
    const itens = agenda.secoes.flatMap((s) => s.grupos.flatMap((g) => g.itens));
    expect(itens.filter((i) => i.tipo === "a_agendar")).toEqual([]);
  });

  it("número regularizado fora dos passos válidos é ignorado pela fila operacional", () => {
    const cicloCurto = [
      mkEvento(1, "2025-10-07"),
      mkEvento(2, "2025-10-14"),
    ];
    const dupla = mkDupla({
      regularizacao: reg([99]),
      encontros: [encRealizado(1, "2025-10-07")],
    });

    const alvo = alvoAgendamento(dupla, cicloCurto, HOJE);
    expect(alvo.proximoNumero).toBe(2);
    expect(alvo.cicloCompleto).toBe(false);
    expect(alvo.operacaoRegularizadaSemCta).toBe(false);
    expect(alvo.suprimirCtaOperacional).toBe(false);
    expect(alvo.faltantes.map((f) => f.numero)).toEqual([2]);
    expect([...numerosRegularizadosDaDupla(dupla, [1, 2])]).toEqual([]);
  });
});
