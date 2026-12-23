import type { EtapaAgregadaId } from "@/components/retrospectiva/arte-edicao";
import {
  horasDaEdicao,
  type EscopoHoras,
  type HorasDaEdicao,
} from "./retrospectiva-destaques";
import { duracaoTempoJuntosMs } from "@/components/retrospectiva/calendario-dados";
import { ABERTURA } from "@/lib/retrospectiva-shader/formacao";
import type {
  CartaoEdicao,
  CenaSpec,
  CenaSpecConector,
  CenaSpecCopy,
  CenaSpecMomento,
} from "./retrospectiva-edicao-cenas";
import type { Duracao, RetroMomento } from "./retrospectiva-momentos";
import {
  marcosDoTempo,
  medidaDeTempo,
  type AreaRodaStory,
} from "./retrospectiva-stories";
import type { Trilha } from "./types";
import { leituraDasCompetencias } from "./retrospectiva-competencias";
import { diaCivil } from "./retrospectiva-roteiro";
import { rotuloTemaAvaliacao } from "./ciclo";
import {
  conclusaoDaNota,
  conclusaoDasHoras,
  conclusaoDoAvanco,
  conclusaoDoPrimeiroDia,
  detalheDasConversas,
  conclusaoDosCombinados,
  conclusaoDosEncontros,
  conclusaoDoTempoJuntos,
  type EscopoDasHoras,
} from "./retrospectiva-conclusoes";

export type PapelAgregado = "jovem" | "mentor";

export type MomentoDe<T extends RetroMomento["tipo"]> = Extract<
  RetroMomento,
  { tipo: T }
>;

/** Complementos opcionais e S1-safe para o carrossel do cartaz agregado.
 *  Guarda S1 no tipo: sem contagem de duplas/jornadas e sem nomes de jovens. */
export type DestaquesCartaoAgregado = {
  /** Spec 034: horas de conversa da edição, só quando a soma é honesta. */
  horas: HorasDaEdicao | null;
  combinadosFeitos: number;
  /** Somente preenchido para papel === "jovem"; no mentor sempre vazio. */
  temasDestaque: string[];
  primeiraDataIso: string | null;
  metasAtingidas: number;
  metasTotal: number;
};

type TelaBase = {
  pagina?: { atual: number; total: number };
  id: string;
  etapa: EtapaAgregadaId;
  indiceCapitulo: number | null;
  trilha: Trilha;
  papel: PapelAgregado;
  tituloAcessivel: string;
  chavesOrigem: string[];
};

export type TelaAgregada =
  | (TelaBase & {
      tipo: "abertura";
      nome: string | null;
      /** Primeiro nome de quem lê, para a Liza cumprimentar antes do convite.
       *  No recorte do mentor é o nome dele, nunca o da jovem. */
      saudacao: string | null;
      comecando: boolean;
      totalCapitulos: number;
      rotuloFase: string | null;
    })
  | (TelaBase & {
      tipo: "capa_capitulo";
      ehVirada: boolean;
      numeroCapitulo: number;
      totalCapitulos: number;
      capa: MomentoDe<"capa">;
      conector: CenaSpecConector | null;
      copies: CenaSpecCopy[];
      /** Marco "Início" da turma, quando vem antes do primeiro encontro. */
      inicioTurma: string | null;
      /** Tema registrado no primeiro encontro do capítulo, quando houver. */
      primeiroTema?: string | null;
      /** Dia do primeiro encontro da edição, só na capa de estreia e só quando
       *  o período é conhecido: a cena pergunta pelo primeiro dia e mostra a data. */
      primeiraData?: string | null;
      /** Nome do leitor jovem; o mentor fica sem nome, como no resto da edição. */
      nomeLeitor?: string | null;
    })
  | (TelaBase & {
      tipo: "numeros_trilha";
      destaque?: "total" | "assuntos";
      numeros: MomentoDe<"numeros"> | null;
      trilhaMomento: MomentoDe<"trilha"> | null;
      copies: CenaSpecCopy[];
    })
  | (TelaBase & {
      tipo: "horas";
      minutos: number;
      encontros: number;
      /** Conversas por trás da soma, quando sessões combinadas fazem o
       *  número diferir dos encontros. */
      conversas?: number;
      /** De que conversas é a soma: a tela diz, nunca supõe. */
      escopo: EscopoHoras;
    })
  | (TelaBase & {
      tipo: "assuntos";
      /** Cada assunto aponta para os encontros pela chave "capítulo:número". */
      lista: { id: string; tema: string; encontros: number; chaves: string[] }[];
      encontros: { chave: string; numero: number; data: string | null; tema: string | null }[];
    })
  | (TelaBase & {
      tipo: "persona";
      persona: MomentoDe<"persona">;
    })
  | (TelaBase & {
      tipo: "tempo_juntos";
      /** Primeiro e último encontro da mentoria, em dia civil (AAAA-MM-DD). */
      inicio: string;
      fim: string;
      /** Dias civis de todos os encontros da mentoria, em ordem. */
      datas: string[];
      duracao: Duracao;
    })
  | (TelaBase & {
      tipo: "conector_liza";
      nomeLeitor: string | null;
      conectores: CenaSpecConector[];
    })
  | (TelaBase & {
      tipo: "sentimentos";
      totalAvaliacoes?: number;
      sentimentos: MomentoDe<"sentimentos"> | null;
      copies: CenaSpecCopy[];
    })
  | (TelaBase & {
      tipo: "registros";
      registros: MomentoDe<"registros">;
    })
  | (TelaBase & {
      tipo: "competencias";
      competencias: MomentoDe<"competencias">;
    })
  | (TelaBase & {
      tipo: "roda";
      roda: MomentoDe<"roda">;
      copies: CenaSpecCopy[];
    })
  | (TelaBase & {
      tipo: "plano";
      plano: MomentoDe<"plano">;
      /** A mentoria segue: o recado das metas pode falar em tempo pela frente. */
      emAndamento: boolean;
    })
  | (TelaBase & {
      tipo: "combinados";
      combinados: MomentoDe<"combinados">;
      copies: CenaSpecCopy[];
    })
  | (TelaBase & {
      tipo: "fecho_capitulo";
      nomeLeitor: string | null;
      conector: CenaSpecConector | null;
      copies: CenaSpecCopy[];
      finalMomento: MomentoDe<"final"> | null;
    })
  | (TelaBase & {
      tipo: "card";
      payload: CartaoEdicao;
      destaques: DestaquesCartaoAgregado;
    });

