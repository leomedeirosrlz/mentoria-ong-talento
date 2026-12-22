import { COMPETENCIA_OPCOES, extraiRodaDaVida, type RodaDaVida } from "./forms/schema";
import { itensDaAutoavaliacao, type ItemCompetencia } from "./retrospectiva-competencias";
import type {
  DadosRetrospectiva,
  FaseRetrospectiva,
  RetroAplicacao,
} from "./retrospectiva";
import type { AvaliacaoJovem, Trilha } from "./types";

// REALIZA-379 — a retrospectiva como experiência: a mesma DadosRetrospectiva
// da 359 vira uma sequência de "momentos", um por tela. Puro e derivado:
// momento sem dado simplesmente não existe (nunca placeholder), e o recorte
// por papel sai daqui pronto — o renderer não decide privacidade.

export type PapelRetro = "jovem" | "mentor" | "staff";

export type DeltaRoda = { id: string; label: string; de: number; para: number };

export type RetroMomento =
  | {
      tipo: "capa";
      datasParciais?: boolean;
      /** null no recorte do mentor — a edição dele nunca nomeia a jovem. */
      jovem: string | null;
      mentor: string;
      trilha: Trilha;
      inicio: string | null;
      fim: string | null;
      fase: FaseRetrospectiva;
      emAndamento: boolean;
      /** Marco "Início" do cronograma da turma, quando vem antes do primeiro
       *  encontro (spec 033). Só o motor de destaques preenche. */
      inicioTurma?: string | null;
    }
  | {
      tipo: "numeros";
      realizados: number;
      total: number;
      duracao: Duracao | null;
      sessao: boolean;
    }
  | {
      tipo: "trilha";
      total: number;
      sessao: boolean;
      encontros: {
        numero: number;
        data: string | null;
        tema: string | null;
        /** avaliação do mentor — só no recorte mentor/staff */
        avaliacao: AvaliacaoJovem | null;
      }[];
    }
  | {
      tipo: "sentimentos";
      papel: PapelRetro;
      n: number;
      media: number | null;
      trajetoria: { primeiro: number; ultimo: number } | null;
      temasTop: string[];
      /** chave do SENTIMENTO_AVALIACAO mais citado — nunca no recorte mentor */
      sentimentoTop: string | null;
      pctAvanceiSim: number | null;
      /** Contagem crua por trás do percentual. Edições salvas antes não têm. */
      avancei?: { sim: number; de: number } | null;
    }
  | {
      tipo: "roda";
      inicial: RodaDaVida | null;
      formal: RodaDaVida | null;
      deltas: DeltaRoda[];
    }
  | {
      tipo: "plano";
      atingidas: number;
      total: number;
      lista: { titulo: string; atingidaEm: string | null }[];
      /** Títulos das metas ainda em andamento, na ordem do plano. Opcional:
       *  cenas montadas antes do campo seguem válidas e só não mostram título. */
      andamento?: string[];
      /** a Declaração de Visão — texto dela, só no recorte da jovem */
      visao: string | null;
    }
  | {
      tipo: "combinados";
      feitos: number;
      total: number;
      lista: string[];
    }
  | {
      tipo: "registros";
      sessao: boolean;
      encontros: { numero: number; trechos: { rotulo: string; texto: string }[] }[];
      /** "resumo-notas"/"resumo-anexos": títulos e resumos que o modelo
       *  escreveu a partir das notas internas do mentor (ou dos anexos PDF
       *  dele), no lote, e que a coordenação revisou. Ausente: trechos
       *  copiados do registro. */
      origem?: "resumo-notas" | "resumo-anexos";
    }
  | {
      tipo: "competencias";
      jaFacoBemInicio: number | null;
      jaFacoBemFim: number | null;
      total: number;
      /** Cada competência com as duas marcações. Edições salvas antes
       *  desta leitura só têm as contagens. */
      itens?: ItemCompetencia[];
    }
  // Destaques (spec 034): derivados pelo motor em retrospectiva-destaques.ts.
  | {
      tipo: "horas";
      /** Soma de duracao_min; só existe quando toda sessão tem duração. */
      minutos: number;
      encontros: number;
      /** Conversas por trás dos minutos: sessão combinada junta dois
       *  encontros numa conversa. Ausente em rascunhos antigos. */
      conversas?: number;
      sessao: boolean;
    }
  | {
      tipo: "assuntos";
      lista: { id: string; tema: string; encontros: number; numeros: number[] }[];
      /** Os encontros citados na lista, para abrir cada assunto. */
      encontros: { numero: number; data: string | null; tema: string | null }[];
    }
  | {
      tipo: "persona";
      id: string;
      nome: string;
      frase: string;
      /** "modelo" só quando a copy revisada do apelido foi reaplicada. */
      origem: "regra" | "modelo";
    }
  | {
      tipo: "final";
      /** null no recorte do mentor — mesma poda da capa. */
      jovem: string | null;
      mentor: string;
      papel: PapelRetro;
      fase: FaseRetrospectiva;
      emAndamento: boolean;
    };

