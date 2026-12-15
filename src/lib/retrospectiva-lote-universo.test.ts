import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import type { SupabaseClient } from "@supabase/supabase-js";
import { montarUniversoElegivel } from "./retrospectiva-lote-universo";

// Regressão do universo de jovens do lote F16: duplas.mentorado_id é FK para
// mentorados.id (migration 0001), nunca para profiles.id. O jovem certo só
// entra resolvendo mentorados.profile_id -> mentorados.id antes das duplas.
// O fake filtra de verdade pelas cláusulas eq/in registradas, então comparar
// mentorado_id com o profile.id (bug antigo) reprova este teste.

type Linha = Record<string, unknown>;

interface ConsultaFake {
  tabela: string;
  filtros: Array<{ coluna: string; valores: unknown[] }>;
}

function adminFake(tabelas: Record<string, Linha[]>, consultas: ConsultaFake[]) {
  const montar = (tabela: string, filtros: ConsultaFake["filtros"]) => ({
    select: () => montar(tabela, filtros),
    eq: (coluna: string, valor: unknown) =>
      montar(tabela, [...filtros, { coluna, valores: [valor] }]),
    in: (coluna: string, valores: unknown[]) =>
      montar(tabela, [...filtros, { coluna, valores }]),
    then: (resolve: (v: { data: Linha[]; error: null }) => void) => {
      consultas.push({ tabela, filtros });
      const data = (tabelas[tabela] ?? []).filter((linha) =>
        filtros.every((f) => f.valores.includes(linha[f.coluna])),
      );
      resolve({ data, error: null });
    },
  });
  return { from: (tabela: string) => montar(tabela, []) } as unknown as SupabaseClient;
}

const jornadaLiberada = {
  trilha: "dpp",
  status: "concluida",
  iniciada_em: "2026-02-01",
  encerrada_em: "2026-06-01",
  encontros: [{ numero: 1, status: "realizado" }],
};

describe("montarUniversoElegivel — resolução do jovem via mentorados", () => {
  it("resolve mentorado_id -> mentorados.id -> profile_id e não confunde ids coincidentes", async () => {
    const consultas: ConsultaFake[] = [];
    const admin = adminFake(
      {
        profiles: [
          { id: "perfil-jovem", role: "mentorado", ativo: true },
          { id: "perfil-mentor", role: "mentor_dpp", ativo: true },
          // Sem vínculo em mentorados: uma dupla com mentorado_id igual ao
          // SEU profile.id é de outro mentorado (coincidência) — não é dele.
          { id: "perfil-sem-vinculo", role: "mentorado", ativo: true },
        ],
        mentorados: [
          // O mentorado do jovem tem id DIFERENTE do profile.id dele.
          { id: "mentorado-do-jovem", profile_id: "perfil-jovem" },
          { id: "perfil-sem-vinculo", profile_id: "perfil-de-outro" },
        ],
        duplas: [
          { ...jornadaLiberada, mentor_id: "perfil-mentor", mentorado_id: "mentorado-do-jovem" },
          { ...jornadaLiberada, mentor_id: "outro-mentor", mentorado_id: "perfil-sem-vinculo" },
        ],
      },
      consultas,
    );

    const universo = await montarUniversoElegivel(admin);

    expect(universo).toEqual([
      { pessoaId: "perfil-jovem", papel: "jovem" },
      { pessoaId: "perfil-mentor", papel: "mentor" },
    ]);
    const filtrosMentorado = consultas
      .filter((c) => c.tabela === "duplas")
      .flatMap((c) => c.filtros)
      .filter((f) => f.coluna === "mentorado_id")
      .map((f) => f.valores[0]);
    expect(filtrosMentorado).toContain("mentorado-do-jovem");
    expect(filtrosMentorado).not.toContain("perfil-jovem");
    expect(filtrosMentorado).not.toContain("perfil-sem-vinculo");
  });

  it("jovem sem mentorado vinculado fica fora do universo (sem jornada inventada)", async () => {
    const admin = adminFake(
      {
        profiles: [{ id: "perfil-jovem", role: "mentorado", ativo: true }],
        mentorados: [{ id: "mentorado-orfa", profile_id: null }],
        duplas: [
          { ...jornadaLiberada, mentor_id: "m1", mentorado_id: "mentorado-orfa" },
        ],
      },
      [],
    );

    expect(await montarUniversoElegivel(admin)).toEqual([]);
  });
});