/** Converte `momento: roda` (RodaDaVida inicial + formal já presentes no payload)
 *  para o contrato `AreaRodaStory[]` consumido por `CenaRodaVida`. Retorna vazio
 *  quando só uma das pontas existe (nesse caso o componente degrada limpo para deltas). */
export function momentoRodaParaAreas(
  momento: MomentoDe<"roda">,
): AreaRodaStory[] {
  if (!momento.inicial || !momento.formal) return [];
  const notasIniciais = new Map<string, number>();
  for (const quadrante of momento.inicial.quadrantes) {
    for (const area of quadrante.areas) {
      if (area.nota != null) notasIniciais.set(area.id, area.nota);
    }
  }
  const areas: AreaRodaStory[] = [];
  for (const quadrante of momento.formal.quadrantes) {
    for (const area of quadrante.areas) {
      const inicial = notasIniciais.get(area.id);
      if (inicial != null && area.nota != null) {
        areas.push({
          id: area.id,
          rotulo: area.label,
          inicial,
          formal: area.nota,
        });
      }
    }
  }
  return areas;
}

// A barra acompanha a leitura. O avanço continua nas mãos da pessoa.
// Reservamos a entrada e uma pausa entre frases além de 300 ms por palavra.
export const INTERVALO_AREA_RODA = 2900;

function leitura(textos: (string | undefined | null)[]) {
  return textos.reduce((ms, texto) => {
    if (!texto?.trim()) return ms;
    const palavras = texto.trim().split(/\s+/u).length;
    const pausas = texto.match(/[.!?…](?:\s|$)/gu)?.length ?? 0;
    return ms + palavras * 300 + pausas * 240;
  }, 0);
}

// Cada pergunta prepara só o que a própria tela consegue responder e puxa o
// fio da anterior: primeiro dia, quanto, sobre o quê, como se sentiu, o que
// mudou, o que ficou. A segunda linha chega depois da primeira.
export function perguntaDaTela(t: TelaAgregada): [string, string] {
  const mentor = t.papel === "mentor";
  switch (t.tipo) {
    case "abertura":
      return ["Vamos relembrar", "como tudo começou?"];
    case "capa_capitulo":
      if (t.primeiraData)
        return [
          t.nomeLeitor ? `${primeiroNome(t.nomeLeitor)}, lembra do seu` : "Lembra do seu",
          "primeiro dia aqui?",
        ];
      if (t.trilha === "especialista")
        return mentor
          ? ["O que você mostrou", "de perto?"]
          : ["O que você viu", "de perto?"];
      return mentor
        ? ["O que você", "ofereceu primeiro?"]
        : ["O que você trouxe", "pra primeira conversa?"];
    case "numeros_trilha":
      if (t.destaque === "assuntos")
        return ["Nos encontros de mentoria,", "quais assuntos apareceram?"];
      // Na edição do mentor, a trilha especialista são as sessões que ele deu.
      if (t.trilha === "especialista")
        return mentor
          ? ["Como especialista,", "quantas sessões você deu?"]
          : ["Além da mentoria,", "quantas sessões com especialistas?"];
      return ["De lá pra cá,", "quantos encontros?"];
    case "tempo_juntos":
      return ["E quanto tempo", "isso durou?"];
    // O escopo diz de que conversas é a soma; a abertura muda para não
    // repetir a palavra da pergunta anterior (sessões, assuntos).
    case "horas":
      return t.escopo === "programa"
        ? ["Somando tudo,", "quantas horas de conversa?"]
        : t.escopo === "mentoria"
          ? ["Só na mentoria,", "quantas horas de conversa?"]
          : ["Nessas sessões,", "quantas horas de conversa?"];
    case "assuntos":
      return ["Nos encontros de mentoria,", "quais assuntos apareceram?"];
    // Única pergunta que nomeia a dupla: o apelido é da dupla, não da pessoa.
    case "persona":
      return ["Se sua dupla", "tivesse um apelido?"];
    case "conector_liza":
      return t.conectores[0]?.juncao === "corpo"
        ? ["Quanto tempo você", "dedicou a essa etapa?"]
        : ["Teve um assunto", "que sempre voltava?"];
    case "sentimentos":
      if (t.totalAvaliacoes != null)
        return ["Quantas avaliações", mentor ? "você recebeu?" : "você fez?"];
      if (mentor) return ["Como avaliaram", "sua mentoria?"];
      return t.sentimentos?.pctAvanceiSim != null
        ? ["No fim de cada conversa,", "você sentiu que avançou?"]
        : t.sentimentos?.sentimentoTop
          ? ["Como você saía", "das conversas?"]
          : t.sentimentos?.media != null
            ? ["Que nota você deu", "às conversas?"]
            : ["Que tema você", "mais mencionou?"];
    case "registros":
      // Anexo não é anotação do mentor: a pergunta não diz que ele
      // escreveu o documento (e nada de travessão na copy).
      return t.registros.origem === "resumo-notas"
        ? ["Das suas anotações,", "o que mais marcou?"]
        : t.registros.origem === "resumo-anexos"
          ? ["Dos seus registros,", "o que mais marcou?"]
          : ["Que palavras", "você deixou no papel?"];
    case "competencias":
      return ["E você,", "como se avaliou?"];
    case "roda":
      return ["E na sua Roda da Vida,", "o que mudou?"];
    case "plano":
      // Meta é do plano de desenvolvimento; combinado é o passo acertado
      // em cada encontro. As duas perguntas dizem de onde vem o número.
      return mentor
        ? ["E as metas", "do plano?"]
        : ["Das metas que você traçou,", "quantas saíram do papel?"];
    case "combinados":
      return ["Encontro a encontro,", "o que ficou combinado?"];
    case "fecho_capitulo":
      if (/^\d+ (horas?|minutos?)/.test(t.conector?.texto ?? ""))
        return ["Quanto tempo você", "dedicou às conversas?"];
      return ["Posso te deixar", "uma última pergunta?"];
    case "card":
      return ["Que lembrança", "você quer levar?"];
  }
}

