import type { DadosRetrospectiva, FaseRetrospectiva } from "./retrospectiva";
import {
  momentosRetrospectiva,
  type PapelRetro,
  type RetroMomento,
} from "./retrospectiva-momentos";
import type { Trilha } from "./types";

// Domínio puro da edição multi-jornada (F5): regra de significância
// (mínimo de encontros/sessões pra entrar na soma), fase honesta
// ("zerada", "inicial", "parcial", "completa") e preservação de blocos
// separados por jornada quando há DPP + especialista.

export const CORTE_SIGNIFICANCIA_ENCONTROS = 2;

export type JornadaEdicaoInput = {
  duplaId: string;
  dados: DadosRetrospectiva;
  /** Momentos já derivados com papel/avaliações/visão do caller. Quando
   *  omitido em testes puros, deriva no recorte padrão. */
  momentos?: RetroMomento[];
  papel?: PapelRetro;
};

export type PeriodoRetro = {
  inicio: string | null;
  fim: string | null;
};

export type BlocoJornadaEdicao = {
  duplaId: string;
  trilha: Trilha;
  fase: FaseRetrospectiva;
  emAndamento: boolean;
  mentorNome: string;
  mentoradoNome: string;
  realizados: number;
  total: number;
  periodo: PeriodoRetro;
  rotuloFase: string | null;
  dados: DadosRetrospectiva;
  momentos: RetroMomento[];
};

export type StoryEdicao = {
  duplaId: string;
  trilha: Trilha;
  indiceJornada: number;
  totalJornadas: number;
  fase: FaseRetrospectiva;
  rotuloFase: string | null;
  momento: RetroMomento;
};

export type TotaisEdicaoRetro = {
  realizados: number;
  encontrosDpp: number;
  sessoesEspecialista: number;
  jornadas: number;
  combinadosFeitos: number;
  combinadosTotal: number;
  metasAtingidas: number;
  metasTotal: number;
};

export type EdicaoRetrospectiva = {
  fase: FaseRetrospectiva;
  exibir: boolean;
  multiJornada: boolean;
  subtituloFase: string | null;
  periodo: PeriodoRetro;
  totais: TotaisEdicaoRetro;
  jornadasFiltradas: number;
  jornadas: BlocoJornadaEdicao[];
  stories: StoryEdicao[];
};

export function rotuloFaseRetro(
  fase: FaseRetrospectiva,
  trilha: Trilha
): string | null {
  if (fase === "zerada") return null;
  if (fase === "inicial") return "começando";
  if (fase === "parcial") {
    return trilha === "especialista"
      ? "sessões até aqui"
      : "jornada até aqui";
  }
  return trilha === "especialista" ? "trilha concluída" : "jornada completa";
}

function timestampIso(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const ms = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso).getTime();
  return Number.isFinite(ms) ? ms : null;
}

function periodoDaJornada(dados: DadosRetrospectiva): PeriodoRetro {
  const inicio = dados.resumo.inicio ?? dados.encontros[0]?.data ?? null;
  const fim =
    dados.resumo.fim ?? dados.encontros.at(-1)?.data ?? inicio ?? null;
  return { inicio, fim };
}

function comporPeriodo(periodos: PeriodoRetro[]): PeriodoRetro {
  let inicio: string | null = null;
  let inicioMs: number | null = null;
  let fim: string | null = null;
  let fimMs: number | null = null;

  for (const p of periodos) {
    const iniMs = timestampIso(p.inicio);
    if (p.inicio && iniMs != null && (inicioMs == null || iniMs < inicioMs)) {
      inicio = p.inicio;
      inicioMs = iniMs;
    }
    const fMs = timestampIso(p.fim);
    if (p.fim && fMs != null && (fimMs == null || fMs > fimMs)) {
      fim = p.fim;
      fimMs = fMs;
    }
  }

  return { inicio, fim };
}

function realizadosDaJornada(dados: DadosRetrospectiva): number {
  return dados.resumo.realizados;
}

function montarBloco(
  item: JornadaEdicaoInput,
  faseBloco: FaseRetrospectiva = item.dados.fase
): BlocoJornadaEdicao {
  const { dados } = item;
  const trilha = dados.resumo.trilha;
  const momentos =
    item.momentos ??
    momentosRetrospectiva(dados, {
      papel: item.papel ?? "jovem",
      fase: faseBloco,
    });
  return {
    duplaId: item.duplaId,
    trilha,
    fase: faseBloco,
    emAndamento: faseBloco !== "completa",
    mentorNome: dados.resumo.mentorNome,
    mentoradoNome: dados.resumo.mentoradoNome,
    realizados: realizadosDaJornada(dados),
    total: Math.max(
      dados.resumo.total,
      ...dados.encontros.map((e) => e.numero),
      0
    ),
    periodo: periodoDaJornada(dados),
    rotuloFase: rotuloFaseRetro(faseBloco, trilha),
    dados,
    momentos,
  };
}

