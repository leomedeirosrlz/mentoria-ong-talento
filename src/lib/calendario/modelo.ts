/** O que o calendário da Agenda mostra em cada dia, em funções puras. */
import {
  cobertosDaDupla,
  diaSemanaDe,
  periodosNoDia,
  toDateStr,
} from "@/lib/ciclo";
import { estadoDoEncontro, type EstadoEncontro } from "@/lib/estado-encontro";
import { turmaLonga } from "@/lib/turma";
import { mesIndice, somarDias } from "@/lib/calendario/datas";
import type {
  CicloEvento,
  Cronograma,
  Disponibilidade,
  Dupla,
  Encontro,
  EncontroRemarcacao,
  Periodo,
} from "@/lib/types";

export type ItemAgenda = {
  id: string;
  dupla: Dupla;
  /** o representante da sessão: é nele que as ações agem */
  encontro: Encontro;
  /** mais de um quando a sessão combinada cobre dois passos */
  numeros: number[];
  dia: string;
  instante: number;
  estado: EstadoEncontro;
};

const instanteValido = (iso: string | null | undefined): Date | null => {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isFinite(d.getTime()) ? d : null;
};

/** Quando aconteceu de fato, se já rolou; senão o horário marcado. */
export const isoDoEncontro = (e: Encontro) =>
  e.status === "realizado" && e.realizado_em ? e.realizado_em : e.data_hora;

// o pior estado manda na sessão combinada: o que pede gesto aparece
const PESO: EstadoEncontro[] = [
  "pendente",
  "agendado",
  "registrado",
  "regularizado",
  "nao_aconteceu",
];

/** Encontros das duplas ativas, em ordem de horário. Dupla pausada ou
 *  encerrada não tem compromisso, então fica de fora. */
export function itensDasDuplas(duplas: Dupla[], agoraMs: number): ItemAgenda[] {
  const porChave = new Map<string, ItemAgenda>();
  for (const dupla of duplas) {
    if (dupla.status !== "ativa") continue;
    const cobertos = cobertosDaDupla(dupla.encontros);
    for (const encontro of [...dupla.encontros].sort((a, b) => a.numero - b.numero)) {
      const d = instanteValido(isoDoEncontro(encontro));
      if (!d) continue;
      const dia = toDateStr(d);
      const estado = estadoDoEncontro(encontro, agoraMs, cobertos);
      const chave = encontro.sessao_id
        ? `${dupla.id}|${encontro.sessao_id}|${dia}`
        : encontro.id;
      const atual = porChave.get(chave);
      if (!atual) {
        porChave.set(chave, {
          id: encontro.id,
          dupla,
          encontro,
          numeros: [encontro.numero],
          dia,
          instante: d.getTime(),
          estado,
        });
        continue;
      }
      atual.numeros.push(encontro.numero);
      if (PESO.indexOf(estado) < PESO.indexOf(atual.estado)) atual.estado = estado;
    }
  }
  return [...porChave.values()].sort((a, b) => a.instante - b.instante);
}

export function porDia<T extends { dia: string }>(itens: T[]): Map<string, T[]> {
  const mapa = new Map<string, T[]>();
  for (const i of itens) mapa.set(i.dia, [...(mapa.get(i.dia) ?? []), i]);
  return mapa;
}

export function proximoItem(itens: ItemAgenda[], agoraMs: number): ItemAgenda | null {
  return itens.find((i) => i.estado === "agendado" && i.instante >= agoraMs) ?? null;
}

export const atrasados = (itens: ItemAgenda[]) =>
  itens.filter((i) => i.estado === "pendente");

export const rotuloNumeros = (numeros: number[]) =>
  numeros.length === 1
    ? `${numeros[0]}º encontro`
    : `${numeros.slice(0, -1).map((n) => `${n}º`).join(", ")} e ${numeros.at(-1)}º encontro`;

export type Remarcado = {
  dia: string;
  encontro: Encontro;
  dupla: Dupla;
  rem: EncontroRemarcacao;
};

/** A data antiga de cada remarcação: fica no dia que a dupla tinha combinado,
 *  uma por encontro e dia, e nunca no dia em que ele de fato está. */
export function remarcados(duplas: Dupla[]): {
  lista: Remarcado[];
  dataInvalida: boolean;
} {
  const lista: Remarcado[] = [];
  let dataInvalida = false;
  for (const dupla of duplas) {
    if (dupla.status !== "ativa") continue;
    for (const encontro of dupla.encontros) {
      const iso = isoDoEncontro(encontro);
      const atual = instanteValido(iso);
      if (iso != null && !atual) dataInvalida = true;
      const diaAtual = atual ? toDateStr(atual) : null;
      const porIso = new Map<string, EncontroRemarcacao>();
      for (const rem of encontro.remarcacoes ?? []) {
        const anterior = instanteValido(rem.data_anterior);
        if (!anterior) {
          dataInvalida = true;
          continue;
        }
        const dia = toDateStr(anterior);
        if (dia === diaAtual) continue;
        const visto = porIso.get(dia);
        if (!visto || rem.created_at > visto.created_at) porIso.set(dia, rem);
      }
      for (const [dia, rem] of porIso) lista.push({ dia, encontro, dupla, rem });
    }
  }
  return { lista, dataInvalida };
}

/** Data oficial do programa. Turmas com o mesmo compromisso viram um só. */
export type Oficial = {
  id: string;
  evento: CicloEvento & { data: string };
  eventos: CicloEvento[];
  turmas: string[];
};