/** Recado das metas pela proporção alcançada: parabeniza quando a maior parte
 *  saiu do papel e deseja boa sorte quando ainda falta. "Ainda há tempo" só
 *  vale enquanto a mentoria segue; encerrada, o plano continua com a pessoa.
 *  Ao mentor não cabe parabéns pelas metas de outra pessoa. */
export function recadoDasMetas({
  atingidas,
  total,
  papel,
  emAndamento,
}: {
  atingidas: number;
  total: number;
  papel: PapelAgregado;
  emAndamento: boolean;
}): string | null {
  if (total <= 0) return null;
  const proporcao = Math.min(1, Math.max(0, atingidas) / total);
  if (papel === "mentor") {
    if (proporcao >= 0.6) return "Boa parte do plano saiu do papel com o seu apoio.";
    if (proporcao > 0) return "Cada meta alcançada teve um pouco da sua escuta.";
    return emAndamento
      ? "Nenhuma concluída ainda. O plano segue em construção."
      : "Nenhuma concluída por enquanto. O plano segue depois da mentoria.";
  }
  if (proporcao >= 1) return "Todas! Parabéns, você foi até o fim do plano.";
  if (proporcao >= 0.6)
    return "Parabéns! A maior parte do seu plano já saiu do papel.";
  if (proporcao > 0)
    return emAndamento
      ? "Cada meta alcançada conta. Ainda há tempo pras próximas, boa sorte!"
      : "Cada meta alcançada conta, e as próximas seguem com você. Boa sorte!";
  return emAndamento
    ? "Ainda há tempo pra tirar as metas do papel. Boa sorte!"
    : "As metas seguem com você. Boa sorte nos próximos passos!";
}

// A segunda linha da pergunta entra 0,64 s depois da primeira; o resto é o
// tempo de lê-la, mais curto que o de uma frase de resposta. A abertura não
// tem pergunta e resposta: a frase de convite é a cena inteira.
export function tempoDaPergunta(t: TelaAgregada, desktop = false) {
  if (t.tipo === "abertura") return 0;
  const palavras = perguntaDaTela(t)
    .join(" ")
    .trim()
    .split(/\s+/u).length;
  return Math.max(1500, 650 + palavras * 190) + (desktop ? 900 : 0);
}

/** O contador gira 1,35 s por trecho e para 2,2 s em cada marco que
 *  atravessa (até três). O relógio da tela para na duração, então ela cobre
 *  a contagem inteira e a leitura do recado final, na medida da soma. */
export function duracaoDasHoras(
  minutos: number,
  escopo?: EscopoDasHoras,
  detalhe?: string | null,
): number {
  const marcos = marcosDoTempo(medidaDeTempo(minutos)?.horas ?? 0).length;
  const fecho = Math.max(2600, 900 + leitura([conclusaoDasHoras(minutos, escopo), detalhe]));
  return 600 + 1350 * (marcos + 1) + 2200 * marcos + fecho;
}

/** O que fecha a capa com primeiro dia, depois do tema: a distância entre o
 *  início da turma e a primeira conversa. Sem ela, só a afirmação de estreia
 *  do roteiro (ou o convite, quando não há tema) completa a lembrança; a fala
 *  dos registros fala de outra tela e não entra aqui. */
export function rodapeDoPrimeiroDia(
  tela: Extract<TelaAgregada, { tipo: "capa_capitulo" }>,
): string | null {
  const distancia = conclusaoDoPrimeiroDia({
    inicioTurma: tela.inicioTurma,
    primeiraData: tela.primeiraData,
    sessao: tela.trilha === "especialista",
  });
  if (distancia) return distancia;
  const motivo = tela.conector?.bibliotecaId.match(/:roteiro-([a-z]+):/)?.[1];
  if (motivo === "registro") return null;
  const fala = tela.conector?.texto.trim() ?? "";
  if (!fala) return null;
  if (!fala.endsWith("?")) return fala;
  return tela.primeiroTema?.trim() ? null : fala;
}

