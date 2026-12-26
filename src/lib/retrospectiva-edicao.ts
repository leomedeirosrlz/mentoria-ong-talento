import type { DadosRetrospectiva, FaseRetrospectiva } from "./retrospectiva";
import {
  momentosRetrospectiva,
  type PapelRetro,
  type RetroMomento,
} from "./retrospectiva-momentos";
import { ATIVIDADES_ENCONTRO, PROXIMO_PASSO_LABEL } from "./ciclo";
import type { DuplaStatus, Trilha } from "./types";

// Domínio puro da edição multi-jornada (F5): regra de significância
// (mínimo de encontros/sessões pra entrar na soma), fase honesta
// ("zerada", "inicial", "parcial", "completa") e preservação de blocos
// separados por jornada quando há DPP + especialista.
//
// Contrato da edição por pessoa (fechado na fatia 1 da retro agregada):
// - `leitorId` é a chave da edição. É o `profiles.id` de quem lê; em TS
//   usamos camelCase, mas ele representa o `leitor_id` exigido pelo contrato.
// - `duplaId` nunca identifica a edição: cada capítulo carrega `origem`
//   estável (dupla, trilha, status e período de vínculo).
// - `timeline` mistura início de capítulo, encontros e transições de dupla
//   sem somar encontro duas vezes. Encontros repetidos no número em rematch
//   são fatos distintos porque a origem (dupla) é outra.
// - no recorte `mentor`, `mentoradoNome` do bloco e `jovem` dos momentos de
//   capa/final ficam null; o loader também substitui o nome dentro de `dados`
//   por um rótulo genérico e carrega sem notas internas.

export const CORTE_SIGNIFICANCIA_ENCONTROS = 2;
export const ROTULO_JOVEM_RECORTE_MENTOR = "a jovem";

export type OrigemJornadaEdicao = {
  duplaId: string;
  trilha: Trilha;
  status: DuplaStatus;
  iniciadaEm: string | null;
  encerradaEm: string | null;
};