export type TipoMomento = RetroMomento["tipo"];

export type Duracao = { dias: number; semanas: number; meses: number };

const DIA_MS = 86_400_000;

function dia(iso: string): number {
  // "YYYY-MM-DD" lê como meio-dia local; ISO com hora segue como veio
  return new Date(iso.length === 10 ? `${iso}T12:00:00` : iso).getTime();
}

/** Quanto a jornada durou, do início ao fim (ou à última data conhecida).
 *  Null sem início ou com intervalo invertido — a copy não inventa tempo. */
export function duracaoJornada(
  inicio: string | null,
  fim: string | null
): Duracao | null {
  if (!inicio || !fim) return null;
  const dias = Math.round((dia(fim) - dia(inicio)) / DIA_MS);
  if (!Number.isFinite(dias) || dias < 1) return null;
  return {
    dias,
    semanas: Math.max(1, Math.round(dias / 7)),
    meses: Math.round(dias / 30.44),
  };
}

/** "8 meses" / "6 semanas" — o recorte que lê natural numa frase. */
export function duracaoTexto(d: Duracao): string {
  if (d.dias < 7) return d.dias === 1 ? "1 dia" : `${d.dias} dias`;
  if (d.meses >= 2) return `${d.meses} meses`;
  return d.semanas === 1 ? "1 semana" : `${d.semanas} semanas`;
}

/** As áreas da roda que mais cresceram, pareadas por id (a roda formal é
 *  a mesma do instrumento — área sem nota em uma das pontas fica fora).
 *  Só crescimento entra: o momento celebra, a queda fica no documento. */
export function deltasRoda(
  inicial: RodaDaVida | null,
  formal: RodaDaVida | null,
  n = 3
): DeltaRoda[] {
  if (!inicial || !formal) return [];
  const antes = new Map(
    inicial.quadrantes.flatMap((q) => q.areas).map((a) => [a.id, a.nota])
  );
  return formal.quadrantes
    .flatMap((q) => q.areas)
    .flatMap((a) => {
      const de = antes.get(a.id);
      return de != null && a.nota != null && a.nota > de
        ? [{ id: a.id, label: a.label, de, para: a.nota }]
        : [];
    })
    .sort((x, y) => y.para - y.de - (x.para - x.de) || x.label.localeCompare(y.label))
    .slice(0, n);
}

function contaJaFacoBem(r: RetroAplicacao | null): number | null {
  if (!r) return null;
  return Object.values(r.respostas).filter((v) => v === COMPETENCIA_OPCOES[0])
    .length;
}

function totalCompetencias(r: RetroAplicacao | null): number {
  if (!r) return 0;
  return Object.values(r.respostas).filter((v) =>
    (COMPETENCIA_OPCOES as readonly unknown[]).includes(v)
  ).length;
}

function contaTop(chaves: (string | null | undefined)[]): string | null {
  const map = new Map<string, number>();
  for (const k of chaves) if (k) map.set(k, (map.get(k) ?? 0) + 1);
  return (
    [...map.entries()].sort(
      (a, b) => b[1] - a[1] || a[0].localeCompare(b[0])
    )[0]?.[0] ?? null
  );
}

/** A sequência da experiência. `avaliacoes` são as linhas cruas que o
 *  leitor já pode ler (jovem: as dela; staff: as do RLS) — o mentor DPP
 *  não passa nada e o momento degrada pra média quantizada que já mora em
 *  `dados.resumo.avaliacaoJovem`. `visao` só faz sentido no recorte dela. */