/** A frase curta que fecha o story depois do dado: a pergunta abre, o
 *  número responde e ela comenta. Uma fonte só para a cena e para o tempo
 *  da tela. O relógio das horas e a capa têm o fecho deles. */
export function conclusaoDaTela(t: TelaAgregada): string | null {
  switch (t.tipo) {
    case "numeros_trilha": {
      if (t.destaque === "assuntos") return null;
      const sessao = t.trilha === "especialista";
      // Com a lista de sessões na tela, a frase não cabe.
      if (sessao && t.trilhaMomento?.encontros.some((e) => e.tema?.trim())) return null;
      return conclusaoDosEncontros({
        realizados: t.numeros?.realizados ?? 0,
        sessao,
        papel: t.papel,
      });
    }
    case "tempo_juntos":
      return conclusaoDoTempoJuntos(t.duracao);
    case "sentimentos": {
      if (t.totalAvaliacoes != null || !t.sentimentos) return null;
      const s = t.sentimentos;
      if (t.papel === "jovem") {
        if (s.avancei && s.avancei.sim > 0) return conclusaoDoAvanco(s.avancei.sim, s.avancei.de);
        if (s.pctAvanceiSim != null) return conclusaoDoAvanco(s.pctAvanceiSim, 100);
        if (s.sentimentoTop) return null;
      }
      return s.media != null ? conclusaoDaNota(s.media, t.papel) : null;
    }
    case "combinados":
      return conclusaoDosCombinados(t.combinados.feitos, t.combinados.total);
    default:
      return null;
  }
}

/** A Liza pousa e diz "Oi, Bia!" antes do convite: a frase espera o cumprimento. */
export const SAUDACAO_ABERTURA_MS = 1400;

export function saudacaoDaAbertura(nome: string | null): string {
  return nome ? `Oi, ${nome}!` : "Oi!";
}

function primeiroNome(nome: string | null | undefined): string | null {
  const primeiro = nome?.trim().split(/\s+/u)[0];
  return primeiro || null;
}

export function duracaoDaTelaAgregada(tela: TelaAgregada, desktop = false): number {
  const espera = tempoDaPergunta(tela, desktop);
  if (tela.tipo === "abertura")
    return ABERTURA.revelar + SAUDACAO_ABERTURA_MS + 3400;
  return espera + tempoDaResposta(tela, desktop);
}

function tempoDaResposta(tela: TelaAgregada, desktop = false): number {
  // A conclusão chega por último: a tela espera a leitura dela.
  const fechoDaTela = conclusaoDaTela(tela);
  return (
    tempoDoDado(tela, desktop) + (fechoDaTela ? 900 + leitura([fechoDaTela]) : 0)
  );
}

function tempoDoDado(tela: TelaAgregada, desktop = false): number {
  const extra = "copies" in tela ? leitura(tela.copies.map((c) => c.texto)) : 0;
  switch (tela.tipo) {
    case "abertura":
      return 3800;
    case "capa_capitulo":
      if (tela.primeiraData) {
        // Animação do primeiro dia (turma, rolagem, círculo, tema) e a leitura.
        return (
          (tela.inicioTurma ? 5300 : 1450) +
          1100 +
          leitura([tela.primeiroTema?.trim(), rodapeDoPrimeiroDia(tela)])
        );
      }
      return Math.max(
        5200,
        (tela.ehVirada ? 3100 : 2600) + leitura([tela.conector?.texto]) + extra,
      );
    case "numeros_trilha": {
      // A exploração é livre. A barra mede a revelação e a primeira lembrança.
      const tema = tela.trilhaMomento?.encontros.find((e) => e.tema)?.tema;
      return 6300 + (tela.destaque === "assuntos" ? leitura([tema]) : 0);
    }
    case "tempo_juntos":
      return duracaoTempoJuntosMs(tela.inicio, tela.fim, desktop);
    case "horas":
      return duracaoDasHoras(
        tela.minutos,
        tela.escopo,
        detalheDasConversas({
          conversas: tela.conversas,
          encontros: tela.encontros,
          sessao: tela.escopo === "especialista",
        }),
      );
    case "assuntos":
      // A lista pede leitura; abrir um assunto pausa a história.
      return Math.max(6400, 3000 + 900 * tela.lista.length);
    case "persona":
      return Math.max(
        6000,
        3300 + leitura([tela.persona.nome, tela.persona.frase]),
      );
    case "conector_liza":
      return Math.max(
        5200,
        1800 + leitura(tela.conectores.map((c) => c.texto)),
      );
    case "sentimentos":
      return 5800 + leitura(tela.sentimentos?.temasTop ?? []) + extra;
    case "registros": {
      const notas = tela.registros.encontros.flatMap((e) => e.trechos);
      return Math.max(
        6500,
        2000 +
          550 * notas.length +
          leitura(notas.flatMap((t) => [t.rotulo, t.texto])),
      );
    }
    case "competencias": {
      // A roda passeia pelas competências que viraram "já faço bem".
      const passeio = tela.competencias.itens
        ? leituraDasCompetencias(tela.competencias.itens).cresceram.length
        : 0;
      return Math.max(6800, 3200 + (passeio > 1 ? passeio * INTERVALO_AREA_RODA : 0));
    }
    case "roda": {
      const areas = momentoRodaParaAreas(tela.roda).length;
      return 2600 + (areas > 1 ? areas * INTERVALO_AREA_RODA : 0) + extra;
    }
    case "plano":
      return Math.max(
        6400,
        3300 +
          leitura([
            ...tela.plano.lista.map((m) => m.titulo),
            recadoDasMetas({
              atingidas: tela.plano.atingidas,
              total: tela.plano.total,
              papel: tela.papel,
              emAndamento: tela.emAndamento,
            }),
          ]),
      );
    case "combinados":
      return Math.max(
        5200,
        2500 +
          tela.combinados.lista.length * 650 +
          leitura(tela.combinados.lista) +
          extra,
      );
    case "fecho_capitulo":
      return Math.max(5800, 2300 + leitura([tela.conector?.texto]) + extra);
    case "card":
      return 6000;
  }
}