export function oficiais(
  eventos: CicloEvento[],
  cronogramas: Cronograma[]
): Oficial[] {
  const turmaDe = new Map(cronogramas.map((c) => [c.id, c.turma]));
  const porChave = new Map<string, Oficial>();
  for (const e of [...eventos].sort((a, b) => a.ordem - b.ordem)) {
    if (e.data == null) continue;
    if (turmaDe.size && !turmaDe.has(e.cronograma_id)) continue;
    const chave = [e.tipo, e.numero, e.titulo, e.data, e.data_fim].join("|");
    const turma = turmaDe.get(e.cronograma_id);
    const atual = porChave.get(chave);
    if (atual) {
      atual.eventos.push(e);
      if (turma && !atual.turmas.includes(turma)) atual.turmas.push(turma);
      continue;
    }
    porChave.set(chave, {
      id: e.id,
      evento: e as Oficial["evento"],
      eventos: [e],
      turmas: turma ? [turma] : [],
    });
  }
  return [...porChave.values()];
}

/** "Turma 1", "Turmas 1 e 2" */
export function rotuloTurmas(turmas: string[]): string {
  const nomes = [...turmas].map(turmaLonga).sort();
  if (nomes.length < 2) return nomes[0] ?? "";
  const curtos = nomes.map((n) => n.replace(/^Turma /, ""));
  return `Turmas ${curtos.slice(0, -1).join(", ")} e ${curtos.at(-1)}`;
}

export function rotuloOficial(o: Oficial, variasTurmas: boolean): string {
  const { tipo, numero, titulo } = o.evento;
  if (tipo === "recesso") return "Recesso";
  if (tipo !== "encontro" || numero == null) return titulo;
  return variasTurmas && o.turmas.length
    ? `${numero}º encontro · ${rotuloTurmas(o.turmas)}`
    : `${numero}º encontro da turma`;
}

/** Recesso e evento de vários dias entram em cada dia do intervalo. */
export function oficiaisPorDia(lista: Oficial[]): Map<string, Oficial[]> {
  const mapa = new Map<string, Oficial[]>();
  for (const o of lista) {
    const fim = o.evento.data_fim ?? o.evento.data;
    for (let d = o.evento.data; d <= fim; d = somarDias(d, 1))
      mapa.set(d, [...(mapa.get(d) ?? []), o]);
  }
  return mapa;
}

/** Meses navegáveis: o que tem data no programa, nas duplas e sempre hoje. */
export function limitesDeMes(dias: string[], hoje: string): [number, number] {
  const idx = [hoje, ...dias].map(mesIndice);
  return [Math.min(...idx), Math.max(...idx)];
}

export type AcaoPrincipal =
  | "registrar"
  | "entrar"
  | "remarcar"
  | "ver"
  | "chamar"
  | "detalhes";

/** A ação mais provável agora. Uma só por encontro. */
export function acaoPrincipal(
  item: Pick<ItemAgenda, "estado" | "dia">,
  { ehMentor, hoje, temLink }: { ehMentor: boolean; hoje: string; temLink: boolean }
): AcaoPrincipal {
  if (!ehMentor) return item.estado === "pendente" ? "chamar" : "detalhes";
  if (item.estado === "pendente") return "registrar";
  if (item.estado === "nao_aconteceu") return "remarcar";
  if (item.estado === "agendado")
    return temLink && item.dia === hoje ? "entrar" : "remarcar";
  return "ver";
}

const PERIODO_FRASE: Record<Periodo, string> = {
  manha: "de manhã",
  tarde: "à tarde",
  noite: "à noite",
};

const juntar = (p: string[]) =>
  p.length < 2 ? p.join("") : `${p.slice(0, -1).join(", ")} e ${p.at(-1)}`;

export type Livre = { nome: string; disp: Disponibilidade | null | undefined };

/** "Você e Bia livres à noite". Prefere quem cruza com o mentor; sem
 *  cruzamento diz quem está livre; ninguém livre não rende frase. */
export function livresNoDia(
  mentor: Disponibilidade | null | undefined,
  jovens: Livre[],
  dia: string
): { ambos: boolean; frase: string } | null {
  const dow = diaSemanaDe(dia);
  const meus = periodosNoDia(mentor, dow);
  const frase = (nomes: string[], periodos: Periodo[]) =>
    `${juntar(nomes)} ${nomes.length > 1 ? "livres" : "livre"} ${juntar(periodos.map((p) => PERIODO_FRASE[p]))}`;
  const cruzam = jovens.flatMap((j) => {
    const comuns = periodosNoDia(j.disp, dow).filter((p) => meus.includes(p));
    return comuns.length ? [{ nome: j.nome, comuns }] : [];
  });
  if (cruzam.length)
    return {
      ambos: true,
      frase: frase(
        ["Você", ...cruzam.map((c) => c.nome)],
        meus.filter((p) => cruzam.some((c) => c.comuns.includes(p)))
      ),
    };
  const soltos = [
    ...(meus.length ? [frase(["Você"], meus)] : []),
    ...jovens.flatMap((j) => {
      const p = periodosNoDia(j.disp, dow);
      return p.length ? [frase([j.nome], p)] : [];
    }),
  ];
  return soltos.length ? { ambos: false, frase: soltos.join(". ") } : null;
}