/** Compõe a edição da retrospectiva a partir de 1+ jornadas (DPP e/ou
 *  especialista), aplicando o corte de significância (>= 2 encontros),
 *  preservando blocos e stories separados quando há mais de uma jornada
 *  significativa e mantendo honestidade nas fases "inicial" e "parcial". */
export function comporEdicaoRetrospectiva(
  jornadas: JornadaEdicaoInput[]
): EdicaoRetrospectiva {
  const significativas = jornadas.filter(
    (j) => realizadosDaJornada(j.dados) >= CORTE_SIGNIFICANCIA_ENCONTROS
  );

  // Sem nenhuma jornada significativa (>= 2): se houver 1 encontro em alguma
  // jornada, informa "inicial" ("começando") sem espremer com outras de 0;
  // se todas tiverem 0, fase "zerada" (não exibe retrospectiva).
  if (significativas.length === 0) {
    const iniciais = jornadas.filter(
      (j) => realizadosDaJornada(j.dados) === 1
    );
    if (iniciais.length === 0) {
      return {
        fase: "zerada",
        exibir: false,
        multiJornada: false,
        subtituloFase: null,
        periodo: { inicio: null, fim: null },
        totais: {
          realizados: 0,
          encontrosDpp: 0,
          sessoesEspecialista: 0,
          jornadas: 0,
          combinadosFeitos: 0,
          combinadosTotal: 0,
          metasAtingidas: 0,
          metasTotal: 0,
        },
        jornadasFiltradas: jornadas.length,
        jornadas: [],
        stories: [],
      };
    }

    const unica = iniciais[0];
    const bloco = montarBloco(
      unica,
      unica.dados.fase === "completa" ? "completa" : "inicial"
    );
    const stories: StoryEdicao[] = bloco.momentos.map((momento) => ({
      duplaId: bloco.duplaId,
      trilha: bloco.trilha,
      indiceJornada: 0,
      totalJornadas: 1,
      fase: bloco.fase,
      rotuloFase: bloco.rotuloFase,
      momento,
    }));

    return {
      fase: "inicial",
      exibir: true,
      multiJornada: false,
      subtituloFase: "começando",
      periodo: bloco.periodo,
      totais: {
        realizados: 1,
        encontrosDpp: bloco.trilha === "dpp" ? 1 : 0,
        sessoesEspecialista: bloco.trilha === "especialista" ? 1 : 0,
        jornadas: 1,
        combinadosFeitos: bloco.dados.resumo.combinadosFeitos,
        combinadosTotal: bloco.dados.resumo.combinadosTotal,
        metasAtingidas: bloco.dados.pdm?.atingidas ?? 0,
        metasTotal: bloco.dados.pdm?.total ?? 0,
      },
      jornadasFiltradas: Math.max(0, jornadas.length - 1),
      jornadas: [bloco],
      stories,
    };
  }

  const blocos = significativas.map((item) => montarBloco(item));
  const multiJornada = blocos.length > 1;
  const todasCompletas = blocos.every((b) => b.fase === "completa");
  const fase: FaseRetrospectiva = todasCompletas ? "completa" : "parcial";

  const stories: StoryEdicao[] = blocos.flatMap((bloco, indiceJornada) =>
    bloco.momentos.map((momento) => ({
      duplaId: bloco.duplaId,
      trilha: bloco.trilha,
      indiceJornada,
      totalJornadas: blocos.length,
      fase: bloco.fase,
      rotuloFase: bloco.rotuloFase,
      momento,
    }))
  );

  const totais: TotaisEdicaoRetro = {
    realizados: blocos.reduce((s, b) => s + b.realizados, 0),
    encontrosDpp: blocos.reduce(
      (s, b) => s + (b.trilha === "dpp" ? b.realizados : 0),
      0
    ),
    sessoesEspecialista: blocos.reduce(
      (s, b) => s + (b.trilha === "especialista" ? b.realizados : 0),
      0
    ),
    jornadas: blocos.length,
    combinadosFeitos: blocos.reduce(
      (s, b) => s + b.dados.resumo.combinadosFeitos,
      0
    ),
    combinadosTotal: blocos.reduce(
      (s, b) => s + b.dados.resumo.combinadosTotal,
      0
    ),
    metasAtingidas: blocos.reduce(
      (s, b) => s + (b.dados.pdm?.atingidas ?? 0),
      0
    ),
    metasTotal: blocos.reduce((s, b) => s + (b.dados.pdm?.total ?? 0), 0),
  };

  const subtituloFase =
    fase === "completa"
      ? multiJornada
        ? "retrospectiva completa"
        : "jornada completa"
      : blocos.length === 1 && blocos[0].trilha === "especialista"
        ? "sessões até aqui"
        : "até aqui";

  return {
    fase,
    exibir: true,
    multiJornada,
    subtituloFase,
    periodo: comporPeriodo(blocos.map((b) => b.periodo)),
    totais,
    jornadasFiltradas: jornadas.length - blocos.length,
    jornadas: blocos,
    stories,
  };
}
