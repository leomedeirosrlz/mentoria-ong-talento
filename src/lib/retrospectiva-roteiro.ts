// A história parte dos encontros realizados. Datas de matrícula e de
// encerramento administrativo continuam disponíveis na origem da jornada.
import type {
  RetroConectorPronto,
  RetroJuncao,
} from "./retrospectiva-conectores";
import type {
  CartaoEdicao,
  CenaSpec,
  CopyDoCapitulo,
} from "./retrospectiva-edicao-cenas";
import { duracaoJornada, type RetroMomento } from "./retrospectiva-momentos";
import {
  BIBLIOTECA_CONECTORES_V7,
  CONECTOR_FALLBACK_NEUTRO,
} from "./retrospectiva-biblioteca-v7";

const calendario = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "America/Sao_Paulo",
});

export function diaCivil(data: string | null) {
  if (!data || !/^\d{4}-\d\d-\d\d(?:T|$)/.test(data)) return null;
  const dia = new Date(data.slice(0, 10));
  if (
    !Number.isFinite(+dia) ||
    dia.toISOString().slice(0, 10) !== data.slice(0, 10)
  )
    return null;
  if (data.length === 10) return data;
  const instante = new Date(data);
  return Number.isFinite(+instante) ? calendario.format(instante) : null;
}

export function apurarCapitulo(momentos: RetroMomento[]) {
  const trilha = momentos.find((m) => m.tipo === "trilha");
  const numeros = momentos.find((m) => m.tipo === "numeros");
  const encontros = (trilha?.encontros ?? [])
    .map((e) => ({
      ...e,
      data: diaCivil(e.data),
      tema:
        e.tema?.trim() && !/^(?:encontro|sessão)\s*#?\d+$/iu.test(e.tema.trim())
          ? e.tema.trim()
          : null,
    }))
    .sort(
      (a, b) =>
        (a.data ?? "z").localeCompare(b.data ?? "z") || a.numero - b.numero,
    );
  const datas = encontros.flatMap((e) => (e.data ? [e.data] : []));
  const inicio = datas[0] ?? null;
  const fim = datas.at(-1) ?? null;
  const realizados = encontros.length || numeros?.realizados || 0;
  const total = Math.max(realizados, numeros?.total ?? 0);
  const completo = datas.length === realizados;
  const duracao = completo ? duracaoJornada(inicio, fim) : null;
  const cenas = momentos.map((m): RetroMomento => {
    if (m.tipo === "capa")
      return {
        ...m,
        inicio,
        fim,
        datasParciais: !completo || undefined,
      };
    if (m.tipo === "numeros") return { ...m, realizados, total, duracao };
    if (m.tipo === "trilha") return { ...m, encontros, total };
    return m;
  });
  return { cenas, realizados, inicio, fim, completo };
}

type Fatos = ReturnType<typeof apurarCapitulo>;
type Papel = CartaoEdicao["papel"];

// A ponte usa só assuntos reconhecidos nas duas etapas. Nunca cita um
// registro livre nem supõe que uma mentoria terminou antes da outra.
const assuntos = [
  ["portfólio", /\bportf[oó]lio\b/iu],
  ["currículo", /\bcurr[ií]culo\b/iu],
  ["entrevista", /\bentrevistas?\b/iu],
  ["estudos", /\bestudos?\b/iu],
  ["carreira", /\bcarreira\b/iu],
] as const;

function temasDe(fatos: Fatos) {
  return (
    fatos.cenas
      .find((m) => m.tipo === "trilha")
      ?.encontros.map((e) => e.tema ?? "") ?? []
  );
}

function temArcoDeEntrevista(fatos: Fatos) {
  const temas = temasDe(fatos).filter(Boolean);
  return (
    fatos.completo &&
    temas.length > 1 &&
    /planos|expectativas/i.test(temas[0]) &&
    /simula[çc][ãa]o de entrevista|ensaio de entrevista/i.test(temas.at(-1)!)
  );
}

const ABERTURA_MENTOR = "Você abriu espaço na agenda pra escutar. Lembra da primeira pergunta que fez?";
const ABERTURA_JOVEM = "Que pergunta você tinha vontade de fazer naquele dia?";
const LEMBRANCA_MENTOR = "Quando você lembra da primeira conversa, que frase ainda ouve?";
const LEMBRANCA_JOVEM = "Se pudesse voltar àquela primeira conversa, o que você diria pra si?";

