// T035/SC-004 — relatórios e export separam realizado com registro,
// resolvido por plano e regularizado por resumo. As três entradas da
// regularização são provadas: ausente, viva e anulada.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET } from "@/app/api/export/route";
import {
  contagensResolucaoDaDupla,
  linhasAderencia,
} from "@/lib/relatorios/dados";
import { resumoAderencia } from "@/lib/relatorios/operacional";
import { contextoAderencia } from "@/lib/relatorios/contexto";
import { encontrosEmLimboDigest } from "@/lib/relatorios/digest";
import { csvAderencia } from "@/lib/relatorios/csv";
import type { DuplaPlano } from "@/lib/types";
import {
  CICLO_16,
  dt,
  encAgendado,
  encRealizado,
  mkCronograma,
  mkDupla,
} from "./helpers";

const HOJE = dt("2025-10-15"); // encontros 1 e 2 devidos no CICLO_16
const CRONS = [mkCronograma()];
const reg = (numeros: number[], anulada_em: string | null = null) => ({
  numeros,
  anulada_em,
});

function duplaBase(extra: Parameters<typeof mkDupla>[0] = {}) {
  return mkDupla({
    iniciada_em: "2025-10-01",
    encontros: [encRealizado(1, "2025-10-07")],
    ...extra,
  });
}

function planoAceito(numeros: number[]): DuplaPlano {
  return {
    id: "pl-1",
    dupla_id: "d-1",
    status: "aceito",
    escopo: { numeros },
    versao: 1,
    proposto_por: null,
    proposto_via: "app",
    aprovado_por: null,
    aprovado_lado: "mentor",
    aprovado_em: null,
    contestado_por: null,
    contestado_motivo: null,
    contestado_em: null,
    expira_em: "2025-11-15T00:00:00-03:00",
    concluido_em: null,
    created_at: "2025-10-10T00:00:00-03:00",
    updated_at: "2025-10-10T00:00:00-03:00",
  };
}

describe("contagensResolucaoDaDupla — realizado × plano × regularizado", () => {
  it("sem regularização mantém só o realizado com registro", () => {
    const c = contagensResolucaoDaDupla(duplaBase(), CICLO_16, HOJE);
    expect(c).toEqual({
      realizadosComRegistro: 1,
      resolvidosPlano: 0,
      regularizados: 0,
    });
  });

  it("regularização viva conta passo separado sem virar realizado", () => {
    const dupla = duplaBase({ regularizacao: reg([2]) });
    const c = contagensResolucaoDaDupla(dupla, CICLO_16, HOJE);
    expect(c).toEqual({
      realizadosComRegistro: 1,
      resolvidosPlano: 0,
      regularizados: 1,
    });

    const linha = linhasAderencia([dupla], CICLO_16, CRONS, HOJE)[0];
    expect(linha.realizados).toBe(1);
    expect(linha.regularizados).toBe(1);
  });

  it("regularização anulada zera o overlay inteiro", () => {
    const dupla = duplaBase({
      regularizacao: reg([2], "2025-10-15T10:00:00-03:00"),
    });
    expect(contagensResolucaoDaDupla(dupla, CICLO_16, HOJE).regularizados).toBe(0);
  });

  it("fato real vence overlay: realizado no número não vira regularizado", () => {
    const dupla = duplaBase({
      regularizacao: reg([2]),
      encontros: [
        encRealizado(1, "2025-10-07"),
        encRealizado(2, "2025-10-14"),
      ],
    });
    expect(contagensResolucaoDaDupla(dupla, CICLO_16, HOJE)).toEqual({
      realizadosComRegistro: 2,
      resolvidosPlano: 0,
      regularizados: 0,
    });
  });

  it("plano aceito com data futura conta separado; regularização ganha o mesmo número", () => {
    const planejada = duplaBase({
      encontros: [
        encRealizado(1, "2025-10-07"),
        encAgendado(2, "2025-10-21"),
      ],
      planos: [planoAceito([2])],
    });
    expect(contagensResolucaoDaDupla(planejada, CICLO_16, HOJE)).toEqual({
      realizadosComRegistro: 1,
      resolvidosPlano: 1,
      regularizados: 0,
    });

    const sobreposto = { ...planejada, regularizacao: reg([2]) };
    expect(contagensResolucaoDaDupla(sobreposto, CICLO_16, HOJE)).toEqual({
      realizadosComRegistro: 1,
      resolvidosPlano: 0,
      regularizados: 1,
    });
  });

  it("fato real também ganha do plano na separação dos baldes", () => {
    const dupla = duplaBase({
      encontros: [
        encRealizado(1, "2025-10-07"),
        encRealizado(2, "2025-10-14"),
      ],
      planos: [planoAceito([2])],
    });
    expect(contagensResolucaoDaDupla(dupla, CICLO_16, HOJE)).toEqual({
      realizadosComRegistro: 2,
      resolvidosPlano: 0,
      regularizados: 0,
    });
  });

  it("especialista não recebe regularização ordinal", () => {
    const dupla = duplaBase({ trilha: "especialista", regularizacao: reg([2]) });
    expect(contagensResolucaoDaDupla(dupla, CICLO_16, HOJE).regularizados).toBe(0);
  });
});