/** Agrupador puro de `CenaSpec[]` em `TelaAgregada[]`.
 *  Preserva todas as chaves de origem sem perder fatos nem renderizar blocos vazios,
 *  reduzindo 20–38 `CenaSpec` multi-capítulo para ~8–14 telas narrativas fluidas. */
/** Data e tema do primeiro dia vêm do mesmo encontro: o mais cedo do
 *  capítulo. Quando a edição não diz qual foi o primeiro dia (período
 *  parcial), o capítulo diz, desde que o seu primeiro encontro tenha data:
 *  assim a capa não perde a data nem o início da turma. Na virada de
 *  capítulo não há primeiro dia. Sem data nenhuma, também não. */
export function primeiroDiaDoCapitulo(
  dataDaEdicao: string | null,
  encontros: readonly { numero: number; data: string | null; tema: string | null }[],
  inicioTurma: string | null,
  virada = false,
): { primeiraData: string | null; primeiroTema: string | null; inicioTurma: string | null } {
  const nada = { primeiraData: null, primeiroTema: null, inicioTurma: null };
  if (virada) return nada;
  const datados = encontros
    .flatMap((e) => {
      const dia = diaCivil(e.data);
      return dia ? [{ ...e, dia }] : [];
    })
    .sort((a, b) => a.dia.localeCompare(b.dia) || a.numero - b.numero);
  const primeiro = datados[0];
  if (!dataDaEdicao) {
    // Sem a data da edição, só confia no capítulo se o encontro de número
    // mais baixo tem data: senão o "primeiro" datado pode ser o terceiro.
    const menorNumero = Math.min(...encontros.map((e) => e.numero));
    if (!primeiro || primeiro.numero !== menorNumero) return nada;
  }
  const primeiraData = primeiro?.dia ?? dataDaEdicao;
  return {
    primeiraData,
    primeiroTema: primeiro ? primeiro.tema?.trim() || null : null,
    inicioTurma,
  };
}

