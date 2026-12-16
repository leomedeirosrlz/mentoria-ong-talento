import type { TelaAgregada } from "./retrospectiva-agregada-telas";
import { duracaoJornada } from "./retrospectiva-momentos";
import { paginarTelas } from "./retrospectiva-paginas";

type Numeros = Extract<TelaAgregada, { tipo: "numeros_trilha" }>;

// A montagem auditada e o livrinho mantêm o detalhe por etapa. Na história
// os números são os da pessoa e batem com o cartaz, mesmo com datas sobrepostas.
export function historiasPessoais(originais: TelaAgregada[]): TelaAgregada[] {
  const cartaz = originais.find((t) => t.tipo === "card")?.payload;
  const grupos = new Map<Numeros["trilha"], Numeros[]>();
  for (const tela of originais) {
    if (tela.tipo !== "numeros_trilha") continue;
    const grupo = grupos.get(tela.trilha) ?? [];
    grupo.push(tela);
    grupos.set(tela.trilha, grupo);
  }
  const abertura = originais.find((t) => t.tipo === "capa_capitulo");
  // Spec 034: uma tela de horas com a soma honesta da edição (a mesma do
  // cartaz), os assuntos das duplas de mentoria juntos e um apelido só.
  const horasTotal =
    originais.find((t) => t.tipo === "card")?.destaques.horas ?? null;
  const telasHoras = originais.filter((t) => t.tipo === "horas");
  const telasAssuntos = originais.filter((t) => t.tipo === "assuntos");
  const persona = escolherPersona(originais, grupos.get("dpp") ?? []);
  const combinados = originais.filter((t) => t.tipo === "combinados");
  const avaliacoes = originais.filter(
    (t) => t.tipo === "sentimentos" && t.sentimentos,
  );
  const resultado: TelaAgregada[] = [];
  for (const tela of originais) {
    if (tela.tipo === "capa_capitulo") {
      if (tela === abertura) resultado.push(tela);
      continue;
    }
    if (tela.tipo === "horas") {
      if (tela === telasHoras[0] && horasTotal)
        resultado.push({
          ...tela,
          id: "tela:horas",
          chavesOrigem: telasHoras.flatMap((t) => t.chavesOrigem),
          ...horasTotal,
        });
      continue;
    }
    if (tela.tipo === "assuntos") {
      if (tela === telasAssuntos[0]) {
        resultado.push(juntarAssuntos(telasAssuntos));
        if (persona) resultado.push(persona);
      }
      continue;
    }
    if (tela.tipo === "persona") {
      if (tela === persona && !telasAssuntos.length) resultado.push(tela);
      continue;
    }
    if (tela.tipo === "combinados" && combinados.length > 1) {
      if (tela === combinados[0])
        resultado.push({
          ...tela,
          chavesOrigem: combinados.flatMap((t) => t.chavesOrigem),
          combinados: {
            tipo: "combinados",
            feitos: combinados.reduce((n, t) => n + t.combinados.feitos, 0),
            total: combinados.reduce((n, t) => n + t.combinados.total, 0),
            lista: combinados.flatMap((t) => t.combinados.lista),
          },
          copies: [],
        });
      continue;
    }
    // Várias etapas avaliadas: soma as contagens cruas de avanço e tira a
    // média das notas pesada pelo número de avaliações. Sem esses dados em
    // todas as etapas, conta só as avaliações.
    if (
      tela.tipo === "sentimentos" &&
      tela.sentimentos &&
      avaliacoes.length > 1
    ) {
      if (tela === avaliacoes[0])
        resultado.push({
          ...tela,
          chavesOrigem: avaliacoes.flatMap((t) => t.chavesOrigem),
          ...sentimentosJuntos(avaliacoes),
          copies: [],
        });
      continue;
    }
    if (tela.tipo !== "numeros_trilha") {
      resultado.push(...paginarTelas([tela]));
      continue;
    }
    const grupo = grupos.get(tela.trilha)!;
    if (grupo[0] !== tela) continue;
    const sessao = tela.trilha === "especialista";
    const encontros = grupo.flatMap((t) => t.trilhaMomento?.encontros ?? []);
    if (encontros.every((e) => e.data))
      encontros.sort((a, b) => a.data!.localeCompare(b.data!));
    const realizados = cartaz
      ? sessao
        ? cartaz.sessoesEspecialista
        : cartaz.encontrosDpp
      : grupo.reduce(
          (s, t) =>
            s +
            (t.numeros?.realizados ?? t.trilhaMomento?.encontros.length ?? 0),
          0,
        );
    const comum = {
      ...tela,
      chavesOrigem: grupo.flatMap((t) => t.chavesOrigem),
      trilhaMomento: {
        tipo: "trilha" as const,
        sessao,
        encontros,
        total: realizados,
      },
      copies: [],
    };
    if (realizados > 0)
      resultado.push({
        ...comum,
        ...(sessao ? { etapa: "sessoes" as const } : {}),
        destaque: "total",
        numeros: {
          tipo: "numeros",
          sessao,
          realizados,
          total: realizados,
          duracao: null,
        },
      });
    // O calendário mede quanto tempo a mentoria durou. Só entra quando todas
    // as datas são conhecidas: nunca estimamos um período pela contagem.
    const datas = encontros.flatMap((e) => (e.data ? [e.data.slice(0, 10)] : []));
    const duracao =
      !sessao && datas.length === encontros.length && datas.length > 1
        ? duracaoJornada(datas[0], datas.at(-1)!)
        : null;
    if (duracao && duracao.meses >= 2)
      resultado.push({
        id: tela.id + ":tempo",
        tipo: "tempo_juntos",
        etapa: "tempo_juntos",
        indiceCapitulo: tela.indiceCapitulo,
        trilha: tela.trilha,
        papel: tela.papel,
        tituloAcessivel: "Quanto tempo durou a mentoria",
        chavesOrigem: comum.chavesOrigem,
        inicio: datas[0],
        fim: datas.at(-1)!,
        datas,
        duracao,
      });
    // A lista de assuntos que se abrem substitui os ingressos de temas.
    if (!sessao && !telasAssuntos.length && encontros.some((e) => e.tema?.trim())) {
      resultado.push({
        ...comum,
        id: grupo[1]?.id ?? tela.id + ":assuntos",
        etapa: "assuntos",
        destaque: "assuntos",
        tituloAcessivel: "O que você trouxe para as conversas",
        numeros: null,
      });
    }
  }
  return juntarContagens(resultado);
}