export type JornadaEdicaoInput = {
  origem: OrigemJornadaEdicao;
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
  origem: OrigemJornadaEdicao;
  duplaId: string;
  trilha: Trilha;
  papel: PapelRetro;
  fase: FaseRetrospectiva;
  emAndamento: boolean;
  mentorNome: string;
  /** Null no recorte do mentor: a edição agregada dele não expõe nome de
   *  jovem em nenhum capítulo. Jovem/staff conservam o recorte que já tinham. */
  mentoradoNome: string | null;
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

export type EventoTimelineEdicao =
  | {
      tipo: "inicio_jornada";
      chave: string;
      duplaId: string;
      trilha: Trilha;
      indiceJornada: number;
      data: string | null;
    }
  | {
      tipo: "encontro";
      chave: string;
      duplaId: string;
      trilha: Trilha;
      indiceJornada: number;
      encontroId: string | null;
      numero: number;
      data: string | null;
      tema: string | null;
    }
  | {
      tipo: "transicao_dupla";
      chave: string;
      deDuplaId: string;
      paraDuplaId: string;
      deIndiceJornada: number;
      paraIndiceJornada: number;
      trilha: "dpp";
      data: string | null;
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
  leitorId: string;
  papel: PapelRetro;
  fase: FaseRetrospectiva;
  exibir: boolean;
  multiJornada: boolean;
  subtituloFase: string | null;
  periodo: PeriodoRetro;
  timeline: EventoTimelineEdicao[];
  totais: TotaisEdicaoRetro;
  jornadasFiltradas: number;
  jornadas: BlocoJornadaEdicao[];
  stories: StoryEdicao[];
};

export type ComporEdicaoOptions = {
  /** Chave da pessoa que lê (`profiles.id`). A edição nunca é indexed por
   *  dupla: dupla é capítulo, não sujeito. */
  leitorId: string;
  papel?: PapelRetro;
};

export function rotuloFaseRetro(
  fase: FaseRetrospectiva,
  trilha: Trilha,
): string | null {
  if (fase === "zerada") return null;
  if (fase === "inicial") return "começando";
  if (fase === "parcial") {
    return trilha === "especialista" ? "sessões até aqui" : "jornada até aqui";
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

const ROTULOS_NOTAS_INTERNAS = new Set([
  "Reflexões",
  "Dificuldade",
  "Observações",
  "Apoio",
]);

const ATIVIDADES_DA_LISTA = new Set<string>(ATIVIDADES_ENCONTRO);

const PROXIMO_PASSO_DA_LISTA = new Set<string>([
  ...Object.values(PROXIMO_PASSO_LABEL),
  // rótulo de antes: texto já salvo com ele continua sendo opção da lista
  "Realizar novo feedback",
]);

/** "O que rolou" junta as opções marcadas no registro. As da lista fixa são
 *  rótulos do formulário, não palavras do mentor: só a atividade escrita à
 *  mão continua na tela "Que palavras você deixou no papel?". O mesmo vale
 *  para o rótulo fixo de "Próximo passo"; o detalhe "outro" escrito à mão
 *  não está nos valores da lista e fica. */
function palavrasDoMentor(trecho: { rotulo: string; texto: string }) {
  if (
    trecho.rotulo === "Próximo passo" &&
    PROXIMO_PASSO_DA_LISTA.has(trecho.texto)
  ) {
    return null;
  }
  if (trecho.rotulo !== "O que rolou") return trecho;
  const proprias = trecho.texto
    .split(" · ")
    .map((parte) => parte.trim())
    .filter((parte) => parte && !ATIVIDADES_DA_LISTA.has(parte));
  return proprias.length ? { ...trecho, texto: proprias.join(" · ") } : null;
}

/** Poda defensiva dos momentos no recorte do mentor. O loader já carrega sem
 *  notas internas; este filtro cobre o contrato mesmo quando o caller passou
 *  `momentos` prontos — nome de jovem some sempre e trechos internos não
 *  atravessam por acidente. A Roda da Vida é instrumento da jovem e não entra
 *  na edição do mentor. O resumo revisado das notas (e o resumo com
 *  documento de anexo, mesma origem validada) já passou pela fila e
 *  atravessa como está. */
export function podarMomentosDoRecorteMentor(
  momentos: RetroMomento[],
): RetroMomento[] {
  return momentos.flatMap((momento): RetroMomento[] => {
    if (momento.tipo === "capa" || momento.tipo === "final") {
      return [{ ...momento, jovem: null }];
    }
    if (momento.tipo === "roda") return [];
    if (momento.tipo === "registros") {
      if (
        momento.origem === "resumo-notas" ||
        momento.origem === "resumo-anexos"
      ) {
        return [momento];
      }
      const encontros = momento.encontros.flatMap((encontro) => {
        const trechos = encontro.trechos.flatMap((trecho) => {
          if (ROTULOS_NOTAS_INTERNAS.has(trecho.rotulo)) return [];
          const proprio = palavrasDoMentor(trecho);
          return proprio ? [proprio] : [];
        });
        return trechos.length ? [{ ...encontro, trechos }] : [];
      });
      return encontros.length ? [{ ...momento, encontros }] : [];
    }
    return [momento];
  });
}

/** Aplica a poda estrutural de identidade da jovem antes da composição do
 *  mentor. O rótulo genérico mantém o shape de DadosRetrospectiva sem carregar
 *  nome real; capa/final ainda saem null pela poda de momentos/bloco. */
export function podarDadosDoRecorteMentor(
  dados: DadosRetrospectiva,
): DadosRetrospectiva {
  return {
    ...dados,
    // A Roda da Vida é da jovem: sem ela aqui, nem tela nem fala da Liza
    // sobre a roda chegam ao mentor.
    roda: null,
    resumo: {
      ...dados.resumo,
      mentoradoNome: ROTULO_JOVEM_RECORTE_MENTOR,
    },
  };
}

function montarBloco(
  item: JornadaEdicaoInput,
  papelEdicao: PapelRetro,
  faseBloco: FaseRetrospectiva = item.dados.fase,
): BlocoJornadaEdicao {
  const { dados } = item;
  const trilha = dados.resumo.trilha;
  const papel = item.papel ?? papelEdicao;
  const derivados =
    item.momentos ??
    momentosRetrospectiva(dados, {
      papel,
      fase: faseBloco,
    });
  const momentos =
    papel === "mentor" ? podarMomentosDoRecorteMentor(derivados) : derivados;
  return {
    origem: item.origem,
    duplaId: item.origem.duplaId,
    trilha,
    papel,
    fase: faseBloco,
    emAndamento: faseBloco !== "completa",
    mentorNome: dados.resumo.mentorNome,
    mentoradoNome: papel === "mentor" ? null : dados.resumo.mentoradoNome,
    realizados: realizadosDaJornada(dados),
    total: Math.max(
      dados.resumo.total,
      ...dados.encontros.map((e) => e.numero),
      0,
    ),
    periodo: periodoDaJornada(dados),
    rotuloFase: rotuloFaseRetro(faseBloco, trilha),
    dados,
    momentos,
  };
}

function prioridadeTimeline(evento: EventoTimelineEdicao): number {
  if (evento.tipo === "transicao_dupla") return 0;
  if (evento.tipo === "inicio_jornada") return 1;
  return 2;
}

function montarTimeline(blocos: BlocoJornadaEdicao[]): EventoTimelineEdicao[] {
  const eventos: EventoTimelineEdicao[] = [];
  const chavesEncontro = new Set<string>();

  blocos.forEach((bloco, indiceJornada) => {
    eventos.push({
      tipo: "inicio_jornada",
      chave: `inicio:${bloco.duplaId}`,
      duplaId: bloco.duplaId,
      trilha: bloco.trilha,
      indiceJornada,
      data: bloco.periodo.inicio,
    });

    for (const encontro of bloco.dados.encontros) {
      const chave = encontro.id
        ? `encontro:id:${encontro.id}`
        : `encontro:${bloco.duplaId}:${encontro.numero}:${encontro.data ?? "sem-data"}`;
      if (chavesEncontro.has(chave)) continue;
      chavesEncontro.add(chave);
      eventos.push({
        tipo: "encontro",
        chave,
        duplaId: bloco.duplaId,
        trilha: bloco.trilha,
        indiceJornada,
        encontroId: encontro.id ?? null,
        numero: encontro.numero,
        data: encontro.data,
        tema: encontro.tema,
      });
    }
  });

  const dpp = blocos
    .map((bloco, indiceJornada) => ({ bloco, indiceJornada }))
    .filter((item) => item.bloco.trilha === "dpp");
  for (let i = 1; i < dpp.length; i += 1) {
    const anterior = dpp[i - 1];
    const atual = dpp[i];
    if (anterior.bloco.duplaId === atual.bloco.duplaId) continue;
    eventos.push({
      tipo: "transicao_dupla",
      chave: `transicao:${anterior.bloco.duplaId}:${atual.bloco.duplaId}`,
      deDuplaId: anterior.bloco.duplaId,
      paraDuplaId: atual.bloco.duplaId,
      deIndiceJornada: anterior.indiceJornada,
      paraIndiceJornada: atual.indiceJornada,
      trilha: "dpp",
      data:
        atual.bloco.periodo.inicio ??
        anterior.bloco.periodo.fim ??
        anterior.bloco.periodo.inicio,
    });
  }

  return eventos
    .map((evento, ordem) => ({ evento, ordem }))
    .sort((a, b) => {
      const ta = timestampIso(a.evento.data);
      const tb = timestampIso(b.evento.data);
      if (ta == null && tb != null) return 1;
      if (ta != null && tb == null) return -1;
      if (ta != null && tb != null && ta !== tb) return ta - tb;
      const prioridade =
        prioridadeTimeline(a.evento) - prioridadeTimeline(b.evento);
      return prioridade || a.ordem - b.ordem;
    })
    .map((item) => item.evento);
}

function totaisZerados(): TotaisEdicaoRetro {
  return {
    realizados: 0,
    encontrosDpp: 0,
    sessoesEspecialista: 0,
    jornadas: 0,
    combinadosFeitos: 0,
    combinadosTotal: 0,
    metasAtingidas: 0,
    metasTotal: 0,
  };
}

/** Compõe a edição da retrospectiva de UMA pessoa a partir de 1+ jornadas
 *  (DPP e/ou especialista), aplicando o corte de significância (>= 2
 *  encontros), preservando capítulos e stories separados e mantendo
 *  honestidade nas fases "inicial" e "parcial". */
export function comporEdicaoRetrospectiva(
  jornadas: JornadaEdicaoInput[],
  opts: ComporEdicaoOptions,
): EdicaoRetrospectiva {
  const papel = opts.papel ?? "jovem";
  const significativas = jornadas.filter(
    (j) => realizadosDaJornada(j.dados) >= CORTE_SIGNIFICANCIA_ENCONTROS,
  );

  // Sem nenhuma jornada significativa (>= 2): se houver 1 encontro em alguma
  // jornada, informa "inicial" ("começando") sem espremer com outras de 0;
  // se todas tiverem 0, fase "zerada" (não exibe retrospectiva).
  if (significativas.length === 0) {
    const iniciais = jornadas.filter((j) => realizadosDaJornada(j.dados) === 1);
    if (iniciais.length === 0) {
      return {
        leitorId: opts.leitorId,
        papel,
        fase: "zerada",
        exibir: false,
        multiJornada: false,
        subtituloFase: null,
        periodo: { inicio: null, fim: null },
        timeline: [],
        totais: totaisZerados(),
        jornadasFiltradas: jornadas.length,
        jornadas: [],
        stories: [],
      };
    }

    const unica = iniciais[0];
    const bloco = montarBloco(
      unica,
      papel,
      unica.dados.fase === "completa" ? "completa" : "inicial",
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
      leitorId: opts.leitorId,
      papel,
      fase: "inicial",
      exibir: true,
      multiJornada: false,
      subtituloFase: "começando",
      periodo: bloco.periodo,
      timeline: montarTimeline([bloco]),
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

  const blocos = significativas.map((item) => montarBloco(item, papel));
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
    })),
  );

  const totais: TotaisEdicaoRetro = {
    realizados: blocos.reduce((s, b) => s + b.realizados, 0),
    encontrosDpp: blocos.reduce(
      (s, b) => s + (b.trilha === "dpp" ? b.realizados : 0),
      0,
    ),
    sessoesEspecialista: blocos.reduce(
      (s, b) => s + (b.trilha === "especialista" ? b.realizados : 0),
      0,
    ),
    jornadas: blocos.length,
    combinadosFeitos: blocos.reduce(
      (s, b) => s + b.dados.resumo.combinadosFeitos,
      0,
    ),
    combinadosTotal: blocos.reduce(
      (s, b) => s + b.dados.resumo.combinadosTotal,
      0,
    ),
    metasAtingidas: blocos.reduce(
      (s, b) => s + (b.dados.pdm?.atingidas ?? 0),
      0,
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
    leitorId: opts.leitorId,
    papel,
    fase,
    exibir: true,
    multiJornada,
    subtituloFase,
    periodo: comporPeriodo(blocos.map((b) => b.periodo)),
    timeline: montarTimeline(blocos),
    totais,
    jornadasFiltradas: jornadas.length - blocos.length,
    jornadas: blocos,
    stories,
  };
}