describe("relatórios agregados, CSV e contexto da Liza", () => {
  it("resumo e contexto expõem os três baldes sem cobrar regularizado como atraso", () => {
    const dupla = duplaBase({
      regularizacao: reg([2]),
      encontros: [
        encRealizado(1, "2025-10-07"),
        encAgendado(3, "2025-10-28"),
      ],
      planos: [planoAceito([3])],
    });
    // HOJE de 22/10 deixa 1, 2 e 3 devidos: 1 realizado, 2 regularizado,
    // 3 resolvido por plano futuro.
    const hoje = dt("2025-10-22");
    const resumo = resumoAderencia([dupla], CICLO_16, CRONS, hoje);
    expect(resumo.realizadosComRegistro).toBe(1);
    expect(resumo.resolvidosPlano).toBe(1);
    expect(resumo.regularizados).toBe(1);

    const contexto = contextoAderencia(resumo);
    expect(contexto).toMatchObject({
      realizados_com_registro: 1,
      resolvidos_por_plano: 1,
      regularizados_por_resumo: 1,
    });
  });

  it("CSV de aderência serializa as três colunas separadas", () => {
    const dupla = duplaBase({ regularizacao: reg([2]) });
    const csv = csvAderencia(linhasAderencia([dupla], CICLO_16, CRONS, HOJE));
    const [header, row] = csv.replace(/^﻿/, "").trim().split("\r\n");
    expect(header).toContain(
      '"encontros_realizados_com_registro";"encontros_resolvidos_plano";"encontros_regularizados_resumo"'
    );
    const cols = row.split(";");
    expect(cols.slice(7, 10)).toEqual(['"1"', '"0"', '"1"']);
  });
});

describe("digest — regularizado não vira limbo operacional", () => {
  const comLimboRegularizado = (anulada_em: string | null = null) =>
    duplaBase({
      regularizacao: reg([2], anulada_em),
      encontros: [encAgendado(2, "2025-10-14")],
    });

  it("ausente/anulada cobra limbo; viva não cobra", () => {
    expect(encontrosEmLimboDigest([duplaBase({
      encontros: [encAgendado(2, "2025-10-14")],
    })], CICLO_16, HOJE)).toHaveLength(1);
    expect(encontrosEmLimboDigest([comLimboRegularizado()], CICLO_16, HOJE)).toHaveLength(0);
    expect(encontrosEmLimboDigest([
      comLimboRegularizado("2025-10-15T10:00:00-03:00"),
    ], CICLO_16, HOJE)).toHaveLength(1);
  });

  it("especialista ignora o overlay ordinal no digest", () => {
    const dupla = mkDupla({
      trilha: "especialista",
      regularizacao: reg([2]),
      encontros: [encAgendado(2, "2025-10-14")],
    });
    expect(encontrosEmLimboDigest([dupla], CICLO_16, HOJE)).toHaveLength(1);
  });
});

// O export detalhado é exercido pela rota real porque csvCiclo é privado:
// o mock intercepta só a fronteira Supabase/demo.
const m = vi.hoisted(() => ({
  demoRole: vi.fn(),
  getClaims: vi.fn(),
  from: vi.fn(),
  getDemoData: vi.fn(),
  demoPessoalMap: vi.fn(),
  getDemoFormularios: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    auth: { getClaims: m.getClaims },
    from: m.from,
    rpc: vi.fn(async () => ({ data: ["coordenacao"], error: null })),
  })),
}));
vi.mock("@/lib/demo/mode", () => ({ demoRole: m.demoRole }));
vi.mock("@/lib/demo/data", () => ({ getDemoData: m.getDemoData }));
vi.mock("@/lib/demo/queries", () => ({ demoPessoalMap: m.demoPessoalMap }));
vi.mock("@/lib/demo/forms-data", () => ({
  getDemoFormularios: m.getDemoFormularios,
}));