// As contagens andam juntas: as sessões com especialistas entram logo depois
// dos encontros (e do tempo de mentoria), antes de a história falar dos
// assuntos. Sem contagem de mentoria, a ordem dos capítulos fica como está.
function juntarContagens(telas: TelaAgregada[]): TelaAgregada[] {
  const resultado = [...telas];
  const ancoraDaMentoria = () => {
    const tempo = resultado.findIndex((t) => t.tipo === "tempo_juntos");
    return tempo >= 0
      ? tempo
      : resultado.findIndex(
          (t) =>
            t.tipo === "numeros_trilha" &&
            t.trilha !== "especialista" &&
            t.destaque === "total",
        );
  };
  const mover = (de: number, ancora: number) => {
    // Quem começou pela trilha especialista já viu as sessões antes.
    if (de < 0 || ancora < 0 || de <= ancora + 1) return;
    const [tela] = resultado.splice(de, 1);
    resultado.splice(ancora + 1, 0, tela);
  };
  mover(
    resultado.findIndex((t) => t.etapa === "sessoes"),
    ancoraDaMentoria(),
  );
  // As horas fecham as contagens: depois das sessões, ou do tempo.
  const horas = resultado.findIndex((t) => t.tipo === "horas");
  if (horas >= 0) {
    const [tela] = resultado.splice(horas, 1);
    const alvo = Math.max(
      resultado.findIndex((t) => t.etapa === "sessoes"),
      ancoraDaMentoria(),
    );
    resultado.splice(alvo >= 0 ? alvo + 1 : horas, 0, tela);
  }
  // Assuntos e apelido vêm logo depois das contagens (FR-004), mesmo quando
  // só a segunda dupla tem assuntos e a primeira já contou outras coisas.
  let fim = Math.max(
    resultado.findIndex((t) => t.tipo === "horas"),
    resultado.findIndex((t) => t.etapa === "sessoes"),
    ancoraDaMentoria(),
  );
  if (fim >= 0)
    for (const tipo of ["assuntos", "persona"] as const) {
      const de = resultado.findIndex((t) => t.tipo === tipo);
      if (de < 0) continue;
      if (de > fim + 1) {
        const [tela] = resultado.splice(de, 1);
        resultado.splice(fim + 1, 0, tela);
      }
      fim = resultado.findIndex((t) => t.tipo === tipo);
    }
  return resultado;
}

