import { createHash } from "node:crypto";

import {
  extraiRodaDaVida,
  mesmasAreas,
  type FormularioCampo,
  type RespostaValor,
  type RodaDaVida,
} from "./forms/schema";
import type {
  DadosRetrospectiva,
  FaseRetrospectiva,
  RetroAplicacao,
} from "./retrospectiva";
import {
  sequenciaDeVisitas,
  type AtividadeRetro,
} from "./retrospectiva-atividade";
import type { DadosStories } from "./retrospectiva-stories";
import type { Trilha } from "./types";

// Contrato factual puro da engine de retrospectiva em massa. O módulo não
// lê banco nem chama provider: ele reorganiza o recorte que o caller já
// montou para o papel leitor. Trechos de registro, checklist do mentor,
// observações, reflexões, anamnese e pedido de apoio ficam fora por
// construção — nenhum fato abaixo consome `trechos` nem `checklist`.
// Exceção fora deste contrato (spec 034, US6): com RETROSPECTIVA_NOTAS_IA=1
// o lote manda ao modelo as notas internas do próprio mentor, higienizadas,
// para títulos e resumos revisados (retrospectiva-notas-ia.ts). Elas não
// passam por aqui, não viram fato e não entram no snapshot nem na hash.

export type RetroPapelLeitura =
  | "jovem"
  | "mentor"
  | "coordenacao"
  | "especialista";

export type RetroFatoValor = string | number | boolean | null;

export type RetroFato = {
  ref: string;
  tipo: string;
  dupla_id: string;
  papel_leitura: RetroPapelLeitura | "servico";
  valores: Record<string, RetroFatoValor>;
  elegivel: boolean;
  motivo_exclusao?: string;
};

export type RetroFatosJornada = {
  dupla_id: string;
  trilha: Trilha;
  fase: FaseRetrospectiva;
  inicio: string | null;
  fim: string | null;
  refs_fatos: string[];
};

export type RetroJanelaEdicao = {
  inicio: string | null;
  fim: string | null;
  visitas_desde: string | null;
  cobertura_visitas: "90d_parcial" | "periodo_completo" | "sem_eventos";
};

export type RetroEntradaEdicao = {
  versao: 1;
  /** Perfil cujo recorte de jornada está sendo narrado. Em leituras de
   *  staff/mentor pode diferir do perfil do leitor. */
  profile_id: string;
  leitor: { profile_id: string; papel: RetroPapelLeitura };
  edicao_key: string;
  fontes_hash: string;
  gerado_em: string;
  janela: RetroJanelaEdicao;
  jornadas: RetroFatosJornada[];
  fatos: Record<string, RetroFato>;
  slots_locais: Record<string, string>;
  /** Presente quando a composição é conhecida mas não pode gerar na v1.
   *  Multi-jornada/rematch não mistura fatos nem escolhe uma relação. */
  exclusao?: { motivo: "multi_jornada_pendente" };
};

export const RETRO_CENAS_GERAVEIS = [
  "abertura",
  "primeira_conversa",
  "intervalo",
  "encontros_horas",
  "assuntos",
  "perfil",
  "combinados",
  "liza",
  "roda",
] as const;

export type RetroCenaId = (typeof RETRO_CENAS_GERAVEIS)[number];

export const RETRO_SLOTS_PERMITIDOS = [
  "primeiro_nome",
  "turma",
  "data_primeiro_encontro",
  "tema_primeiro",
  "area_roda",
  "roda_inicial",
  "roda_formal",
  "titulo_meta",
  "titulo_combinado",
  "encontros_realizados",
  "encontros_total",
  "tempo_em_dupla",
  "horas_de_encontro",
  "tema_principal",
  "periodo",
  "combinados_feitos",
  "combinados_total",
  "metas_atingidas",
  "metas_total",
  "mensagens_liza",
  "semanas_seguidas",
  "materiais_explorados",
] as const;

export type RetroSlotPermitido = (typeof RETRO_SLOTS_PERMITIDOS)[number];

export function retroCenaIdValido(cena: string): cena is RetroCenaId {
  return (RETRO_CENAS_GERAVEIS as readonly string[]).includes(cena);
}

/** Compatibilidade da âncora pela referência estável da seção 4.1. O tipo
 *  do fato acompanha a ref; validar pela ref evita duplicar a tabela em
 *  strings soltas de tipo. */
export function refFatoCompativelComCena(
  cena: RetroCenaId,
  ref: string,
): boolean {
  switch (cena) {
    case "abertura":
      return ref === "edicao:periodo" || ref === "encontro:primeiro";
    case "primeira_conversa":
      return ref === "turma:inicio" || ref === "encontro:primeiro";
    case "intervalo":
      return (
        ref === "encontros:contagem" ||
        ref === "encontro:primeiro" ||
        ref === "edicao:periodo"
      );
    case "encontros_horas":
      return ref === "encontros:contagem" || ref === "tempo:total";
    case "assuntos":
      return ref.startsWith("assunto:");
    case "perfil":
      return ref.startsWith("persona:");
    case "combinados":
      return ref === "combinados:contagem" || ref.startsWith("combinado:");
    case "liza":
      return (
        ref === "liza:mensagens" ||
        ref.startsWith("atividade:") ||
        ref === "pdm:contagem" ||
        ref.startsWith("roda:")
      );
    case "roda":
      return ref.startsWith("roda:");
  }
}

// ---------- hashing canônico ----------