function supaExportFake(tabelas: Record<string, unknown[]>, erros: Record<string, { message: string }> = {}) {
  const builder = (tabela: string) => {
    const rows = () => tabelas[tabela] ?? [];
    const b: Record<string, unknown> = {
      select: () => b,
      eq: () => b,
      in: () => b,
      order: () => b,
      maybeSingle: () => Promise.resolve({ data: rows()[0] ?? null, error: null }),
      then: (res: (v: unknown) => unknown, rej?: (e: unknown) => unknown) =>
        Promise.resolve({ data: rows(), error: erros[tabela] ?? null }).then(res, rej),
    };
    return b;
  };
  m.from.mockImplementation((t: string) => builder(t));
}

describe("export CSV detalhado — coluna regularizado_por_resumo", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    m.demoRole.mockResolvedValue(null);
    m.getClaims.mockResolvedValue({ data: { claims: { sub: "auth-1" } }, error: null });
  });

  it("marca row regularizada sem reclassificar status nem criar encontro sintético", async () => {
    const dupla = duplaBase({
      regularizacao: reg([1, 2, 3, 99]),
      encontros: [
        // sem registro de propósito: mesmo pendente, o fato real não vira
        // regularizado na prestação de contas
        encRealizado(1, "2025-10-07", null),
        encAgendado(2, "2025-10-14"),
        // integração imperfeita: row fora do calendário não herda overlay
        encAgendado(99, "2025-10-14"),
      ],
    });
    supaExportFake({
      profiles: [{ role: "coordenacao" }],
      duplas: [dupla],
      cronogramas: CRONS,
      ciclo_eventos: CICLO_16,
    });
    const res = await GET(new NextRequest("http://app.test/api/export?tipo=ciclo"));
    expect(res.status).toBe(200);
    const texto = await res.text();
    const linhas = texto.replace(/^﻿/, "").trim().split("\r\n");
    expect(linhas[0]).toContain('"status";"regularizado_por_resumo"');
    expect(linhas).toHaveLength(4); // 3 encontros reais; o nº 3 sem row não vira encontro
    const row1 = linhas[1].split(";");
    const row2 = linhas[2].split(";");
    expect(row1[9]).toBe('"realizado"');
    expect(row1[10]).toBe('"não"'); // FR-014: realizado vence o overlay
    expect(row2[9]).toBe('"agendado"');
    expect(row2[10]).toBe('"sim"');
    const row99 = linhas[3].split(";");
    expect(row99[9]).toBe('"agendado"');
    expect(row99[10]).toBe('"não"'); // nº fora do calendário não é válido
    expect(texto).not.toContain("resumo da anistia");
  });

  it("falha da consulta de ciclo_eventos retorna 500", async () => {
    supaExportFake(
      {
        profiles: [{ role: "coordenacao" }],
        duplas: [duplaBase()],
        cronogramas: CRONS,
      },
      { ciclo_eventos: { message: "falha" } }
    );
    const res = await GET(new NextRequest("http://app.test/api/export?tipo=ciclo"));
    expect(res.status).toBe(500);
  });

  it("ramo demo usa cicloEventos para validar a marcação", async () => {
    m.demoRole.mockResolvedValue("coordenacao");
    const dupla = duplaBase({
      regularizacao: reg([2]),
      encontros: [encAgendado(2, "2025-10-14")],
    });
    m.getDemoData.mockReturnValue({
      duplas: [dupla],
      cronogramas: CRONS,
      cicloEventos: CICLO_16,
    });
    const res = await GET(new NextRequest("http://app.test/api/export?tipo=ciclo"));
    expect(res.status).toBe(200);
    const linhas = (await res.text()).replace(/^﻿/, "").trim().split("\r\n");
    expect(linhas[1].split(";")[10]).toBe('"sim"');
  });

  it("especialista e regularização anulada saem como não no CSV detalhado", async () => {
    const especialista = duplaBase({
      trilha: "especialista",
      regularizacao: reg([2]),
      encontros: [encAgendado(2, "2025-10-14")],
    });
    const anulada = duplaBase({
      id: "d-2",
      regularizacao: reg([2], "2025-10-15T10:00:00-03:00"),
      encontros: [encAgendado(2, "2025-10-14")],
    });
    supaExportFake({
      profiles: [{ role: "coordenacao" }],
      duplas: [especialista, anulada],
      cronogramas: CRONS,
      ciclo_eventos: CICLO_16,
    });
    const res = await GET(new NextRequest("http://app.test/api/export?tipo=ciclo"));
    const linhas = (await res.text()).replace(/^﻿/, "").trim().split("\r\n");
    expect(linhas.slice(1).map((l) => l.split(";")[10])).toEqual(['"não"', '"não"']);
  });
});