type Tela<T extends TelaAgregada["tipo"]> = Extract<TelaAgregada, { tipo: T }>;

/** Soma os assuntos das duplas de mentoria; cada encontro mantém a chave
 *  "capítulo:número", porque os números recomeçam a cada dupla. */
function juntarAssuntos(telas: Tela<"assuntos">[]): Tela<"assuntos"> {
  if (telas.length === 1) return telas[0];
  const porId = new Map<string, Tela<"assuntos">["lista"][number]>();
  for (const tela of telas)
    for (const a of tela.lista) {
      const soma = porId.get(a.id) ?? { ...a, encontros: 0, chaves: [] };
      soma.encontros += a.encontros;
      soma.chaves = [...soma.chaves, ...a.chaves];
      porId.set(a.id, soma);
    }
  const encontros = telas.flatMap((t) => t.encontros);
  if (encontros.every((e) => e.data))
    encontros.sort((a, b) => a.data!.localeCompare(b.data!));
  return {
    ...telas[0],
    id: "tela:assuntos",
    chavesOrigem: telas.flatMap((t) => t.chavesOrigem),
    lista: [...porId.values()].sort((a, b) => b.encontros - a.encontros),
    encontros,
  };
}

/** Um apelido por história. Na jovem, o da dupla de mentoria com mais
 *  encontros. No mentor, só quando a edição tem uma única dupla de
 *  mentoria: o apelido é de uma dupla, não da prática inteira. */
function escolherPersona(
  telas: TelaAgregada[],
  mentoria: Numeros[],
): Tela<"persona"> | null {
  const personas = telas.filter(
    (t): t is Tela<"persona"> => t.tipo === "persona",
  );
  if (!personas.length) return null;
  if (personas[0].papel === "mentor" && mentoria.length !== 1) return null;
  const encontrosDo = (indice: number | null) =>
    mentoria.find((t) => t.indiceCapitulo === indice)?.numeros?.realizados ?? 0;
  return personas.reduce((melhor, t) =>
    encontrosDo(t.indiceCapitulo) > encontrosDo(melhor.indiceCapitulo) ? t : melhor,
  );
}

type TelaSentimentos = Extract<TelaAgregada, { tipo: "sentimentos" }>;

/** Junta as avaliações de várias etapas sem inventar número: a contagem de
 *  avanço soma (6 de 7 + 3 de 4 = 9 de 11) e a nota vira média ponderada
 *  pelas avaliações de cada etapa. Sem o dado em todas, só a contagem. */
export function sentimentosJuntos(
  telas: TelaAgregada[],
): Pick<TelaSentimentos, "sentimentos" | "totalAvaliacoes"> {
  const momentos = telas.flatMap((t) =>
    t.tipo === "sentimentos" && t.sentimentos ? [t.sentimentos] : [],
  );
  const n = momentos.reduce((soma, m) => soma + m.n, 0);
  const primeiro = momentos[0];
  if (!primeiro) return { sentimentos: null, totalAvaliacoes: 0 };
  const comAvanco =
    primeiro.papel === "jovem" && momentos.every((m) => m.avancei);
  const avancei = comAvanco
    ? momentos.reduce(
        (a, m) => ({ sim: a.sim + m.avancei!.sim, de: a.de + m.avancei!.de }),
        { sim: 0, de: 0 },
      )
    : null;
  const comNota = momentos.every((m) => m.media != null && m.n > 0);
  const media =
    comNota && n > 0
      ? Math.round(
          (momentos.reduce((soma, m) => soma + m.media! * m.n, 0) / n) * 10,
        ) / 10
      : null;
  if (!(avancei && avancei.de > 0) && media == null)
    return { sentimentos: null, totalAvaliacoes: n };
  return {
    totalAvaliacoes: undefined,
    sentimentos: {
      tipo: "sentimentos",
      papel: primeiro.papel,
      n,
      media,
      trajetoria: null,
      temasTop: [],
      sentimentoTop: null,
      pctAvanceiSim:
        avancei && avancei.de > 0
          ? Math.round((avancei.sim / avancei.de) * 100)
          : null,
      avancei: avancei && avancei.de > 0 ? avancei : null,
    },
  };
}