function abertura(
  fatos: Fatos,
  anteriores: Fatos[],
  mentor: boolean,
  retomada: boolean,
): [string, string] {
  const anterior = anteriores.at(-1);
  const especialista =
    fatos.cenas.find((m) => m.tipo === "capa")?.trilha === "especialista";
  const atual = temasDe(fatos);
  const antes = anterior ? temasDe(anterior) : [];
  // Respeita a ordem das conversas, não a ordem do dicionário.
  const comuns = assuntos.filter(([, padrao]) =>
    antes.some((t) => padrao.test(t)),
  );
  const assunto = atual
    .map((t) => comuns.find(([, padrao]) => padrao.test(t))?.[0])
    .find(Boolean);
  const motivo = especialista ? "especialista" : "virada";
  if (retomada)
    return [
      "retomada",
      mentor
        ? "Depois da pausa, o que você quis ouvir primeiro?"
        : "Ao voltar, o que você mais queria contar?",
    ];
  if (anterior && assunto) {
    if (assunto === "portfólio" && especialista)
      return [
        motivo,
        mentor
          ? "O portfólio voltou à conversa. Desta vez, você trouxe o olhar de quem trabalha na área."
          : "E o portfólio? Dessa vez, você pôde conversar sobre ele com quem trabalha na área.",
      ];
    if (assunto === "currículo")
      return [
        motivo,
        mentor
          ? "Ao falar de currículo de novo, que conselho você deu dessa vez?"
          : "Você voltou ao currículo. O que quis mudar nessa página?",
      ];
    return [
      motivo,
      mentor
        ? `O que você fez diferente quando voltou a falar de ${assunto}?`
        : `Você voltou a falar de ${assunto}. Que pergunta você trouxe dessa vez?`,
    ];
  }
  if (especialista) {
    if (!anterior)
      return [
        motivo,
        mentor
          ? "Que parte do seu trabalho você gostaria que tivessem te mostrado lá no começo?"
          : "Se pudesse perguntar qualquer coisa a quem trabalha na área, por onde começaria?",
      ];
    if (
      anterior.cenas.some(
        (m) => m.tipo === "capa" && m.trilha === "especialista",
      )
    )
      return [
        motivo,
        mentor
          ? "E nessa outra sessão, que parte do seu trabalho você quis mostrar de perto?"
          : "Você também conversou com outra pessoa da área. O que quis perguntar dessa vez?",
      ];
    return [
      motivo,
      mentor
        ? "Além da mentoria, teve espaço pra mostrar a profissão por dentro. Que parte do seu dia a dia você dividiu?"
        : "Além da mentoria, você conversou com quem vive a profissão. O que queria saber sobre o dia a dia?",
    ];
  }
  if (anterior) {
    if (mentor && anterior.cenas.some((m) => m.tipo === "registros"))
      return [
        motivo,
        "E se você fosse escrever sobre essa outra parceria, por onde começaria?",
      ];
    if (!mentor && anterior.cenas.some((m) => m.tipo === "plano" && m.visao))
      return [
        motivo,
        "E aqueles planos no papel? Quais você quis dividir nessa outra parceria?",
      ];
    return [
      motivo,
      mentor
        ? "Você também acompanhou outra pessoa. Qual foi sua primeira pergunta?"
        : "Ao conversar com outra pessoa, o que você quis contar primeiro?",
    ];
  }
  if (!atual.some(Boolean) && !fatos.cenas.some((m) => m.tipo === "registros" || m.tipo === "plano"))
    return [
      "estreia",
      mentor
        ? ABERTURA_MENTOR
        : ABERTURA_JOVEM,
    ];
  // O arco planos → entrevista se divide: a primeira metade abre a história
  // e a segunda volta no fecho, para começo e fim se encontrarem.
  if (!mentor && temArcoDeEntrevista(fatos))
    return ["estreia", "Você chegou falando de planos."];
  if (mentor && fatos.cenas.some((m) => m.tipo === "registros"))
    return [
      "registro",
      // Documento de anexo não é anotação do mentor: copy neutra, sem
      // dizer que ele escreveu o que veio do PDF.
      fatos.cenas.some((m) => m.tipo === "registros" && m.origem === "resumo-anexos")
        ? "Dos seus registros, guardei os momentos que mais marcaram."
        : fatos.cenas.some((m) => m.tipo === "registros" && m.origem === "resumo-notas")
          ? "Você anotou o que ouviu. Resumi os momentos que mais marcaram."
          : "Você anotou o que ouviu. Guardei alguns trechos.",
    ];
  return [
    "estreia",
    mentor
      ? "Antes de dar um conselho, tem aquele instante de escuta. O que você lembra de ter ouvido?"
      : "Volte um instante à primeira conversa. O que você mais queria descobrir naquele dia?",
  ];
}