export function agruparCenasEmTelas(
  cenas: readonly CenaSpec[],
): TelaAgregada[] {
  if (!cenas.length) return [];

  const cardCena = cenas.find(
    (cena): cena is Extract<CenaSpec, { tipo: "card" }> => cena.tipo === "card",
  );
  const papel: PapelAgregado = cardCena?.payload.papel ?? "jovem";
  // A história chama pelo primeiro nome em todo lugar (abertura, capa,
  // carta e fecho). O nome completo fica só no cartaz, por escolha da pessoa.
  const nomeLeitor: string | null =
    papel === "mentor" ? null : primeiroNome(cardCena?.payload.nome);

  // Agrupa cenas por índice de capítulo mantendo ordem de aparição
  const capitulosOrdenados: number[] = [];
  const porCapitulo = new Map<number, CenaSpec[]>();
  for (const cena of cenas) {
    if (cena.indiceCapitulo == null) continue;
    if (!porCapitulo.has(cena.indiceCapitulo)) {
      capitulosOrdenados.push(cena.indiceCapitulo);
      porCapitulo.set(cena.indiceCapitulo, []);
    }
    porCapitulo.get(cena.indiceCapitulo)!.push(cena);
  }

  const totalCapitulos = capitulosOrdenados.length;
  const telas: TelaAgregada[] = [];

  // Acumuladores S1-safe para o cartaz final
  let combinadosFeitos = 0;
  let metasAtingidas = 0;
  let metasTotal = 0;
  const temasSet = new Set<string>();
  let primeiraDataIso: string | null = cardCena?.payload.periodo.inicio ?? null;
  const horasCapitulos: Parameters<typeof horasDaEdicao>[0][number][] = [];

  // Tela 0: Abertura geral da edição (1ª pessoa da pessoa)
  const primeiraCapa = capitulosOrdenados.length
    ? porCapitulo
        .get(capitulosOrdenados[0])
        ?.find(
          (c): c is CenaSpecMomento =>
            c.tipo === "momento" && c.momento.tipo === "capa",
        )
    : undefined;
  const trilhaInicial: Trilha =
    primeiraCapa && primeiraCapa.momento.tipo === "capa"
      ? primeiraCapa.momento.trilha
      : "dpp";

  // Período parcial não diz qual foi o primeiro dia: a capa não pergunta por ele.
  const primeiraData = cardCena?.payload.periodo.parcial
    ? null
    : (cardCena?.payload.periodo.inicio ?? null);

  telas.push({
    id: "tela:abertura",
    tipo: "abertura",
    etapa: "abertura",
    indiceCapitulo: null,
    trilha: trilhaInicial,
    papel,
    tituloAcessivel: "Abertura da retrospectiva",
    chavesOrigem: [],
    nome: nomeLeitor,
    saudacao: primeiroNome(
      papel === "mentor"
        ? primeiraCapa?.momento.tipo === "capa"
          ? primeiraCapa.momento.mentor
          : null
        : nomeLeitor,
    ),
    comecando: (cardCena?.payload.realizados ?? 0) <= 1,
    totalCapitulos,
    rotuloFase: cardCena?.payload.rotuloFase ?? null,
  });

  for (const [
    posicaoCapitulo,
    indiceCapitulo,
  ] of capitulosOrdenados.entries()) {
    const lista = porCapitulo.get(indiceCapitulo) ?? [];
    const momentos = lista.filter(
      (c): c is CenaSpecMomento => c.tipo === "momento",
    );
    const conectores = lista.filter(
      (c): c is CenaSpecConector => c.tipo === "conector",
    );
    const copies = lista.filter((c): c is CenaSpecCopy => c.tipo === "copy");

    const acharMomento = <T extends RetroMomento["tipo"]>(tipo: T) =>
      momentos.find(
        (m): m is CenaSpecMomento & { momento: MomentoDe<T> } =>
          m.momento.tipo === tipo,
      ) ?? null;

    const capaCena = acharMomento("capa");
    const trilha: Trilha = capaCena?.momento.trilha ?? "dpp";
    const numeroCapitulo = posicaoCapitulo + 1;

    const numerosCena = acharMomento("numeros");
    const trilhaCena = acharMomento("trilha");
    const sentimentosCena = acharMomento("sentimentos");
    const registrosCena = acharMomento("registros");
    const competenciasCena = acharMomento("competencias");
    const rodaCena = acharMomento("roda");
    const planoCena = acharMomento("plano");
    const combinadosCena = acharMomento("combinados");
    const finalCena = acharMomento("final");
    const horasCena = acharMomento("horas");
    const assuntosCena = acharMomento("assuntos");
    const personaCena = acharMomento("persona");
    // O apelido revisado vem como copy "perfil" presa ao fato da persona.
    const copiaApelido = personaCena
      ? (copies.find(
          (c) =>
            c.cenaId === "perfil" &&
            c.fatoOrigem === `persona:${personaCena.momento.id}`,
        ) ?? null)
      : null;

    horasCapitulos.push({
      trilha,
      realizados:
        numerosCena?.momento.realizados ??
        trilhaCena?.momento.encontros.length ??
        0,
      horas: horasCena
        ? {
            minutos: horasCena.momento.minutos,
            encontros: horasCena.momento.encontros,
          }
        : null,
    });

    // Coleta destaques S1-safe para o cartaz agregado
    if (combinadosCena) {
      combinadosFeitos += combinadosCena.momento.feitos;
    }
    if (planoCena) {
      metasAtingidas += planoCena.momento.atingidas;
      metasTotal += planoCena.momento.total;
    }
    if (papel === "jovem" && sentimentosCena) {
      for (const tema of sentimentosCena.momento.temasTop) {
        const limpo = tema.trim();
        if (limpo) temasSet.add(rotuloTemaAvaliacao(limpo));
      }
    }
    if (!primeiraDataIso && trilhaCena?.momento.encontros[0]?.data) {
      primeiraDataIso = trilhaCena.momento.encontros[0].data;
    }

    const conectorAbertura =
      conectores.find((c) => c.juncao === "abertura") ?? null;
    const conectoresMeio = conectores.filter(
      (c) => c.juncao === "corpo" || c.juncao === "transicao_blocos",
    );
    const conectorFecho = conectores.find((c) => c.juncao === "fecho") ?? null;

    const copiesAbertura = copies.filter(
      (c) =>
        c.cenaId === "abertura" ||
        (c.cenaId === "primeira_conversa" && !numerosCena && !trilhaCena),
    );
    const copiesNumeros = copies.filter(
      (c) =>
        (c.cenaId === "primeira_conversa" &&
          Boolean(numerosCena || trilhaCena)) ||
        c.cenaId === "intervalo" ||
        c.cenaId === "encontros_horas",
    );
    const copiesSentimentos = copies.filter(
      (c) =>
        (c.cenaId === "assuntos" || c.cenaId === "perfil") && c !== copiaApelido,
    );
    const copiesRoda = copies.filter((c) => c.cenaId === "roda");
    const copiesCombinados = copies.filter((c) => c.cenaId === "combinados");
    const copiesFecho = copies.filter((c) => c.cenaId === "liza");

    const inicioTelasCapitulo = telas.length;

    // 1. Capa / Virada do capítulo
    if (capaCena) {
      const ehVirada = posicaoCapitulo > 0;
      const chaves = [
        capaCena.chave,
        ...(conectorAbertura ? [conectorAbertura.chave] : []),
        ...copiesAbertura.map((c) => c.chave),
      ];
      telas.push({
        id: `tela:cap-${indiceCapitulo}:capa`,
        tipo: "capa_capitulo",
        etapa: ehVirada ? "virada_capitulo" : "intervalo",
        indiceCapitulo,
        trilha,
        papel,
        tituloAcessivel: ehVirada
          ? `Capítulo ${numeroCapitulo}: ${trilha === "especialista" ? "Trilha especialista" : "Nova etapa"}`
          : trilha === "especialista"
            ? "Trilha especialista"
            : "Mentoria",
        chavesOrigem: chaves,
        ehVirada,
        numeroCapitulo,
        totalCapitulos,
        capa: capaCena.momento,
        conector: conectorAbertura,
        copies: copiesAbertura,
        ...primeiroDiaDoCapitulo(
          primeiraData,
          trilhaCena?.momento.encontros ?? [],
          capaCena.momento.inicioTurma ?? null,
          ehVirada,
        ),
        nomeLeitor,
      });
    }

    // 2. Números + Trilha de encontros/sessões
    if (numerosCena || trilhaCena || copiesNumeros.length > 0) {
      const chaves = [
        ...(numerosCena ? [numerosCena.chave] : []),
        ...(trilhaCena ? [trilhaCena.chave] : []),
        ...copiesNumeros.map((c) => c.chave),
      ];
      telas.push({
        id: `tela:cap-${indiceCapitulo}:numeros`,
        tipo: "numeros_trilha",
        etapa: numerosCena ? "encontros_horas" : "primeira_conversa",
        indiceCapitulo,
        trilha,
        papel,
        tituloAcessivel:
          trilha === "especialista"
            ? "Sessões da trilha"
            : "Encontros da mentoria",
        chavesOrigem: chaves,
        numeros: numerosCena?.momento ?? null,
        trilhaMomento: trilhaCena?.momento ?? null,
        copies: copiesNumeros,
      });
    }

    // 2b. Horas de conversa (spec 034): só com a duração de todas as sessões.
    if (horasCena) {
      telas.push({
        id: `tela:cap-${indiceCapitulo}:horas`,
        tipo: "horas",
        etapa: "horas",
        indiceCapitulo,
        trilha,
        papel,
        tituloAcessivel: "Horas de conversa",
        chavesOrigem: [horasCena.chave],
        minutos: horasCena.momento.minutos,
        encontros: horasCena.momento.encontros,
        ...(horasCena.momento.conversas ? { conversas: horasCena.momento.conversas } : {}),
        escopo: trilha === "especialista" ? "especialista" : "mentoria",
      });
    }

    // 3. Interlúdio editorial da Liza (conectores corpo + transição de blocos)
    if (conectoresMeio.length > 0) {
      telas.push({
        id: `tela:cap-${indiceCapitulo}:liza`,
        tipo: "conector_liza",
        etapa: "liza",
        indiceCapitulo,
        trilha,
        papel,
        tituloAcessivel: "Recado da Liza",
        chavesOrigem: conectoresMeio.map((c) => c.chave),
        nomeLeitor,
        conectores: conectoresMeio,
      });
    }

    // 3b. Assuntos que se abrem e apelido da dupla (spec 034).
    if (assuntosCena) {
      const chave = (numero: number) => `${indiceCapitulo}:${numero}`;
      telas.push({
        id: `tela:cap-${indiceCapitulo}:assuntos`,
        tipo: "assuntos",
        etapa: "assuntos",
        indiceCapitulo,
        trilha,
        papel,
        tituloAcessivel: "Os assuntos das conversas",
        chavesOrigem: [assuntosCena.chave],
        lista: assuntosCena.momento.lista.map((a) => ({
          id: a.id,
          tema: a.tema,
          encontros: a.encontros,
          chaves: a.numeros.map(chave),
        })),
        encontros: assuntosCena.momento.encontros.map((e) => ({
          ...e,
          chave: chave(e.numero),
        })),
      });
    }
    if (personaCena) {
      telas.push({
        id: `tela:cap-${indiceCapitulo}:persona`,
        tipo: "persona",
        etapa: "persona",
        indiceCapitulo,
        trilha,
        papel,
        tituloAcessivel: "O apelido da dupla",
        chavesOrigem: [
          personaCena.chave,
          ...(copiaApelido ? [copiaApelido.chave] : []),
        ],
        persona: copiaApelido
          ? { ...personaCena.momento, nome: copiaApelido.texto, origem: "modelo" }
          : personaCena.momento,
      });
    }

    // 4. Sentimentos, temas e avaliação
    const temSentimentosUtil =
      sentimentosCena != null &&
      (sentimentosCena.momento.media != null ||
        sentimentosCena.momento.temasTop.length > 0 ||
        sentimentosCena.momento.sentimentoTop != null ||
        sentimentosCena.momento.pctAvanceiSim != null);
    if (temSentimentosUtil || copiesSentimentos.length > 0) {
      const chaves = [
        ...(temSentimentosUtil && sentimentosCena
          ? [sentimentosCena.chave]
          : []),
        ...copiesSentimentos.map((c) => c.chave),
      ];
      telas.push({
        id: `tela:cap-${indiceCapitulo}:sentimentos`,
        tipo: "sentimentos",
        etapa: "sentimentos",
        indiceCapitulo,
        trilha,
        papel,
        tituloAcessivel:
          papel === "mentor"
            ? "Como os encontros foram recebidos"
            : "Temas e sentimentos",
        chavesOrigem: chaves,
        sentimentos:
          temSentimentosUtil && sentimentosCena
            ? sentimentosCena.momento
            : null,
        copies: copiesSentimentos,
      });
    }

    // 5. Registros editoriais (mentor / staff, já podados de notas internas)
    const temTrechos =
      registrosCena != null &&
      registrosCena.momento.encontros.some((e) => e.trechos.length > 0);
    if (temTrechos && registrosCena) {
      telas.push({
        id: `tela:cap-${indiceCapitulo}:registros`,
        tipo: "registros",
        etapa: "registros",
        indiceCapitulo,
        trilha,
        papel,
        tituloAcessivel:
          registrosCena.momento.origem === "resumo-notas" ||
          registrosCena.momento.origem === "resumo-anexos"
            ? "Momentos que mais marcaram"
            : "Registros dos encontros",
        chavesOrigem: [registrosCena.chave],
        registros: registrosCena.momento,
      });
    }

    // 6. Competências (hoje era bloco morto retornando null)
    const temCompetencias =
      competenciasCena != null &&
      competenciasCena.momento.total > 0 &&
      (competenciasCena.momento.jaFacoBemInicio != null ||
        competenciasCena.momento.jaFacoBemFim != null);
    if (temCompetencias && competenciasCena) {
      telas.push({
        id: `tela:cap-${indiceCapitulo}:competencias`,
        tipo: "competencias",
        etapa: "competencias",
        indiceCapitulo,
        trilha,
        papel,
        tituloAcessivel: "Evolução em competências",
        chavesOrigem: [competenciasCena.chave],
        competencias: competenciasCena.momento,
      });
    }

    // 7. Roda da Vida (reusa CenaRodaVida quando há par inicial/formal, ou deltas)
    // Só a roda inicial (a segunda não foi feita) não mostra mudança nenhuma:
    // a tela ficaria só com o título. Ela entra quando há o que comparar; a
    // fala do roteiro sobre a roda sozinha não segura a tela (rascunhos
    // antigos trazem essa fala mesmo sem a segunda roda).
    const temRoda =
      rodaCena != null &&
      (momentoRodaParaAreas(rodaCena.momento).length >= 3 ||
        rodaCena.momento.deltas.length > 0);
    if (!temRoda && rodaCena && telas.length > inicioTelasCapitulo) {
      // As chaves ficam registradas sem criar tela.
      telas[telas.length - 1].chavesOrigem.push(
        rodaCena.chave,
        ...copiesRoda.map((c) => c.chave),
      );
    }
    if (temRoda && rodaCena) {
      telas.push({
        id: `tela:cap-${indiceCapitulo}:roda`,
        tipo: "roda",
        etapa: "roda",
        indiceCapitulo,
        trilha,
        papel,
        tituloAcessivel: "Roda da Vida",
        chavesOrigem: [rodaCena.chave, ...copiesRoda.map((c) => c.chave)],
        roda: rodaCena.momento,
        copies: copiesRoda,
      });
    }

    // 8. Metas do Plano de Desenvolvimento. A Declaração de Visão é pessoal
    // demais para uma história feita para circular: fica fora da edição.
    if (planoCena && planoCena.momento.total > 0) {
      telas.push({
        id: `tela:cap-${indiceCapitulo}:plano`,
        tipo: "plano",
        etapa: "plano",
        indiceCapitulo,
        trilha,
        papel,
        tituloAcessivel: "Metas do plano",
        chavesOrigem: [planoCena.chave],
        plano: planoCena.momento,
        emAndamento: finalCena?.momento.emAndamento ?? false,
      });
    } else if (planoCena && telas.length > inicioTelasCapitulo) {
      // Só a visão, sem metas: a chave fica registrada sem criar tela.
      telas[telas.length - 1].chavesOrigem.push(planoCena.chave);
    }

    // 9. Combinados
    const temCombinados =
      combinadosCena != null && combinadosCena.momento.total > 0;
    if (temCombinados && combinadosCena) {
      telas.push({
        id: `tela:cap-${indiceCapitulo}:combinados`,
        tipo: "combinados",
        etapa: "combinados",
        indiceCapitulo,
        trilha,
        papel,
        tituloAcessivel: "Combinados cumpridos",
        chavesOrigem: [
          combinadosCena.chave,
          ...copiesCombinados.map((c) => c.chave),
        ],
        combinados: combinadosCena.momento,
        copies: copiesCombinados,
      });
    }

    // 10. Fecho do capítulo (funde conector:fecho + copy:liza + momento:final)
    // Nunca cria tela vazia só para 1 linha genérica de "final" se já há conteúdo no capítulo.
    const temConteudoFecho = Boolean(conectorFecho) || copiesFecho.length > 0;
    const capituloSemConteudo = telas.length === inicioTelasCapitulo;
    if (temConteudoFecho || (capituloSemConteudo && finalCena)) {
      const chaves = [
        ...(conectorFecho ? [conectorFecho.chave] : []),
        ...copiesFecho.map((c) => c.chave),
        ...(finalCena ? [finalCena.chave] : []),
      ];
      telas.push({
        id: `tela:cap-${indiceCapitulo}:fecho`,
        tipo: "fecho_capitulo",
        etapa: "fecho",
        indiceCapitulo,
        trilha,
        papel,
        tituloAcessivel: "Fecho do capítulo",
        chavesOrigem: chaves,
        nomeLeitor,
        conector: conectorFecho,
        copies: copiesFecho,
        finalMomento: finalCena?.momento ?? null,
      });
    } else if (finalCena && telas.length > inicioTelasCapitulo) {
      // Registra a chave de origem do final na última tela do capítulo sem inflar slides
      telas[telas.length - 1].chavesOrigem.push(finalCena.chave);
    }
  }

  // Tela final: Cartaz da edição (S1-safe)
  if (cardCena) {
    telas.push({
      id: "tela:card",
      tipo: "card",
      etapa: "card",
      indiceCapitulo: null,
      trilha: trilhaInicial,
      papel,
      tituloAcessivel: "Cartaz da edição",
      chavesOrigem: [cardCena.chave],
      payload: cardCena.payload,
      destaques: {
        horas: horasDaEdicao(horasCapitulos),
        combinadosFeitos,
        temasDestaque: papel === "jovem" ? [...temasSet].slice(0, 4) : [],
        primeiraDataIso,
        metasAtingidas,
        metasTotal,
      },
    });
  }

  return telas;
}
