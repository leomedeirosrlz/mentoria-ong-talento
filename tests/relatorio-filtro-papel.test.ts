import { describe, expect, it } from "vitest";
import {
  montarLinhas,
  type DuplaFonte,
  type PessoaFonte,
  type RelatorioConfig,
} from "@/lib/relatorio";
import {
  filtroPapelDeParam,
  linhasPorPapel,
  type PessoaEquipe,
} from "@/lib/relatorios/filtro-papel";

const p = (id: string): PessoaFonte => ({ id, nome: id, cidade: null, uf: null });
const d = (
  id: string,
  mentor: string,
  turma: string,
  extra: Partial<DuplaFonte> = {}
): DuplaFonte => ({
  id,
  turma,
  mentor_id: mentor,
  mentorado_id: `j-${id}`,
  supervisor_id: null,
  status: "ativa",
  iniciada_em: null,
  demanda: null,
  ...extra,
});

const duplas = [
  d("1", "dpp", "T1", { supervisor_id: "aux1" }),
  d("2", "esp", "T1", { trilha: "especialista" }),
  d("3", "dpp2", "T2", { supervisor_id: "aux2" }),
];
const equipe: PessoaEquipe[] = [
  { id: "coord", role: "coordenacao" },
  { id: "aux1", role: "supervisor" },
  { id: "aux2", role: "mentor_dpp", papeis: ["supervisor"] },
  { id: "esp", role: "mentor_especialista" },
  { id: "esp-livre", role: "mentor_especialista" },
];
const profs = new Map(
  ["dpp", "dpp2", "esp", "esp-livre", "coord", "aux1", "aux2"].map((i) => [i, p(i)])
);
const jovens = new Map(duplas.map((x) => [x.mentorado_id, p(x.mentorado_id)]));
const cfg: RelatorioConfig = { turma: "T1", granularidade: "pessoas", colunas: [] };

const linhas = (
  filtro: Parameters<typeof linhasPorPapel>[0],
  c: RelatorioConfig = cfg
) =>
  linhasPorPapel(filtro, c, duplas, profs, jovens, equipe).map(
    (l) => `${l.papel}:${l.nome}`
  );

describe("linhasPorPapel (REALIZA-523)", () => {
  it("sem filtro é exatamente a grade de sempre", () => {
    expect(linhasPorPapel(null, cfg, duplas, profs, jovens, equipe)).toEqual(
      montarLinhas(cfg, duplas, profs, jovens)
    );
  });

  it("recorta por papel respeitando a turma", () => {
    expect(linhas("mentor_dpp")).toEqual(["Mentor(a):dpp"]);
    expect(linhas("mentor_especialista")).toEqual([
      "Especialista:esp",
      "Especialista:esp-livre",
    ]);
    expect(linhas("coordenacao")).toEqual(["Coordenação:coord"]);
    expect(linhas("supervisor")).toEqual(["Auxiliar executivo:aux1"]);
    expect(linhas("supervisor", { ...cfg, turma: null })).toEqual([
      "Auxiliar executivo:aux1",
      "Auxiliar executivo:aux2",
    ]);
  });

  it("todos é a grade padrão mais a equipe", () => {
    const padrao = linhas(null);
    expect(linhas("todos")).toEqual([
      ...padrao,
      "Coordenação:coord",
      "Auxiliar executivo:aux1",
      "Especialista:esp-livre",
    ]);
  });

  it("parâmetro estranho na URL não filtra", () => {
    expect(filtroPapelDeParam("admin")).toBeNull();
    expect(filtroPapelDeParam("supervisor")).toBe("supervisor");
  });
});