export function narrarCapitulo(
  fatos: Fatos,
  papel: Papel,
  indice: number,
  ultimo: boolean,
  horas: string | undefined,
  tema: string | undefined,
  retomada: boolean,
  anteriores: Fatos[],
  usadas: Set<string>,
): RetroConectorPronto[] {
  const capa = fatos.cenas.find((m) => m.tipo === "capa");
  if (!capa || !fatos.realizados) return [];
  const mentor = papel === "mentor";
  const falas: RetroConectorPronto[] = [];
  function incluir(juncao: RetroJuncao, motivo: string, texto: string) {
    if (usadas.has(texto) && juncao !== "abertura") return;
    const bibliotecaId = `biblioteca:${papel}:roteiro-${motivo}:1`;
    usadas.add(texto);
    falas.push({
      juncao,
      texto,
      bibliotecaId,
      origem: bibliotecaId,
      indiceCapitulo: indice,
      variante: 1,
      fallback: false,
    });
  }
  const [motivo, gancho] = abertura(fatos, anteriores, mentor, retomada);
  // Uma fala opcional pode sair. A ponte entre dois capítulos, nunca.
  const alternativas = mentor
    ? [
        "Toda parceria tem um jeito próprio de começar. Qual foi a primeira pergunta desta?",
        "Você lembra de uma resposta que mudou o rumo dessa conversa?",
        "Que parte da sua experiência fez sentido dividir aqui?",
        "E nessa história, o que você aprendeu ouvindo?",
      ]
    : [
        "Entre tantas conversas, o que faz você lembrar desta?",
        "Se pudesse ouvir de novo uma pergunta dessa etapa, qual escolheria?",
        "Pra onde foi a conversa dessa vez?",
        "O que você queria tentar quando começou essa etapa?",
      ];
  incluir(
    "abertura",
    motivo,
    [gancho, ...alternativas].find((t) => !usadas.has(t)) ??
      (mentor
        ? `Que momento do capítulo ${indice + 1} você guardaria pra lembrar por que escolheu a mentoria?`
        : `Se desse um nome ao capítulo ${indice + 1}, qual seria?`),
  );

  // Os destaques do motor (horas, assuntos, apelido) têm tela própria e
  // não mudam o fecho escolhido para a etapa.
  const temConteudo = fatos.cenas.some(
    (m) =>
      !["capa", "numeros", "trilha", "final", "horas", "assuntos", "persona"].includes(m.tipo),
  );
  const tempoNoFecho = ultimo && !temConteudo && !tema && horas;
  if (horas && !tempoNoFecho) {
    incluir(
      "corpo",
      "tempo",
      mentor
        ? `Você dedicou ${horas} à mentoria nessa etapa.`
        : `Você somou ${horas} de conversa nessa etapa.`,
    );
  }
  if (tema) {
    incluir(
      "transicao_blocos",
      "assunto",
      mentor
        ? `Quando o assunto era “${tema}”, o que você mais ouvia?`
        : `“${tema}” foi o assunto que mais voltou às suas conversas. Lembra do que você queria descobrir sobre isso?`,
    );
  }
  if (ultimo) {
    const historia = [...anteriores, fatos];
    const temVisao = historia.some((f) =>
      f.cenas.some((m) => m.tipo === "plano" && m.visao),
    );
    const temRegistro = historia.some((f) =>
      f.cenas.some((m) => m.tipo === "registros"),
    );
    const tempo = tempoNoFecho ? `${tempoNoFecho} de conversa. ` : "";
    if (!anteriores.length && !temVisao && !temRegistro && !temConteudo) {
      incluir(
        "fecho",
        "lembranca",
        tempo +
          (mentor
            ? LEMBRANCA_MENTOR
            : LEMBRANCA_JOVEM),
      );
    } else if (mentor && temRegistro) {
      // Se todos os registros nasceram de documento de anexo, ninguém
      // "escreveu sobre o que ouviu": pergunta neutra, sem a afirmação.
      const soAnexo = !historia.some((f) =>
        f.cenas.some(
          (m) => m.tipo === "registros" && m.origem !== "resumo-anexos",
        ),
      );
      incluir(
        "fecho",
        "registro",
        tempo +
          (soAnexo
            ? "Dos seus registros, o que ficou de você?"
            : "Você escreveu sobre o que ouviu. E sobre você, o que escreveria hoje?"),
      );
    } else if (!mentor && temVisao) {
      const arco = historia.some(temArcoDeEntrevista)
        ? "Você chegou falando de planos e, mais adiante, já ensaiava uma entrevista. "
        : "";
      incluir(
        "fecho",
        "visao",
        tempo +
          arco +
          "Daqueles planos que você colocou no papel, o que já faz parte da sua vida?",
      );
    } else {
      incluir(
        "fecho",
        "eco",
        tempo +
          (mentor
            ? "De tudo o que você ouviu, o que mudou no seu jeito de escutar?"
            : "Lembra da primeira conversa? O que você responderia diferente hoje?"),
      );
    }
  }
  return falas;
}

