import type { PdmResumo } from "./pdm";
import { semanaBounds, toDateStr } from "./ciclo";

const DIA = 86_400_000;

export function janelaDaAtividade(
  inicio: string | null,
  fim: string | null,
  agora = new Date(),
) {
  if (!inicio) return null;
  const instante = (iso: string, ultimo: boolean) => {
    if (iso.length !== 10) return Date.parse(iso);
    // Dias civis da edição, no fuso vigente do programa.
    return Date.parse(
      iso + (ultimo ? "T23:59:59.999-03:00" : "T00:00:00-03:00"),
    );
  };
  const de = instante(inicio, false);
  const ate = fim
    ? Math.min(instante(fim, true), agora.getTime())
    : agora.getTime();
  if (!Number.isFinite(de) || !Number.isFinite(ate) || de > ate) return null;
  return {
    inicio: new Date(de).toISOString(),
    fim: new Date(ate).toISOString(),
    visitasDesde: new Date(
      Math.max(de, agora.getTime() - 90 * DIA),
    ).toISOString(),
  };
}

export function sequenciaDeVisitas(datas: readonly string[]) {
  const semanas = new Map<number, { inicio: string; fim: string }>();
  for (const iso of datas) {
    const data = new Date(iso);
    if (!Number.isFinite(data.getTime())) continue;
    const dia = toDateStr(data);
    const semana = Date.parse(semanaBounds(data).seg);
    const vistos = semanas.get(semana);
    semanas.set(semana, {
      inicio: vistos && vistos.inicio < dia ? vistos.inicio : dia,
      fim: vistos && vistos.fim > dia ? vistos.fim : dia,
    });
  }
  let melhor = { quantidade: 0, inicio: "", fim: "" };
  let inicio = "",
    anterior = -Infinity,
    n = 0;
  for (const [semana, vistos] of [...semanas].sort(([a], [b]) => a - b)) {
    if (semana - anterior !== 7 * DIA) {
      n = 0;
      inicio = vistos.inicio;
    }
    n++;
    if (n >= melhor.quantidade)
      melhor = { quantidade: n, inicio, fim: vistos.fim };
    anterior = semana;
  }
  return melhor;
}

export type FatoDaEdicao = {
  id: "semanas" | "materiais" | "meta" | "roda";
  quantidade: number;
  destaque: string;
  contexto: string;
};
export type BilheteDaLiza = {
  expressao: "feliz" | "timida" | "serena";
  chamada: string;
  fala: string;
};
export type AtividadeRetro = {
  destaque: FatoDaEdicao | null;
  liza: BilheteDaLiza | null;
};

export type MarcasDaJornada = {
  metas?: PdmResumo | null;
  areas?: readonly { rotulo: string; inicial: number; formal: number }[];
};

export function fatosDaAtividade(
  visitas: readonly string[],
  materiais: number | null,
  jornada: MarcasDaJornada = {},
): FatoDaEdicao[] {
  const ritmo = sequenciaDeVisitas(visitas);
  const fatos: FatoDaEdicao[] = [];
  const formato = new Intl.DateTimeFormat("pt-BR", {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
    ...(ritmo.inicio.slice(0, 4) !== ritmo.fim.slice(0, 4) && {
      year: "numeric",
    }),
  });
  const data = (iso: string) => formato.format(new Date(iso + "T12:00:00Z"));
  const meta = jornada.metas?.atingidasLista.find(
    (m) => m.titulo.trim() && m.titulo.length <= 92,
  );
  if (meta && jornada.metas)
    fatos.push({
      id: "meta",
      quantidade: jornada.metas.atingidas,
      destaque:
        jornada.metas.atingidas === 1
          ? "Uma meta virou realidade."
          : `${jornada.metas.atingidas} metas viraram realidade.`,
      contexto: `No seu plano, “${meta.titulo.trim()}” ficou marcada como atingida.`,
    });
  const area = jornada.areas
    ?.filter((a) => a.formal >= a.inicial + 2)
    .sort((a, b) => b.formal - b.inicial - (a.formal - a.inicial))[0];
  const roda: FatoDaEdicao | null = area
    ? {
        id: "roda",
        quantidade: area.formal - area.inicial,
        destaque: `De ${area.inicial} para ${area.formal}.`,
        contexto: `Entre a primeira e a segunda Roda, “${area.rotulo}” foi de ${area.inicial} para ${area.formal}.`,
      }
    : null;
  if (roda && ritmo.quantidade < 5) fatos.push(roda);
  if (ritmo.quantidade >= 3)
    fatos.push({
      id: "semanas",
      quantidade: ritmo.quantidade,
      destaque: `${ritmo.quantidade} semanas seguidas.`,
      contexto: `De ${data(ritmo.inicio)} a ${data(ritmo.fim)}, você entrou no Realiza toda semana.`,
    });
  if (roda && ritmo.quantidade >= 5) fatos.push(roda);
  if (materiais != null && materiais >= 3)
    fatos.push({
      id: "materiais",
      quantidade: materiais,
      destaque: `Você explorou ${materiais} materiais do acervo.`,
      contexto: "Você explorou esses conteúdos no acervo do Realiza.",
    });
  return fatos;
}

export function bilheteDaLiza(
  mensagens: number | null,
  disponivel: boolean,
): BilheteDaLiza | null {
  if (mensagens != null && mensagens > 0) {
    const feliz = mensagens >= 5;
    return {
      expressao: feliz ? "feliz" : "timida",
      chamada:
        mensagens === 1
          ? "Você me mandou uma mensagem."
          : `Você me mandou ${mensagens} mensagens.`,
      fala: feliz
        ? "Adorei te fazer companhia."
        : disponivel
          ? "Gostei de conversar com você. Quando quiser, tô por aqui."
          : "Gostei de conversar com você.",
    };
  }
  if (!disponivel) return null;
  return mensagens === 0
    ? {
        expressao: "timida",
        chamada: "Um recado pra você.",
        fala: "Quando der vontade de conversar, tô por aqui.",
      }
    : {
        expressao: "serena",
        chamada: "Um recado meu pra você.",
        fala: "Sempre que quiser conversar, pode me chamar.",
      };
}

export function escolherFato(fatos: FatoDaEdicao[], escolha?: string | null) {
  return fatos.find((fato) => fato.id === escolha?.trim()) ?? fatos[0] ?? null;
}