export function canonicalJson(valor: unknown): string {
  if (valor === null) return "null";
  if (Array.isArray(valor)) {
    return `[${valor.map((item) => canonicalJson(item)).join(",")}]`;
  }
  switch (typeof valor) {
    case "string":
      return JSON.stringify(valor);
    case "number":
      return Number.isFinite(valor) ? JSON.stringify(valor) : "null";
    case "boolean":
      return valor ? "true" : "false";
    case "object": {
      const partes = Object.entries(valor as Record<string, unknown>)
        .filter(([, v]) => v !== undefined)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`);
      return `{${partes.join(",")}}`;
    }
    default:
      return "null";
  }
}

export function sha256Canonico(valor: unknown): string {
  return createHash("sha256").update(canonicalJson(valor)).digest("hex");
}

export function calcularEdicaoKey(input: {
  leitor: { profile_id: string; papel: RetroPapelLeitura };
  jornadas: readonly { duplaId: string; trilha: Trilha }[];
  janela: { inicio: string | null; fim: string | null };
}): string {
  const pares = input.jornadas
    .map((j) => ({ dupla_id: j.duplaId, trilha: j.trilha }))
    .sort(
      (a, b) =>
        a.dupla_id.localeCompare(b.dupla_id) ||
        a.trilha.localeCompare(b.trilha),
    );
  return sha256Canonico({
    leitor_profile_id: input.leitor.profile_id,
    papel: input.leitor.papel,
    dupla_ids: pares.map((p) => p.dupla_id),
    trilhas: pares.map((p) => p.trilha),
    inicio: input.janela.inicio,
    fim: input.janela.fim,
  }).slice(0, 24);
}

export function calcularFontesHash(
  fatos: Record<string, RetroFato>,
  slotsLocais: Record<string, string>,
): string {
  const fatosOrdenados = Object.values(fatos)
    .map((fato) => ({
      ...fato,
      valores: Object.fromEntries(
        Object.entries(fato.valores).sort(([a], [b]) => a.localeCompare(b)),
      ),
    }))
    .sort(
      (a, b) =>
        a.ref.localeCompare(b.ref) || a.dupla_id.localeCompare(b.dupla_id),
    );
  const slotsOrdenados = Object.entries(slotsLocais).sort(([a], [b]) =>
    a.localeCompare(b),
  );
  return sha256Canonico({
    fatos: fatosOrdenados,
    slots_locais: slotsOrdenados,
  }).slice(0, 24);
}

// ---------- validação da Roda ----------

export type RetroRodaEntrada = {
  roda: RodaDaVida | null;
  respostas?: Record<string, RespostaValor> | null;
  respondidoEm?: string | null;
};

export type ValidacaoRodaRetro =
  | {
      status: "ok";
      deltas: { ref: string; area: string; de: number; para: number }[];
    }
  | {
      status: "invalida";
      motivo:
        | "sem_par"
        | "estrutura_divergente"
        | "respostas_incompletas"
        | "nota_invalida"
        | "reflexao_insuficiente"
        | "sem_delta_minimo";
    };

export function rodaEntradaDaAplicacao(
  campos: FormularioCampo[],
  aplicacao: RetroAplicacao | null,
): RetroRodaEntrada | null {
  if (!aplicacao) return null;
  return {
    roda: extraiRodaDaVida(campos, aplicacao.respostas),
    respostas: aplicacao.respostas,
    respondidoEm: aplicacao.respondidoEm,
  };
}

function areasDaRoda(roda: RodaDaVida) {
  return roda.quadrantes.flatMap((q) => q.areas);
}

function reflexaoDaEntrega(entrega: RetroRodaEntrada): string | null {
  const valor = entrega.respostas?.reflexao;
  return typeof valor === "string" ? valor : null;
}

function notasInvalidas(roda: RodaDaVida): boolean {
  return areasDaRoda(roda).some(
    (area) =>
      area.nota != null &&
      (!Number.isInteger(area.nota) || area.nota < 1 || area.nota > 10),
  );
}

/** Plausibilidade factual da Roda para copy gerada. A reflexão é medida
 *  apenas por presença/tamanho; seu conteúdo não entra em fatos nem no
 *  contexto do provedor. */
export function validarRodaRetro(
  inicial: RetroRodaEntrada | null,
  formal: RetroRodaEntrada | null,
): ValidacaoRodaRetro {
  if (!inicial?.roda || !formal?.roda) {
    return { status: "invalida", motivo: "sem_par" };
  }
  if (!mesmasAreas(inicial.roda, formal.roda)) {
    return { status: "invalida", motivo: "estrutura_divergente" };
  }
  if (
    inicial.roda.respondidas !== inicial.roda.total ||
    formal.roda.respondidas !== formal.roda.total
  ) {
    return { status: "invalida", motivo: "respostas_incompletas" };
  }
  if (notasInvalidas(inicial.roda) || notasInvalidas(formal.roda)) {
    return { status: "invalida", motivo: "nota_invalida" };
  }

  const reflexaoInicial = reflexaoDaEntrega(inicial)?.trim() ?? "";
  const reflexaoFormal = reflexaoDaEntrega(formal)?.trim() ?? "";
  const palavrasFormal = reflexaoFormal.split(/\s+/).filter(Boolean).length;
  if (
    !reflexaoInicial ||
    reflexaoFormal.length < 24 ||
    palavrasFormal < 4
  ) {
    return { status: "invalida", motivo: "reflexao_insuficiente" };
  }

  const antes = new Map(
    areasDaRoda(inicial.roda).map((area) => [area.id, area.nota]),
  );
  const deltas = areasDaRoda(formal.roda).flatMap((area) => {
    const de = antes.get(area.id);
    return de != null && area.nota != null && area.nota - de >= 2
      ? [
          {
            ref: `roda:${area.id}`,
            area: area.id,
            de,
            para: area.nota,
          },
        ]
      : [];
  });
  deltas.sort((a, b) => b.para - b.de - (a.para - a.de) || a.area.localeCompare(b.area));
  if (!deltas.length) {
    return { status: "invalida", motivo: "sem_delta_minimo" };
  }
  return { status: "ok", deltas };
}

// ---------- agregação factual ----------

export type RetroAtividadeFonte = {
  visitas?: readonly string[];
  materiais?: number | null;
  mensagensLiza?: number | null;
};

export type RetroAvaliacaoFonte = {
  numero: number;
  estrelas: number;
  temas?: readonly string[] | null;
  sentimento?: string | null;
  avancei?: string | null;
};

/** Linha mínima do ledger `dupla_eventos` (0140) para o gatilho de
 *  retorno: a engine não lê banco — quem carrega (carga/batch) anexa as
 *  transições da dupla na fonte da jornada. */
export type RetroEventoDupla = {
  tipo: string;
  de: string | null;
  para: string | null;
  em: string;
};

export type RetroJornadaFonte = {
  duplaId: string;
  dados: DadosRetrospectiva;
  eventosDupla?: readonly RetroEventoDupla[];
  stories?: DadosStories | null;
  atividade?: RetroAtividadeFonte | null;
  atividadeDerivada?: AtividadeRetro | null;
  avaliacoes?: readonly RetroAvaliacaoFonte[];
  visao?: string | null;
  turma?: string | null;
  minutosEmDupla?: number | null;
  conversasEmDupla?: number | null;
};

export type RetroFonteEdicao = {
  profileId?: string;
  leitor: { profile_id: string; papel: RetroPapelLeitura };
  jornadas: readonly RetroJornadaFonte[];
  geradoEm?: string;
  janela?: Partial<RetroJanelaEdicao>;
};

function dataMs(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const ms = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso).getTime();
  return Number.isFinite(ms) ? ms : null;
}

function menorData(a: string | null, b: string | null): string | null {
  if (!a) return b;
  if (!b) return a;
  return (dataMs(a) ?? Infinity) <= (dataMs(b) ?? Infinity) ? a : b;
}

function maiorData(a: string | null, b: string | null): string | null {
  if (!a) return b;
  if (!b) return a;
  return (dataMs(a) ?? -Infinity) >= (dataMs(b) ?? -Infinity) ? a : b;
}

function primeiroNome(nome: string | null | undefined): string {
  return nome?.trim().split(/\s+/)[0] ?? "";
}

function adicionarFato(
  fatos: Record<string, RetroFato>,
  fato: RetroFato,
): string {
  let chave = fato.ref;
  if (fatos[chave] && fatos[chave].dupla_id !== fato.dupla_id) {
    chave = `${fato.ref}@${fato.dupla_id}`;
  }
  let n = 2;
  while (fatos[chave]) {
    chave = `${fato.ref}@${fato.dupla_id}:${n}`;
    n += 1;
  }
  fatos[chave] = fato;
  return chave;
}

function fato(
  ref: string,
  tipo: string,
  duplaId: string,
  papel: RetroPapelLeitura,
  valores: Record<string, RetroFatoValor | undefined>,
  elegivel = true,
  motivoExclusao?: string,
): RetroFato {
  const limpos = Object.fromEntries(
    Object.entries(valores).filter(([, valor]) => valor !== undefined),
  ) as Record<string, RetroFatoValor>;
  return {
    ref,
    tipo,
    dupla_id: duplaId,
    papel_leitura: papel,
    valores: limpos,
    elegivel,
    ...(motivoExclusao ? { motivo_exclusao: motivoExclusao } : {}),
  };
}

function dataLegivel(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const data = new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso);
  if (!Number.isFinite(data.getTime())) return null;
  return new Intl.DateTimeFormat("pt-BR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(data);
}

function tempoLegivel(minutos: number | null | undefined): string | null {
  if (minutos == null || minutos <= 0) return null;
  const horas = Math.floor(minutos / 60);
  const resto = minutos % 60;
  if (!horas) return `${minutos} ${minutos === 1 ? "minuto" : "minutos"}`;
  const parteHoras = `${horas} ${horas === 1 ? "hora" : "horas"}`;
  return resto
    ? `${parteHoras} e ${resto} ${resto === 1 ? "minuto" : "minutos"}`
    : parteHoras;
}

function podeReceberDetalheAvaliacao(papel: RetroPapelLeitura): boolean {
  return papel === "jovem" || papel === "coordenacao";
}

function podeReceberVisao(papel: RetroPapelLeitura): boolean {
  // Na retrospectiva atual a Declaração de Visão é um momento do recorte da
  // própria jovem. Staff/mentor continuam vendo metas e andamento do PDM.
  return papel === "jovem";
}

function contarChaves(valores: readonly (string | null | undefined)[]) {
  const contagem = new Map<string, number>();
  for (const valor of valores) {
    if (valor) contagem.set(valor, (contagem.get(valor) ?? 0) + 1);
  }
  return [...contagem.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([chave, n]) => `${chave}:${n}`)
    .join(",");
}

export function montarFatosJornada(
  fonte: RetroJornadaFonte,
  papel: RetroPapelLeitura,
): { fatos: Record<string, RetroFato>; refs: string[] } {
  const fatos: Record<string, RetroFato> = {};
  const refs: string[] = [];
  const { dados, duplaId } = fonte;
  const add = (item: RetroFato) => {
    refs.push(adicionarFato(fatos, item));
  };

  const inicio = dados.resumo.inicio ?? dados.encontros[0]?.data ?? null;
  const fim =
    dados.resumo.fim ?? dados.encontros.at(-1)?.data ?? inicio ?? null;
  add(
    fato(
      "edicao:periodo",
      "periodo",
      duplaId,
      papel,
      {
        inicio,
        fim,
        fase: dados.fase,
        trilha: dados.resumo.trilha,
      },
      !!(inicio || fim),
      "sem_periodo",
    ),
  );

  if (dados.inicioTurma || fonte.stories?.inicioTurma) {
    add(
      fato("turma:inicio", "turma", duplaId, papel, {
        data: dados.inicioTurma ?? fonte.stories?.inicioTurma ?? null,
        turma: fonte.turma ?? fonte.stories?.turma ?? null,
      }),
    );
  }

  const total = Math.max(
    dados.resumo.total,
    ...dados.encontros.map((e) => e.numero),
    0,
  );
  add(
    fato(
      "encontros:contagem",
      "contagem",
      duplaId,
      papel,
      {
        realizados: dados.resumo.realizados,
        total,
        esperados: dados.resumo.esperados,
      },
      dados.resumo.realizados > 0,
      "sem_encontro_realizado",
    ),
  );

  const primeiro = [...dados.encontros].sort(
    (a, b) =>
      (dataMs(a.data) ?? Infinity) - (dataMs(b.data) ?? Infinity) ||
      a.numero - b.numero,
  )[0];
  if (primeiro) {
    add(
      fato("encontro:primeiro", "encontro", duplaId, papel, {
        numero: primeiro.numero,
        data: primeiro.data,
        tema: primeiro.tema,
      }),
    );
  }

  const minutos =
    fonte.minutosEmDupla ?? fonte.stories?.minutosEmDupla ?? null;
  if (minutos != null && minutos > 0) {
    add(
      fato("tempo:total", "tempo", duplaId, papel, {
        minutos,
        realizados: dados.resumo.realizados,
        legivel: tempoLegivel(minutos),
      }),
    );
  }

  const conversas = dados.conversas ?? fonte.stories?.conversas;
  for (const assunto of conversas?.assuntos ?? []) {
    add(
      fato(`assunto:${assunto.id}`, "assunto", duplaId, papel, {
        id: assunto.id,
        tema: assunto.tema,
        encontros: assunto.encontros,
        numeros: [...assunto.numeros].sort((a, b) => a - b).join(","),
      }),
    );
  }
  if (conversas?.persona) {
    add(
      fato(`persona:${conversas.persona.id}`, "persona", duplaId, papel, {
        id: conversas.persona.id,
        nome: conversas.persona.nome,
        frase: conversas.persona.frase,
      }),
    );
  }

  const combinadosOrdenados = [...dados.combinados].sort(
    (a, b) =>
      (a.numero ?? 999) - (b.numero ?? 999) ||
      a.descricao.localeCompare(b.descricao),
  );
  add(
    fato(
      "combinados:contagem",
      "contagem",
      duplaId,
      papel,
      {
        feitos: dados.resumo.combinadosFeitos,
        total: dados.resumo.combinadosTotal,
      },
      dados.resumo.combinadosTotal > 0,
      "sem_combinado",
    ),
  );
  combinadosOrdenados.forEach((combinado, indice) => {
    const numero = combinado.numero ?? indice + 1;
    add(
      fato(
        `combinado:${numero}`,
        "combinado",
        duplaId,
        papel,
        {
          numero,
          titulo: combinado.descricao,
          status: combinado.status,
          prazo: combinado.prazo,
          feito_em: combinado.feitoEm,
        },
        !!combinado.descricao.trim(),
        "sem_titulo",
      ),
    );
  });

  if (dados.pdm) {
    add(
      fato(
        "pdm:contagem",
        "contagem",
        duplaId,
        papel,
        {
          atingidas: dados.pdm.atingidas,
          total: dados.pdm.total,
        },
        dados.pdm.total > 0,
        "sem_meta",
      ),
    );
    dados.pdm.atingidasLista.forEach((meta, indice) => {
      add(
        fato(
          `pdm:${indice + 1}`,
          "meta",
          duplaId,
          papel,
          {
            numero: indice + 1,
            titulo: meta.titulo,
            atingida_em: meta.atingidaEm,
          },
          !!meta.titulo.trim(),
          "sem_titulo",
        ),
      );
    });
  }

  const visao = fonte.visao?.trim();
  if (visao && podeReceberVisao(papel)) {
    add(
      fato("pdm:visao", "visao", duplaId, papel, {
        texto: visao,
      }),
    );
  }

  if (dados.roda) {
    const inicial = rodaEntradaDaAplicacao(dados.roda.campos, dados.roda.inicial);
    const formal = rodaEntradaDaAplicacao(dados.roda.campos, dados.roda.formal);
    const validacao = validarRodaRetro(inicial, formal);
    if (validacao.status === "ok") {
      const rotulos = new Map(
        areasDaRoda(formal!.roda!).map((area) => [area.id, area.label]),
      );
      for (const delta of validacao.deltas) {
        add(
          fato(delta.ref, "roda_delta", duplaId, papel, {
            area: delta.area,
            rotulo: rotulos.get(delta.area) ?? delta.area,
            de: delta.de,
            para: delta.para,
            delta: delta.para - delta.de,
            respondido_inicial_em: dados.roda.inicial?.respondidoEm ?? null,
            respondido_formal_em: dados.roda.formal?.respondidoEm ?? null,
          }),
        );
      }
    }
  }

  const avaliacao = dados.resumo.avaliacaoJovem;
  if (avaliacao && avaliacao.n > 0) {
    const detalhe = podeReceberDetalheAvaliacao(papel);
    const comAvancei = (fonte.avaliacoes ?? []).filter((a) => a.avancei != null);
    add(
      fato(
        "avaliacao:resumo",
        "avaliacao",
        duplaId,
        papel,
        {
          n: avaliacao.n,
          media: avaliacao.media,
          primeiro: detalhe ? avaliacao.trajetoria?.primeiro ?? null : null,
          ultimo: detalhe ? avaliacao.trajetoria?.ultimo ?? null : null,
          temas_top: detalhe ? avaliacao.temasTop.join(",") : null,
          sentimentos_top: detalhe
            ? contarChaves((fonte.avaliacoes ?? []).map((a) => a.sentimento))
            : null,
          pct_avancei_sim:
            detalhe && comAvancei.length
              ? Math.round(
                  (comAvancei.filter((a) => a.avancei === "sim").length /
                    comAvancei.length) *
                    100,
                )
              : null,
        },
        avaliacao.media != null || detalhe,
        "recorte_sem_media_liberada",
      ),
    );
  }

  const atividade = fonte.atividade ?? null;
  const derivada = fonte.atividadeDerivada ?? fonte.stories?.atividade ?? null;
  const ritmo = sequenciaDeVisitas(atividade?.visitas ?? []);
  const semanasQuantidade =
    ritmo.quantidade ||
    (derivada?.destaque?.id === "semanas" ? derivada.destaque.quantidade : 0);
  if (semanasQuantidade > 0) {
    add(
      fato(
        "atividade:semanas",
        "atividade",
        duplaId,
        papel,
        {
          quantidade: semanasQuantidade,
          inicio: ritmo.inicio || null,
          fim: ritmo.fim || null,
        },
        semanasQuantidade >= 3,
        "retencao_insuficiente",
      ),
    );
  }
  const materiais =
    atividade?.materiais ??
    (derivada?.destaque?.id === "materiais" ? derivada.destaque.quantidade : null);
  if (materiais != null && materiais > 0) {
    add(
      fato(
        "atividade:materiais",
        "atividade",
        duplaId,
        papel,
        { quantidade: materiais },
        materiais >= 3,
        "abaixo_do_recorte_editorial",
      ),
    );
  }
  const mensagensLiza = atividade?.mensagensLiza ?? null;
  if (mensagensLiza != null && mensagensLiza > 0) {
    add(
      fato("liza:mensagens", "liza", duplaId, papel, {
        quantidade: mensagensLiza,
      }),
    );
  }

  // retorno após pausa (gatilho retorno-continuidade da biblioteca v7):
  // transição para "pausada" seguida de transição posterior para "ativa"
  // no ledger da MESMA dupla. Pausa em aberto não é retorno; encerrar uma
  // dupla pausada também não — a retomada é a volta à ativa. Em ciclos
  // repetidos vale o par mais recente: é o retorno que a edição narra.
  if (fonte.eventosDupla?.length) {
    const ordenados = [...fonte.eventosDupla].sort(
      (a, b) => (dataMs(a.em) ?? 0) - (dataMs(b.em) ?? 0),
    );
    let pausadaEm: string | null = null;
    let par: { pausada_em: string; retomada_em: string } | null = null;
    for (const evento of ordenados) {
      if (evento.para === "pausada") {
        pausadaEm = evento.em;
      } else if (evento.para === "encerrada" || evento.para === "concluida") {
        // FB-1: transição terminal mata o ciclo — uma volta à ativa depois
        // do encerramento pertence a outro ciclo, nunca atravessa o fim.
        pausadaEm = null;
      } else if (evento.para === "ativa" && pausadaEm) {
        par = { pausada_em: pausadaEm, retomada_em: evento.em };
        pausadaEm = null;
      }
    }
    if (par) {
      add(fato("pausa:retomada", "retorno", duplaId, papel, par));
    }
  }

  // densidade do capítulo (D8): banda derivada SÓ da contagem de
  // realizados — 1-3, 4-8, 9+. Informação nova para a seleção de variante;
  // não muda corte, fase nem exibição. Zero realizados segue a régua de
  // encontros:contagem — fato presente e inelegível, nunca ausente às
  // escondidas.
  {
    const realizadosDensidade = dados.resumo.realizados;
    const faixa =
      realizadosDensidade >= 9
        ? "9+"
        : realizadosDensidade >= 4
          ? "4-8"
          : realizadosDensidade >= 1
            ? "1-3"
            : null;
    add(
      fato(
        "densidade:faixa",
        "densidade",
        duplaId,
        papel,
        { realizados: realizadosDensidade, faixa },
        realizadosDensidade > 0,
        "sem_encontro_realizado",
      ),
    );
  }

  add(
    fato("identidade:nomes", "identidade", duplaId, papel, {
      primeiro_nome: primeiroNome(dados.resumo.mentoradoNome),
      mentorado_nome: dados.resumo.mentoradoNome,
      mentor_nome: dados.resumo.mentorNome,
      turma: fonte.turma ?? fonte.stories?.turma ?? null,
    }),
  );

  return { fatos, refs };
}

function mesclarFatos(
  partes: readonly { fatos: Record<string, RetroFato>; refs: string[]; duplaId: string }[],
): Record<string, RetroFato> {
  const mesclados: Record<string, RetroFato> = {};
  for (const parte of partes) {
    for (const [chave, item] of Object.entries(parte.fatos)) {
      let destino = chave;
      if (mesclados[destino] && mesclados[destino].dupla_id !== item.dupla_id) {
        destino = `${item.ref}@${item.dupla_id}`;
      }
      let n = 2;
      while (mesclados[destino]) {
        destino = `${item.ref}@${item.dupla_id}:${n}`;
        n += 1;
      }
      mesclados[destino] = item;
    }
  }
  return mesclados;
}

function montarSlots(
  fatos: Record<string, RetroFato>,
  fonte: RetroFonteEdicao,
): Record<string, string> {
  const slots: Partial<Record<RetroSlotPermitido, string>> = {};
  const valores = Object.values(fatos);
  const porRef = (ref: string) => valores.find((item) => item.ref === ref);
  const identidade = porRef("identidade:nomes")?.valores;
  const primeiroEncontro = porRef("encontro:primeiro")?.valores;
  const contagemEncontros = porRef("encontros:contagem")?.valores;
  const combinados = porRef("combinados:contagem")?.valores;
  const pdm = porRef("pdm:contagem")?.valores;
  const tempo = porRef("tempo:total")?.valores;
  const roda = valores
    .filter((item) => item.ref.startsWith("roda:") && item.elegivel)
    .sort((a, b) => Number(b.valores.delta ?? 0) - Number(a.valores.delta ?? 0))[0]
    ?.valores;
  const meta = valores
    .filter((item) => item.tipo === "meta" && item.elegivel)
    .sort((a, b) => Number(a.valores.numero ?? 0) - Number(b.valores.numero ?? 0))[0]
    ?.valores;
  const combinado = valores
    .filter((item) => item.tipo === "combinado" && item.elegivel)
    .sort((a, b) => Number(a.valores.numero ?? 0) - Number(b.valores.numero ?? 0))[0]
    ?.valores;
  const semanas = porRef("atividade:semanas")?.valores;
  const materiais = porRef("atividade:materiais")?.valores;
  const liza = porRef("liza:mensagens")?.valores;

  if (identidade?.primeiro_nome) slots.primeiro_nome = String(identidade.primeiro_nome);
  if (identidade?.turma) slots.turma = String(identidade.turma);
  const dataPrimeiro = dataLegivel(
    typeof primeiroEncontro?.data === "string" ? primeiroEncontro.data : null,
  );
  if (dataPrimeiro) slots.data_primeiro_encontro = dataPrimeiro;
  if (typeof primeiroEncontro?.tema === "string" && primeiroEncontro.tema.trim()) {
    slots.tema_primeiro = primeiroEncontro.tema;
  }
  if (roda) {
    slots.area_roda = String(roda.rotulo ?? roda.area ?? "");
    slots.roda_inicial = String(roda.de ?? "");
    slots.roda_formal = String(roda.para ?? "");
  }
  if (meta?.titulo) slots.titulo_meta = String(meta.titulo);
  if (combinado?.titulo) slots.titulo_combinado = String(combinado.titulo);
  if (contagemEncontros) {
    slots.encontros_realizados = String(contagemEncontros.realizados ?? 0);
    slots.encontros_total = String(contagemEncontros.total ?? 0);
  }
  if (tempo?.legivel) slots.tempo_em_dupla = String(tempo.legivel);
  if (combinados) {
    slots.combinados_feitos = String(combinados.feitos ?? 0);
    slots.combinados_total = String(combinados.total ?? 0);
  }
  if (pdm) {
    slots.metas_atingidas = String(pdm.atingidas ?? 0);
    slots.metas_total = String(pdm.total ?? 0);
  }
  if (liza?.quantidade != null) slots.mensagens_liza = String(liza.quantidade);
  if (semanas?.quantidade != null) slots.semanas_seguidas = String(semanas.quantidade);
  if (materiais?.quantidade != null) slots.materiais_explorados = String(materiais.quantidade);

  // A turma pode existir fora do recorte de identidade quando a fonte veio
  // separada da jornada (ex.: histórico já composto pelo caller).
  const turmaFonte = fonte.jornadas.find((j) => j.turma || j.stories?.turma);
  if (!slots.turma && (turmaFonte?.turma || turmaFonte?.stories?.turma)) {
    slots.turma = turmaFonte.turma ?? turmaFonte.stories?.turma ?? "";
  }

  return Object.fromEntries(
    Object.entries(slots).filter(([, valor]) => valor),
  ) as Record<string, string>;
}

// ---------- slots por capítulo (biblioteca v7, decisões D1/D2) ----------

function mesAnoDeIso(iso: string | null | undefined): { mes: number; ano: number } | null {
  if (!iso) return null;
  const data = new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso);
  if (!Number.isFinite(data.getTime())) return null;
  return { mes: data.getUTCMonth(), ano: data.getUTCFullYear() };
}

const FORMATO_MES = new Intl.DateTimeFormat("pt-BR", { month: "long", timeZone: "UTC" });

function nomeMes(mes: number): string {
  return FORMATO_MES.format(new Date(Date.UTC(2026, mes, 1)));
}

/** Adjunto de período pronto com preposição (D2): mesmo mês "em {mês} de
 *  {ano}", mesmo ano "entre {mês} e {mês} de {ano}", anos distintos
 *  "entre {mês} de {ano} e {mês} de {ano}". Uma ponta só vale como janela
 *  pontual; sem nenhuma data válida a janela é indisponível. */
export function formatarPeriodoCapitulo(
  inicio: string | null | undefined,
  fim: string | null | undefined,
): string | null {
  const a = mesAnoDeIso(inicio);
  const b = mesAnoDeIso(fim);
  if (!a && !b) return null;
  let ini = a ?? b!;
  let fimv = b ?? a!;
  if (fimv.ano < ini.ano || (fimv.ano === ini.ano && fimv.mes < ini.mes)) {
    [ini, fimv] = [fimv, ini];
  }
  if (ini.ano === fimv.ano && ini.mes === fimv.mes) {
    return `em ${nomeMes(ini.mes)} de ${ini.ano}`;
  }
  if (ini.ano === fimv.ano) {
    return `entre ${nomeMes(ini.mes)} e ${nomeMes(fimv.mes)} de ${ini.ano}`;
  }
  return `entre ${nomeMes(ini.mes)} de ${ini.ano} e ${nomeMes(fimv.mes)} de ${fimv.ano}`;
}

/** Resolve os 4 slots da biblioteca v7 NO CONTEXTO de um capítulo da
 *  edição (D1): o capítulo é o conjunto de jornadas que o compõe — uma na
 *  composição atual, várias quando um capítulo agregar rematches — e nada
 *  fora dele entra na conta, então um capítulo nunca lê fato de outro.
 *  Contrato (D2):
 *  - encontros_realizados: inteiro cru somado, sem unidade nem plural (a
 *    concordância é responsabilidade do conector, nota G1 da biblioteca);
 *  - horas_de_encontro: minutos somados ANTES de formatar pelo tempoLegivel
 *    (unidade/plural resolvidos), nunca a concatenação de textos por dupla;
 *  - tema_principal: assunto mais frequente do capítulo pelo agregador
 *    existente (fatos assunto:*); empate ou zero assuntos => indisponível
 *    (a chave não é emitida; persona "Mil assuntos" é rótulo de cena, não
 *    expressão de tema);
 *  - periodo: adjunto pronto com preposição pela janela do capítulo; sem
 *    janela válida => indisponível.
 *  O retorno é o mesmo Record<string,string> dos slots_locais: a seleção
 *  decide o que fazer com a ausência (G3), este resolvedor não suprime. */
export function montarSlotsCapitulo(
  jornadas: readonly RetroJornadaFonte[],
  papel: RetroPapelLeitura,
): Record<string, string> {
  const slots: Record<string, string> = {};
  let realizados = 0;
  let temContagem = false;
  let minutos = 0;
  let inicio: string | null = null;
  let fim: string | null = null;
  const assuntosPorId = new Map<string, { tema: string; encontros: number }>();

  for (const jornada of jornadas) {
    const { fatos } = montarFatosJornada(jornada, papel);
    for (const item of Object.values(fatos)) {
      if (item.ref === "encontros:contagem") {
        temContagem = true;
        realizados += Number(item.valores.realizados ?? 0);
      } else if (item.ref === "tempo:total") {
        minutos += Number(item.valores.minutos ?? 0);
      } else if (item.ref === "edicao:periodo") {
        inicio = menorData(inicio, typeof item.valores.inicio === "string" ? item.valores.inicio : null);
        fim = maiorData(fim, typeof item.valores.fim === "string" ? item.valores.fim : null);
      } else if (item.ref.startsWith("assunto:")) {
        const id = String(item.valores.id ?? "");
        const tema = typeof item.valores.tema === "string" ? item.valores.tema : "";
        if (id && tema) {
          const atual = assuntosPorId.get(id) ?? { tema, encontros: 0 };
          atual.encontros += Number(item.valores.encontros ?? 0);
          assuntosPorId.set(id, atual);
        }
      }
    }
  }

  if (temContagem) slots.encontros_realizados = String(realizados);
  const legivel = tempoLegivel(minutos);
  if (legivel) slots.horas_de_encontro = legivel;
  const ranking = [...assuntosPorId.values()].sort(
    (a, b) => b.encontros - a.encontros || a.tema.localeCompare(b.tema),
  );
  if (ranking.length && ranking[0].encontros > (ranking[1]?.encontros ?? 0)) {
    slots.tema_principal = ranking[0].tema;
  }
  const periodo = formatarPeriodoCapitulo(inicio, fim);
  if (periodo) slots.periodo = periodo;

  return slots;
}

function montarJanela(
  jornadas: readonly RetroJornadaFonte[],
  geradoEm: string,
  override?: Partial<RetroJanelaEdicao>,
): RetroJanelaEdicao {
  let inicio: string | null = null;
  let fim: string | null = null;
  for (const jornada of jornadas) {
    const dados = jornada.dados;
    const inicioJornada = dados.resumo.inicio ?? dados.encontros[0]?.data ?? null;
    const fimJornada =
      dados.resumo.fim ?? dados.encontros.at(-1)?.data ?? inicioJornada ?? null;
    inicio = menorData(inicio, inicioJornada);
    fim = maiorData(fim, fimJornada);
  }

  const agoraMs = dataMs(geradoEm) ?? Date.now();
  const inicioMs = dataMs(inicio);
  const retencaoDesde = new Date(agoraMs - 90 * 86_400_000).toISOString();
  const coberturaBase: RetroJanelaEdicao["cobertura_visitas"] = !inicioMs
    ? "sem_eventos"
    : inicioMs >= agoraMs - 90 * 86_400_000
      ? "periodo_completo"
      : "90d_parcial";

  return {
    inicio: override?.inicio ?? inicio,
    fim: override?.fim ?? fim,
    visitas_desde:
      override?.visitas_desde ??
      (inicioMs ? new Date(Math.max(inicioMs, dataMs(retencaoDesde) ?? 0)).toISOString() : null),
    cobertura_visitas: override?.cobertura_visitas ?? coberturaBase,
  };
}

/** Monta a entrada factual da edição a partir de objetos já carregados pelo
 *  caller. O recorte de papel continua responsabilidade de quem montou
 *  `DadosRetrospectiva`; aqui ele é reforçado não enriquecendo avaliação,
 *  visão ou atividade além do que a UI daquele papel expõe. */
export function montarEntradaEdicao(input: RetroFonteEdicao): RetroEntradaEdicao {
  const geradoEm = input.geradoEm ?? new Date().toISOString();
  const janela = montarJanela(input.jornadas, geradoEm, input.janela);
  const jornadasOrdenadas = [...input.jornadas].sort((a, b) =>
    a.duplaId.localeCompare(b.duplaId),
  );
  const edicaoKey = calcularEdicaoKey({
    leitor: input.leitor,
    jornadas: jornadasOrdenadas.map((j) => ({
      duplaId: j.duplaId,
      trilha: j.dados.resumo.trilha,
    })),
    janela,
  });

  const partes = jornadasOrdenadas.map((jornada) => ({
    ...montarFatosJornada(jornada, input.leitor.papel),
    duplaId: jornada.duplaId,
    jornada,
  }));
  const fatos = mesclarFatos(partes);
  const multiJornada = partes.length > 1;
  if (multiJornada) {
    // A edição multi-jornada é representada para auditoria/hash, mas nenhum
    // fato fica elegível: a v1 não escolhe uma relação nem mistura histórico.
    for (const item of Object.values(fatos)) {
      item.elegivel = false;
      item.motivo_exclusao = item.motivo_exclusao ?? "multi_jornada_pendente";
    }
  }
  const slotsLocais = montarSlots(fatos, input);
  const fontesHash = calcularFontesHash(fatos, slotsLocais);

  return {
    versao: 1,
    profile_id: input.profileId ?? input.leitor.profile_id,
    leitor: input.leitor,
    edicao_key: edicaoKey,
    fontes_hash: fontesHash,
    gerado_em: geradoEm,
    janela,
    jornadas: partes.map((parte) => ({
      dupla_id: parte.duplaId,
      trilha: parte.jornada.dados.resumo.trilha,
      fase: parte.jornada.dados.fase,
      inicio:
        parte.jornada.dados.resumo.inicio ??
        parte.jornada.dados.encontros[0]?.data ??
        null,
      fim:
        parte.jornada.dados.resumo.fim ??
        parte.jornada.dados.encontros.at(-1)?.data ??
        null,
      refs_fatos: Object.values(parte.fatos).map((item) => item.ref).sort(),
    })),
    fatos,
    slots_locais: slotsLocais,
    ...(multiJornada
      ? { exclusao: { motivo: "multi_jornada_pendente" as const } }
      : {}),
  };
}

// ---------- payload do provedor ----------

export type RetroFatoProvedor = {
  ref: string;
  tipo: string;
  dupla_id: string;
  valores: Record<string, RetroFatoValor>;
};

export type RetroContextoProvedor = {
  versao: 1;
  edicao_key: string;
  fontes_hash: string;
  leitor: { papel: RetroPapelLeitura };
  janela: RetroJanelaEdicao;
  cenas: {
    cena_id: RetroCenaId;
    fatos: RetroFatoProvedor[];
  }[];
  /** Contexto editorial explicitamente permitido pela decisão de produto:
   *  nomes, tema, metas, combinados e visão quando aquele papel já os vê.
   *  Não contém slots_locais nem registros internos. */
  contexto_editorial: {
    identidade: Record<string, RetroFatoValor> | null;
    visao: string | null;
    tema_primeiro: string | null;
    metas: string[];
    combinados: string[];
  };
  placeholders_permitidos: readonly RetroSlotPermitido[];
};

function fatoParaProvedor(fato: RetroFato): RetroFatoProvedor {
  return {
    ref: fato.ref,
    tipo: fato.tipo,
    dupla_id: fato.dupla_id,
    valores: fato.valores,
  };
}

/** Payload puro que o job E4 poderá serializar ao modelo. Somente fatos
 *  elegíveis e compatíveis com as cenas pedidas entram; `slots_locais` fica
 *  no servidor para interpolação. Registros internos não existem no tipo de
 *  entrada e não há caminho de repasse aqui. */
export function montarContextoProvedor(
  entrada: RetroEntradaEdicao,
  cenaIds: readonly RetroCenaId[],
): RetroContextoProvedor {
  const cenas = [...new Set(cenaIds)].map((cena) => ({
    cena_id: cena,
    fatos: Object.values(entrada.fatos)
      .filter(
        (fatoAtual) =>
          fatoAtual.elegivel && refFatoCompativelComCena(cena, fatoAtual.ref),
      )
      .sort((a, b) => a.ref.localeCompare(b.ref) || a.dupla_id.localeCompare(b.dupla_id))
      .map(fatoParaProvedor),
  }));

  const todos = Object.values(entrada.fatos);
  const identidade = todos.find((f) => f.ref === "identidade:nomes")?.valores ?? null;
  const visao = todos.find((f) => f.ref === "pdm:visao")?.valores.texto;
  const temaPrimeiro = todos.find((f) => f.ref === "encontro:primeiro")?.valores.tema;
  const metas = todos
    .filter((f) => f.tipo === "meta" && f.elegivel)
    .sort((a, b) => Number(a.valores.numero ?? 0) - Number(b.valores.numero ?? 0))
    .map((f) => f.valores.titulo)
    .filter((v): v is string => typeof v === "string" && !!v.trim());
  const combinados = todos
    .filter((f) => f.tipo === "combinado" && f.elegivel)
    .sort((a, b) => Number(a.valores.numero ?? 0) - Number(b.valores.numero ?? 0))
    .map((f) => f.valores.titulo)
    .filter((v): v is string => typeof v === "string" && !!v.trim());

  return {
    versao: 1,
    edicao_key: entrada.edicao_key,
    fontes_hash: entrada.fontes_hash,
    leitor: { papel: entrada.leitor.papel },
    janela: entrada.janela,
    cenas,
    contexto_editorial: {
      identidade,
      visao: typeof visao === "string" ? visao : null,
      tema_primeiro: typeof temaPrimeiro === "string" ? temaPrimeiro : null,
      metas,
      combinados,
    },
    placeholders_permitidos: RETRO_SLOTS_PERMITIDOS,
  };
}