export function resumirCartaz(
  payload: CartaoEdicao,
  capitulos: Fatos[],
): CartaoEdicao {
  const datas = capitulos
    .flatMap((c) => (c.inicio && c.fim ? [c.inicio, c.fim] : []))
    .sort();
  let encontrosDpp = 0;
  let sessoesEspecialista = 0;
  for (const c of capitulos) {
    if (c.cenas.find((m) => m.tipo === "capa")?.trilha === "especialista")
      sessoesEspecialista += c.realizados;
    else encontrosDpp += c.realizados;
  }
  return {
    ...payload,
    encontrosDpp,
    sessoesEspecialista,
    realizados: encontrosDpp + sessoesEspecialista,
    periodo: {
      inicio: datas[0] ?? null,
      fim: datas.at(-1) ?? null,
      ...(capitulos.some((c) => !c.completo) ? { parcial: true } : {}),
    },
  };
}

// Compatibilidade só para montagens geradas pela biblioteca antiga. Não
// alteramos a versão auditada nem recriamos uma fala omitida na revisão.
export function lerRoteiroSalvo(montagem: {
  sequencia: CenaSpec[];
  copyPorCapitulo?: CopyDoCapitulo[];
}): CenaSpec[] {
  const { copyPorCapitulo } = montagem;
  // A equipe pode ter omitido todas as falas de uma edição. Mesmo nesse caso
  // a copy de segurança não ganha espaço nem a omissão vira um novo recado.
  // Edições salvas na primeira prévia inferiam um compromisso fixo pelas
  // datas. Corrigimos apenas as falas geradas, preservando a duração apurada.
  const sequencia = montagem.sequencia.map((c): CenaSpec => {
    if (c.tipo !== "conector") return c;
    const mentor = c.bibliotecaId.startsWith("biblioteca:mentor:");
    if (/:roteiro-(semanal|quinzenal):1$/.test(c.bibliotecaId))
      return { ...c, texto: mentor ? ABERTURA_MENTOR : ABERTURA_JOVEM };
    if (c.bibliotecaId.endsWith(":roteiro-lembranca:1")) {
      const tempo = c.texto.match(/^\d+ (?:horas?|minutos?)(?: e \d+ minutos?)? de conversa\. /)?.[0] ?? "";
      return { ...c, texto: tempo + (mentor ? LEMBRANCA_MENTOR : LEMBRANCA_JOVEM) };
    }
    // Edições já salvas usam as formas antigas da biblioteca. A adaptação
    // é restrita às frases geradas. As anotações pessoais são literais.
    if (c.bibliotecaId.includes(":roteiro-") && /\bvocês\b/i.test(c.texto)) {
      const texto = c.texto
        .replace(/^Primeiro, vocês combinaram um horário\..*$/, ABERTURA_JOVEM)
        .replace(/^No começo, vocês falaram de planos\./, "Você começou falando de planos.")
        .replace(/^Vocês dividiram /, "Você somou ")
        .replace(/^Vocês falaram /, "Você falou ")
        .replace(/vocês voltaram/gi, "você voltou")
        .replace(/Como começou a conversa entre vocês\?/, "Qual foi sua primeira pergunta?");
      return { ...c, texto: texto[0].toUpperCase() + texto.slice(1) };
    }
    return c;
  }).filter((c) => {
    if (c.tipo === "conector")
      return c.bibliotecaId !== CONECTOR_FALLBACK_NEUTRO.id;
    if (c.tipo !== "copy" || !Array.isArray(copyPorCapitulo)) return true;
    const copies = copyPorCapitulo.find(
      (a) => a.indiceCapitulo === c.indiceCapitulo,
    )?.cenas;
    return !copies?.some(
      (a) =>
        a.origem === "fallback" &&
        a.cena_id === c.cenaId &&
        a.texto === c.texto,
    );
  });
  const card = sequencia.find((c) => c.tipo === "card");
  const idsAntigos = new Set(BIBLIOTECA_CONECTORES_V7.map((c) => c.id));
  if (
    !card ||
    !Array.isArray(copyPorCapitulo) ||
    !montagem.sequencia.some(
      (c) => c.tipo === "conector" && idsAntigos.has(c.bibliotecaId),
    )
  ) {
    return sequencia;
  }

  const resultado: CenaSpec[] = [];
  const capitulos: Fatos[] = [];
  const falas = new Set<string>();
  const indices = [
    ...new Set(
      sequencia.flatMap((c) =>
        c.indiceCapitulo == null ? [] : [c.indiceCapitulo],
      ),
    ),
  ];
  for (const i of indices) {
    const grupo = sequencia.filter((c) => c.indiceCapitulo === i);
    const originais = grupo.filter((c) => c.tipo === "momento");
    const fatos = apurarCapitulo(originais.map((c) => c.momento));
    if (!fatos.realizados || !fatos.cenas.some((m) => m.tipo === "capa"))
      return sequencia;

    const antigos = grupo.filter((c) => c.tipo === "conector");
    // Na v7 só havia tempo nesse slot, já validado na geração. Nunca
    // estimar minutos pela diferença entre duas datas ou pela contagem.
    const corpo = antigos.find((c) =>
      c.bibliotecaId.endsWith(":capitulo-completo:1"),
    );
    const horas = corpo?.texto.match(
      /^(?:Tudo isso deu |No relógio: )(\d+ (?:horas?|minutos?)(?: e \d+ minutos?)?) de conversa\.$/,
    )?.[1];
    const assunto = antigos.find((c) =>
      c.bibliotecaId.endsWith(":transicao-blocos:1"),
    );
    const tema = assunto?.texto.match(
      /^(?:O assunto que mais rolou|O tema que mais voltou): (.+)\.$/,
    )?.[1];
    const narracao = narrarCapitulo(
      fatos,
      card.payload.papel,
      i,
      i === indices.at(-1),
      horas,
      tema,
      antigos.some((c) => c.bibliotecaId.endsWith(":retorno-continuidade:1")),
      capitulos,
      new Set(falas),
    );
    capitulos.push(fatos);
    let posicao = 0;
    for (const c of grupo) {
      if (c.tipo === "momento") {
        resultado.push({ ...c, momento: fatos.cenas[posicao++] });
      } else if (c.tipo === "copy") {
        resultado.push(c);
      } else if (c.tipo === "conector") {
        if (!idsAntigos.has(c.bibliotecaId)) {
          resultado.push(c);
          continue;
        }
        const nova = narracao.find((n) => n.juncao === c.juncao);
        if (nova && (nova.juncao === "abertura" || !falas.has(nova.texto))) {
          falas.add(nova.texto);
          resultado.push({
            ...c,
            texto: nova.texto,
            bibliotecaId: nova.bibliotecaId,
          });
        }
      }
    }
  }
  return capitulos.length
    ? [
        ...resultado,
        { ...card, payload: resumirCartaz(card.payload, capitulos) },
      ]
    : sequencia;
}