export function momentosRetrospectiva(
  dados: DadosRetrospectiva,
  opts: {
    papel: PapelRetro;
    avaliacoes?: { sentimento: string | null; avancei: string | null }[];
    visao?: string | null;
    fase?: FaseRetrospectiva;
  }
): RetroMomento[] {
  const { resumo } = dados;
  const { papel } = opts;
  const fase = opts.fase ?? dados.fase;
  const emAndamento = fase !== "completa";
  const sessao = resumo.trilha === "especialista";
  const staffOuMentor = papel !== "jovem";
  const momentos: RetroMomento[] = [];

  momentos.push({
    tipo: "capa",
    jovem: papel === "mentor" ? null : resumo.mentoradoNome,
    mentor: resumo.mentorNome,
    trilha: resumo.trilha,
    inicio: resumo.inicio,
    fim: resumo.fim,
    fase,
    emAndamento,
  });

  const total = Math.max(
    resumo.total,
    ...dados.encontros.map((e) => e.numero),
    0
  );
  if (resumo.realizados > 0) {
    const ultimo = dados.encontros.at(-1)?.data ?? null;
    momentos.push({
      tipo: "numeros",
      realizados: resumo.realizados,
      total,
      duracao: duracaoJornada(resumo.inicio, resumo.fim ?? ultimo),
      sessao,
    });
  }

  if (dados.encontros.length > 0) {
    momentos.push({
      tipo: "trilha",
      total,
      sessao,
      encontros: dados.encontros.map((e) => ({
        numero: e.numero,
        data: e.data,
        tema: e.tema,
        avaliacao: staffOuMentor ? e.avaliacao : null,
      })),
    });
  }

  const aj = resumo.avaliacaoJovem;
  if (aj && aj.n > 0) {
    const cruas = papel === "mentor" ? [] : (opts.avaliacoes ?? []);
    const comAvancei = cruas.filter((a) => a.avancei != null);
    const momento: RetroMomento = {
      tipo: "sentimentos",
      papel,
      n: aj.n,
      media: aj.media,
      trajetoria: papel === "mentor" ? null : aj.trajetoria,
      temasTop: papel === "mentor" ? [] : aj.temasTop,
      sentimentoTop: contaTop(cruas.map((a) => a.sentimento)),
      pctAvanceiSim: comAvancei.length
        ? Math.round(
            (comAvancei.filter((a) => a.avancei === "sim").length /
              comAvancei.length) *
              100
          )
        : null,
      avancei: comAvancei.length
        ? {
            sim: comAvancei.filter((a) => a.avancei === "sim").length,
            de: comAvancei.length,
          }
        : null,
    };
    // pro mentor sem média liberada não há o que contar — o momento some
    if (momento.media != null || momento.temasTop.length > 0) {
      momentos.push(momento);
    }
  }

  if (dados.roda) {
    const inicial = dados.roda.inicial
      ? extraiRodaDaVida(dados.roda.campos, dados.roda.inicial.respostas)
      : null;
    const formal = dados.roda.formal
      ? extraiRodaDaVida(dados.roda.campos, dados.roda.formal.respostas)
      : null;
    if (inicial || formal) {
      momentos.push({
        tipo: "roda",
        inicial,
        formal,
        deltas: deltasRoda(inicial, formal),
      });
    }
  }

  const visao = papel === "jovem" ? (opts.visao?.trim() || null) : null;
  if ((dados.pdm && dados.pdm.total > 0) || visao) {
    momentos.push({
      tipo: "plano",
      atingidas: dados.pdm?.atingidas ?? 0,
      total: dados.pdm?.total ?? 0,
      lista: dados.pdm?.atingidasLista ?? [],
      andamento: (dados.pdm?.emAndamentoLista ?? [])
        .map((m) => m.titulo.trim())
        .filter(Boolean),
      visao,
    });
  }

  if (dados.combinados.length > 0) {
    const feitos = dados.combinados.filter((c) => c.status === "feito");
    momentos.push({
      tipo: "combinados",
      feitos: feitos.length,
      total: dados.combinados.length,
      lista: feitos.map((c) => c.descricao).filter(Boolean),
    });
  }

  if (staffOuMentor) {
    const comTrecho = dados.encontros.filter((e) => e.trechos.length > 0);
    if (comTrecho.length > 0) {
      momentos.push({
        tipo: "registros",
        sessao,
        encontros: comTrecho.map((e) => ({
          numero: e.numero,
          trechos: e.trechos,
        })),
      });
    }
    if (dados.checklist) {
      const ini = contaJaFacoBem(dados.checklist.inicio);
      const fim = contaJaFacoBem(dados.checklist.final);
      const totalComp = Math.max(
        totalCompetencias(dados.checklist.inicio),
        totalCompetencias(dados.checklist.final)
      );
      if ((ini != null || fim != null) && totalComp > 0) {
        momentos.push({
          tipo: "competencias",
          jaFacoBemInicio: ini,
          jaFacoBemFim: fim,
          total: totalComp,
          itens: itensDaAutoavaliacao(
            dados.checklist.campos,
            dados.checklist.inicio,
            dados.checklist.final,
          ),
        });
      }
    }
  }

  momentos.push({
    tipo: "final",
    jovem: papel === "mentor" ? null : resumo.mentoradoNome,
    mentor: resumo.mentorNome,
    papel,
    fase,
    emAndamento,
  });

  return momentos;
}

/** Primeiro nome — o artefato fala como gente, não como cadastro. */
export function primeiroNome(nome: string): string {
  return nome.trim().split(/\s+/)[0] || nome;
}
