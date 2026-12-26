// REALIZA-523: recorte por papel da grade de /relatorios (uma linha por
// pessoa). Sem filtro a saída é a do montarLinhas, sem mudar nada. Equipe
// (coordenação, auxiliar, especialista sem dupla) só entra quando pedida.

import {
  montarLinhas,
  type DuplaFonte,
  type LinhaRelatorio,
  type PessoaFonte,
  type RelatorioConfig,
} from "@/lib/relatorio";
import { soEspecialista } from "@/lib/pessoas-status";
import { temPapel, type AppRole } from "@/lib/types";

export const FILTROS_PAPEL = [
  { id: "mentor_dpp", rotulo: "Mentor DPP" },
  { id: "mentor_especialista", rotulo: "Especialista" },
  { id: "coordenacao", rotulo: "Coordenação" },
  { id: "supervisor", rotulo: "Auxiliar" },
  { id: "todos", rotulo: "Todos" },
] as const;

export type FiltroPapel = (typeof FILTROS_PAPEL)[number]["id"];

export const filtroPapelDeParam = (v: unknown): FiltroPapel | null =>
  FILTROS_PAPEL.find((f) => f.id === v)?.id ?? null;

/** Pessoa ativa da equipe, com os papéis efetivos (role ∪ profile_papeis). */
export type PessoaEquipe = {
  id: string;
  role?: AppRole | null;
  papeis?: AppRole[] | null;
};

type Opts = NonNullable<Parameters<typeof montarLinhas>[4]>;

export function linhasPorPapel(
  filtro: FiltroPapel | null,
  cfg: RelatorioConfig,
  duplas: DuplaFonte[],
  profs: Map<string, PessoaFonte>,
  mentorados: Map<string, PessoaFonte>,
  equipe: PessoaEquipe[],
  opts: Opts = {}
): LinhaRelatorio[] {
  const padrao = () => montarLinhas(cfg, duplas, profs, mentorados, opts);
  if (!filtro || cfg.granularidade !== "pessoas") return padrao();

  const fila = opts.fila ?? [];
  const especialistas = duplas.filter((d) => d.trilha === "especialista");
  const mentores = (ds: DuplaFonte[], comFila: Opts["fila"]) =>
    montarLinhas(cfg, ds, profs, mentorados, {
      ...opts,
      fila: comFila,
    }).filter((l) => l.__papel === "mentor");

  const daEquipe = (papel: AppRole, rotulo: string, ids: PessoaEquipe[]) =>
    ids
      .filter((p) => temPapel(comoPapel(p), papel))
      .flatMap((p) => {
        const f = profs.get(p.id);
        if (!f) return [];
        return [linhaEquipe(rotulo, f)];
      })
      .sort((a, b) => String(a.nome).localeCompare(String(b.nome), "pt-BR"));

  // auxiliar tem turma pela dupla que acompanha; coordenação não tem turma
  const auxiliares = () => {
    if (!cfg.turma) return equipe;
    const ids = new Set(
      duplas
        .filter(
          (d) =>
            montarLinhas({ ...cfg, granularidade: "duplas" }, [d], profs, mentorados, opts)
              .length > 0
        )
        .map((d) => d.supervisor_id)
    );
    return equipe.filter((p) => ids.has(p.id));
  };
  const semDuplaEsp = (fora: Set<string>) => {
    const comDupla = new Set(especialistas.map((d) => d.mentor_id));
    return equipe.filter((p) => !comDupla.has(p.id) && !fora.has(p.id));
  };
  const idsFila = new Set(
    fila.flatMap((i) => (i.papel_esperado === "mentor" ? [i.profile_id] : []))
  );

  switch (filtro) {
    case "mentor_dpp":
      return mentores(
        duplas.filter((d) => d.trilha !== "especialista"),
        fila.filter((i) => {
          if (i.papel_esperado !== "mentor") return false;
          const p = profs.get(i.profile_id);
          // só especialista não espera par (REALIZA-383)
          return !!p && !soEspecialista(p);
        })
      );
    case "mentor_especialista":
      return [
        ...mentores(especialistas, []).map((l) => ({
          ...l,
          papel: "Especialista",
        })),
        ...daEquipe("mentor_especialista", "Especialista", semDuplaEsp(new Set())),
      ];
    case "coordenacao":
      return daEquipe("coordenacao", "Coordenação", equipe);
    case "supervisor":
      return daEquipe("supervisor", "Auxiliar executivo", auxiliares());
    case "todos":
      return [
        ...padrao(),
        ...daEquipe("coordenacao", "Coordenação", equipe),
        ...daEquipe("supervisor", "Auxiliar executivo", auxiliares()),
        ...daEquipe("mentor_especialista", "Especialista", semDuplaEsp(idsFila)),
      ];
  }
}

const comoPapel = (p: PessoaEquipe) => ({
  role: p.role ?? null,
  papeis: p.papeis,
});

function linhaEquipe(papel: string, p: PessoaFonte): LinhaRelatorio {
  return {
    papel,
    nome: p.nome_social || p.nome || "",
    email: p.email ?? "",
    whatsapp: p.whatsapp ?? "",
    cidade_uf: [p.cidade, p.uf].filter(Boolean).join(" · "),
    par: "",
    status_dupla: "",
    iniciada_em: "",
    demanda: "",
    auxiliar: "",
  };
}
